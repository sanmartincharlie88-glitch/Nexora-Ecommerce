package com.nexora.payment;

import com.nexora.audit.AuditAction;
import com.nexora.audit.AuditOutcome;
import com.nexora.audit.AuditService;
import com.nexora.audit.AuditService.Actor;
import com.nexora.common.config.NexoraProperties;
import com.nexora.common.exception.ApiException;
import com.nexora.common.util.Money;
import com.nexora.notification.NotificationService;
import com.nexora.notification.NotificationType;
import com.nexora.order.Order;
import com.nexora.order.OrderDtos.OrderDetailDto;
import com.nexora.order.OrderDtos.RefundRequest;
import com.nexora.order.OrderEvents;
import com.nexora.order.OrderRepository;
import com.nexora.order.OrderService;
import com.nexora.order.OrderStatus;
import com.nexora.payment.PaymentDtos.CheckoutResponse;
import com.nexora.payment.PaymentDtos.PaymentDto;
import com.nexora.payment.PaymentDtos.RefundDto;
import com.nexora.payment.PaymentGateway.CheckoutLine;
import com.nexora.payment.PaymentGateway.SessionData;
import com.nexora.payment.PaymentGateway.WebhookEvent;
import com.nexora.security.CurrentUser;
import io.micrometer.core.instrument.MeterRegistry;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Checkout, webhook processing and refunds.
 *
 * <p>Payment integrity rules: the amount sent to Stripe comes from the persisted order; an order is only
 * marked PAID from a signature-verified webhook whose amount and currency match the order exactly; each
 * webhook event id is processed at most once; and a payment that arrives for an order that was already
 * paid or cancelled is refunded automatically.
 */
@Slf4j
@Service
public class PaymentService {

    private static final Duration MAX_ORDER_HOLD = Duration.ofHours(2);
    private static final Duration MIN_STRIPE_SESSION = Duration.ofMinutes(30);

    private final PaymentGateway gateway;
    private final PaymentRepository payments;
    private final RefundRepository refunds;
    private final PaymentWebhookEventRepository webhookEvents;
    private final OrderRepository orders;
    private final OrderService orderService;
    private final NotificationService notifications;
    private final AuditService audit;
    private final MeterRegistry meters;
    private final NexoraProperties properties;
    private final Clock clock;
    private final TransactionTemplate transactionTemplate;

    public PaymentService(PaymentGateway gateway, PaymentRepository payments, RefundRepository refunds,
            PaymentWebhookEventRepository webhookEvents, OrderRepository orders, OrderService orderService,
            NotificationService notifications, AuditService audit, MeterRegistry meters, NexoraProperties properties,
            Clock clock, PlatformTransactionManager transactionManager) {
        this.gateway = gateway;
        this.payments = payments;
        this.refunds = refunds;
        this.webhookEvents = webhookEvents;
        this.orders = orders;
        this.orderService = orderService;
        this.notifications = notifications;
        this.audit = audit;
        this.meters = meters;
        this.properties = properties;
        this.clock = clock;
        this.transactionTemplate = new TransactionTemplate(transactionManager);
    }

    // ------------------------------------------------------------------ checkout

    @Transactional
    public CheckoutResponse startCheckout(Long userId, Long orderId) {
        if (!gateway.isConfigured()) {
            throw ApiException.unavailable("PAYMENTS_UNAVAILABLE",
                    "Online payment isn't configured in this environment (set STRIPE_SECRET_KEY to enable Stripe test mode).");
        }
        orders.findByIdAndUserId(orderId, userId).orElseThrow(() -> ApiException.notFound("Order"));
        Order order = orderService.lock(orderId);
        Instant now = Instant.now(clock);
        if (order.getStatus() != OrderStatus.PENDING) {
            throw ApiException.conflict("ORDER_NOT_PAYABLE", "This order is " + order.getStatus().name().toLowerCase()
                    + " and can't be paid again.");
        }
        Duration ttl = properties.payments().checkoutSessionTtl().compareTo(MIN_STRIPE_SESSION) < 0
                ? MIN_STRIPE_SESSION : properties.payments().checkoutSessionTtl();
        Instant sessionExpiry = now.plus(ttl);
        Instant holdUntil = sessionExpiry.plus(Duration.ofMinutes(5));
        if (order.getExpiresAt() == null || order.getExpiresAt().isBefore(now)
                || holdUntil.isAfter(order.getCreatedAt().plus(MAX_ORDER_HOLD))) {
            throw ApiException.conflict("ORDER_EXPIRED",
                    "The payment window for this order has closed. Please place the order again.");
        }
        if (holdUntil.isAfter(order.getExpiresAt())) {
            order.setExpiresAt(holdUntil); // keep stock reserved for as long as the Stripe session can be paid
        }

        Payment payment = new Payment();
        payment.setOrderId(order.getId());
        payment.setAmount(order.getGrandTotal());
        payment.setCurrency(order.getCurrency());
        payment.setStatus(PaymentStatus.PENDING);
        payments.saveAndFlush(payment);

        String frontend = properties.frontendUrl();
        var request = new PaymentGateway.CheckoutRequest(order.getId(), order.getOrderNumber(),
                order.getCustomerEmail(), order.getCurrency(),
                order.getItems().stream().map(i -> new CheckoutLine(i.getProductName(), i.getImageUrl(),
                        Money.toMinorUnits(i.getUnitPrice()), i.getQuantity())).toList(),
                Money.toMinorUnits(order.getShippingTotal()), "Shipping — " + order.getDeliveryMethod().label(),
                Money.toMinorUnits(order.getDiscountTotal()),
                frontend + "/checkout/success?order=" + order.getOrderNumber(),
                frontend + "/checkout/cancelled?order=" + order.getOrderNumber(),
                sessionExpiry, "checkout-" + order.getId() + "-" + payment.getId());
        PaymentGateway.CheckoutSession session;
        try {
            session = gateway.createCheckoutSession(request);
        } catch (PaymentGateway.ProviderException e) {
            meters.counter("nexora.payments.errors", "stage", "checkout").increment();
            log.error("Checkout session creation failed for order {}", order.getOrderNumber(), e);
            throw ApiException.badGateway("PAYMENT_PROVIDER_ERROR",
                    "We couldn't start the payment right now. Please try again in a moment.");
        }
        payment.setProviderSessionId(session.id());
        return new CheckoutResponse(payment.getId(), session.id(), session.url());
    }

