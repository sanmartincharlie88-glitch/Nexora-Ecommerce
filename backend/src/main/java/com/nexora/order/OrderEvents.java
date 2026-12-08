package com.nexora.order;

/** Domain events published by the order module and consumed after commit by other modules. */
public final class OrderEvents {

    private OrderEvents() {
    }

    /** An unpaid order was cancelled or expired; any open checkout session should be closed. */
    public record UnpaidOrderCancelled(Long orderId) {
    }
}
