package com.nexora.order;

import com.nexora.audit.AuditAction;
import com.nexora.audit.AuditService;
import com.nexora.cart.CartService;
import com.nexora.cart.PricingDtos.Quote;
import com.nexora.cart.PricingDtos.QuoteLine;
import com.nexora.cart.PricingService;
import com.nexora.common.config.NexoraProperties;
import com.nexora.common.exception.ApiException;
import com.nexora.common.util.Money;
import com.nexora.common.util.TextSanitizer;
import com.nexora.common.web.PageResponse;
import com.nexora.common.web.Pagination;
import com.nexora.coupon.CouponService;
import com.nexora.inventory.InventoryService;
import com.nexora.inventory.InventoryTransactionType;
import com.nexora.notification.NotificationService;
import com.nexora.notification.NotificationType;
import com.nexora.order.OrderDtos.AdminOrderSummaryDto;
import com.nexora.order.OrderDtos.CreateOrderRequest;
import com.nexora.order.OrderDtos.OrderDetailDto;
import com.nexora.order.OrderDtos.OrderItemDto;
import com.nexora.order.OrderDtos.OrderSummaryDto;
import com.nexora.order.OrderDtos.PaymentSummaryDto;
import com.nexora.order.OrderDtos.ShippingAddressDto;
import com.nexora.order.OrderDtos.StatusEventDto;
import com.nexora.order.OrderDtos.UpdateStatusRequest;
import com.nexora.payment.PaymentRepository;
import com.nexora.product.Product;
import com.nexora.product.ProductRepository;
import com.nexora.user.Address;
import com.nexora.user.User;
import com.nexora.user.UserRepository;
import com.nexora.user.UserService;
import java.math.BigDecimal;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Order placement and lifecycle. Placing an order re-prices the cart on the server, redeems the coupon
 * and reserves stock in one transaction: either everything succeeds or nothing is changed.
 */
@Slf4j
@Service
public class OrderService {

    private static final char[] CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789".toCharArray();
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final DateTimeFormatter NUMBER_DATE = DateTimeFormatter.ofPattern("yyMMdd");

    private final OrderRepository orders;
    private final UserRepository users;
    private final UserService userService;
    private final CartService cartService;
    private final PricingService pricing;
    private final InventoryService inventory;
    private final CouponService coupons;
    private final ProductRepository products;
    private final PaymentRepository payments;
    private final NotificationService notifications;
    private final AuditService audit;
    private final ApplicationEventPublisher events;
    private final NexoraProperties properties;
    private final Clock clock;
    private final TransactionTemplate transactionTemplate;

    public OrderService(OrderRepository orders, UserRepository users, UserService userService,
            CartService cartService, PricingService pricing, InventoryService inventory, CouponService coupons,
            ProductRepository products, PaymentRepository payments, NotificationService notifications,
            AuditService audit, ApplicationEventPublisher events, NexoraProperties properties, Clock clock,
            PlatformTransactionManager transactionManager) {
        this.orders = orders;
        this.users = users;
        this.userService = userService;
        this.cartService = cartService;
        this.pricing = pricing;
        this.inventory = inventory;
        this.coupons = coupons;
        this.products = products;
        this.payments = payments;
        this.notifications = notifications;
        this.audit = audit;
        this.events = events;
        this.properties = properties;
        this.clock = clock;
        this.transactionTemplate = new TransactionTemplate(transactionManager);
    }

    // ------------------------------------------------------------------ customer operations

