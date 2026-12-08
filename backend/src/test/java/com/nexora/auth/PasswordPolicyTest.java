package com.nexora.auth;

import com.nexora.common.exception.ApiException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class PasswordPolicyTest {

    @ParameterizedTest
    @ValueSource(strings = {"short1", "onlyletterslong", "1234567890123", "password123"})
    void rejectsWeakPasswords(String password) {
        assertThatThrownBy(() -> PasswordPolicy.validate(password, "ava@example.com"))
                .isInstanceOf(ApiException.class);
    }

    @Test
    void rejectsPasswordContainingEmailName() {
        assertThatThrownBy(() -> PasswordPolicy.validate("thompson-2026x", "thompson@example.com"))
                .hasMessageContaining("too easy");
    }

    @Test
    void rejectsPasswordsBeyondBcryptLimit() {
        // 36 two-byte characters + digits: under 72 chars but over BCrypt's 72-byte input limit.
        assertThatThrownBy(() -> PasswordPolicy.validate("a" + "é".repeat(36) + "12", "x@example.com"))
                .hasMessageContaining("too long");
    }

    @Test
    void acceptsReasonablePassword() {
        assertThatCode(() -> PasswordPolicy.validate("Copper-Lantern-42", "ava@example.com"))
                .doesNotThrowAnyException();
    }
}
