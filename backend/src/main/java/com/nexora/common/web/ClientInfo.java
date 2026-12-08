package com.nexora.common.web;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

/**
 * Caller network metadata for audit logs. The IP comes from {@link HttpServletRequest#getRemoteAddr()},
 * which Tomcat's RemoteIpValve ({@code server.forward-headers-strategy=native}) resolves from
 * X-Forwarded-For only when the immediate peer is a trusted internal proxy (our Nginx).
 */
public record ClientInfo(String ipAddress, String userAgent) {

    private static final ClientInfo UNKNOWN = new ClientInfo(null, null);

    public static ClientInfo from(HttpServletRequest request) {
        if (request == null) {
            return UNKNOWN;
        }
        return new ClientInfo(truncate(request.getRemoteAddr(), 45), truncate(request.getHeader("User-Agent"), 255));
    }

    public static ClientInfo current() {
        if (RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attributes) {
            return from(attributes.getRequest());
        }
        return UNKNOWN;
    }

    private static String truncate(String value, int max) {
        if (value == null) {
            return null;
        }
        return value.length() <= max ? value : value.substring(0, max);
    }
}
