package com.nexora.coupon;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;

public final class CouponDtos {

    private CouponDtos() {
    }

    public record CouponRequest(
            @NotBlank @Pattern(regexp = "^[A-Za-z0-9_-]{3,40}$", message = "Code must be 3-40 letters, digits, - or _")
            String code,
            @Size(max = 255) String description,
            @NotNull DiscountType discountType,
            @NotNull @DecimalMin("0.01") @DecimalMax("100000") @Digits(integer = 10, fraction = 2) BigDecimal discountValue,
            @DecimalMin("0.00") @Digits(integer = 10, fraction = 2) BigDecimal minOrderAmount,
            @DecimalMin("0.01") @Digits(integer = 10, fraction = 2) BigDecimal maxDiscountAmount,
            Instant startsAt,
            Instant expiresAt,
            @Min(1) Integer usageLimit,
            boolean active) {
    }

    public record CouponDto(Long id, String code, String description, DiscountType discountType,
            BigDecimal discountValue, BigDecimal minOrderAmount, BigDecimal maxDiscountAmount, Instant startsAt,
            Instant expiresAt, Integer usageLimit, int timesUsed, boolean active, Instant createdAt) {

        public static CouponDto from(Coupon c) {
            return new CouponDto(c.getId(), c.getCode(), c.getDescription(), c.getDiscountType(), c.getDiscountValue(),
                    c.getMinOrderAmount(), c.getMaxDiscountAmount(), c.getStartsAt(), c.getExpiresAt(),
                    c.getUsageLimit(), c.getTimesUsed(), c.isActive(), c.getCreatedAt());
        }
    }

    /** What a shopper sees once a code is applied. */
    public record AppliedCoupon(String code, String description, BigDecimal discountAmount) {
    }
}
