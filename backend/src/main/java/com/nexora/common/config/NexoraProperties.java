package com.nexora.common.config;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import java.math.BigDecimal;
import java.time.Duration;
import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;
import org.springframework.validation.annotation.Validated;

/**
 * Strongly typed application configuration bound from the {@code nexora.*} namespace.
 * Secrets (JWT key, Stripe keys, DB password) are supplied through environment variables
 * or AWS Secrets Manager — never committed defaults.
 */
@Validated
@ConfigurationProperties(prefix = "nexora")
public record NexoraProperties(
        @NotBlank String frontendUrl,
        @Valid @DefaultValue Security security,
        @Valid @DefaultValue Payments payments,
        @Valid @DefaultValue Storage storage,
        @Valid @DefaultValue Mail mail,
        @Valid @DefaultValue Orders orders,
        @Valid @DefaultValue Seed seed) {

    public record Security(
            @NotBlank String jwtSecret,
            @DefaultValue("nexora") String jwtIssuer,
            @DefaultValue("15m") Duration accessTokenTtl,
            @DefaultValue("7d") Duration refreshTokenTtl,
            @DefaultValue("true") boolean refreshCookieSecure,
            @DefaultValue("Strict") String refreshCookieSameSite,
            @DefaultValue("http://localhost:5173") List<String> corsAllowedOrigins,
            @DefaultValue("5") @Min(1) int maxFailedLogins,
            @DefaultValue("15m") Duration lockoutDuration,
            @DefaultValue("true") boolean requireVerifiedEmailForCheckout,
            @DefaultValue("24h") Duration emailVerificationTtl,
            @DefaultValue("30m") Duration passwordResetTtl,
            @Valid @DefaultValue RateLimit rateLimit) {
    }

    public record RateLimit(
            @DefaultValue("true") boolean enabled,
            @DefaultValue("10") @Min(1) int authPerMinute,
            @DefaultValue("30") @Min(1) int refreshPerMinute,
            @DefaultValue("300") @Min(1) int apiPerMinute) {
    }

    public record Payments(
            String stripeSecretKey,
            String stripeWebhookSecret,
            String stripeApiBase,
            @DefaultValue("usd") String currency,
            @DefaultValue("30m") Duration checkoutSessionTtl) {

        public boolean stripeConfigured() {
            return stripeSecretKey != null && !stripeSecretKey.isBlank();
        }

        public boolean webhookConfigured() {
            return stripeWebhookSecret != null && !stripeWebhookSecret.isBlank();
        }
    }

    public record Storage(
            @DefaultValue("local") String type,
            @DefaultValue("${user.home}/.nexora/uploads") String localDirectory,
            @DefaultValue("/api/v1/files") String localPublicPath,
            String s3Bucket,
            String s3Region,
            String s3PublicBaseUrl,
            @DefaultValue("5242880") long maxFileSizeBytes) {
    }

    public record Mail(
            @DefaultValue("false") boolean enabled,
            @DefaultValue("Nexora <no-reply@nexora.local>") String from) {
    }

    public record Orders(
            @DefaultValue("35m") Duration pendingExpiry,
            @DefaultValue("75.00") BigDecimal freeShippingThreshold,
            @DefaultValue("20") @Min(1) int maxQuantityPerItem) {
    }

    public record Seed(
            String adminEmail,
            String adminPassword,
            String customerEmail,
            String customerPassword) {
    }
}
