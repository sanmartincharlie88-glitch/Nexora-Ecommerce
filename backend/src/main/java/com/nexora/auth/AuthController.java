package com.nexora.auth;

import com.nexora.auth.AuthDtos.AuthResponse;
import com.nexora.auth.AuthDtos.ForgotPasswordRequest;
import com.nexora.auth.AuthDtos.LoginRequest;
import com.nexora.auth.AuthDtos.MessageResponse;
import com.nexora.auth.AuthDtos.RegisterRequest;
import com.nexora.auth.AuthDtos.ResetPasswordRequest;
import com.nexora.auth.AuthDtos.VerifyEmailRequest;
import com.nexora.common.exception.ApiException;
import com.nexora.common.web.ClientInfo;
import com.nexora.security.CurrentUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "Authentication")
@RestController
@RequestMapping("/api/v1/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthService authService;
    private final RefreshCookies cookies;

    @Operation(summary = "Create a customer account and start a session")
    @PostMapping("/register")
    public ResponseEntity<AuthResponse> register(@Valid @RequestBody RegisterRequest request,
            HttpServletRequest http) {
        return withSession(HttpStatus.CREATED, authService.register(request, ClientInfo.from(http)));
    }

    @Operation(summary = "Sign in with e-mail and password")
    @PostMapping("/login")
    public ResponseEntity<AuthResponse> login(@Valid @RequestBody LoginRequest request, HttpServletRequest http) {
        return withSession(HttpStatus.OK, authService.login(request, ClientInfo.from(http)));
    }

    @Operation(summary = "Rotate the refresh-token cookie and obtain a new access token",
            description = "Requires the HttpOnly refresh cookie and the X-Requested-With: XMLHttpRequest header.")
    @PostMapping("/refresh")
    public ResponseEntity<AuthResponse> refresh(
            @CookieValue(name = RefreshCookies.NAME, required = false) String refreshToken,
            HttpServletRequest http, HttpServletResponse response) {
        try {
            return withSession(HttpStatus.OK, authService.refresh(refreshToken, ClientInfo.from(http)));
        } catch (ApiException ex) {
            response.addHeader(HttpHeaders.SET_COOKIE, cookies.clear().toString());
            throw ex;
        }
    }

    @Operation(summary = "Revoke the current refresh-token family and clear the cookie")
    @PostMapping("/logout")
    public ResponseEntity<Void> logout(
            @CookieValue(name = RefreshCookies.NAME, required = false) String refreshToken) {
        authService.logout(refreshToken);
        return ResponseEntity.noContent().header(HttpHeaders.SET_COOKIE, cookies.clear().toString()).build();
    }

    @Operation(summary = "Request a password-reset e-mail (always returns 202)")
    @PostMapping("/forgot-password")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public MessageResponse forgotPassword(@Valid @RequestBody ForgotPasswordRequest request) {
        authService.requestPasswordReset(request.email());
        return new MessageResponse("If an account exists for that e-mail, a reset link is on its way.");
    }

    @Operation(summary = "Set a new password using a reset token")
    @PostMapping("/reset-password")
    public MessageResponse resetPassword(@Valid @RequestBody ResetPasswordRequest request) {
        authService.resetPassword(request.token(), request.newPassword());
        return new MessageResponse("Your password has been reset. You can now sign in.");
    }

    @Operation(summary = "Confirm an e-mail address using a verification token")
    @PostMapping("/verify-email")
    public MessageResponse verifyEmail(@Valid @RequestBody VerifyEmailRequest request) {
        authService.verifyEmail(request.token());
        return new MessageResponse("Thanks! Your e-mail address is verified.");
    }

    @Operation(summary = "Send a fresh verification e-mail to the signed-in user")
    @PostMapping("/resend-verification")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public MessageResponse resendVerification() {
        authService.resendVerification(CurrentUser.id());
        return new MessageResponse("A new verification e-mail is on its way.");
    }

    private ResponseEntity<AuthResponse> withSession(HttpStatus status, AuthService.Session session) {
        return ResponseEntity.status(status)
                .header(HttpHeaders.SET_COOKIE, cookies.issue(session.refreshToken()).toString())
                .header(HttpHeaders.CACHE_CONTROL, "no-store")
                .body(session.response());
    }
}