    // ------------------------------------------------------------------ webhooks

    public void handleWebhook(String payload, String signature) {
        if (!gateway.isWebhookConfigured()) {
            throw ApiException.unavailable("WEBHOOKS_UNAVAILABLE", "Webhook secret is not configured");
        }
        WebhookEvent event;
        try {
            event = gateway.parseWebhook(payload, signature);
        } catch (PaymentGateway.InvalidWebhookException e) {
            meters.counter("nexora.payments.webhooks", "type", "unknown", "outcome", "invalid_signature").increment();
            audit.record(AuditAction.INVALID_WEBHOOK_SIGNATURE, AuditOutcome.BLOCKED, Actor.ANONYMOUS, "webhook",
                    "stripe", e.getMessage());
            throw ApiException.badRequest("INVALID_SIGNATURE", "Webhook signature verification failed");
        }
        transactionTemplate.executeWithoutResult(status -> process(event));
    }

    private void process(WebhookEvent event) {
        if (webhookEvents.existsByEventId(event.id())) {
            meters.counter("nexora.payments.webhooks", "type", event.type(), "outcome", "duplicate").increment();
            log.info("Ignoring already-processed webhook event {}", event.id());
            return;
        }
        // Inserted first: a concurrent redelivery blocks on the unique index and then fails, rolling back.
        PaymentWebhookEvent record = new PaymentWebhookEvent();
        record.setEventId(event.id());
        record.setEventType(event.type());
        record.setReceivedAt(Instant.now(clock));
        webhookEvents.saveAndFlush(record);

        SessionData session = event.session();
        switch (event.type()) {
            case "checkout.session.completed" -> {
                if (session != null && "paid".equals(session.paymentStatus())) {
                    handlePaid(session);
                }
            }
            case "checkout.session.async_payment_succeeded" -> handlePaid(session);
            case "checkout.session.async_payment_failed" -> handleFailed(session, "Payment failed");
            case "checkout.session.expired" -> handleExpired(session);
            default -> log.debug("Ignoring webhook event type {}", event.type());
        }
        meters.counter("nexora.payments.webhooks", "type", event.type(), "outcome", "processed").increment();
    }

