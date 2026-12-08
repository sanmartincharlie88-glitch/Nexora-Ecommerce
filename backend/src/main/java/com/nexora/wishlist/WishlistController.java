package com.nexora.wishlist;

import com.nexora.common.exception.ApiException;
import com.nexora.product.Product;
import com.nexora.product.ProductDtos.ProductSummaryDto;
import com.nexora.product.ProductRepository;
import com.nexora.product.ProductService;
import com.nexora.security.CurrentUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "Wishlist")
@RestController
@RequestMapping("/api/v1/wishlist")
@RequiredArgsConstructor
public class WishlistController {

    private static final int MAX_ITEMS = 200;

    private final WishlistRepository wishlists;
    private final ProductRepository products;
    private final ProductService productService;
    private final Clock clock;

    @Operation(summary = "The signed-in user's wishlist (archived products are hidden)")
    @GetMapping
    @Transactional
    public WishlistResponse get() {
        return toResponse(getOrCreate(CurrentUser.id()));
    }

    @Operation(summary = "Product ids on the wishlist, for heart toggles across the catalogue")
    @GetMapping("/ids")
    @Transactional(readOnly = true)
    public List<Long> ids() {
        return wishlists.findByUserId(CurrentUser.id())
                .map(w -> w.getItems().stream().map(WishlistItem::getProductId).toList()).orElse(List.of());
    }

    @PostMapping("/items")
    @Transactional
    public WishlistResponse add(@Valid @RequestBody AddRequest request) {
        Wishlist wishlist = getOrCreate(CurrentUser.id());
        products.findById(request.productId()).filter(Product::isPurchasable)
                .orElseThrow(() -> ApiException.notFound("Product"));
        boolean present = wishlist.getItems().stream().anyMatch(i -> i.getProductId().equals(request.productId()));
        if (!present) {
            if (wishlist.getItems().size() >= MAX_ITEMS) {
                throw ApiException.unprocessable("WISHLIST_FULL", "Your wishlist is full");
            }
            WishlistItem item = new WishlistItem();
            item.setWishlist(wishlist);
            item.setProductId(request.productId());
            item.setCreatedAt(Instant.now(clock));
            wishlist.getItems().addFirst(item);
        }
        return toResponse(wishlist);
    }

    @DeleteMapping("/items/{productId}")
    @Transactional
    public WishlistResponse remove(@PathVariable Long productId) {
        Wishlist wishlist = getOrCreate(CurrentUser.id());
        wishlist.getItems().removeIf(i -> i.getProductId().equals(productId));
        return toResponse(wishlist);
    }

    private WishlistResponse toResponse(Wishlist wishlist) {
        List<Long> ids = wishlist.getItems().stream().map(WishlistItem::getProductId).toList();
        Map<Long, Product> byId = products.findAllById(ids).stream()
                .collect(Collectors.toMap(Product::getId, Function.identity()));
        List<Product> ordered = ids.stream().map(byId::get)
                .filter(p -> p != null && p.isPurchasable()).toList();
        return new WishlistResponse(productService.summaries(ordered));
    }

    private Wishlist getOrCreate(Long userId) {
        return wishlists.findByUserId(userId).orElseGet(() -> {
            Wishlist w = new Wishlist();
            w.setUserId(userId);
            w.setCreatedAt(Instant.now(clock));
            try {
                return wishlists.saveAndFlush(w);
            } catch (DataIntegrityViolationException race) {
                return wishlists.findByUserId(userId).orElseThrow(() -> race);
            }
        });
    }

    public record AddRequest(@NotNull Long productId) {
    }

    public record WishlistResponse(List<ProductSummaryDto> items) {
    }
}
