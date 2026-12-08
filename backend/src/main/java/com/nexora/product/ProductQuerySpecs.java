package com.nexora.product;

import com.nexora.inventory.Inventory;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Subquery;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Locale;
import org.springframework.data.jpa.domain.Specification;

/** Builds type-safe, fully parameterised Criteria predicates for catalogue filtering (no string SQL). */
public final class ProductQuerySpecs {

    private ProductQuerySpecs() {
    }

    public static Specification<Product> matching(ProductQuery query, Collection<ProductStatus> statuses,
            Collection<Long> categoryIds) {
        return (root, cq, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (statuses != null && !statuses.isEmpty()) {
                predicates.add(root.get("status").in(statuses));
            }
            if (categoryIds != null) {
                predicates.add(root.get("category").get("id").in(categoryIds));
            }
            if (query.q() != null && !query.q().isBlank()) {
                String like = "%" + escape(query.q().trim().toLowerCase(Locale.ROOT)) + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("name")), like, '\\'),
                        cb.like(cb.lower(root.get("brand")), like, '\\'),
                        cb.like(cb.lower(root.get("shortDescription")), like, '\\'),
                        cb.like(cb.lower(root.get("sku")), like, '\\')));
            }
            if (query.minPrice() != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("effectivePrice"), query.minPrice()));
            }
            if (query.maxPrice() != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("effectivePrice"), query.maxPrice()));
            }
            if (query.minRating() != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("averageRating"),
                        BigDecimal.valueOf(query.minRating())));
            }
            if (Boolean.TRUE.equals(query.onSale())) {
                predicates.add(cb.isNotNull(root.get("discountPrice")));
            }
            if (Boolean.TRUE.equals(query.featured())) {
                predicates.add(cb.isTrue(root.get("featured")));
            }
            if (Boolean.TRUE.equals(query.inStock())) {
                Subquery<Long> inStock = cq.subquery(Long.class);
                var inv = inStock.from(Inventory.class);
                inStock.select(inv.get("productId")).where(cb.greaterThan(inv.get("quantity"), 0));
                predicates.add(root.get("id").in(inStock));
            }
            return cb.and(predicates.toArray(Predicate[]::new));
        };
    }

    private static String escape(String input) {
        return input.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }
}
