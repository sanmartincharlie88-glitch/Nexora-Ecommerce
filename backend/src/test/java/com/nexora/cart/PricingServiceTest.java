package com.nexora.cart;

import com.nexora.audit.AuditService;
import com.nexora.cart.PricingDtos.Quote;
import com.nexora.common.config.NexoraProperties;
import com.nexora.common.exception.ApiException;
import com.nexora.common.util.Money;
import com.nexora.coupon.Coupon;
import com.nexora.coupon.CouponRepository;
import com.nexora.coupon.CouponService;
import com.nexora.coupon.DiscountType;
import com.nexora.inventory.InventoryDtos.StockLevel;
import com.nexora.inventory.InventoryService;
import com.nexora.product.Product;
import com.nexora.product.ProductRepository;
import com.nexora.product.ProductStatus;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Duration;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.RETURNS_DEEP_STUBS;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** Prices, discounts and shipping are always computed server-side from catalogue data. */
class PricingServiceTest {

    private final ProductRepository products = mock(ProductRepository.class);
    private final InventoryService inventory = mock(InventoryService.class);
    private final NexoraProperties properties = mock(NexoraProperties.class, RETURNS_DEEP_STUBS);
    private PricingService pricing;

    private final Product headphones = product(1L, "199.00", "159.00", ProductStatus.PUBLISHED);
    private final Product mug = product(2L, "24.00", null, ProductStatus.PUBLISHED);
    private final Product draft = product(3L, "10.00", null, ProductStatus.DRAFT);

    @BeforeEach
    void setUp() {
        when(properties.orders()).thenReturn(new NexoraProperties.Orders(Duration.ofMinutes(35),
                new BigDecimal("75.00"), 20));
        when(properties.payments().currency()).thenReturn("usd");
        CouponService coupons = new CouponService(mock(CouponRepository.class), mock(AuditService.class),
                Clock.systemUTC());
        pricing = new PricingService(products, inventory, coupons, properties);
        when(products.findAllById(anyList())).thenReturn(List.of(headphones, mug, draft));
        when(inventory.levels(anyCollection())).thenReturn(Map.of(
                1L, new StockLevel(3, 5), 2L, new StockLevel(100, 5), 3L, new StockLevel(10, 5)));
    }

    private static Product product(Long id, String price, String discount, ProductStatus status) {
        Product p = new Product();
        ReflectionTestUtils.setField(p, "id", id);
        p.setName("Product " + id);
        p.setSlug("product-" + id);
        p.setPrice(Money.of(price));
        p.setDiscountPrice(discount == null ? null : Money.of(discount));
        p.setStatus(status);
        return p;
    }

    private static PricingService.Line line(Long productId, int qty) {
        return new PricingService.Line(null, productId, qty);
    }

    @Test
    void addsStandardShippingBelowThreshold() {
        Quote quote = pricing.quote(List.of(line(2L, 2)), null, DeliveryMethod.STANDARD, false);
        assertThat(quote.subtotal()).isEqualByComparingTo("48.00");
        assertThat(quote.shipping()).isEqualByComparingTo("5.99");
        assertThat(quote.total()).isEqualByComparingTo("53.99");
        assertThat(quote.checkoutReady()).isTrue();
    }

    @Test
    void standardShippingIsFreeAtThresholdButExpressIsNot() {
        Quote standard = pricing.quote(List.of(line(1L, 1)), null, DeliveryMethod.STANDARD, false);
        assertThat(standard.items().getFirst().unitPrice()).isEqualByComparingTo("159.00");
        assertThat(standard.shipping()).isEqualByComparingTo("0.00");
        Quote express = pricing.quote(List.of(line(1L, 1)), null, DeliveryMethod.EXPRESS, false);
        assertThat(express.shipping()).isEqualByComparingTo("14.99");
        assertThat(express.total()).isEqualByComparingTo("173.99");
    }

    @Test
    void freeShippingThresholdIsMeasuredAfterDiscount() {
        Coupon coupon = new Coupon();
        coupon.setCode("TWENTYFIVE");
        coupon.setDiscountType(DiscountType.FIXED_AMOUNT);
        coupon.setDiscountValue(Money.of("25.00"));
        Quote quote = pricing.quote(List.of(line(2L, 4)), coupon, DeliveryMethod.STANDARD, false);
        // subtotal 96.00 qualifies, but 96.00 - 25.00 = 71.00 is below the 75.00 threshold
        assertThat(quote.discount()).isEqualByComparingTo("25.00");
        assertThat(quote.shipping()).isEqualByComparingTo("5.99");
        assertThat(quote.total()).isEqualByComparingTo("76.99");
    }

    @Test
    void reportsUnavailableLinesInLenientModeAndExcludesThemFromTotals() {
        Quote quote = pricing.quote(List.of(line(2L, 1), line(3L, 1), line(1L, 5)), null,
                DeliveryMethod.STANDARD, false);
        assertThat(quote.subtotal()).isEqualByComparingTo("24.00");
        assertThat(quote.checkoutReady()).isFalse();
        assertThat(quote.items()).extracting(PricingDtos.QuoteLine::issue)
                .containsExactly(null, "This item is no longer available", "Only 3 left in stock");
    }

    @Test
    void strictModeRejectsOverselling() {
        assertThatThrownBy(() -> pricing.quote(List.of(line(1L, 4)), null, DeliveryMethod.STANDARD, true))
                .isInstanceOf(ApiException.class)
                .satisfies(e -> assertThat(((ApiException) e).getCode()).isEqualTo("INSUFFICIENT_STOCK"));
    }

    @Test
    void strictModeRejectsUnpublishedProducts() {
        assertThatThrownBy(() -> pricing.quote(List.of(line(3L, 1)), null, DeliveryMethod.STANDARD, true))
                .satisfies(e -> assertThat(((ApiException) e).getCode()).isEqualTo("PRODUCT_UNAVAILABLE"));
    }
}
