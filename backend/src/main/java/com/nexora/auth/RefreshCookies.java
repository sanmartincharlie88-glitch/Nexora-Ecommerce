package com.nexora.auth;

import com.nexora.common.config.NexoraProperties;
import java.time.Duration;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;

/** Builds the refresh-token cookie: HttpOnly, Secure, SameSite=Strict and path-scoped to the auth API. */
@Component
public class RefreshCookies {

    public static final String NAME = "nexora_rt";
    public static final String PATH = "/api/v1/auth";

    private final NexoraProperties.Security properties;

    public RefreshCookies(NexoraProperties properties) {
        this.properties = properties.security();
    }

    public ResponseCookie issue(String token) {
        return base(token, properties.refreshTokenTtl());
    }

    public ResponseCookie clear() {
        return base("", Duration.ZERO);
    }

    private ResponseCookie base(String value, Duration maxAge) {
        return ResponseCookie.from(NAME, value)
                .httpOnly(true)
                .secure(properties.refreshCookieSecure())
                .sameSite(properties.refreshCookieSameSite())
                .path(PATH)
                .maxAge(maxAge)
                .build();
    }
}