    private void handlePaid(SessionData session) {
        Long orderId = orderIdFrom(session);
        if (orderId == null || orders.findById(orderId).isEmpty()) {
            log.warn("Paid checkout session {} does not reference a known order", session == null ? null : session.id());
            return;
        }
        Order order = orderService.lock(orderId);
        Payment payment = payments.findByProviderSessionId(session.id()).orElseGet(() -> {
            Payment created = new Payment();
            created.setOrderId(orderId);
            created.setProviderSessionId(session.id());
            created.setAmount(order.getGrandTotal());
            created.setCurrency(order.getCurrency());
            created.setStatus(PaymentStatus.PENDING);
            return payments.save(created);
        });
        if (!payment.getOrderId().equals(orderId)) {
            log.error("Session {} belongs to order {} but references order {}", session.id(), payment.getOrderId(), orderId);
            return;
        }
        if (payment.getStatus() == PaymentStatus.SUCCEEDED || payment.getStatus() == PaymentStatus.REFUNDED
                || payment.getStatus() == PaymentStatus.PARTIALLY_REFUNDED) {
            return; // already applied
        }
        payment.setProviderPaymentId(session.paymentId());
        long expected = Money.toMinorUnits(order.getGrandTotal());
        if (session.amountTotal() == null || session.amountTotal() != expected
                || !order.getCurrency().equalsIgnoreCase(session.currency())) {
            payment.setStatus(PaymentStatus.REQUIRES_REVIEW);
            payment.setFailureReason("Amount mismatch: expected " + expected + " " + order.getCurrency() + ", got "
                    + session.amountTotal() + " " + session.currency());
            meters.counter("nexora.payments.errors", "stage", "amount_mismatch").increment();
            audit.record(AuditAction.PAYMENT_AMOUNT_MISMATCH, AuditOutcome.BLOCKED, Actor.ANONYMOUS, "order",
                    order.getOrderNumber(), payment.getFailureReason());
            return;
        }
        payment.setStatus(PaymentStatus.SUCCEEDED);
        payment.setAmount(order.getGrandTotal());
        if (order.getStatus() == OrderStatus.PENDING) {
            orderService.markPaid(order, "Payment confirmed by Stripe");
            audit.record(AuditAction.PAYMENT_SUCCEEDED, AuditOutcome.SUCCESS, new Actor(order.getUserId(), null),
                    "order", order.getOrderNumber(), null);
        } else {
            refundUnexpectedPayment(order, payment);
        }
    }

    /** A second payment for an already-paid order, or a payment for a cancelled/expired order. */
    private void refundUnexpectedPayment(Order order, Payment payment) {
        String reason = order.getStatus() == OrderStatus.CANCELLED
                ? "Payment received after the order was cancelled" : "Duplicate payment for an already-paid order";
        var providerRefund = gateway.refund(payment.getProviderPaymentId(), Money.toMinorUnits(payment.getAmount()),
                payment.getCurrency(), "auto-refund-" + payment.getId(),
                Map.of("order_number", order.getOrderNumber(), "reason", "duplicate_or_late_payment"));
        Refund refund = new Refund();
        refund.setPaymentId(payment.getId());
        refund.setOrderId(order.getId());
        refund.setAmount(payment.getAmount());
        refund.setProviderRefundId(providerRefund.id());
        refund.setStatus(mapRefundStatus(providerRefund.status()));
        refund.setReason(reason);
        refunds.save(refund);
        payment.setAmountRefunded(payment.getAmount());
        payment.setStatus(PaymentStatus.REFUNDED);
        payment.setFailureReason(reason);
        audit.record(AuditAction.DUPLICATE_PAYMENT_REFUNDED, AuditOutcome.SUCCESS, Actor.ANONYMOUS, "order",
                order.getOrderNumber(), reason);
        notifications.save(order.getUserId(), NotificationType.REFUND, "We refunded a payment",
                reason + ". The full amount ($" + payment.getAmount().toPlainString() + ") is on its way back to you.",
                "/account/orders/" + order.getId());
    }

    private void handleFailed(SessionData session, String reason) {
        if (session == null) {
            return;
        }
        payments.findByProviderSessionId(session.id()).filter(p -> p.getStatus() == PaymentStatus.PENDING)
                .ifPresent(p -> {
                    p.setStatus(PaymentStatus.FAILED);
                    p.setFailureReason(reason);
                    meters.counter("nexora.payments.errors", "stage", "async_failed").increment();
                    audit.record(AuditAction.PAYMENT_FAILED, AuditOutcome.FAILURE, Actor.ANONYMOUS, "payment",
                            p.getId(), reason);
                });
    }

    private void handleExpired(SessionData session) {
        if (session == null) {
            return;
        }
        payments.findByProviderSessionId(session.id()).filter(p -> p.getStatus() == PaymentStatus.PENDING)
                .ifPresent(p -> p.setStatus(PaymentStatus.EXPIRED));
    }

    /** Closes any Stripe sessions that were still open when an unpaid order was cancelled or expired. */
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onUnpaidOrderCancelled(OrderEvents.UnpaidOrderCancelled event) {
        if (!gateway.isConfigured()) {
            return;
        }
        payments.findByOrderIdOrderByCreatedAtDesc(event.orderId()).stream()
                .filter(p -> p.getStatus() == PaymentStatus.EXPIRED && p.getProviderSessionId() != null)
                .forEach(p -> gateway.expireCheckoutSession(p.getProviderSessionId()));
    }

    // ------------------------------------------------------------------ refunds

