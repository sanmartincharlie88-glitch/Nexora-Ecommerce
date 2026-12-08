package com.nexora.user;

import java.time.Instant;
import java.util.Set;

/** Public view of a user. Never exposes the password hash, lockout counters or internal versioning. */
public record UserDto(
        Long id,
        String email,
        String firstName,
        String lastName,
        String phone,
        boolean emailVerified,
        Set<String> roles,
        NotificationPreferences notificationPreferences,
        Instant createdAt) {

    public static UserDto from(User user) {
        return new UserDto(user.getId(), user.getEmail(), user.getFirstName(), user.getLastName(), user.getPhone(),
                user.isEmailVerified(), user.roleNames(),
                new NotificationPreferences(user.isNotifyOrderUpdates(), user.isNotifyPromotions(),
                        user.isNotifySecurityAlerts()),
                user.getCreatedAt());
    }

    public record NotificationPreferences(boolean orderUpdates, boolean promotions, boolean securityAlerts) {
    }
}
