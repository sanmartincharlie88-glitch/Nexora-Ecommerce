package com.nexora.security;

import com.nexora.audit.AuditAction;
import com.nexora.audit.AuditOutcome;
import com.nexora.audit.AuditService;
import com.nexora.common.config.NexoraProperties;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.RETURNS_DEEP_STUBS;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class RateLimitFilterTest {

    private final AuditService audit = mock(AuditService.class);
    private RateLimitFilter filter;

    @BeforeEach
    void setUp() {
        NexoraProperties properties = mock(NexoraProperties.class, RETURNS_DEEP_STUBS);
        when(properties.security().rateLimit()).thenReturn(new NexoraProperties.RateLimit(true, 2, 2, 3));
        filter = new RateLimitFilter(properties, audit);
    }

    private MockHttpServletResponse call(String method, String path, String ip) throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest(method, path);
        request.setRemoteAddr(ip);
        MockHttpServletResponse response = new MockHttpServletResponse();
        filter.doFilter(request, response, new MockFilterChain());
        return response;
    }

    @Test
    void blocksCredentialEndpointsAfterLimitAndAuditsOnce() throws Exception {
        assertThat(call("POST", "/api/v1/auth/login", "10.0.0.1").getStatus()).isEqualTo(200);
        assertThat(call("POST", "/api/v1/auth/login", "10.0.0.1").getStatus()).isEqualTo(200);
        MockHttpServletResponse blocked = call("POST", "/api/v1/auth/login", "10.0.0.1");
        call("POST", "/api/v1/auth/register", "10.0.0.1");

        assertThat(blocked.getStatus()).isEqualTo(429);
        assertThat(blocked.getHeader("Retry-After")).isNotBlank();
        assertThat(blocked.getContentAsString()).contains("\"code\":\"RATE_LIMITED\"");
        verify(audit, times(1)).record(eq(AuditAction.RATE_LIMIT_EXCEEDED), eq(AuditOutcome.BLOCKED), any(),
                eq("endpoint"), any(), any());
    }

    @Test
    void limitsArePerClientAndPerTier() throws Exception {
        call("POST", "/api/v1/auth/login", "10.0.0.1");
        call("POST", "/api/v1/auth/login", "10.0.0.1");
        assertThat(call("POST", "/api/v1/auth/login", "10.0.0.2").getStatus()).isEqualTo(200);
        assertThat(call("GET", "/api/v1/products", "10.0.0.1").getStatus()).isEqualTo(200);
    }

    @Test
    void stripeWebhooksAndNonApiPathsAreNotLimited() throws Exception {
        for (int i = 0; i < 10; i++) {
            assertThat(call("POST", "/api/v1/payments/webhook", "10.0.0.9").getStatus()).isEqualTo(200);
            assertThat(call("GET", "/actuator/health", "10.0.0.9").getStatus()).isEqualTo(200);
        }
    }

    @Test
    void exposesRemainingBudget() throws Exception {
        assertThat(call("GET", "/api/v1/products", "10.0.0.3").getHeader("X-RateLimit-Remaining")).isEqualTo("2");
    }
}
