package com.nexora.security;

import com.nexora.audit.AuditAction;
import com.nexora.audit.AuditOutcome;
import com.nexora.audit.AuditService;
import com.nexora.common.config.NexoraProperties;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.List;
import java.util.Set;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * CSRF protection for the only endpoints that authenticate with a cookie (refresh/logout).
 * Every other endpoint authenticates with an Authorization header, which browsers never attach
 * automatically, so those are not CSRF-exposed. Defences here, layered:
 * <ol>
 *   <li>The refresh cookie is {@code SameSite=Strict} and scoped to {@code /api/v1/auth}.</li>
 *   <li>A custom {@code X-Requested-With} header is required; cross-origin pages cannot send it
 *       without a CORS preflight, which only allow-listed origins pass.</li>
 *   <li>If an {@code Origin} header is present it must be an allow-listed origin.</li>
 * </ol>
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 20)
public class CookieCsrfGuardFilter extends OncePerRequestFilter {

    private static final Set<String> COOKIE_AUTH_PATHS = Set.of("/api/v1/auth/refresh", "/api/v1/auth/logout");

    private final List<String> allowedOrigins;
    private final AuditService auditService;

    public CookieCsrfGuardFilter(NexoraProperties properties, AuditService auditService) {
        this.allowedOrigins = properties.security().corsAllowedOrigins();
        this.auditService = auditService;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return !"POST".equals(request.getMethod()) || !COOKIE_AUTH_PATHS.contains(request.getRequestURI());
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String origin = request.getHeader("Origin");
        boolean headerPresent = "XMLHttpRequest".equals(request.getHeader("X-Requested-With"));
        boolean originAllowed = origin == null || allowedOrigins.contains(origin);
        if (headerPresent && originAllowed) {
            chain.doFilter(request, response);
            return;
        }
        String reason = (headerPresent ? "" : "missing X-Requested-With")
                + (headerPresent || originAllowed ? "" : "; ")
                + (originAllowed ? "" : "origin not allowed: " + origin);
        auditService.record(AuditAction.CSRF_REJECTED, AuditOutcome.BLOCKED, null, "endpoint",
                request.getRequestURI(), reason.length() > 300 ? reason.substring(0, 300) : reason);
        ProblemResponses.write(response, HttpServletResponse.SC_FORBIDDEN, "CSRF_REJECTED", "Forbidden",
                "Cross-site request rejected");
    }
}
