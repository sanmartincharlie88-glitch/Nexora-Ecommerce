package com.nexora.it;

import com.nexora.support.IntegrationTest;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;

import com.nexora.common.util.SecureTokens;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class AuthFlowIT extends IntegrationTest {

    @Autowired
    private JdbcTemplate jdbc;

    private ResultActions refresh(Cookie cookie) throws Exception {
        return mvc.perform(post("/api/v1/auth/refresh").cookie(cookie).header("X-Requested-With", "XMLHttpRequest"));
    }

    @Test
    void registrationIssuesAccessTokenAndHardenedRefreshCookie() throws Exception {
        String email = uniqueEmail("register");
        MvcResult result = mvc.perform(json(post("/api/v1/auth/register"), """
                {"email":"%s","password":"%s","firstName":"Ava","lastName":"<b>Thompson</b>"}"""
                .formatted(email.toUpperCase(), PASSWORD)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.accessToken").isNotEmpty())
                .andExpect(jsonPath("$.tokenType").value("Bearer"))
                .andExpect(jsonPath("$.user.email").value(email))
                .andExpect(jsonPath("$.user.lastName").value("Thompson"))
                .andExpect(jsonPath("$.user.roles[0]").value("CUSTOMER"))
                .andExpect(jsonPath("$.user.emailVerified").value(false))
                .andReturn();

        String setCookie = result.getResponse().getHeader("Set-Cookie");
        assertThat(setCookie).startsWith("nexora_rt=").contains("HttpOnly", "Secure", "SameSite=Strict",
                "Path=/api/v1/auth");
        String rawRefresh = result.getResponse().getCookie("nexora_rt").getValue();
        assertThat(result.getResponse().getContentAsString()).doesNotContain(rawRefresh).doesNotContain("password");

        String hash = users.findByEmailIgnoreCase(email).orElseThrow().getPasswordHash();
        assertThat(hash).startsWith("$2").doesNotContain(PASSWORD);
        Integer storedRaw = jdbc.queryForObject("select count(*) from refresh_tokens where token_hash = ?",
                Integer.class, rawRefresh);
        Integer storedHashed = jdbc.queryForObject("select count(*) from refresh_tokens where token_hash = ?",
                Integer.class, SecureTokens.sha256(rawRefresh));
        assertThat(storedRaw).isZero();
        assertThat(storedHashed).isOne();
    }

    @Test
    void rejectsDuplicateEmailsAndWeakPasswords() throws Exception {
        String email = uniqueEmail("dup");
        register(email);
        mvc.perform(json(post("/api/v1/auth/register"), """
                {"email":"%s","password":"%s","firstName":"A","lastName":"B"}""".formatted(email, PASSWORD)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("EMAIL_IN_USE"));
        mvc.perform(json(post("/api/v1/auth/register"), """
                {"email":"%s","password":"short","firstName":"A","lastName":"B"}""".formatted(uniqueEmail("weak"))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.errors[?(@.field == 'password')]").exists());
    }

    @Test
    void unknownEmailAndWrongPasswordAreIndistinguishable() throws Exception {
        String email = uniqueEmail("enum");
        register(email);
        String wrongPassword = mvc.perform(json(post("/api/v1/auth/login"),
                        "{\"email\":\"%s\",\"password\":\"Wrong-Password-1\"}".formatted(email)))
                .andExpect(status().isUnauthorized()).andReturn().getResponse().getContentAsString();
        String unknown = mvc.perform(json(post("/api/v1/auth/login"),
                        "{\"email\":\"%s\",\"password\":\"Wrong-Password-1\"}".formatted(uniqueEmail("nobody"))))
                .andExpect(status().isUnauthorized()).andReturn().getResponse().getContentAsString();
        assertThat(wrongPassword).contains("\"code\":\"INVALID_CREDENTIALS\"");
        assertThat(unknown).contains("\"code\":\"INVALID_CREDENTIALS\"");
    }

    @Test
    void locksAccountAfterRepeatedFailures() throws Exception {
        String email = uniqueEmail("lockout");
        register(email);
        for (int i = 0; i < 5; i++) {
            mvc.perform(json(post("/api/v1/auth/login"),
                    "{\"email\":\"%s\",\"password\":\"Wrong-Password-%d\"}".formatted(email, i)));
        }
        mvc.perform(json(post("/api/v1/auth/login"), "{\"email\":\"%s\",\"password\":\"%s\"}".formatted(email, PASSWORD)))
                .andExpect(status().isLocked())
                .andExpect(jsonPath("$.code").value("ACCOUNT_LOCKED"));
        Integer lockEvents = jdbc.queryForObject(
                "select count(*) from audit_logs where action = 'ACCOUNT_LOCKED' and actor_email = ?", Integer.class,
                email);
        assertThat(lockEvents).isOne();
    }

    @Test
    void refreshRotatesTheCookieAndReuseRevokesTheWholeFamily() throws Exception {
        Session session = register(uniqueEmail("rotate"));
        Cookie first = session.refreshCookie();

        MvcResult rotated = refresh(first).andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").isNotEmpty()).andReturn();
        Cookie second = rotated.getResponse().getCookie("nexora_rt");
        assertThat(second.getValue()).isNotEqualTo(first.getValue());

        // Replaying the rotated token later than the concurrent-tab grace window is treated as theft.
        jdbc.update("update refresh_tokens set revoked_at = revoked_at - interval 1 minute where token_hash = ?",
                SecureTokens.sha256(first.getValue()));
        refresh(first).andExpect(status().isUnauthorized());
        refresh(second).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("INVALID_REFRESH_TOKEN"));
        Integer reuseEvents = jdbc.queryForObject(
                "select count(*) from audit_logs where action = 'REFRESH_TOKEN_REUSE' and actor_user_id = ?",
                Integer.class, session.userId());
        assertThat(reuseEvents).isOne();
    }

    @Test
    void immediateReplayFromAnotherTabDoesNotLogTheUserOut() throws Exception {
        Session session = register(uniqueEmail("tabs"));
        Cookie second = refresh(session.refreshCookie()).andExpect(status().isOk()).andReturn()
                .getResponse().getCookie("nexora_rt");
        refresh(session.refreshCookie()).andExpect(status().isUnauthorized());
        refresh(second).andExpect(status().isOk());
    }

    @Test
    void refreshRequiresTheAntiCsrfHeader() throws Exception {
        Session session = register(uniqueEmail("csrf"));
        mvc.perform(post("/api/v1/auth/refresh").cookie(session.refreshCookie()))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("CSRF_REJECTED"));
        mvc.perform(post("/api/v1/auth/refresh").cookie(session.refreshCookie())
                        .header("X-Requested-With", "XMLHttpRequest").header("Origin", "https://evil.example"))
                .andExpect(status().isForbidden());
    }

    @Test
    void logoutRevokesTheRefreshTokenAndClearsTheCookie() throws Exception {
        Session session = register(uniqueEmail("logout"));
        MvcResult result = mvc.perform(as(session, post("/api/v1/auth/logout")).cookie(session.refreshCookie())
                        .header("X-Requested-With", "XMLHttpRequest"))
                .andExpect(status().isNoContent()).andReturn();
        assertThat(result.getResponse().getHeader("Set-Cookie")).contains("nexora_rt=", "Max-Age=0");
        refresh(session.refreshCookie()).andExpect(status().isUnauthorized());
    }

    @Test
    void rejectsMissingOrTamperedAccessTokens() throws Exception {
        Session session = register(uniqueEmail("jwt"));
        mvc.perform(get("/api/v1/users/me")).andExpect(status().isUnauthorized());
        String token = session.accessToken();
        String tampered = token.substring(0, token.length() - 4) + (token.endsWith("AAAA") ? "BBBB" : "AAAA");
        mvc.perform(get("/api/v1/users/me").header("Authorization", "Bearer " + tampered))
                .andExpect(status().isUnauthorized());
        mvc.perform(as(session, get("/api/v1/users/me"))).andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value(session.email()));
    }
}
