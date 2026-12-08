package com.nexora.cart;

import java.math.BigDecimal;

/** Server-defined delivery options; clients choose a method but never supply a price. */
public enum DeliveryMethod {
    STANDARD("Standard delivery", "3-5 business days", new BigDecimal("5.99"), true),
    EXPRESS("Express delivery", "1-2 business days", new BigDecimal("14.99"), false);

    private final String label;
    private final String estimate;
    private final BigDecimal price;
    private final boolean freeAboveThreshold;

    DeliveryMethod(String label, String estimate, BigDecimal price, boolean freeAboveThreshold) {
        this.label = label;
        this.estimate = estimate;
        this.price = price;
        this.freeAboveThreshold = freeAboveThreshold;
    }

    public String label() {
        return label;
    }

    public String estimate() {
        return estimate;
    }

    public BigDecimal price() {
        return price;
    }

    public boolean freeAboveThreshold() {
        return freeAboveThreshold;
    }
}
