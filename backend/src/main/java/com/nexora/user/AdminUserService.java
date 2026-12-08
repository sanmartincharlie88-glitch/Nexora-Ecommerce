package com.nexora.user;

import com.nexora.audit.AuditAction;
import com.nexora.audit.AuditService;
import com.nexora.auth.RefreshTokenService;
import com.nexora.common.exception.ApiException;
import com.nexora.common.web.PageResponse;
import com.nexora.common.web.Pagination;
import com.nexora.order.OrderRepository;
import com.nexora.order.OrderStatus;
import com.nexora.security.UserStatusCache;
import com.nexora.user.UserDtos.AddressDto;
import com.nexora.user.UserDtos.AdminUserDetail;
import com.nexora.user.UserDtos.AdminUserSummary;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class AdminUserService {

    private final UserRepository users;
    private final RoleRepository roles;
    private final AddressRepository addresses;
    private final OrderRepository orders;
    private final RefreshTokenService refreshTokens;
    private final UserStatusCache statusCache;
    private final AuditService audit;
    private final Clock clock;

    @Transactional(readOnly = true)
    public PageResponse<AdminUserSummary> search(String q, RoleName role, Boolean enabled, String sort, Integer page,
            Integer size) {
        Sort order = switch (sort == null ? "" : sort) {
            case "oldest" -> Sort.by(Sort.Direction.ASC, "createdAt");
            case "name" -> Sort.by("firstName", "lastName");
            case "email" -> Sort.by("email");
            case "last_login" -> Sort.by(Sort.Direction.DESC, "lastLoginAt");
            default -> Sort.by(Sort.Direction.DESC, "createdAt");
        };
        Page<User> result = users.search(q == null || q.isBlank() ? null : q.trim(), enabled, role,
                Pagination.of(page, size, order.and(Sort.by(Sort.Direction.DESC, "id"))));
        Map<Long, OrderRepository.CustomerOrderStats> stats = statsFor(result.getContent().stream().map(User::getId)
                .toList());
        return PageResponse.from(result, u -> summary(u, stats.get(u.getId())));
    }

    @Transactional(readOnly = true)
    public AdminUserDetail get(Long id) {
        User user = find(id);
        List<AddressDto> addressList = addresses.findByUserIdOrderByDefaultAddressDescCreatedAtDesc(id).stream()
                .map(AddressDto::from).toList();
        return new AdminUserDetail(summary(user, statsFor(List.of(id)).get(id)), user.getPhone(), addressList);
    }

    @Transactional
    public AdminUserDetail setEnabled(Long adminId, Long id, boolean enabled, String reason) {
        if (adminId.equals(id) && !enabled) {
            throw ApiException.unprocessable("SELF_DEACTIVATION", "You can't deactivate your own account");
        }
        User user = find(id);
        if (user.isEnabled() != enabled) {
            user.setEnabled(enabled);
            if (!enabled) {
                refreshTokens.revokeAll(id);
            } else {
                user.setLockedUntil(null);
                user.setFailedLoginAttempts(0);
            }
            statusCache.evict(id);
            audit.success(AuditAction.ACCOUNT_STATUS_CHANGED, "user", id,
                    (enabled ? "activated" : "deactivated") + " " + user.getEmail()
                            + (reason == null || reason.isBlank() ? "" : " — " + reason));
        }
        return get(id);
    }

    @Transactional
    public AdminUserDetail unlock(Long id) {
        User user = find(id);
        user.setLockedUntil(null);
        user.setFailedLoginAttempts(0);
        audit.success(AuditAction.ACCOUNT_STATUS_CHANGED, "user", id, "unlocked " + user.getEmail());
        return get(id);
    }

    @Transactional
    public AdminUserDetail setRoles(Long adminId, Long id, Set<RoleName> requested) {
        User user = find(id);
        if (adminId.equals(id) && !requested.contains(RoleName.ADMIN)) {
            throw ApiException.unprocessable("SELF_DEMOTION", "You can't remove your own administrator role");
        }
        Set<String> before = user.roleNames();
        Set<Role> resolved = new HashSet<>();
        for (RoleName name : requested) {
            resolved.add(roles.findByName(name).orElseThrow());
        }
        user.getRoles().clear();
        user.getRoles().addAll(resolved);
        statusCache.evict(id);
        audit.success(AuditAction.ROLES_CHANGED, "user", id, user.getEmail() + ": " + before + " -> " + user.roleNames());
        return get(id);
    }

    private Map<Long, OrderRepository.CustomerOrderStats> statsFor(List<Long> ids) {
        if (ids.isEmpty()) {
            return Map.of();
        }
        return orders.statsByUser(ids, OrderStatus.REVENUE).stream()
                .collect(Collectors.toMap(OrderRepository.CustomerOrderStats::getUserId, Function.identity()));
    }

    private AdminUserSummary summary(User u, OrderRepository.CustomerOrderStats stats) {
        return new AdminUserSummary(u.getId(), u.getEmail(), u.getFirstName(), u.getLastName(), u.roleNames(),
                u.isEnabled(), u.isEmailVerified(), u.isLocked(Instant.now(clock)), u.getCreatedAt(), u.getLastLoginAt(),
                stats == null ? 0 : stats.getOrders(), stats == null ? BigDecimal.ZERO : stats.getSpent());
    }

    private User find(Long id) {
        return users.findById(id).orElseThrow(() -> ApiException.notFound("User"));
    }
}
