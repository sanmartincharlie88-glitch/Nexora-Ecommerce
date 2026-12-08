package com.nexora.cart;

import com.nexora.cart.PricingDtos.LineRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

public final class CartDtos {

    private CartDtos() {
    }

    public record AddItemRequest(@NotNull Long productId, @NotNull @Min(1) @Max(99) Integer quantity) {
    }

    public record UpdateItemRequest(@NotNull @Min(1) @Max(99) Integer quantity) {
    }

    public record CouponRequest(@NotBlank @Size(max = 40) String code) {
    }

    public record MergeRequest(@NotNull @Size(max = 50) List<@Valid LineRequest> items) {
    }

    public record QuoteRequest(@NotNull @Size(max = 50) List<@Valid LineRequest> items, @Size(max = 40) String couponCode,
            DeliveryMethod deliveryMethod) {
    }
}
