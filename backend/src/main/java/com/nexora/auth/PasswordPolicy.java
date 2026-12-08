package com.nexora.auth;

import com.nexora.common.exception.ApiException;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.Set;

/**
 * Password rules: 10+ characters, at least one letter and one digit, at most 72 UTF-8 bytes (the BCrypt
 * input limit), and not one of a small set of notoriously common passwords or the user's e-mail.
 */
public final class PasswordPolicy {

    public static final String PATTERN = "^(?=.*[A-Za-z])(?=.*\\d).{10,72}$";
    public static final String MESSAGE = "Password must be 10-72 characters and include a letter and a number";

    private static final Set<String> COMMON = Set.of("password123", "password1234", "qwerty12345", "1234567890a",
            "letmein12345", "welcome12345", "iloveyou123", "admin123456", "abc123456789", "passw0rd123");

    private PasswordPolicy() {
    }

    public static void validate(String password, String email) {
        if (password == null || !password.matches(PATTERN)) {
            throw ApiException.badRequest("WEAK_PASSWORD", MESSAGE);
        }
        if (password.getBytes(StandardCharsets.UTF_8).length > 72) {
            throw ApiException.badRequest("WEAK_PASSWORD", "Password is too long");
        }
        String lower = password.toLowerCase(Locale.ROOT);
        if (COMMON.contains(lower) || (email != null && lower.contains(email.toLowerCase(Locale.ROOT).split("@")[0]))) {
            throw ApiException.badRequest("WEAK_PASSWORD", "Password is too easy to guess");
        }
    }
}
