package com.nexora.coupon;

import com.nexora.audit.AuditService;
import com.nexora.common.exception.ApiException;
import com.nexora.common.util.Money;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class CouponServiceTest {

    private static final Instant NOW = Instant.parse("2026-06-15T12:00:00Z");

    private final CouponRepository repository = mock(CouponRepository.class);
    private CouponService service;

    @BeforeEach
    void setUp() {
        service = new CouponService(repository, mock(AuditService.class), Clock.fixed(NOW, ZoneOffset.UTC));
    }

    private static Coupon coupon(DiscountType type, String value) {
        Coupon c = new Coupon();
        c.setCode("TEST");
        c.setDiscountType(type);
        c.setDiscountValue(new BigDecimal(value));
        return c;
    }

    @Test
    void percentageDiscountIsRoundedHalfUp() {
        assertThat(service.discountFor(coupon(DiscountType.PERCENTAGE, "15"), Money.of("33.33")))
                .isEqualByComparingTo("5.00");
    }

    @Test
    void percentageDiscountRespectsCap() {
        Coupon c = coupon(DiscountType.PERCENTAGE, "50");
        c.setMaxDiscountAmount(Money.of("20.00"));
        assertThat(service.discountFor(c, Money.of("100.00"))).isEqualByComparingTo("20.00");
    }

    @Test
    void fixedDiscountNeverExceedsSubtotal() {
        assertThat(service.discountFor(coupon(DiscountType.FIXED_AMOUNT, "25"), Money.of("18.50")))
                .isEqualByComparingTo("18.50");
    }

    @Test
    void percentageAboveHundredIsClamped() {
        assertThat(service.discountFor(coupon(DiscountType.PERCENTAGE, "150"), Money.of("40.00")))
                .isEqualByComparingTo("40.00");
    }

    @Test
    void rejectsExpiredCoupon() {
        Coupon c = coupon(DiscountType.PERCENTAGE, "10");
        c.setExpiresAt(NOW.minus(1, ChronoUnit.DAYS));
        assertThatThrownBy(() -> service.validate(c, Money.of("50")))
                .isInstanceOf(ApiException.class).hasMessageContaining("expired");
    }

    @Test
    void rejectsNotYetActiveCoupon() {
        Coupon c = coupon(DiscountType.PERCENTAGE, "10");
        c.setStartsAt(NOW.plus(1, ChronoUnit.HOURS));
        assertThatThrownBy(() -> service.validate(c, Money.of("50"))).hasMessageContaining("isn't active yet");
    }

    @Test
    void rejectsInactiveCoupon() {
        Coupon c = coupon(DiscountType.PERCENTAGE, "10");
        c.setActive(false);
        assertThatThrownBy(() -> service.validate(c, Money.of("50"))).hasMessageContaining("isn't valid");
    }

    @Test
    void rejectsExhaustedCoupon() {
        Coupon c = coupon(DiscountType.PERCENTAGE, "10");
        c.setUsageLimit(3);
        c.setTimesUsed(3);
        assertThatThrownBy(() -> service.validate(c, Money.of("50"))).hasMessageContaining("usage limit");
    }

    @Test
    void enforcesMinimumOrderAmount() {
        Coupon c = coupon(DiscountType.FIXED_AMOUNT, "25");
        c.setMinOrderAmount(Money.of("150.00"));
        assertThatThrownBy(() -> service.validate(c, Money.of("149.99"))).hasMessageContaining("Spend $150.00");
        assertThat(service.validate(c, Money.of("150.00"))).isSameAs(c);
    }

    @Test
    void unknownCodeIsRejectedWithoutRevealingDetails() {
        when(repository.findByCodeIgnoreCase("NOPE")).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.validate("NOPE", Money.of("10")))
                .isInstanceOf(ApiException.class)
                .satisfies(e -> assertThat(((ApiException) e).getCode()).isEqualTo("COUPON_INVALID"));
    }
}
