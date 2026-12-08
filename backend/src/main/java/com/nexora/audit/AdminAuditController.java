package com.nexora.audit;

import com.nexora.common.web.PageResponse;
import com.nexora.common.web.Pagination;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "Admin · Security & audit")
@RestController
@RequestMapping("/api/v1/admin")
@PreAuthorize("hasRole('ADMIN')")
@RequiredArgsConstructor
public class AdminAuditController {

    private static final List<AuditAction> SUSPICIOUS = List.of(
            AuditAction.REFRESH_TOKEN_REUSE, AuditAction.RATE_LIMIT_EXCEEDED, AuditAction.ACCESS_DENIED,
            AuditAction.INVALID_WEBHOOK_SIGNATURE, AuditAction.PAYMENT_AMOUNT_MISMATCH, AuditAction.ACCOUNT_LOCKED,
            AuditAction.CSRF_REJECTED);

    private final AuditLogRepository repository;
    private final Clock clock;

    @Operation(summary = "Search the security audit log")
    @GetMapping("/audit-logs")
    @Transactional(readOnly = true)
    public PageResponse<AuditLogDto> search(
            @RequestParam(required = false) AuditCategory category,
            @RequestParam(required = false) AuditAction action,
            @RequestParam(required = false) AuditOutcome outcome,
            @RequestParam(required = false) String actor,
            @RequestParam(required = false) String ip,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size) {
        Instant start = from == null ? Instant.EPOCH : from.atStartOfDay().toInstant(ZoneOffset.UTC);
        Instant end = to == null ? Instant.now(clock).plusSeconds(60)
                : to.plusDays(1).atStartOfDay().toInstant(ZoneOffset.UTC);
        var pageable = Pagination.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt"));
        return PageResponse.from(repository.search(category, action, outcome, blankToNull(actor), blankToNull(ip),
                start, end, pageable), AuditLogDto::from);
    }

    @Operation(summary = "Security monitoring overview: authentication, admin activity and suspicious indicators")
    @GetMapping("/security/overview")
    @Transactional(readOnly = true)
    public SecurityOverview overview(@RequestParam(defaultValue = "7") int days) {
        int window = Math.max(1, Math.min(days, 90));
        Instant since = Instant.now(clock).minus(Duration.ofDays(window));
        long failed = repository.countByActionAndOutcomeAndCreatedAtAfter(AuditAction.LOGIN, AuditOutcome.FAILURE, since)
                + repository.countByActionAndOutcomeAndCreatedAtAfter(AuditAction.LOGIN, AuditOutcome.BLOCKED, since);
        long succeeded = repository.countByActionAndOutcomeAndCreatedAtAfter(AuditAction.LOGIN, AuditOutcome.SUCCESS,
                since);
        long adminActions = repository.countByCategoryAndCreatedAtAfter(AuditCategory.ADMIN, since);
        long accountChanges = repository.countByActionInAndCreatedAtAfter(
                List.of(AuditAction.ACCOUNT_STATUS_CHANGED, AuditAction.ROLES_CHANGED, AuditAction.ACCOUNT_LOCKED),
                since);
        long suspicious = repository.countByActionInAndCreatedAtAfter(SUSPICIOUS, since);
        var daily = repository.dailyLoginCounts(since).stream()
                .map(d -> Map.<String, Object>of("date", d.getDay(), "successes", d.getSuccesses(),
                        "failures", d.getFailures()))
                .toList();
        var topIps = repository.topFailedLoginIps(since, PageRequest.of(0, 5)).stream()
                .map(ipCount -> Map.<String, Object>of("ip", ipCount.getIp(), "attempts", ipCount.getAttempts()))
                .toList();
        var recent = repository.findTop20ByActionInAndCreatedAtAfterOrderByCreatedAtDesc(SUSPICIOUS, since).stream()
                .map(AuditLogDto::from).toList();
        return new SecurityOverview(window, failed, succeeded, adminActions, accountChanges, suspicious, daily, topIps,
                recent);
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    public record SecurityOverview(
            int windowDays,
            long failedLogins,
            long successfulLogins,
            long adminActions,
            long accountStatusChanges,
            long suspiciousEvents,
            List<Map<String, Object>> dailyLogins,
            List<Map<String, Object>> topFailedLoginIps,
            List<AuditLogDto> recentSuspiciousEvents) {
    }
}
