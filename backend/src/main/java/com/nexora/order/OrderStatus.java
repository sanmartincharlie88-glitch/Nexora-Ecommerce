package com.nexora.order;

import java.util.EnumSet;
import java.util.Map;
import java.util.Set;

/**
 * Order lifecycle state machine. Every status change goes through {@link #canTransitionTo}, so invalid
 * jumps (e.g. DELIVERED -> PENDING, or skipping payment) are rejected on the backend.
 *
 * <pre>
 * PENDING ──pay──▶ PAID ──▶ PROCESSING ──▶ SHIPPED ──▶ DELIVERED
 *    │               │            │            │            │
 *    └─▶ CANCELLED ◀─┴────────────┘            └──▶ REFUNDED ◀┘   (PAID/PROCESSING may also be REFUNDED)
 * </pre>
 */
public enum OrderStatus {
    PENDING,
    PAID,
    PROCESSING,
    SHIPPED,
    DELIVERED,
    CANCELLED,
    REFUNDED;

    private static final Map<OrderStatus, Set<OrderStatus>> TRANSITIONS = Map.of(
            PENDING, EnumSet.of(PAID, CANCELLED),
            PAID, EnumSet.of(PROCESSING, CANCELLED, REFUNDED),
            PROCESSING, EnumSet.of(SHIPPED, CANCELLED, REFUNDED),
            SHIPPED, EnumSet.of(DELIVERED, REFUNDED),
            DELIVERED, EnumSet.of(REFUNDED),
            CANCELLED, EnumSet.noneOf(OrderStatus.class),
            REFUNDED, EnumSet.noneOf(OrderStatus.class));

    /** Transitions an administrator may trigger directly; payment-driven ones go through the payment flow. */
    private static final Map<OrderStatus, Set<OrderStatus>> MANUAL = Map.of(
            PENDING, EnumSet.of(CANCELLED),
            PAID, EnumSet.of(PROCESSING),
            PROCESSING, EnumSet.of(SHIPPED),
            SHIPPED, EnumSet.of(DELIVERED),
            DELIVERED, EnumSet.noneOf(OrderStatus.class),
            CANCELLED, EnumSet.noneOf(OrderStatus.class),
            REFUNDED, EnumSet.noneOf(OrderStatus.class));

    /** Statuses that count as revenue (money captured and not reversed). */
    public static final Set<OrderStatus> REVENUE = EnumSet.of(PAID, PROCESSING, SHIPPED, DELIVERED);

    public boolean canTransitionTo(OrderStatus target) {
        return TRANSITIONS.get(this).contains(target);
    }

    public boolean canManuallyTransitionTo(OrderStatus target) {
        return MANUAL.get(this).contains(target);
    }

    public Set<OrderStatus> manualTargets() {
        return MANUAL.get(this);
    }

    public boolean isPaidState() {
        return REVENUE.contains(this);
    }
}
