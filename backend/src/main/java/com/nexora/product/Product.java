package com.nexora.product;

import com.nexora.category.Category;
import com.nexora.common.entity.BaseEntity;
import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.BatchSize;

@Getter
@Setter
@Entity
@Table(name = "products")
public class Product extends BaseEntity {

    @Column(nullable = false, unique = true, length = 64)
    private String sku;

    @Column(nullable = false, unique = true, length = 180)
    private String slug;

    @Column(nullable = false, length = 160)
    private String name;

    @Column(name = "short_description", length = 300)
    private String shortDescription;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String description;

    @Column(length = 80)
    private String brand;

    @Column(nullable = false, precision = 12, scale = 2)
    private BigDecimal price;

    @Column(name = "discount_price", precision = 12, scale = 2)
    private BigDecimal discountPrice;

    /** Database-generated COALESCE(discount_price, price); read-only, used for indexed filtering/sorting. */
    @Setter(lombok.AccessLevel.NONE)
    @Column(name = "effective_price", insertable = false, updatable = false, precision = 12, scale = 2)
    private BigDecimal effectivePrice;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "category_id", nullable = false)
    private Category category;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private ProductStatus status = ProductStatus.DRAFT;

    @Column(nullable = false)
    private boolean featured;

    @Column(name = "average_rating", nullable = false, precision = 3, scale = 2)
    private BigDecimal averageRating = BigDecimal.ZERO;

    @Column(name = "review_count", nullable = false)
    private int reviewCount;

    @Column(name = "sold_count", nullable = false)
    private int soldCount;

    @Column(name = "published_at")
    private Instant publishedAt;

    @Version
    private long version;

    @BatchSize(size = 50)
    @OneToMany(mappedBy = "product", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("sortOrder ASC, id ASC")
    private List<ProductImage> images = new ArrayList<>();

    @BatchSize(size = 50)
    @OneToMany(mappedBy = "product", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("sortOrder ASC, id ASC")
    private List<ProductSpecification> specifications = new ArrayList<>();

    /** The price a customer pays today, always computed server-side. */
    public BigDecimal currentPrice() {
        return discountPrice != null ? discountPrice : price;
    }

    public Integer discountPercent() {
        if (discountPrice == null || price.signum() == 0) {
            return null;
        }
        return price.subtract(discountPrice).multiply(BigDecimal.valueOf(100))
                .divide(price, 0, RoundingMode.HALF_UP).intValue();
    }

    public String primaryImageUrl() {
        return images.isEmpty() ? null : images.getFirst().getUrl();
    }

    public boolean isPurchasable() {
        return status == ProductStatus.PUBLISHED;
    }
}
