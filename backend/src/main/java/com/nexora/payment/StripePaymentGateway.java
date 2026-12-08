package com.nexora.payment;

import com.nexora.common.config.NexoraProperties;
import com.stripe.StripeClient;
import com.stripe.exception.EventDataObjectDeserializationException;
import com.stripe.exception.SignatureVerificationException;
import com.stripe.exception.StripeException;
import com.stripe.model.Event;
import com.stripe.model.StripeObject;
import com.stripe.model.checkout.Session;
import com.stripe.net.RequestOptions;
import com.stripe.net.Webhook;
import com.stripe.param.CouponCreateParams;
import com.stripe.param.RefundCreateParams;
import com.stripe.param.checkout.SessionCreateParams;
import java.util.Map;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

/**
 * Stripe Checkout adapter (test mode in development). Amounts are always taken from the server-side
 * order; webhook payloads are only trusted after HMAC signature verification with the endpoint secret.
 */
@Slf4j
@Component
public class StripePaymentGateway implements PaymentGateway {

    private final NexoraProperties.Payments properties;
    private final StripeClient client;

    public StripePaymentGateway(NexoraProperties properties) {
        this.properties = properties.payments();
        if (this.properties.stripeConfigured()) {
            StripeClient.StripeClientBuilder builder = StripeClient.builder().setApiKey(this.properties.stripeSecretKey());
            if (this.properties.stripeApiBase() != null && !this.properties.stripeApiBase().isBlank()) {
                builder.setApiBase(this.properties.stripeApiBase());
            }
            this.client = builder.build();
            if (!this.properties.stripeSecretKey().startsWith("sk_test_")) {
                log.warn("Stripe secret key is not a test-mode key; make sure this is intended");
            }
        } else {
            this.client = null;
            log.info("Stripe is not configured (STRIPE_SECRET_KEY unset): online checkout is disabled");
        }
    }

    @Override
    public boolean isConfigured() {
        return client != null;
    }

    @Override
    public boolean isWebhookConfigured() {
        return properties.webhookConfigured();
    }

    @Override
    public CheckoutSession createCheckoutSession(CheckoutRequest request) {
        String currency = request.currency().toLowerCase();
        SessionCreateParams.Builder builder = SessionCreateParams.builder()
                .setMode(SessionCreateParams.Mode.PAYMENT)
                .setClientReferenceId(String.valueOf(request.orderId()))
                .setCustomerEmail(request.customerEmail())
                .setSuccessUrl(request.successUrl())
                .setCancelUrl(request.cancelUrl())
                .setExpiresAt(request.expiresAt().getEpochSecond())
                .putMetadata("order_id", String.valueOf(request.orderId()))
                .putMetadata("order_number", request.orderNumber())
                .setPaymentIntentData(SessionCreateParams.PaymentIntentData.builder()
                        .putMetadata("order_id", String.valueOf(request.orderId()))
                        .putMetadata("order_number", request.orderNumber())
                        .build());
        for (CheckoutLine line : request.lines()) {
            builder.addLineItem(lineItem(line.name(), line.imageUrl(), line.unitAmountMinor(), line.quantity(), currency));
        }
        if (request.shippingMinor() > 0) {
            builder.addLineItem(lineItem(request.shippingLabel(), null, request.shippingMinor(), 1, currency));
        }
        try {
            if (request.discountMinor() > 0) {
                var coupon = client.v1().coupons().create(CouponCreateParams.builder()
                                .setAmountOff(request.discountMinor())
                                .setCurrency(currency)
                                .setDuration(CouponCreateParams.Duration.ONCE)
                                .setMaxRedemptions(1L)
                                .setName("Order " + request.orderNumber() + " discount")
                                .build(),
                        RequestOptions.builder().setIdempotencyKey(request.idempotencyKey() + "-coupon").build());
                builder.addDiscount(SessionCreateParams.Discount.builder().setCoupon(coupon.getId()).build());
            }
            Session session = client.v1().checkout().sessions().create(builder.build(),
                    RequestOptions.builder().setIdempotencyKey(request.idempotencyKey()).build());
            return new CheckoutSession(session.getId(), session.getUrl());
        } catch (StripeException e) {
            throw new ProviderException("Stripe checkout session creation failed: " + e.getCode(), e);
        }
    }

    @Override
    public void expireCheckoutSession(String sessionId) {
        if (client == null || sessionId == null) {
            return;
        }
        try {
            client.v1().checkout().sessions().expire(sessionId);
        } catch (StripeException e) {
            log.debug("Could not expire checkout session {}: {}", sessionId, e.getCode());
        }
    }

    @Override
    public ProviderRefund refund(String paymentId, long amountMinor, String currency, String idempotencyKey,
            Map<String, String> metadata) {
        try {
            var refund = client.v1().refunds().create(RefundCreateParams.builder()
                            .setPaymentIntent(paymentId)
                            .setAmount(amountMinor)
                            .putAllMetadata(metadata)
                            .build(),
                    RequestOptions.builder().setIdempotencyKey(idempotencyKey).build());
            return new ProviderRefund(refund.getId(), refund.getStatus());
        } catch (StripeException e) {
            throw new ProviderException("Stripe refund failed: " + e.getCode(), e);
        }
    }

    @Override
    public WebhookEvent parseWebhook(String payload, String signatureHeader) {
        Event event;
        try {
            event = Webhook.constructEvent(payload, signatureHeader, properties.stripeWebhookSecret());
        } catch (SignatureVerificationException e) {
            throw new InvalidWebhookException("Invalid Stripe signature");
        } catch (RuntimeException e) {
            throw new InvalidWebhookException("Malformed webhook payload");
        }
        SessionData session = null;
        if (event.getType() != null && event.getType().startsWith("checkout.session.")) {
            StripeObject object = event.getDataObjectDeserializer().getObject().orElseGet(() -> {
                try {
                    return event.getDataObjectDeserializer().deserializeUnsafe();
                } catch (EventDataObjectDeserializationException e) {
                    throw new InvalidWebhookException("Unreadable event data");
                }
            });
            if (object instanceof Session s) {
                session = new SessionData(s.getId(), s.getClientReferenceId(), s.getPaymentStatus(),
                        s.getAmountTotal(), s.getCurrency(), s.getPaymentIntent(),
                        s.getMetadata() == null ? Map.of() : s.getMetadata());
            }
        }
        return new WebhookEvent(event.getId(), event.getType(), session);
    }

    private static SessionCreateParams.LineItem lineItem(String name, String imageUrl, long unitAmount, int qty,
            String currency) {
        var product = SessionCreateParams.LineItem.PriceData.ProductData.builder().setName(name);
        if (imageUrl != null && imageUrl.startsWith("https://")) {
            product.addImage(imageUrl);
        }
        return SessionCreateParams.LineItem.builder()
                .setQuantity((long) qty)
                .setPriceData(SessionCreateParams.LineItem.PriceData.builder()
                        .setCurrency(currency)
                        .setUnitAmount(unitAmount)
                        .setProductData(product.build())
                        .build())
                .build();
    }
}
