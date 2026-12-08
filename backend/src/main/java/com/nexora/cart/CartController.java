package com.nexora.cart;

import com.nexora.cart.CartDtos.AddItemRequest;
import com.nexora.cart.CartDtos.CouponRequest;
import com.nexora.cart.CartDtos.MergeRequest;
import com.nexora.cart.CartDtos.QuoteRequest;
import com.nexora.cart.CartDtos.UpdateItemRequest;
import com.nexora.cart.PricingDtos.DeliveryOption;
import com.nexora.cart.PricingDtos.Quote;
import com.nexora.security.CurrentUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.Arrays;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "Cart")
@RestController
@RequiredArgsConstructor
public class CartController {

    private final CartService cartService;

    @Operation(summary = "Get the signed-in user's cart with server-calculated totals")
    @GetMapping("/api/v1/cart")
    public Quote get(@RequestParam(required = false) DeliveryMethod deliveryMethod) {
        return cartService.view(CurrentUser.id(), deliveryMethod);
    }

    @Operation(summary = "Add a product (quantities are merged and validated against stock)")
    @PostMapping("/api/v1/cart/items")
    public Quote add(@Valid @RequestBody AddItemRequest request) {
        return cartService.addItem(CurrentUser.id(), request.productId(), request.quantity());
    }

    @PutMapping("/api/v1/cart/items/{id}")
    public Quote update(@PathVariable Long id, @Valid @RequestBody UpdateItemRequest request) {
        return cartService.updateItem(CurrentUser.id(), id, request.quantity());
    }

    @DeleteMapping("/api/v1/cart/items/{id}")
    public Quote remove(@PathVariable Long id) {
        return cartService.removeItem(CurrentUser.id(), id);
    }

    @DeleteMapping("/api/v1/cart")
    public Quote clear() {
        return cartService.clear(CurrentUser.id());
    }

    @Operation(summary = "Apply a discount code to the cart")
    @PostMapping("/api/v1/cart/coupon")
    public Quote applyCoupon(@Valid @RequestBody CouponRequest request) {
        return cartService.applyCoupon(CurrentUser.id(), request.code());
    }

    @DeleteMapping("/api/v1/cart/coupon")
    public Quote removeCoupon() {
        return cartService.removeCoupon(CurrentUser.id());
    }

    @Operation(summary = "Merge a guest cart into the signed-in user's cart")
    @PostMapping("/api/v1/cart/merge")
    public Quote merge(@Valid @RequestBody MergeRequest request) {
        return cartService.merge(CurrentUser.id(), request.items());
    }

    @Operation(summary = "Price a guest cart (public, nothing is stored)")
    @PostMapping("/api/v1/cart/quote")
    public Quote quote(@Valid @RequestBody QuoteRequest request) {
        return cartService.quote(request.items(), request.couponCode(), request.deliveryMethod());
    }

    @Operation(summary = "Available delivery methods and prices")
    @GetMapping("/api/v1/meta/delivery-methods")
    public List<DeliveryOption> deliveryMethods() {
        return Arrays.stream(DeliveryMethod.values())
                .map(m -> new DeliveryOption(m, m.label(), m.estimate(), m.price(), m.freeAboveThreshold()))
                .toList();
    }
}
