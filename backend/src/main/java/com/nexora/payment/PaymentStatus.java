package com.nexora.payment;

public enum PaymentStatus {
    PENDING,
    SUCCEEDED,
    FAILED,
    EXPIRED,
    PARTIALLY_REFUNDED,
    REFUNDED,
    /** Amount/currency reported by the provider did not match the order: held for manual review. */
    REQUIRES_REVIEW
}
