package com.nexora.user;

import com.nexora.audit.AuditAction;
import com.nexora.audit.AuditService;
import com.nexora.common.exception.ApiException;
import com.nexora.common.util.TextSanitizer;
import com.nexora.user.UserDtos.AddressDto;
import com.nexora.user.UserDtos.AddressRequest;
import com.nexora.user.UserDtos.NotificationPreferencesRequest;
import com.nexora.user.UserDtos.UpdateProfileRequest;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Self-service account operations. Every method is scoped to the caller's own user id (no IDOR). */
@Service
@RequiredArgsConstructor
public class UserService {

    private static final int MAX_ADDRESSES = 10;

    private final UserRepository users;
    private final AddressRepository addresses;
    private final AuditService audit;

    @Transactional(readOnly = true)
    public UserDto me(Long userId) {
        return UserDto.from(find(userId));
    }

    @Transactional
    public UserDto updateProfile(Long userId, UpdateProfileRequest request) {
        User user = find(userId);
        user.setFirstName(TextSanitizer.plainText(request.firstName()));
        user.setLastName(TextSanitizer.plainText(request.lastName()));
        user.setPhone(blankToNull(request.phone()));
        audit.success(AuditAction.PROFILE_UPDATED, "user", userId, null);
        return UserDto.from(user);
    }

    @Transactional
    public UserDto updatePreferences(Long userId, NotificationPreferencesRequest request) {
        User user = find(userId);
        user.setNotifyOrderUpdates(request.orderUpdates());
        user.setNotifyPromotions(request.promotions());
        user.setNotifySecurityAlerts(request.securityAlerts());
        return UserDto.from(user);
    }

    @Transactional(readOnly = true)
    public List<AddressDto> listAddresses(Long userId) {
        return addresses.findByUserIdOrderByDefaultAddressDescCreatedAtDesc(userId).stream().map(AddressDto::from)
                .toList();
    }

    @Transactional
    public AddressDto createAddress(Long userId, AddressRequest request) {
        long count = addresses.countByUserId(userId);
        if (count >= MAX_ADDRESSES) {
            throw ApiException.unprocessable("ADDRESS_LIMIT", "You can save up to " + MAX_ADDRESSES + " addresses");
        }
        Address address = new Address();
        address.setUserId(userId);
        apply(address, request);
        address.setDefaultAddress(request.makeDefault() || count == 0);
        addresses.save(address);
        if (address.isDefaultAddress()) {
            addresses.clearDefaultExcept(userId, address.getId());
        }
        return AddressDto.from(address);
    }

    @Transactional
    public AddressDto updateAddress(Long userId, Long addressId, AddressRequest request) {
        Address address = findAddress(userId, addressId);
        apply(address, request);
        if (request.makeDefault()) {
            address.setDefaultAddress(true);
            addresses.clearDefaultExcept(userId, addressId);
        }
        return AddressDto.from(address);
    }

    @Transactional
    public void deleteAddress(Long userId, Long addressId) {
        Address address = findAddress(userId, addressId);
        addresses.delete(address);
        if (address.isDefaultAddress()) {
            addresses.findByUserIdOrderByDefaultAddressDescCreatedAtDesc(userId).stream()
                    .filter(a -> !a.getId().equals(addressId))
                    .findFirst().ifPresent(a -> a.setDefaultAddress(true));
        }
    }

    @Transactional
    public AddressDto setDefault(Long userId, Long addressId) {
        Address address = findAddress(userId, addressId);
        address.setDefaultAddress(true);
        addresses.clearDefaultExcept(userId, addressId);
        return AddressDto.from(address);
    }

    @Transactional(readOnly = true)
    public Address findAddress(Long userId, Long addressId) {
        return addresses.findByIdAndUserId(addressId, userId).orElseThrow(() -> ApiException.notFound("Address"));
    }

    private User find(Long userId) {
        return users.findById(userId).orElseThrow(() -> ApiException.notFound("User"));
    }

    private static void apply(Address address, AddressRequest r) {
        address.setLabel(blankToNull(TextSanitizer.plainText(r.label())));
        address.setFullName(TextSanitizer.plainText(r.fullName()));
        address.setLine1(TextSanitizer.plainText(r.line1()));
        address.setLine2(blankToNull(TextSanitizer.plainText(r.line2())));
        address.setCity(TextSanitizer.plainText(r.city()));
        address.setState(blankToNull(TextSanitizer.plainText(r.state())));
        address.setPostalCode(r.postalCode().trim().toUpperCase());
        address.setCountry(r.country());
        address.setPhone(blankToNull(r.phone()));
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
