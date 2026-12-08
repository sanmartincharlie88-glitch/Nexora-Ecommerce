package com.nexora.audit;

import java.time.Instant;

public record AuditLogDto(
        Long id,
        AuditCategory category,
        AuditAction action,
        AuditOutcome outcome,
        Long actorUserId,
        String actorEmail,
        String targetType,
        String targetId,
        String ipAddress,
        String userAgent,
        String details,
        Instant createdAt) {

    public static AuditLogDto from(AuditLog log) {
        return new AuditLogDto(log.getId(), log.getCategory(), log.getAction(), log.getOutcome(),
                log.getActorUserId(), log.getActorEmail(), log.getTargetType(), log.getTargetId(),
                log.getIpAddress(), log.getUserAgent(), log.getDetails(), log.getCreatedAt());
    }
}
