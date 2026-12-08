package com.nexora.security;

import com.nexora.user.UserRepository;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Short-lived cache of each user's enabled flag and roles, consulted on every authenticated request.
 * It lets deactivation and role removal take effect immediately instead of waiting for the access
 * token to expire. Admin changes call {@link #evict(Long)} so the next request sees the new state.
 */
@Component
public class UserStatusCache {

    private static final Duration TTL = Duration.ofSeconds(30);

    private final UserRepository users;
    private final Clock clock;
    private final Map<Long, Entry> cache = new ConcurrentHashMap<>();

    public UserStatusCache(UserRepository users, Clock clock) {
        this.users = users;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public Status get(Long userId) {
        Instant now = Instant.now(clock);
        Entry entry = cache.get(userId);
        if (entry != null && entry.loadedAt().plus(TTL).isAfter(now)) {
            return entry.status();
        }
        Status status = users.findById(userId)
                .map(u -> new Status(true, u.isEnabled(), u.roleNames()))
                .orElse(new Status(false, false, Set.of()));
        if (cache.size() > 50_000) {
            cache.clear();
        }
        cache.put(userId, new Entry(status, now));
        return status;
    }

    public void evict(Long userId) {
        cache.remove(userId);
    }

    public record Status(boolean exists, boolean enabled, Set<String> roles) {
    }

    private record Entry(Status status, Instant loadedAt) {
    }
}
