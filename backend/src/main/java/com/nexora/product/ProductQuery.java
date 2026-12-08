package com.nexora.product;

import java.math.BigDecimal;

/** Public catalogue filter/sort parameters, bound from query-string parameters. */
public record ProductQuery(
        String q,
        String category,
        BigDecimal minPrice,
        BigDecimal maxPrice,
        Double minRating,
        Boolean inStock,
        Boolean onSale,
        Boolean featured,
        String sort,
        Integer page,
        Integer size) {
}
