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

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.RETURNS_DEEP_STUBS;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/** The refresh cookie is only honoured for same-site XHR requests from an allowed origin. */
class CookieCsrfGuardFilterTest {

    private final AuditService audit = mock(AuditService.class);
    private CookieCsrfGuardFilter filter;

    @BeforeEach
    void setUp() {
        NexoraProperties properties = mock(NexoraProperties.class, RETURNS_DEEP_STUBS);
        when(properties.security().corsAllowedOrigins()).thenReturn(List.of("http://localhost:5173"));
        filter = new CookieCsrfGuardFilter(properties, audit);
    }

    private MockHttpServletResponse call(String method, String path, String xRequestedWith, String origin)
            throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest(method, path);
        if (xRequestedWith != null) {
            request.addHeader("X-Requested-With", xRequestedWith);
        }
        if (origin != null) {
            request.addHeader("Origin", origin);
        }
        MockHttpServletResponse response = new MockHttpServletResponse();
        filter.doFilter(request, response, new MockFilterChain());
        return response;
    }

    @Test
    void allowsXhrFromAllowedOriginOrWithoutOrigin() throws Exception {
        assertThat(call("POST", "/api/v1/auth/refresh", "XMLHttpRequest", "http://localhost:5173").getStatus())
                .isEqualTo(200);
        assertThat(call("POST", "/api/v1/auth/logout", "XMLHttpRequest", null).getStatus()).isEqualTo(200);
        verifyNoInteractions(audit);
    }

    @Test
    void rejectsPlainFormPostsThatCannotSetCustomHeaders() throws Exception {
        MockHttpServletResponse response = call("POST", "/api/v1/auth/refresh", null, null);
        assertThat(response.getStatus()).isEqualTo(403);
        assertThat(response.getContentAsString()).contains("CSRF_REJECTED");
        verify(audit).record(eq(AuditAction.CSRF_REJECTED), eq(AuditOutcome.BLOCKED), any(), eq("endpoint"),
                eq("/api/v1/auth/refresh"), eq("missing X-Requested-With"));
    }

    @Test
    void rejectsForeignOriginsEvenWithTheHeader() throws Exception {
        assertThat(call("POST", "/api/v1/auth/refresh", "XMLHttpRequest", "https://evil.example").getStatus())
                .isEqualTo(403);
        verify(audit).record(eq(AuditAction.CSRF_REJECTED), eq(AuditOutcome.BLOCKED), any(), eq("endpoint"),
                eq("/api/v1/auth/refresh"), eq("origin not allowed: https://evil.example"));
    }

    @Test
    void ignoresBearerAuthenticatedEndpoints() throws Exception {
        assertThat(call("POST", "/api/v1/orders", null, "https://evil.example").getStatus()).isEqualTo(200);
        assertThat(call("GET", "/api/v1/auth/refresh", null, null).getStatus()).isEqualTo(200);
    }
}
