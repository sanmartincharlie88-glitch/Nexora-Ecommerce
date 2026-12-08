package com.nexora.security;

import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.Instant;
import org.slf4j.MDC;

/** Writes RFC 9457 problem bodies from servlet filters, where the MVC exception handler is not active. */
public final class ProblemResponses {

    private ProblemResponses() {
    }

    public static void write(HttpServletResponse response, int status, String code, String title, String detail)
            throws IOException {
        response.setStatus(status);
        response.setContentType("application/problem+json");
        response.setCharacterEncoding("UTF-8");
        String requestId = MDC.get("requestId");
        String body = "{\"type\":\"https://nexora.dev/problems/" + code.toLowerCase(java.util.Locale.ROOT).replace('_', '-') + "\","
                + "\"title\":\"" + title + "\",\"status\":" + status + ",\"detail\":\"" + detail + "\","
                + "\"code\":\"" + code + "\",\"timestamp\":\"" + Instant.now() + "\""
                + (requestId != null ? ",\"requestId\":\"" + requestId + "\"" : "") + "}";
        response.getWriter().write(body);
    }
}
