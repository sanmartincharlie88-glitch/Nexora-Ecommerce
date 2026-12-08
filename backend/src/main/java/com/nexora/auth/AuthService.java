package com.nexora.auth;

import com.nexora.audit.AuditAction;
import com.nexora.audit.AuditOutcome;
import com.nexora.audit.AuditService;
import com.nexora.audit.AuditService.Actor;
import com.nexora.auth.AuthDtos.AuthResponse;
import com.nexora.auth.AuthDtos.LoginRequest;
import com.nexora.auth.AuthDtos.RegisterRequest;
import com.nexora.common.config.NexoraProperties;
import com.nexora.common.exception.ApiException;
import com.nexora.common.util.SecureTokens;
import com.nexora.common.util.TextSanitizer;
import com.nexora.common.web.ClientInfo;
import com.nexora.notification.EmailService;
import com.nexora.notification.NotificationService;
import com.nexora.security.JwtService;
import com.nexora.security.UserStatusCache;
import com.nexora.user.RoleName;
import com.nexora.user.RoleRepository;
import com.nexora.user.User;
import com.nexora.user.UserDto;
import com.nexora.user.UserRepository;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;
import java.util.Optional;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Registration, login (with lockout and timing-safe failures), token refresh, logout, e-mail
 * verification and password reset/change. Failed-attempt bookkeeping uses {@code noRollbackFor}
 * so counters persist even though the request fails.
 */
@Service
public class AuthService {

    private final UserRepository users;
    private final RoleRepository roles;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final RefreshTokenService refreshTokens;
    private final UserTokenRepository userTokens;
    private final AuditService audit;
    private final EmailService emailService;
    private final NotificationService notifications;
    private final UserStatusCache statusCache;
    private final NexoraProperties properties;
    private final Clock clock;
    private final String dummyHash;

    public AuthService(UserRepository users, RoleRepository roles, PasswordEncoder passwordEncoder,
            JwtService jwtService, RefreshTokenService refreshTokens, UserTokenRepository userTokens,
            AuditService audit, EmailService emailService, NotificationService notifications,
            UserStatusCache statusCache, NexoraProperties properties, Clock clock) {
        this.users = users;
        this.roles = roles;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.refreshTokens = refreshTokens;
        this.userTokens = userTokens;
        this.audit = audit;
        this.emailService = emailService;
        this.notifications = notifications;
        this.statusCache = statusCache;
        this.properties = properties;
        this.clock = clock;
        // Used to spend the same BCrypt time on unknown e-mails, preventing account enumeration by timing.
        this.dummyHash = passwordEncoder.encode("nexora-timing-equaliser-" + SecureTokens.generate());
    }

    @Transactional
    public Session register(RegisterRequest request, ClientInfo client) {
        String email = normalizeEmail(request.email());
        PasswordPolicy.validate(request.password(), email);
        if (users.existsByEmailIgnoreCase(email)) {
            throw ApiException.conflict("EMAIL_IN_USE", "An account with this e-mail already exists");
        }
        User user = new User();
        user.setEmail(email);
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setFirstName(TextSanitizer.plainText(request.firstName()));
        user.setLastName(TextSanitizer.plainText(request.lastName()));
        user.getRoles().add(roles.findByName(RoleName.CUSTOMER).orElseThrow());
        users.save(user);
        sendVerificationEmail(user);
        audit.record(AuditAction.REGISTER, AuditOutcome.SUCCESS, new Actor(user.getId(), email), "user",
                user.getId(), null);
        return issueSession(user, client, null);
    }

