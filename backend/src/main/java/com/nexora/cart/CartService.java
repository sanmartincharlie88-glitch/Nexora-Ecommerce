package com.nexora.cart;

import com.nexora.cart.PricingDtos.LineRequest;
import com.nexora.cart.PricingDtos.Quote;
import com.nexora.common.config.NexoraProperties;
import com.nexora.common.exception.ApiException;
import com.nexora.coupon.Coupon;
import com.nexora.coupon.CouponRepository;
import com.nexora.coupon.CouponService;
import com.nexora.inventory.InventoryService;
import com.nexora.product.Product;
import com.nexora.product.ProductRepository;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** Persistent per-user cart. Every item lookup is scoped to the caller's own cart. */
@Service
@RequiredArgsConstructor
public class CartService {

    private final CartRepository carts;
    private final ProductRepository products;
    private final InventoryService inventory;
    private final PricingService pricing;
    private final CouponService couponService;
    private final CouponRepository couponRepository;
    private final NexoraProperties properties;

    @Transactional
    public Quote view(Long userId, DeliveryMethod method) {
        return price(getOrCreate(userId), method);
    }

    @Transactional
    public Quote addItem(Long userId, Long productId, int quantity) {
        Cart cart = getOrCreate(userId);
        Product product = products.findById(productId).filter(Product::isPurchasable)
                .orElseThrow(() -> ApiException.notFound("Product"));
        int existing = cart.itemForProduct(productId).map(CartItem::getQuantity).orElse(0);
        int desired = existing + quantity;
        ensureAvailable(product, desired);
        cart.itemForProduct(productId).ifPresentOrElse(item -> item.setQuantity(desired), () -> {
            CartItem item = new CartItem();
            item.setCart(cart);
            item.setProductId(productId);
            item.setQuantity(desired);
            cart.getItems().add(item);
        });
        touch(cart);
        return price(cart, null);
    }

    @Transactional
    public Quote updateItem(Long userId, Long itemId, int quantity) {
        Cart cart = getOrCreate(userId);
        CartItem item = cart.getItems().stream().filter(i -> i.getId().equals(itemId)).findFirst()
                .orElseThrow(() -> ApiException.notFound("Cart item"));
        Product product = products.findById(item.getProductId()).filter(Product::isPurchasable)
                .orElseThrow(() -> ApiException.conflict("PRODUCT_UNAVAILABLE", "This item is no longer available"));
        ensureAvailable(product, quantity);
        item.setQuantity(quantity);
        touch(cart);
        return price(cart, null);
    }

    @Transactional
    public Quote removeItem(Long userId, Long itemId) {
        Cart cart = getOrCreate(userId);
        boolean removed = cart.getItems().removeIf(i -> i.getId().equals(itemId));
        if (!removed) {
            throw ApiException.notFound("Cart item");
        }
        touch(cart);
        return price(cart, null);
    }

    @Transactional
    public Quote clear(Long userId) {
        Cart cart = getOrCreate(userId);
        cart.getItems().clear();
        cart.setCouponId(null);
        touch(cart);
        return price(cart, null);
    }

    @Transactional
    public Quote applyCoupon(Long userId, String code) {
        Cart cart = getOrCreate(userId);
        Quote current = price(cart, null);
        Coupon coupon = couponService.validate(code, current.subtotal());
        cart.setCouponId(coupon.getId());
        touch(cart);
        return price(cart, null);
    }

    @Transactional
    public Quote removeCoupon(Long userId) {
        Cart cart = getOrCreate(userId);
        cart.setCouponId(null);
        touch(cart);
        return price(cart, null);
    }

    /** Folds a guest cart into the account cart after sign-in, silently capping to available stock. */
    @Transactional
    public Quote merge(Long userId, List<LineRequest> lines) {
        Cart cart = getOrCreate(userId);
        int maxPerItem = properties.orders().maxQuantityPerItem();
        Map<Long, Integer> wanted = new LinkedHashMap<>();
        lines.forEach(l -> wanted.merge(l.productId(), l.quantity(), Integer::sum));
        var levels = inventory.levels(wanted.keySet());
        products.findAllById(wanted.keySet()).stream().filter(Product::isPurchasable).forEach(product -> {
            int available = levels.containsKey(product.getId()) ? levels.get(product.getId()).quantity() : 0;
            int current = cart.itemForProduct(product.getId()).map(CartItem::getQuantity).orElse(0);
            int target = Math.min(Math.min(current + wanted.get(product.getId()), available), maxPerItem);
            if (target <= 0) {
                return;
            }
            cart.itemForProduct(product.getId()).ifPresentOrElse(item -> item.setQuantity(target), () -> {
                CartItem item = new CartItem();
                item.setCart(cart);
                item.setProductId(product.getId());
                item.setQuantity(target);
                cart.getItems().add(item);
            });
        });
        touch(cart);
        return price(cart, null);
    }

