package com.nexora.security;

import com.nexora.audit.AuditAction;
import com.nexora.audit.AuditOutcome;
import com.nexora.audit.AuditService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class RestAccessDeniedHandler implements AccessDeniedHandler {

    private final AuditService auditService;

    @Override
    public void handle(HttpServletRequest request, HttpServletResponse response,
            AccessDeniedException accessDeniedException) throws IOException {
        auditService.record(AuditAction.ACCESS_DENIED, AuditOutcome.BLOCKED, null, "endpoint",
                request.getMethod() + " " + request.getRequestURI(), null);
        ProblemResponses.write(response, HttpServletResponse.SC_FORBIDDEN, "FORBIDDEN", "Forbidden",
                "You do not have permission to access this resource");
    }
}
