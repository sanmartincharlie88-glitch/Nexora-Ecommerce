package com.nexora.cart;

import com.nexora.coupon.CouponDtos.AppliedCoupon;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.util.List;

public final class PricingDtos {

    private PricingDtos() {
    }

    public record LineRequest(@NotNull Long productId, @NotNull @Min(1) @Max(99) Integer quantity) {
    }

    /** One priced line. {@code id} is the cart-item id for persisted carts, null for guest quotes. */
    public record QuoteLine(Long id, Long productId, String slug, String name, String imageUrl, BigDecimal unitPrice,
            BigDecimal originalPrice, int quantity, BigDecimal lineTotal, boolean available, int maxQuantity,
            String issue) {
    }

    public record Quote(List<QuoteLine> items, int itemCount, BigDecimal subtotal, BigDecimal discount,
            BigDecimal shipping, BigDecimal total, String currency, DeliveryMethod deliveryMethod,
            AppliedCoupon coupon, String couponError, BigDecimal freeShippingThreshold,
            BigDecimal amountToFreeShipping, boolean checkoutReady) {
    }

    public record DeliveryOption(DeliveryMethod method, String label, String estimate, BigDecimal price,
            boolean freeAboveThreshold) {
    }
}