    /** Prices an anonymous (guest) cart without persisting anything. */
    @Transactional(readOnly = true)
    public Quote quote(List<LineRequest> lines, String couponCode, DeliveryMethod method) {
        Coupon coupon = couponCode == null || couponCode.isBlank() ? null
                : couponRepository.findByCodeIgnoreCase(couponCode.trim()).orElse(null);
        Quote quote = pricing.quote(lines.stream().map(l -> new PricingService.Line(null, l.productId(), l.quantity()))
                .toList(), coupon, method, false);
        if (couponCode != null && !couponCode.isBlank() && coupon == null) {
            return withCouponError(quote, "This code isn't valid");
        }
        return quote;
    }

    /** Used by checkout: the lines and coupon currently in the user's cart. */
    @Transactional(readOnly = true)
    public CartSnapshot snapshot(Long userId) {
        Cart cart = carts.findByUserId(userId).orElseThrow(
                () -> ApiException.unprocessable("CART_EMPTY", "Your cart is empty"));
        if (cart.getItems().isEmpty()) {
            throw ApiException.unprocessable("CART_EMPTY", "Your cart is empty");
        }
        List<PricingService.Line> lines = cart.getItems().stream()
                .map(i -> new PricingService.Line(i.getId(), i.getProductId(), i.getQuantity())).toList();
        Coupon coupon = cart.getCouponId() == null ? null : couponRepository.findById(cart.getCouponId()).orElse(null);
        return new CartSnapshot(lines, coupon);
    }

    /** After payment, removes the purchased products from the cart (items added later are kept). */
    @Transactional(propagation = Propagation.REQUIRED)
    public void removePurchased(Long userId, Collection<Long> productIds, Long couponId) {
        carts.findByUserId(userId).ifPresent(cart -> {
            cart.getItems().removeIf(i -> productIds.contains(i.getProductId()));
            if (couponId != null && couponId.equals(cart.getCouponId())) {
                cart.setCouponId(null);
            }
            touch(cart);
        });
    }

    private Quote price(Cart cart, DeliveryMethod method) {
        Coupon coupon = cart.getCouponId() == null ? null : couponRepository.findById(cart.getCouponId()).orElse(null);
        List<PricingService.Line> lines = cart.getItems().stream()
                .map(i -> new PricingService.Line(i.getId(), i.getProductId(), i.getQuantity())).toList();
        return pricing.quote(lines, coupon, method, false);
    }

    private void ensureAvailable(Product product, int desired) {
        int maxPerItem = properties.orders().maxQuantityPerItem();
        if (desired > maxPerItem) {
            throw ApiException.unprocessable("QUANTITY_LIMIT", "You can buy up to " + maxPerItem + " of each item");
        }
        int available = inventory.level(product.getId()).quantity();
        if (available <= 0) {
            throw ApiException.conflict("OUT_OF_STOCK", product.getName() + " is out of stock");
        }
        if (desired > available) {
            throw ApiException.conflict("INSUFFICIENT_STOCK", "Only " + available + " of " + product.getName()
                    + " left in stock");
        }
    }

    private Cart getOrCreate(Long userId) {
        return carts.findByUserId(userId).orElseGet(() -> {
            Cart cart = new Cart();
            cart.setUserId(userId);
            try {
                return carts.saveAndFlush(cart);
            } catch (DataIntegrityViolationException race) {
                return carts.findByUserId(userId).orElseThrow(() -> race);
            }
        });
    }

    private static void touch(Cart cart) {
        cart.setUpdatedAt(java.time.Instant.now());
    }

    private static Quote withCouponError(Quote q, String error) {
        return new Quote(q.items(), q.itemCount(), q.subtotal(), q.discount(), q.shipping(), q.total(), q.currency(),
                q.deliveryMethod(), null, error, q.freeShippingThreshold(), q.amountToFreeShipping(), q.checkoutReady());
    }

    public record CartSnapshot(List<PricingService.Line> lines, Coupon coupon) {
    }
}
