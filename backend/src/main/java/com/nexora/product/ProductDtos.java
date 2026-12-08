package com.nexora.product;

import com.nexora.category.CategoryDtos;
import com.nexora.category.CategoryDtos.CategoryRef;
import com.nexora.inventory.InventoryDtos.StockLevel;
import com.nexora.inventory.StockStatus;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public final class ProductDtos {

    private ProductDtos() {
    }

    public record ImageDto(Long id, String url, String altText, int sortOrder) {

        static ImageDto from(ProductImage i) {
            return new ImageDto(i.getId(), i.getUrl(), i.getAltText(), i.getSortOrder());
        }
    }

    public record SpecDto(String name, String value) {

        static SpecDto from(ProductSpecification s) {
            return new SpecDto(s.getName(), s.getValue());
        }
    }

    public record ProductSummaryDto(Long id, String slug, String name, String shortDescription, String brand,
            BigDecimal price, BigDecimal discountPrice, BigDecimal finalPrice, Integer discountPercent,
            String imageUrl, CategoryRef category, BigDecimal averageRating, int reviewCount, StockStatus stockStatus,
            Integer lowStockQuantity, boolean featured, Instant createdAt) {

        public static ProductSummaryDto from(Product p, StockLevel stock) {
            StockStatus status = stock == null ? StockStatus.OUT_OF_STOCK : stock.status();
            return new ProductSummaryDto(p.getId(), p.getSlug(), p.getName(), p.getShortDescription(), p.getBrand(),
                    p.getPrice(), p.getDiscountPrice(), p.currentPrice(), p.discountPercent(), p.primaryImageUrl(),
                    CategoryRef.from(p.getCategory()), p.getAverageRating(), p.getReviewCount(), status,
                    status == StockStatus.LOW_STOCK ? stock.quantity() : null, p.isFeatured(), p.getCreatedAt());
        }
    }

    public record ProductDetailDto(Long id, String slug, String sku, String name, String shortDescription,
            String description, String brand, BigDecimal price, BigDecimal discountPrice, BigDecimal finalPrice,
            Integer discountPercent, CategoryRef category, List<ImageDto> images, List<SpecDto> specifications,
            BigDecimal averageRating, int reviewCount, StockStatus stockStatus, int maxPurchasableQuantity,
            Integer lowStockQuantity, Instant publishedAt) {

        public static ProductDetailDto from(Product p, StockLevel stock, int maxPerItem) {
            StockStatus status = stock.status();
            return new ProductDetailDto(p.getId(), p.getSlug(), p.getSku(), p.getName(), p.getShortDescription(),
                    p.getDescription(), p.getBrand(), p.getPrice(), p.getDiscountPrice(), p.currentPrice(),
                    p.discountPercent(), CategoryRef.from(p.getCategory()),
                    p.getImages().stream().map(ImageDto::from).toList(),
                    p.getSpecifications().stream().map(SpecDto::from).toList(), p.getAverageRating(),
                    p.getReviewCount(), status, Math.max(0, Math.min(stock.quantity(), maxPerItem)),
                    status == StockStatus.LOW_STOCK ? stock.quantity() : null, p.getPublishedAt());
        }
    }

    public record AdminProductDto(Long id, String sku, String slug, String name, String shortDescription,
            String description, String brand, BigDecimal price, BigDecimal discountPrice, BigDecimal finalPrice,
            CategoryRef category, ProductStatus status, boolean featured, BigDecimal averageRating, int reviewCount,
            int soldCount, int stockQuantity, int lowStockThreshold, StockStatus stockStatus, List<ImageDto> images,
            List<SpecDto> specifications, Instant createdAt, Instant updatedAt, Instant publishedAt) {

        public static AdminProductDto from(Product p, StockLevel stock) {
            StockLevel level = stock == null ? new StockLevel(0, 0) : stock;
            return new AdminProductDto(p.getId(), p.getSku(), p.getSlug(), p.getName(), p.getShortDescription(),
                    p.getDescription(), p.getBrand(), p.getPrice(), p.getDiscountPrice(), p.currentPrice(),
                    CategoryRef.from(p.getCategory()), p.getStatus(), p.isFeatured(), p.getAverageRating(),
                    p.getReviewCount(), p.getSoldCount(), level.quantity(), level.lowStockThreshold(),
                    level.status(), p.getImages().stream().map(ImageDto::from).toList(),
                    p.getSpecifications().stream().map(SpecDto::from).toList(), p.getCreatedAt(), p.getUpdatedAt(),
                    p.getPublishedAt());
        }
    }

    public record SpecRequest(@NotBlank @Size(max = 80) String name, @NotBlank @Size(max = 255) String value) {
    }

    /** Admin create/update payload. Explicit fields only, so clients cannot mass-assign ratings, sales, etc. */
    public record ProductRequest(
            @NotBlank @Size(max = 160) String name,
            @NotBlank @Pattern(regexp = "^[A-Z0-9][A-Z0-9\\-]{2,63}$", message = "SKU must be 3-64 upper-case letters, digits or dashes")
            String sku,
            @Size(max = 180) @Pattern(regexp = "^$|^[a-z0-9]+(?:-[a-z0-9]+)*$", message = "Slug must be kebab-case")
            String slug,
            @Size(max = 300) String shortDescription,
            @NotBlank @Size(max = 10_000) String description,
            @Size(max = 80) String brand,
            @NotNull @DecimalMin("0.01") @DecimalMax("999999.99") @Digits(integer = 10, fraction = 2) BigDecimal price,
            @DecimalMin("0.00") @DecimalMax("999999.99") @Digits(integer = 10, fraction = 2) BigDecimal discountPrice,
            @NotNull Long categoryId,
            @NotNull ProductStatus status,
            boolean featured,
            @Size(max = 30) List<@Valid SpecRequest> specifications,
            @Size(max = 10) List<@Pattern(regexp = CategoryDtos.IMAGE_URL_PATTERN) String> imageUrls,
            @Min(0) @Max(1_000_000) Integer initialStock,
            @Min(0) @Max(100_000) Integer lowStockThreshold) {
    }

    public record StatusRequest(@NotNull ProductStatus status) {
    }

    public record ImageUrlRequest(
            @NotBlank @Pattern(regexp = CategoryDtos.IMAGE_URL_PATTERN, message = "Image must be an https:// URL") String url,
            @Size(max = 200) String altText) {
    }

    public record ImageOrderRequest(@NotNull @Size(max = 20) List<Long> imageIds) {
    }

    public record SearchSuggestion(Long id, String slug, String name, BigDecimal finalPrice, String imageUrl,
            String categoryName) {
    }
}
