package com.nexora.payment;

import java.time.Instant;
import java.util.List;
import java.util.Map;

/**
 * Port for the payment provider. Keeps Stripe SDK types out of the business logic so the payment
 * service can be unit-tested and the provider swapped without touching order code.
 */
public interface PaymentGateway {

    boolean isConfigured();

    boolean isWebhookConfigured();

    CheckoutSession createCheckoutSession(CheckoutRequest request);

    void expireCheckoutSession(String sessionId);

    ProviderRefund refund(String paymentId, long amountMinor, String currency, String idempotencyKey,
            Map<String, String> metadata);

    /** Verifies the signature and parses the event; throws {@link InvalidWebhookException} if forged. */
    WebhookEvent parseWebhook(String payload, String signatureHeader);

    record CheckoutLine(String name, String imageUrl, long unitAmountMinor, int quantity) {
    }

    record CheckoutRequest(Long orderId, String orderNumber, String customerEmail, String currency,
            List<CheckoutLine> lines, long shippingMinor, String shippingLabel, long discountMinor,
            String successUrl, String cancelUrl, Instant expiresAt, String idempotencyKey) {
    }

    record CheckoutSession(String id, String url) {
    }

    record ProviderRefund(String id, String status) {
    }

    record SessionData(String id, String clientReferenceId, String paymentStatus, Long amountTotal, String currency,
            String paymentId, Map<String, String> metadata) {
    }

    record WebhookEvent(String id, String type, SessionData session) {
    }

    class InvalidWebhookException extends RuntimeException {
        public InvalidWebhookException(String message) {
            super(message);
        }
    }

    class ProviderException extends RuntimeException {
        public ProviderException(String message, Throwable cause) {
            super(message, cause);
        }
    }
}