    @Transactional
    public OrderDetailDto create(Long userId, CreateOrderRequest request) {
        User user = users.findById(userId).orElseThrow(() -> ApiException.notFound("User"));
        if (properties.security().requireVerifiedEmailForCheckout() && !user.isEmailVerified()) {
            throw ApiException.unprocessable("EMAIL_NOT_VERIFIED",
                    "Please verify your e-mail address before placing an order.");
        }
        Address address = resolveAddress(userId, request);
        CartService.CartSnapshot cart = cartService.snapshot(userId);
        Quote quote = pricing.quote(cart.lines(), cart.coupon(), request.deliveryMethod(), true);
        if (!quote.checkoutReady()) {
            throw ApiException.unprocessable("CART_NOT_READY", "Some items in your cart need attention");
        }
        Instant now = Instant.now(clock);

        Order order = new Order();
        order.setOrderNumber(newOrderNumber(now));
        order.setUserId(userId);
        order.setStatus(OrderStatus.PENDING);
        order.setCustomerEmail(user.getEmail());
        order.setCustomerName(user.fullName());
        order.setCustomerPhone(blankToNull(request.phone() != null ? request.phone() : user.getPhone()));
        order.setShipFullName(address.getFullName());
        order.setShipLine1(address.getLine1());
        order.setShipLine2(address.getLine2());
        order.setShipCity(address.getCity());
        order.setShipState(address.getState());
        order.setShipPostalCode(address.getPostalCode());
        order.setShipCountry(address.getCountry());
        order.setShipPhone(address.getPhone());
        order.setDeliveryMethod(quote.deliveryMethod());
        order.setSubtotal(quote.subtotal());
        order.setDiscountTotal(quote.discount());
        order.setShippingTotal(quote.shipping());
        order.setTaxTotal(Money.ZERO);
        order.setGrandTotal(quote.total());
        order.setCurrency(quote.currency());
        order.setCustomerNote(blankToNull(TextSanitizer.plainText(request.customerNote())));
        order.setExpiresAt(now.plus(properties.orders().pendingExpiry()));
        if (quote.coupon() != null && cart.coupon() != null) {
            coupons.redeem(cart.coupon().getId());
            order.setCouponId(cart.coupon().getId());
            order.setCouponCode(cart.coupon().getCode());
        }

        Map<Long, Product> byId = products.findAllById(quote.items().stream().map(QuoteLine::productId).toList())
                .stream().collect(Collectors.toMap(Product::getId, Function.identity()));
        for (QuoteLine line : quote.items()) {
            Product product = byId.get(line.productId());
            OrderItem item = new OrderItem();
            item.setOrder(order);
            item.setProductId(product.getId());
            item.setProductName(product.getName());
            item.setProductSku(product.getSku());
            item.setImageUrl(product.primaryImageUrl());
            item.setUnitPrice(line.unitPrice());
            item.setQuantity(line.quantity());
            item.setLineTotal(line.lineTotal());
            order.getItems().add(item);
        }
        order.addHistory(null, OrderStatus.PENDING, "Order placed — awaiting payment", userId, now);
        orders.save(order);
        inventory.reserve(order.quantitiesByProduct(), order.getOrderNumber(),
                id -> byId.containsKey(id) ? byId.get(id).getName() : "an item");
        log.info("Order {} created for user {} total {}", order.getOrderNumber(), userId, order.getGrandTotal());
        return detail(order, false);
    }

    @Transactional(readOnly = true)
    public PageResponse<OrderSummaryDto> listMine(Long userId, Integer page, Integer size) {
        return PageResponse.from(orders.findByUserIdOrderByCreatedAtDesc(userId, Pagination.of(page, size, null)),
                OrderSummaryDto::from);
    }

    @Transactional(readOnly = true)
    public OrderDetailDto getMine(Long userId, Long orderId) {
        return detail(orders.findByIdAndUserId(orderId, userId).orElseThrow(() -> ApiException.notFound("Order")),
                false);
    }

    @Transactional(readOnly = true)
    public OrderDetailDto getMineByNumber(Long userId, String orderNumber) {
        return detail(orders.findByOrderNumberAndUserId(orderNumber, userId)
                .orElseThrow(() -> ApiException.notFound("Order")), false);
    }

    @Transactional
    public OrderDetailDto cancelMine(Long userId, Long orderId, String reason) {
        orders.findByIdAndUserId(orderId, userId).orElseThrow(() -> ApiException.notFound("Order"));
        Order order = lock(orderId);
        if (order.getStatus() != OrderStatus.PENDING) {
            throw ApiException.conflict("ORDER_NOT_CANCELLABLE",
                    "Paid orders can't be cancelled online. Please contact support to request a refund.");
        }
        cancelUnpaid(order, reason == null || reason.isBlank() ? "Cancelled by customer" : reason, userId);
        return detail(order, false);
    }

    // ------------------------------------------------------------------ payment-driven transitions

