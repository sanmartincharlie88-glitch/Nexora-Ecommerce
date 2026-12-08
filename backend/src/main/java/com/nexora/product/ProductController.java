package com.nexora.product;

import com.nexora.common.web.PageResponse;
import com.nexora.product.ProductDtos.AdminProductDto;
import com.nexora.product.ProductDtos.ProductDetailDto;
import com.nexora.product.ProductDtos.ProductRequest;
import com.nexora.product.ProductDtos.ProductSummaryDto;
import com.nexora.product.ProductDtos.SearchSuggestion;
import com.nexora.security.CurrentUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.math.BigDecimal;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "Products")
@RestController
@RequestMapping("/api/v1/products")
@RequiredArgsConstructor
public class ProductController {

    private final ProductService productService;
    private final ProductAdminService adminService;

    @Operation(summary = "Browse the catalogue with filtering, sorting and server-side pagination",
            description = "sort: newest | price_asc | price_desc | popular | rating | name")
    @GetMapping
    public PageResponse<ProductSummaryDto> list(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String category,
            @RequestParam(required = false) BigDecimal minPrice,
            @RequestParam(required = false) BigDecimal maxPrice,
            @RequestParam(required = false) Double minRating,
            @RequestParam(required = false) Boolean inStock,
            @RequestParam(required = false) Boolean onSale,
            @RequestParam(required = false) Boolean featured,
            @RequestParam(required = false) String sort,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size) {
        return productService.search(new ProductQuery(trim(q), category, minPrice, maxPrice, minRating, inStock,
                onSale, featured, sort, page, size));
    }

    @Operation(summary = "Lightweight type-ahead search suggestions")
    @GetMapping("/search")
    public List<SearchSuggestion> search(@RequestParam String q, @RequestParam(defaultValue = "6") int limit) {
        return productService.suggestions(trim(q), limit);
    }

    @Operation(summary = "Product details by numeric id or slug")
    @GetMapping("/{idOrSlug}")
    public ProductDetailDto get(@PathVariable String idOrSlug) {
        return productService.get(idOrSlug);
    }

    @Operation(summary = "Related products from the same category")
    @GetMapping("/{idOrSlug}/related")
    public List<ProductSummaryDto> related(@PathVariable String idOrSlug) {
        return productService.related(idOrSlug);
    }

    @Operation(summary = "Create a product (admin)")
    @PreAuthorize("hasRole('ADMIN')")
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public AdminProductDto create(@Valid @RequestBody ProductRequest request) {
        return adminService.create(request, CurrentUser.id());
    }

    @Operation(summary = "Update a product (admin)")
    @PreAuthorize("hasRole('ADMIN')")
    @PutMapping("/{id}")
    public AdminProductDto update(@PathVariable Long id, @Valid @RequestBody ProductRequest request) {
        return adminService.update(id, request);
    }

    @Operation(summary = "Archive a product, or permanently delete one that was never ordered (admin)")
    @PreAuthorize("hasRole('ADMIN')")
    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id, @RequestParam(defaultValue = "false") boolean permanent) {
        adminService.delete(id, permanent);
        return ResponseEntity.noContent().build();
    }

    private static String trim(String value) {
        if (value == null) {
            return null;
        }
        String t = value.trim();
        return t.length() > 100 ? t.substring(0, 100) : t;
    }
}
