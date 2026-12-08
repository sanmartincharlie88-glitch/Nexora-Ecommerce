package com.nexora.auth;

import com.nexora.audit.AuditAction;
import com.nexora.audit.AuditOutcome;
import com.nexora.audit.AuditService;
import com.nexora.common.config.NexoraProperties;
import com.nexora.common.exception.ApiException;
import com.nexora.common.util.SecureTokens;
import com.nexora.common.web.ClientInfo;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Rotating refresh tokens with reuse detection. Each successful refresh revokes the presented token
 * and issues a new one in the same family. Presenting an already-rotated token outside a short grace
 * window is treated as theft: the entire family is revoked and the event is audited.
 */
@Slf4j
@Service
public class RefreshTokenService {

    /** Tolerates two browser tabs refreshing at the same instant without logging the user out. */
    private static final Duration REUSE_GRACE = Duration.ofSeconds(10);

    private final RefreshTokenRepository repository;
    private final AuditService auditService;
    private final NexoraProperties.Security properties;
    private final Clock clock;

    public RefreshTokenService(RefreshTokenRepository repository, AuditService auditService,
            NexoraProperties properties, Clock clock) {
        this.repository = repository;
        this.auditService = auditService;
        this.properties = properties.security();
        this.clock = clock;
    }

    @Transactional
    public String create(Long userId, String familyId, ClientInfo client) {
        String raw = SecureTokens.generate();
        RefreshToken token = new RefreshToken();
        token.setUserId(userId);
        token.setTokenHash(SecureTokens.sha256(raw));
        token.setFamilyId(familyId != null ? familyId : UUID.randomUUID().toString());
        Instant now = Instant.now(clock);
        token.setCreatedAt(now);
        token.setExpiresAt(now.plus(properties.refreshTokenTtl()));
        token.setCreatedIp(client.ipAddress());
        token.setUserAgent(client.userAgent());
        repository.save(token);
        return raw;
    }

    /** Validates and rotates a token, returning the owning user id and the replacement raw token. */
    @Transactional(noRollbackFor = ApiException.class)
    public Rotation rotate(String rawToken, ClientInfo client) {
        if (rawToken == null || rawToken.isBlank() || rawToken.length() > 128) {
            throw invalid();
        }
        Instant now = Instant.now(clock);
        RefreshToken token = repository.findByHashForUpdate(SecureTokens.sha256(rawToken)).orElseThrow(this::invalid);
        if (token.getRevokedAt() != null) {
            // Only replaying a *rotated* token signals theft. Tokens revoked by logout, deactivation or an earlier
            // family revocation are simply rejected. A rotated token replayed within the grace window is a
            // benign race between browser tabs.
            boolean rotated = token.getReplacedByHash() != null;
            boolean benignRace = rotated && token.getRevokedAt().plus(REUSE_GRACE).isAfter(now);
            if (rotated && !benignRace) {
                repository.revokeFamily(token.getFamilyId(), now);
                auditService.record(AuditAction.REFRESH_TOKEN_REUSE, AuditOutcome.BLOCKED,
                        new AuditService.Actor(token.getUserId(), null), "user", token.getUserId(),
                        "Revoked refresh-token family after reuse of a rotated token");
            }
            throw invalid();
        }
        if (token.getExpiresAt().isBefore(now)) {
            throw invalid();
        }
        String replacement = create(token.getUserId(), token.getFamilyId(), client);
        token.setRevokedAt(now);
        token.setReplacedByHash(SecureTokens.sha256(replacement));
        return new Rotation(token.getUserId(), replacement);
    }

    @Transactional
    public void revoke(String rawToken) {
        if (rawToken == null || rawToken.isBlank() || rawToken.length() > 128) {
            return;
        }
        repository.findByHashForUpdate(SecureTokens.sha256(rawToken))
                .ifPresent(t -> repository.revokeFamily(t.getFamilyId(), Instant.now(clock)));
    }

    @Transactional
    public void revokeAll(Long userId) {
        repository.revokeAllForUser(userId, Instant.now(clock));
    }

    @Scheduled(cron = "0 15 3 * * *")
    @Transactional
    public void purgeExpired() {
        int removed = repository.deleteExpiredBefore(Instant.now(clock).minus(Duration.ofDays(1)));
        log.info("Purged {} expired refresh tokens", removed);
    }

    private ApiException invalid() {
        return ApiException.unauthorized("INVALID_REFRESH_TOKEN", "Your session has expired. Please sign in again.");
    }

    public record Rotation(Long userId, String newRawToken) {
    }
}