    @Transactional(noRollbackFor = ApiException.class)
    public Session login(LoginRequest request, ClientInfo client) {
        String email = normalizeEmail(request.email());
        Instant now = Instant.now(clock);
        Optional<User> found = users.findByEmailIgnoreCase(email);
        if (found.isEmpty()) {
            passwordEncoder.matches(request.password(), dummyHash);
            audit.record(AuditAction.LOGIN, AuditOutcome.FAILURE, new Actor(null, email), "user", null,
                    "unknown account");
            throw invalidCredentials();
        }
        User user = found.get();
        Actor actor = new Actor(user.getId(), email);
        if (user.isLocked(now)) {
            audit.record(AuditAction.LOGIN, AuditOutcome.BLOCKED, actor, "user", user.getId(), "account locked");
            throw ApiException.locked("ACCOUNT_LOCKED",
                    "Too many failed sign-in attempts. Please try again in a few minutes or reset your password.");
        }
        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            registerFailedAttempt(user, actor, now);
            throw invalidCredentials();
        }
        if (!user.isEnabled()) {
            audit.record(AuditAction.LOGIN, AuditOutcome.BLOCKED, actor, "user", user.getId(), "account disabled");
            throw ApiException.forbidden("ACCOUNT_DISABLED", "This account has been deactivated. Contact support.");
        }
        user.setFailedLoginAttempts(0);
        user.setLockedUntil(null);
        user.setLastLoginAt(now);
        audit.record(AuditAction.LOGIN, AuditOutcome.SUCCESS, actor, "user", user.getId(), null);
        return issueSession(user, client, null);
    }

    @Transactional(noRollbackFor = ApiException.class)
    public Session refresh(String rawRefreshToken, ClientInfo client) {
        RefreshTokenService.Rotation rotation = refreshTokens.rotate(rawRefreshToken, client);
        User user = users.findById(rotation.userId()).orElseThrow(
                () -> ApiException.unauthorized("INVALID_REFRESH_TOKEN", "Your session has expired."));
        if (!user.isEnabled()) {
            refreshTokens.revokeAll(user.getId());
            throw ApiException.unauthorized("ACCOUNT_DISABLED", "This account has been deactivated.");
        }
        JwtService.IssuedToken access = jwtService.issueAccessToken(user);
        return new Session(new AuthResponse(access.value(), "Bearer", access.expiresInSeconds(), UserDto.from(user)),
                rotation.newRawToken());
    }

    @Transactional
    public void logout(String rawRefreshToken) {
        refreshTokens.revoke(rawRefreshToken);
        audit.record(AuditAction.LOGOUT, AuditOutcome.SUCCESS, null, null, null, null);
    }

    @Transactional
    public void requestPasswordReset(String rawEmail) {
        String email = normalizeEmail(rawEmail);
        users.findByEmailIgnoreCase(email).filter(User::isEnabled).ifPresent(user -> {
            String token = createUserToken(user, UserTokenType.PASSWORD_RESET,
                    properties.security().passwordResetTtl());
            emailService.send(user.getEmail(), "Reset your Nexora password", "Reset your password",
                    "Hi " + user.getFirstName() + ",\n\nWe received a request to reset your password. "
                            + "This link expires in " + properties.security().passwordResetTtl().toMinutes()
                            + " minutes. If you didn't ask for this, you can safely ignore this e-mail.",
                    "Choose a new password", properties.frontendUrl() + "/reset-password?token=" + token);
            audit.record(AuditAction.PASSWORD_RESET_REQUESTED, AuditOutcome.SUCCESS,
                    new Actor(user.getId(), email), "user", user.getId(), null);
        });
    }

    @Transactional
    public void resetPassword(String rawToken, String newPassword) {
        UserToken token = consumeToken(rawToken, UserTokenType.PASSWORD_RESET);
        User user = users.findById(token.getUserId()).orElseThrow(() -> invalidToken());
        PasswordPolicy.validate(newPassword, user.getEmail());
        user.setPasswordHash(passwordEncoder.encode(newPassword));
        user.setFailedLoginAttempts(0);
        user.setLockedUntil(null);
        refreshTokens.revokeAll(user.getId());
        statusCache.evict(user.getId());
        audit.record(AuditAction.PASSWORD_RESET_COMPLETED, AuditOutcome.SUCCESS,
                new Actor(user.getId(), user.getEmail()), "user", user.getId(), null);
        notifications.notifySecurity(user, "Your password was reset",
                "Your Nexora password was just reset and all other sessions were signed out.");
    }

    @Transactional
    public void verifyEmail(String rawToken) {
        UserToken token = consumeToken(rawToken, UserTokenType.EMAIL_VERIFICATION);
        User user = users.findById(token.getUserId()).orElseThrow(() -> invalidToken());
        user.setEmailVerified(true);
        audit.record(AuditAction.EMAIL_VERIFIED, AuditOutcome.SUCCESS, new Actor(user.getId(), user.getEmail()),
                "user", user.getId(), null);
    }

    @Transactional
    public void resendVerification(Long userId) {
        User user = users.findById(userId).orElseThrow(() -> ApiException.notFound("User"));
        if (user.isEmailVerified()) {
            throw ApiException.conflict("ALREADY_VERIFIED", "Your e-mail address is already verified");
        }
        sendVerificationEmail(user);
    }

    @Transactional
    public Session changePassword(Long userId, String currentPassword, String newPassword, ClientInfo client) {
        User user = users.findById(userId).orElseThrow(() -> ApiException.notFound("User"));
        if (!passwordEncoder.matches(currentPassword, user.getPasswordHash())) {
            audit.record(AuditAction.PASSWORD_CHANGED, AuditOutcome.FAILURE, new Actor(userId, user.getEmail()),
                    "user", userId, "current password mismatch");
            throw ApiException.badRequest("INVALID_PASSWORD", "Your current password is incorrect");
        }
        PasswordPolicy.validate(newPassword, user.getEmail());
        if (passwordEncoder.matches(newPassword, user.getPasswordHash())) {
            throw ApiException.badRequest("PASSWORD_REUSED", "Choose a password you haven't used here before");
        }
        user.setPasswordHash(passwordEncoder.encode(newPassword));
        refreshTokens.revokeAll(userId);
        audit.record(AuditAction.PASSWORD_CHANGED, AuditOutcome.SUCCESS, new Actor(userId, user.getEmail()), "user",
                userId, null);
        notifications.notifySecurity(user, "Your password was changed",
                "Your Nexora password was changed and your other sessions were signed out.");
        return issueSession(user, client, null);
    }

    private void registerFailedAttempt(User user, Actor actor, Instant now) {
        int attempts = user.getFailedLoginAttempts() + 1;
        NexoraProperties.Security security = properties.security();
        if (attempts >= security.maxFailedLogins()) {
            user.setFailedLoginAttempts(0);
            user.setLockedUntil(now.plus(security.lockoutDuration()));
            audit.record(AuditAction.ACCOUNT_LOCKED, AuditOutcome.BLOCKED, actor, "user", user.getId(),
                    attempts + " consecutive failed sign-ins; locked for " + security.lockoutDuration().toMinutes()
                            + " min");
            notifications.notifySecurity(user, "Sign-in temporarily locked",
                    "We locked sign-in to your account for " + security.lockoutDuration().toMinutes()
                            + " minutes after several failed attempts.");
        } else {
            user.setFailedLoginAttempts(attempts);
        }
        audit.record(AuditAction.LOGIN, AuditOutcome.FAILURE, actor, "user", user.getId(), "bad credentials");
    }

    private Session issueSession(User user, ClientInfo client, String familyId) {
        JwtService.IssuedToken access = jwtService.issueAccessToken(user);
        String refresh = refreshTokens.create(user.getId(), familyId, client);
        return new Session(new AuthResponse(access.value(), "Bearer", access.expiresInSeconds(), UserDto.from(user)),
                refresh);
    }

    private void sendVerificationEmail(User user) {
        String token = createUserToken(user, UserTokenType.EMAIL_VERIFICATION,
                properties.security().emailVerificationTtl());
        emailService.send(user.getEmail(), "Verify your e-mail for Nexora", "Confirm your e-mail address",
                "Hi " + user.getFirstName() + ",\n\nWelcome to Nexora! Please confirm your e-mail address so you can "
                        + "check out and receive order updates.",
                "Verify e-mail", properties.frontendUrl() + "/verify-email?token=" + token);
    }

    private String createUserToken(User user, UserTokenType type, Duration ttl) {
        Instant now = Instant.now(clock);
        userTokens.invalidateOutstanding(user.getId(), type, now);
        String raw = SecureTokens.generate();
        UserToken token = new UserToken();
        token.setUserId(user.getId());
        token.setType(type);
        token.setTokenHash(SecureTokens.sha256(raw));
        token.setCreatedAt(now);
        token.setExpiresAt(now.plus(ttl));
        userTokens.save(token);
        return raw;
    }

    private UserToken consumeToken(String rawToken, UserTokenType type) {
        Instant now = Instant.now(clock);
        UserToken token = userTokens.findForUpdate(SecureTokens.sha256(rawToken), type).orElseThrow(this::invalidToken);
        if (token.getUsedAt() != null || token.getExpiresAt().isBefore(now)) {
            throw invalidToken();
        }
        token.setUsedAt(now);
        return token;
    }

    private ApiException invalidToken() {
        return ApiException.badRequest("INVALID_TOKEN", "This link is invalid or has expired. Please request a new one.");
    }

    private static ApiException invalidCredentials() {
        return ApiException.unauthorized("INVALID_CREDENTIALS", "Invalid e-mail or password");
    }

    static String normalizeEmail(String email) {
        return email == null ? "" : email.trim().toLowerCase(Locale.ROOT);
    }

    public record Session(AuthResponse response, String refreshToken) {
    }
}