    /** Locks the order row for the remainder of the caller's transaction. */
    @Transactional(propagation = Propagation.MANDATORY)
    public Order lock(Long orderId) {
        return orders.findByIdForUpdate(orderId).orElseThrow(() -> ApiException.notFound("Order"));
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void markPaid(Order order, String note) {
        ensureTransition(order, OrderStatus.PAID);
        Instant now = Instant.now(clock);
        order.setStatus(OrderStatus.PAID);
        order.setPaidAt(now);
        order.setExpiresAt(null);
        order.addHistory(OrderStatus.PENDING, OrderStatus.PAID, note, null, now);
        order.getItems().stream().filter(i -> i.getProductId() != null)
                .forEach(i -> products.incrementSoldCount(i.getProductId(), i.getQuantity()));
        cartService.removePurchased(order.getUserId(), order.quantitiesByProduct().keySet(), order.getCouponId());
        users.findById(order.getUserId()).ifPresent(user -> notifications.notifyOrderUpdate(user,
                NotificationType.ORDER_PAID, "Order " + order.getOrderNumber() + " confirmed",
                "Thanks for your order! We've received your payment of $" + order.getGrandTotal().toPlainString()
                        + " and will let you know as soon as it ships.",
                "/account/orders/" + order.getId()));
    }

    /** Cancels an unpaid order, returning reserved stock and coupon usage. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void cancelUnpaid(Order order, String reason, Long actorId) {
        ensureTransition(order, OrderStatus.CANCELLED);
        Instant now = Instant.now(clock);
        OrderStatus from = order.getStatus();
        order.setStatus(OrderStatus.CANCELLED);
        order.setCancelledAt(now);
        order.setCancellationReason(truncate(reason, 255));
        order.setExpiresAt(null);
        order.addHistory(from, OrderStatus.CANCELLED, truncate(reason, 255), actorId, now);
        inventory.release(order.quantitiesByProduct(), order.getOrderNumber(), InventoryTransactionType.RELEASE,
                actorId);
        coupons.release(order.getCouponId());
        payments.expireOpenForOrder(order.getId());
        events.publishEvent(new OrderEvents.UnpaidOrderCancelled(order.getId()));
    }

    /**
     * Applies the order-side effects of a successful refund. Full refunds move the order to REFUNDED, or
     * CANCELLED when it was cancelled before shipping; partial refunds only add a timeline entry.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void applyRefund(Order order, BigDecimal amount, boolean full, boolean cancel, boolean restock,
            String reason, Long adminId) {
        Instant now = Instant.now(clock);
        OrderStatus from = order.getStatus();
        String note = (full ? "Refunded $" : "Partial refund of $") + amount.toPlainString()
                + (reason == null || reason.isBlank() ? "" : " — " + reason);
        if (full) {
            OrderStatus target = cancel ? OrderStatus.CANCELLED : OrderStatus.REFUNDED;
            ensureTransition(order, target);
            order.setStatus(target);
            if (cancel) {
                order.setCancelledAt(now);
                order.setCancellationReason(truncate(reason == null ? "Cancelled by staff" : reason, 255));
            }
            if (restock) {
                inventory.release(order.quantitiesByProduct(), order.getOrderNumber(),
                        cancel ? InventoryTransactionType.RELEASE : InventoryTransactionType.RETURN, adminId);
            }
        }
        order.addHistory(from, order.getStatus(), truncate(note, 255), adminId, now);
        users.findById(order.getUserId()).ifPresent(user -> notifications.notifyOrderUpdate(user,
                NotificationType.REFUND, "Refund for order " + order.getOrderNumber(),
                "We've issued a refund of $" + amount.toPlainString()
                        + ". It usually appears on your statement within 5-10 business days.",
                "/account/orders/" + order.getId()));
    }

    @Scheduled(fixedDelayString = "${nexora.orders.expiry-check-interval:60000}", initialDelay = 30_000)
    public void expireUnpaidOrders() {
        Instant now = Instant.now(clock);
        List<Long> ids = orders.findExpiredPendingIds(now, PageRequest.of(0, 50));
        for (Long id : ids) {
            try {
                transactionTemplate.executeWithoutResult(status -> {
                    Order order = lock(id);
                    if (order.getStatus() == OrderStatus.PENDING && order.getExpiresAt() != null
                            && order.getExpiresAt().isBefore(now)) {
                        cancelUnpaid(order, "Payment window expired", null);
                        notifications.save(order.getUserId(), NotificationType.ORDER_CANCELLED,
                                "Order " + order.getOrderNumber() + " expired",
                                "We didn't receive payment in time, so the items were released. Your cart is "
                                        + "still saved if you'd like to try again.",
                                "/account/orders/" + order.getId());
                    }
                });
            } catch (RuntimeException ex) {
                log.warn("Failed to expire order {}: {}", id, ex.getMessage());
            }
        }
        if (!ids.isEmpty()) {
            log.info("Expired {} unpaid orders", ids.size());
        }
    }

    // ------------------------------------------------------------------ admin operations

    @Transactional(readOnly = true)
    public PageResponse<AdminOrderSummaryDto> search(String q, OrderStatus status, Long userId, LocalDate from,
            LocalDate to, String sort, Integer page, Integer size) {
        Instant start = from == null ? Instant.EPOCH : from.atStartOfDay().toInstant(ZoneOffset.UTC);
        Instant end = to == null ? Instant.now(clock).plusSeconds(3600)
                : to.plusDays(1).atStartOfDay().toInstant(ZoneOffset.UTC);
        Sort order = switch (sort == null ? "" : sort) {
            case "oldest" -> Sort.by(Sort.Direction.ASC, "createdAt");
            case "total_desc" -> Sort.by(Sort.Direction.DESC, "grandTotal");
            case "total_asc" -> Sort.by(Sort.Direction.ASC, "grandTotal");
            default -> Sort.by(Sort.Direction.DESC, "createdAt");
        };
        String query = q == null || q.isBlank() ? null : q.trim();
        return PageResponse.from(orders.search(query, status, userId, start, end,
                Pagination.of(page, size, order.and(Sort.by(Sort.Direction.DESC, "id")))), AdminOrderSummaryDto::from);
    }

    @Transactional(readOnly = true)
    public OrderDetailDto adminGet(Long orderId) {
        return detail(orders.findById(orderId).orElseThrow(() -> ApiException.notFound("Order")), true);
    }

    @Transactional
    public OrderDetailDto adminUpdateStatus(Long orderId, UpdateStatusRequest request, Long adminId) {
        Order order = lock(orderId);
        OrderStatus from = order.getStatus();
        OrderStatus target = request.status();
        if (!from.canManuallyTransitionTo(target)) {
            String hint = (target == OrderStatus.CANCELLED || target == OrderStatus.REFUNDED) && from.isPaidState()
                    ? " Paid orders are cancelled or refunded through the refund action so the customer gets their money back."
                    : "";
            throw ApiException.unprocessable("INVALID_STATUS_TRANSITION",
                    "An order can't move from " + from + " to " + target + "." + hint);
        }
        Instant now = Instant.now(clock);
        String note = blankToNull(request.note());
        if (target == OrderStatus.CANCELLED) {
            cancelUnpaid(order, note == null ? "Cancelled by staff" : note, adminId);
        } else {
            if (target == OrderStatus.SHIPPED) {
                if (request.carrier() != null && !request.carrier().isBlank()) {
                    order.setCarrier(request.carrier().trim());
                }
                if (request.trackingNumber() != null && !request.trackingNumber().isBlank()) {
                    order.setTrackingNumber(request.trackingNumber().trim());
                }
                order.setShippedAt(now);
            } else if (target == OrderStatus.DELIVERED) {
                order.setDeliveredAt(now);
            }
            order.setStatus(target);
            order.addHistory(from, target, note, adminId, now);
        }
        audit.success(AuditAction.ORDER_STATUS_CHANGED, "order", order.getOrderNumber(), from + " -> " + target);
        notifyStatus(order);
        return detail(order, true);
    }

    @Transactional
    public OrderDetailDto adminUpdateShipping(Long orderId, String carrier, String trackingNumber) {
        Order order = lock(orderId);
        if (order.getStatus() == OrderStatus.CANCELLED || order.getStatus() == OrderStatus.REFUNDED
                || order.getStatus() == OrderStatus.PENDING) {
            throw ApiException.unprocessable("ORDER_NOT_SHIPPABLE", "Shipping details can only be set on paid orders");
        }
        order.setCarrier(blankToNull(carrier));
        order.setTrackingNumber(blankToNull(trackingNumber));
        audit.success(AuditAction.ORDER_SHIPPING_UPDATED, "order", order.getOrderNumber(),
                "carrier=" + order.getCarrier());
        return detail(order, true);
    }

    // ------------------------------------------------------------------ helpers

    public OrderDetailDto detail(Order order, boolean admin) {
        Instant now = Instant.now(clock);
        List<PaymentSummaryDto> paymentDtos = payments.findByOrderIdOrderByCreatedAtDesc(order.getId()).stream()
                .map(p -> new PaymentSummaryDto(p.getId(), p.getStatus().name(), p.getAmount(), p.getAmountRefunded(),
                        p.getProvider(), p.getCreatedAt()))
                .toList();
        List<StatusEventDto> timeline = order.getHistory().stream()
                .map(h -> new StatusEventDto(h.getToStatus(), h.getNote(), h.getCreatedAt())).toList();
        boolean pending = order.getStatus() == OrderStatus.PENDING;
        boolean canPay = pending && order.getExpiresAt() != null && order.getExpiresAt().isAfter(now);
        Set<OrderStatus> transitions = admin ? order.getStatus().manualTargets() : EnumSet.noneOf(OrderStatus.class);
        return new OrderDetailDto(order.getId(), order.getOrderNumber(), order.getStatus(),
                order.getItems().stream().map(OrderItemDto::from).toList(), order.getSubtotal(),
                order.getDiscountTotal(), order.getShippingTotal(), order.getTaxTotal(), order.getGrandTotal(),
                order.getCurrency(), order.getCouponCode(), ShippingAddressDto.from(order), order.getDeliveryMethod(),
                order.getCustomerName(), order.getCustomerEmail(), order.getCustomerPhone(), order.getCarrier(),
                order.getTrackingNumber(), order.getCustomerNote(), order.getCancellationReason(), timeline,
                paymentDtos, order.getExpiresAt(), order.getPaidAt(), order.getShippedAt(), order.getDeliveredAt(),
                order.getCancelledAt(), order.getCreatedAt(), pending, canPay, admin ? order.getUserId() : null,
                transitions);
    }

    private void notifyStatus(Order order) {
        String message = switch (order.getStatus()) {
            case PROCESSING -> "We're preparing your order for dispatch.";
            case SHIPPED -> "Your order is on its way" + (order.getTrackingNumber() != null
                    ? " — " + (order.getCarrier() != null ? order.getCarrier() + " " : "") + "tracking "
                    + order.getTrackingNumber() : "") + ".";
            case DELIVERED -> "Your order has been delivered. We hope you love it!";
            case CANCELLED -> "Your order was cancelled. Any reserved items have been released.";
            default -> null;
        };
        if (message == null) {
            return;
        }
        users.findById(order.getUserId()).ifPresent(user -> notifications.notifyOrderUpdate(user,
                order.getStatus() == OrderStatus.CANCELLED ? NotificationType.ORDER_CANCELLED
                        : NotificationType.ORDER_STATUS,
                "Order " + order.getOrderNumber() + " " + order.getStatus().name().toLowerCase(), message,
                "/account/orders/" + order.getId()));
    }

    private Address resolveAddress(Long userId, CreateOrderRequest request) {
        if (request.addressId() != null) {
            return userService.findAddress(userId, request.addressId());
        }
        if (request.shippingAddress() == null) {
            throw ApiException.badRequest("ADDRESS_REQUIRED", "Choose or enter a shipping address");
        }
        var r = request.shippingAddress();
        if (request.saveAddress()) {
            var saved = userService.createAddress(userId, r);
            return userService.findAddress(userId, saved.id());
        }
        Address transientAddress = new Address();
        transientAddress.setFullName(TextSanitizer.plainText(r.fullName()));
        transientAddress.setLine1(TextSanitizer.plainText(r.line1()));
        transientAddress.setLine2(blankToNull(TextSanitizer.plainText(r.line2())));
        transientAddress.setCity(TextSanitizer.plainText(r.city()));
        transientAddress.setState(blankToNull(TextSanitizer.plainText(r.state())));
        transientAddress.setPostalCode(r.postalCode().trim().toUpperCase());
        transientAddress.setCountry(r.country());
        transientAddress.setPhone(blankToNull(r.phone()));
        return transientAddress;
    }

    private void ensureTransition(Order order, OrderStatus target) {
        if (!order.getStatus().canTransitionTo(target)) {
            throw ApiException.unprocessable("INVALID_STATUS_TRANSITION",
                    "An order can't move from " + order.getStatus() + " to " + target);
        }
    }

    private String newOrderNumber(Instant now) {
        for (int attempt = 0; attempt < 5; attempt++) {
            StringBuilder sb = new StringBuilder("NX-").append(NUMBER_DATE.format(now.atZone(ZoneOffset.UTC))).append('-');
            for (int i = 0; i < 5; i++) {
                sb.append(CODE_ALPHABET[RANDOM.nextInt(CODE_ALPHABET.length)]);
            }
            String candidate = sb.toString();
            if (orders.findByOrderNumber(candidate).isEmpty()) {
                return candidate;
            }
        }
        throw new IllegalStateException("Could not allocate a unique order number");
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private static String truncate(String value, int max) {
        return value == null ? null : value.length() <= max ? value : value.substring(0, max);
    }
}