    @Transactional
    public OrderDetailDto refund(Long orderId, RefundRequest request, Long adminId, boolean cancel) {
        Order order = orderService.lock(orderId);
        if (!order.getStatus().isPaidState()) {
            throw ApiException.unprocessable("ORDER_NOT_REFUNDABLE", "Only paid orders can be refunded");
        }
        if (cancel && order.getStatus() != OrderStatus.PAID && order.getStatus() != OrderStatus.PROCESSING) {
            throw ApiException.unprocessable("ORDER_NOT_CANCELLABLE",
                    "Shipped orders can't be cancelled — issue a refund instead");
        }
        Payment payment = payments.findByOrderIdOrderByCreatedAtDesc(orderId).stream()
                .filter(p -> p.getStatus() == PaymentStatus.SUCCEEDED || p.getStatus() == PaymentStatus.PARTIALLY_REFUNDED)
                .findFirst()
                .orElseThrow(() -> ApiException.unprocessable("NO_CAPTURED_PAYMENT", "No captured payment to refund"));
        if (!"STRIPE".equals(payment.getProvider())) {
            throw ApiException.unprocessable("DEMO_PAYMENT",
                    "This order uses seeded demo data with no real Stripe payment, so it can't be refunded.");
        }
        if (!gateway.isConfigured()) {
            throw ApiException.unavailable("PAYMENTS_UNAVAILABLE", "Stripe is not configured");
        }
        BigDecimal refundable = payment.refundable();
        BigDecimal amount = cancel || request == null || request.amount() == null ? refundable
                : Money.scale(request.amount());
        if (amount.signum() <= 0 || amount.compareTo(refundable) > 0) {
            throw ApiException.badRequest("INVALID_REFUND_AMOUNT",
                    "Refund must be between $0.01 and $" + refundable.toPlainString());
        }
        boolean full = amount.compareTo(refundable) == 0;
        String reason = request == null ? null : request.reason();

        Refund refund = new Refund();
        refund.setPaymentId(payment.getId());
        refund.setOrderId(orderId);
        refund.setAmount(amount);
        refund.setStatus(RefundStatus.PENDING);
        refund.setReason(reason);
        refund.setRequestedBy(adminId);
        refunds.saveAndFlush(refund);
        PaymentGateway.ProviderRefund providerRefund;
        try {
            providerRefund = gateway.refund(payment.getProviderPaymentId(), Money.toMinorUnits(amount),
                    payment.getCurrency(), "refund-" + refund.getId(), Map.of("order_number", order.getOrderNumber()));
        } catch (PaymentGateway.ProviderException e) {
            meters.counter("nexora.payments.errors", "stage", "refund").increment();
            log.error("Refund failed for order {}", order.getOrderNumber(), e);
            throw ApiException.badGateway("REFUND_FAILED", "Stripe declined the refund. No money was moved.");
        }
        refund.setProviderRefundId(providerRefund.id());
        refund.setStatus(mapRefundStatus(providerRefund.status()));
        payment.setAmountRefunded(payment.getAmountRefunded().add(amount));
        payment.setStatus(full ? PaymentStatus.REFUNDED : PaymentStatus.PARTIALLY_REFUNDED);
        boolean restock = cancel || (full && request != null && request.restock());
        orderService.applyRefund(order, amount, full, cancel, restock, reason, adminId);
        audit.success(AuditAction.REFUND_ISSUED, "order", order.getOrderNumber(),
                "$" + amount.toPlainString() + (full ? " (full)" : " (partial)") + (cancel ? ", order cancelled" : ""));
        return orderService.detail(order, true);
    }

    // ------------------------------------------------------------------ queries

    @Transactional(readOnly = true)
    public PaymentDto get(Long paymentId) {
        Payment payment = payments.findById(paymentId).orElseThrow(() -> ApiException.notFound("Payment"));
        if (!CurrentUser.isAdmin()) {
            orders.findByIdAndUserId(payment.getOrderId(), CurrentUser.id())
                    .orElseThrow(() -> ApiException.notFound("Payment"));
        }
        return new PaymentDto(payment.getId(), payment.getOrderId(), payment.getProvider(), payment.getStatus(),
                payment.getAmount(), payment.getAmountRefunded(), payment.getCurrency(), payment.getFailureReason(),
                payment.getCreatedAt(), payment.getUpdatedAt(),
                refunds.findByPaymentIdOrderByCreatedAtDesc(paymentId).stream().map(RefundDto::from).toList());
    }

    public boolean paymentsEnabled() {
        return gateway.isConfigured();
    }

    private static Long orderIdFrom(SessionData session) {
        if (session == null) {
            return null;
        }
        String ref = session.clientReferenceId() != null ? session.clientReferenceId()
                : session.metadata().get("order_id");
        try {
            return ref == null ? null : Long.valueOf(ref);
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private static RefundStatus mapRefundStatus(String status) {
        if ("succeeded".equals(status)) {
            return RefundStatus.SUCCEEDED;
        }
        return "failed".equals(status) || "canceled".equals(status) ? RefundStatus.FAILED : RefundStatus.PENDING;
    }
}
