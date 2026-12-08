package com.nexora.security;

import com.nexora.audit.AuditAction;
import com.nexora.audit.AuditOutcome;
import com.nexora.audit.AuditService;
import com.nexora.common.config.NexoraProperties;
import io.github.bucket4j.Bucket;
import io.github.bucket4j.ConsumptionProbe;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.Duration;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.TimeUnit;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Per-client-IP token-bucket rate limiting (Bucket4j), applied before authentication.
 * Credential endpoints get a strict budget to slow brute-force and credential-stuffing attacks.
 * Buckets are in-memory: in a multi-instance deployment use a distributed Bucket4j backend
 * (e.g. Redis) or rate-limit at the load balancer/WAF as well.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 10)
public class RateLimitFilter extends OncePerRequestFilter {

    private static final Set<String> CREDENTIAL_PATHS = Set.of(
            "/api/v1/auth/login", "/api/v1/auth/register", "/api/v1/auth/forgot-password",
            "/api/v1/auth/reset-password", "/api/v1/auth/verify-email", "/api/v1/auth/resend-verification");
    private static final String REFRESH_PATH = "/api/v1/auth/refresh";

    private final NexoraProperties.RateLimit limits;
    private final AuditService auditService;
    private final Map<String, Bucket> buckets = new ConcurrentHashMap<>();
    private final Map<String, Long> lastAudited = new ConcurrentHashMap<>();

    public RateLimitFilter(NexoraProperties properties, AuditService auditService) {
        this.limits = properties.security().rateLimit();
        this.auditService = auditService;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return !limits.enabled() || !request.getRequestURI().startsWith("/api/")
                || "/api/v1/payments/webhook".equals(request.getRequestURI());
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String path = request.getRequestURI();
        String tier;
        int perMinute;
        if (CREDENTIAL_PATHS.contains(path)) {
            tier = "auth";
            perMinute = limits.authPerMinute();
        } else if (REFRESH_PATH.equals(path)) {
            tier = "refresh";
            perMinute = limits.refreshPerMinute();
        } else {
            tier = "api";
            perMinute = limits.apiPerMinute();
        }
        String key = tier + ':' + request.getRemoteAddr();
        Bucket bucket = buckets.computeIfAbsent(key, k -> newBucket(perMinute));
        ConsumptionProbe probe = bucket.tryConsumeAndReturnRemaining(1);
        if (probe.isConsumed()) {
            response.setHeader("X-RateLimit-Remaining", String.valueOf(probe.getRemainingTokens()));
            chain.doFilter(request, response);
            return;
        }
        long retryAfter = Math.max(1, TimeUnit.NANOSECONDS.toSeconds(probe.getNanosToWaitForRefill()));
        auditOncePerMinute(key, path);
        response.setHeader("Retry-After", String.valueOf(retryAfter));
        ProblemResponses.write(response, 429, "RATE_LIMITED", "Too Many Requests",
                "Too many requests. Please wait " + retryAfter + " seconds and try again.");
    }

    private Bucket newBucket(int perMinute) {
        return Bucket.builder()
                .addLimit(limit -> limit.capacity(perMinute).refillGreedy(perMinute, Duration.ofMinutes(1)))
                .build();
    }

    private void auditOncePerMinute(String key, String path) {
        long now = System.currentTimeMillis();
        Long previous = lastAudited.put(key, now);
        if (previous == null || now - previous > 60_000) {
            auditService.record(AuditAction.RATE_LIMIT_EXCEEDED, AuditOutcome.BLOCKED, null, "endpoint", path, key);
        }
    }

    /** Drops idle buckets so memory stays bounded. A full bucket is indistinguishable from a new one. */
    @Scheduled(fixedDelay = 600_000)
    public void evictIdleBuckets() {
        buckets.entrySet().removeIf(e -> e.getValue().getAvailableTokens() >= capacityFor(e.getKey()));
        lastAudited.entrySet().removeIf(e -> System.currentTimeMillis() - e.getValue() > 600_000);
    }

    private long capacityFor(String key) {
        if (key.startsWith("auth:")) {
            return limits.authPerMinute();
        }
        return key.startsWith("refresh:") ? limits.refreshPerMinute() : limits.apiPerMinute();
    }
}
