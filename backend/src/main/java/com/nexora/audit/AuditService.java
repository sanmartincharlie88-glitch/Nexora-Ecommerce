package com.nexora.audit;

import com.nexora.common.web.ClientInfo;
import io.micrometer.core.instrument.MeterRegistry;
import java.time.Clock;
import java.time.Instant;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Writes the security audit trail. Each record is committed in its own transaction
 * ({@code REQUIRES_NEW}) so failed business operations — e.g. a rejected login — are still recorded.
 * Callers must never pass passwords, tokens or payment secrets in {@code details}.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class AuditService {

    private final AuditLogRepository repository;
    private final MeterRegistry meterRegistry;
    private final Clock clock;

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void record(AuditAction action, AuditOutcome outcome, Actor actor, String targetType, Object targetId,
            String details) {
        try {
            ClientInfo client = ClientInfo.current();
            Actor resolved = actor != null ? actor : currentActor();
            AuditLog entry = new AuditLog();
            entry.setCategory(action.category());
            entry.setAction(action);
            entry.setOutcome(outcome);
            entry.setActorUserId(resolved.userId());
            entry.setActorEmail(truncate(resolved.email(), 254));
            entry.setTargetType(targetType);
            entry.setTargetId(targetId == null ? null : truncate(String.valueOf(targetId), 64));
            entry.setIpAddress(client.ipAddress());
            entry.setUserAgent(client.userAgent());
            entry.setDetails(truncate(details, 1000));
            entry.setCreatedAt(Instant.now(clock));
            repository.save(entry);
            meterRegistry.counter("nexora.audit.events", "action", action.name(), "outcome", outcome.name())
                    .increment();
        } catch (RuntimeException ex) {
            // Auditing must never break the primary operation; surface the failure in logs instead.
            log.error("Failed to write audit record for action {}", action, ex);
        }
    }

    public void success(AuditAction action, String targetType, Object targetId, String details) {
        record(action, AuditOutcome.SUCCESS, null, targetType, targetId, details);
    }

    public static Actor currentActor() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof Jwt jwt) {
            return new Actor(Long.valueOf(jwt.getSubject()), jwt.getClaimAsString("email"));
        }
        return Actor.ANONYMOUS;
    }

    private static String truncate(String value, int max) {
        if (value == null) {
            return null;
        }
        return value.length() <= max ? value : value.substring(0, max);
    }

    public record Actor(Long userId, String email) {
        public static final Actor ANONYMOUS = new Actor(null, null);
    }
}
