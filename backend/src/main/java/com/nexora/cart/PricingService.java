package com.nexora.cart;

import com.nexora.cart.PricingDtos.Quote;
import com.nexora.cart.PricingDtos.QuoteLine;
import com.nexora.common.config.NexoraProperties;
import com.nexora.common.exception.ApiException;
import com.nexora.common.util.Money;
import com.nexora.coupon.Coupon;
import com.nexora.coupon.CouponDtos.AppliedCoupon;
import com.nexora.coupon.CouponService;
import com.nexora.inventory.InventoryDtos.StockLevel;
import com.nexora.inventory.InventoryService;
import com.nexora.product.Product;
import com.nexora.product.ProductRepository;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The single source of truth for prices, discounts, shipping and totals. The cart, guest quotes and
 * order creation all go through here, so the client can never influence the amount charged.
 */
@Service
@RequiredArgsConstructor
public class PricingService {

    private final ProductRepository products;
    private final InventoryService inventory;
    private final CouponService coupons;
    private final NexoraProperties properties;

    /** A product/quantity pair with an optional cart-item id. */
    public record Line(Long itemId, Long productId, int quantity) {
    }

    /**
     * @param strict when true (order placement) any unavailable line or invalid coupon throws instead of
     *               being reported back as a warning.
     */
    @Transactional(readOnly = true)
    public Quote quote(List<Line> lines, Coupon coupon, DeliveryMethod method, boolean strict) {
        DeliveryMethod delivery = method == null ? DeliveryMethod.STANDARD : method;
        int maxPerItem = properties.orders().maxQuantityPerItem();
        List<Long> ids = lines.stream().map(Line::productId).distinct().toList();
        Map<Long, Product> byId = products.findAllById(ids).stream()
                .collect(Collectors.toMap(Product::getId, Function.identity()));
        Map<Long, StockLevel> stock = inventory.levels(ids);

        List<QuoteLine> priced = new ArrayList<>();
        BigDecimal subtotal = Money.ZERO;
        int itemCount = 0;
        boolean allAvailable = true;
        for (Line line : lines) {
            Product product = byId.get(line.productId());
            if (product == null || !product.isPurchasable()) {
                if (strict) {
                    throw ApiException.conflict("PRODUCT_UNAVAILABLE",
                            (product == null ? "A product" : product.getName()) + " is no longer available");
                }
                allAvailable = false;
                priced.add(new QuoteLine(line.itemId(), line.productId(), product == null ? null : product.getSlug(),
                        product == null ? "Unavailable product" : product.getName(),
                        product == null ? null : product.primaryImageUrl(), Money.ZERO, null, line.quantity(),
                        Money.ZERO, false, 0, "This item is no longer available"));
                continue;
            }
            int available = stock.getOrDefault(product.getId(), new StockLevel(0, 0)).quantity();
            int max = Math.min(available, maxPerItem);
            String issue = null;
            if (available <= 0) {
                issue = "Out of stock";
            } else if (line.quantity() > max) {
                issue = available < line.quantity() ? "Only " + available + " left in stock"
                        : "Maximum " + maxPerItem + " per order";
            }
            if (issue != null && strict) {
                throw ApiException.conflict("INSUFFICIENT_STOCK", product.getName() + ": " + issue);
            }
            boolean lineOk = issue == null;
            allAvailable &= lineOk;
            BigDecimal unit = Money.scale(product.currentPrice());
            BigDecimal lineTotal = unit.multiply(BigDecimal.valueOf(line.quantity()));
            if (lineOk) {
                subtotal = subtotal.add(lineTotal);
                itemCount += line.quantity();
            }
            priced.add(new QuoteLine(line.itemId(), product.getId(), product.getSlug(), product.getName(),
                    product.primaryImageUrl(), unit, product.getDiscountPrice() != null ? product.getPrice() : null,
                    line.quantity(), lineOk ? lineTotal : Money.ZERO, lineOk, Math.max(0, max), issue));
        }

        BigDecimal discount = Money.ZERO;
        AppliedCoupon applied = null;
        String couponError = null;
        if (coupon != null && subtotal.signum() > 0) {
            try {
                coupons.validate(coupon, subtotal);
                discount = coupons.discountFor(coupon, subtotal);
                applied = new AppliedCoupon(coupon.getCode(), coupon.getDescription(), discount);
            } catch (ApiException ex) {
                if (strict) {
                    throw ex;
                }
                couponError = ex.getMessage();
            }
        }

        BigDecimal threshold = properties.orders().freeShippingThreshold();
        BigDecimal afterDiscount = subtotal.subtract(discount);
        BigDecimal shipping;
        if (subtotal.signum() == 0) {
            shipping = Money.ZERO;
        } else if (delivery.freeAboveThreshold() && afterDiscount.compareTo(threshold) >= 0) {
            shipping = Money.ZERO;
        } else {
            shipping = Money.scale(delivery.price());
        }
        BigDecimal toFree = afterDiscount.compareTo(threshold) >= 0 ? Money.ZERO
                : Money.scale(threshold.subtract(afterDiscount));
        BigDecimal total = Money.scale(afterDiscount.add(shipping));
        boolean ready = !priced.isEmpty() && allAvailable && subtotal.signum() > 0;
        return new Quote(priced, itemCount, subtotal, discount, shipping, total,
                properties.payments().currency().toUpperCase(), delivery, applied, couponError, threshold, toFree,
                ready);
    }
}
