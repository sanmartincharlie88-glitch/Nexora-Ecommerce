package com.nexora.review;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.Map;

public final class ReviewDtos {

    private ReviewDtos() {
    }

    public record ReviewRequest(
            @NotNull @Min(1) @Max(5) Integer rating,
            @NotBlank @Size(min = 3, max = 120) String title,
            @NotBlank @Size(min = 10, max = 2000) String body) {
    }

    public record ReviewDto(Long id, Long productId, int rating, String title, String body, String authorName,
            boolean verifiedPurchase, boolean mine, Instant createdAt, Instant updatedAt) {
    }

    public record ReviewSummary(BigDecimal averageRating, long reviewCount, Map<Integer, Long> distribution) {
    }

    public record Testimonial(Long id, int rating, String title, String body, String authorName,
            boolean verifiedPurchase, String productName, String productSlug, Instant createdAt) {
    }
}
