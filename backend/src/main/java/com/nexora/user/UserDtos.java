package com.nexora.user;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Set;

public final class UserDtos {

    private UserDtos() {
    }

    public record UpdateProfileRequest(
            @NotBlank @Size(max = 80) String firstName,
            @NotBlank @Size(max = 80) String lastName,
            @Size(max = 32) @Pattern(regexp = "^[0-9+()\\-\\s]*$", message = "Invalid phone number") String phone) {
    }

    public record ChangePasswordRequest(
            @NotBlank @Size(max = 128) String currentPassword,
            @NotBlank @Size(max = 128) String newPassword) {
    }

    public record NotificationPreferencesRequest(
            @NotNull Boolean orderUpdates, @NotNull Boolean promotions, @NotNull Boolean securityAlerts) {
    }

    public record AddressRequest(
            @Size(max = 40) String label,
            @NotBlank @Size(max = 160) String fullName,
            @NotBlank @Size(max = 200) String line1,
            @Size(max = 200) String line2,
            @NotBlank @Size(max = 100) String city,
            @Size(max = 100) String state,
            @NotBlank @Size(max = 20) @Pattern(regexp = "^[A-Za-z0-9\\-\\s]{2,20}$", message = "Invalid postal code")
            String postalCode,
            @NotBlank @Pattern(regexp = "^[A-Z]{2}$", message = "Use a 2-letter ISO country code") String country,
            @Size(max = 32) @Pattern(regexp = "^[0-9+()\\-\\s]*$", message = "Invalid phone number") String phone,
            boolean makeDefault) {
    }

    public record AddressDto(Long id, String label, String fullName, String line1, String line2, String city,
            String state, String postalCode, String country, String phone, boolean isDefault) {

        public static AddressDto from(Address a) {
            return new AddressDto(a.getId(), a.getLabel(), a.getFullName(), a.getLine1(), a.getLine2(), a.getCity(),
                    a.getState(), a.getPostalCode(), a.getCountry(), a.getPhone(), a.isDefaultAddress());
        }
    }

    public record AdminUserSummary(Long id, String email, String firstName, String lastName, Set<String> roles,
            boolean enabled, boolean emailVerified, boolean locked, Instant createdAt, Instant lastLoginAt,
            long orderCount, BigDecimal totalSpent) {
    }

    public record AdminUserDetail(AdminUserSummary summary, String phone, List<AddressDto> addresses) {
    }

    public record UpdateStatusRequest(@NotNull Boolean enabled, @Size(max = 255) String reason) {
    }

    public record UpdateRolesRequest(@NotEmpty Set<RoleName> roles) {
    }
}
