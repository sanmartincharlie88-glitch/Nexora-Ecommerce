package com.nexora.review;

import com.nexora.common.exception.ApiException;
import com.nexora.common.util.TextSanitizer;
import com.nexora.common.web.PageResponse;
import com.nexora.common.web.Pagination;
import com.nexora.order.OrderRepository;
import com.nexora.order.OrderStatus;
import com.nexora.product.Product;
import com.nexora.product.ProductRepository;
import com.nexora.product.ProductStatus;
import com.nexora.review.ReviewDtos.ReviewDto;
import com.nexora.review.ReviewDtos.ReviewRequest;
import com.nexora.review.ReviewDtos.ReviewSummary;
import com.nexora.review.ReviewDtos.Testimonial;
import com.nexora.user.User;
import com.nexora.user.UserRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.EnumSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class ReviewService {

    private static final EnumSet<OrderStatus> PURCHASED = EnumSet.of(OrderStatus.PAID, OrderStatus.PROCESSING,
            OrderStatus.SHIPPED, OrderStatus.DELIVERED);

    private final ReviewRepository reviews;
    private final ProductRepository products;
    private final UserRepository users;
    private final OrderRepository orders;

    @Transactional(readOnly = true)
    public PageResponse<ReviewDto> list(String productKey, String sort, Integer page, Integer size, Long viewerId) {
        Product product = resolvePublished(productKey);
        Sort order = switch (sort == null ? "" : sort) {
            case "highest" -> Sort.by(Sort.Direction.DESC, "rating").and(Sort.by(Sort.Direction.DESC, "createdAt"));
            case "lowest" -> Sort.by(Sort.Direction.ASC, "rating").and(Sort.by(Sort.Direction.DESC, "createdAt"));
            default -> Sort.by(Sort.Direction.DESC, "createdAt");
        };
        var result = reviews.findByProductId(product.getId(), Pagination.of(page, size, order.and(Sort.by("id"))));
        Map<Long, User> authors = users.findAllById(result.getContent().stream().map(Review::getUserId).toList())
                .stream().collect(Collectors.toMap(User::getId, Function.identity()));
        return PageResponse.from(result, r -> toDto(r, authors.get(r.getUserId()), viewerId));
    }

    @Transactional(readOnly = true)
    public ReviewSummary summary(String productKey) {
        Product product = resolvePublished(productKey);
        Map<Integer, Long> distribution = new LinkedHashMap<>();
        for (int star = 5; star >= 1; star--) {
            distribution.put(star, 0L);
        }
        reviews.distribution(product.getId())
                .forEach(row -> distribution.put(((Number) row[0]).intValue(), (Long) row[1]));
        return new ReviewSummary(product.getAverageRating(), product.getReviewCount(), distribution);
    }

    @Transactional
    public ReviewDto create(String productKey, Long userId, ReviewRequest request) {
        Product product = resolvePublished(productKey);
        if (reviews.existsByProductIdAndUserId(product.getId(), userId)) {
            throw ApiException.conflict("ALREADY_REVIEWED", "You've already reviewed this product — edit your review instead");
        }
        Review review = new Review();
        review.setProductId(product.getId());
        review.setUserId(userId);
        apply(review, request);
        review.setVerifiedPurchase(orders.hasPurchased(userId, product.getId(), PURCHASED));
        try {
            reviews.saveAndFlush(review);
        } catch (DataIntegrityViolationException e) {
            throw ApiException.conflict("ALREADY_REVIEWED", "You've already reviewed this product");
        }
        recalculate(product.getId());
        return toDto(review, users.findById(userId).orElse(null), userId);
    }

    @Transactional
    public ReviewDto update(Long reviewId, Long userId, ReviewRequest request) {
        Review review = reviews.findById(reviewId).filter(r -> r.getUserId().equals(userId))
                .orElseThrow(() -> ApiException.notFound("Review"));
        apply(review, request);
        recalculate(review.getProductId());
        return toDto(review, users.findById(userId).orElse(null), userId);
    }

    /** Authors can delete their own review; administrators can moderate any review. */
    @Transactional
    public void delete(Long reviewId, Long userId, boolean admin) {
        Review review = reviews.findById(reviewId).filter(r -> admin || r.getUserId().equals(userId))
                .orElseThrow(() -> ApiException.notFound("Review"));
        reviews.delete(review);
        reviews.flush();
        recalculate(review.getProductId());
    }

    @Transactional(readOnly = true)
    public List<Testimonial> featured(int limit) {
        List<Review> list = reviews.findFeatured(PageRequest.of(0, Math.max(1, Math.min(limit, 12))));
        Map<Long, User> authors = users.findAllById(list.stream().map(Review::getUserId).toList()).stream()
                .collect(Collectors.toMap(User::getId, Function.identity()));
        Map<Long, Product> productsById = products.findAllById(list.stream().map(Review::getProductId).toList())
                .stream().collect(Collectors.toMap(Product::getId, Function.identity()));
        return list.stream()
                .filter(r -> productsById.containsKey(r.getProductId())
                        && productsById.get(r.getProductId()).getStatus() == ProductStatus.PUBLISHED)
                .map(r -> new Testimonial(r.getId(), r.getRating(), r.getTitle(), r.getBody(),
                        displayName(authors.get(r.getUserId())), r.isVerifiedPurchase(),
                        productsById.get(r.getProductId()).getName(), productsById.get(r.getProductId()).getSlug(),
                        r.getCreatedAt()))
                .toList();
    }

    private void recalculate(Long productId) {
        Object[] agg = reviews.aggregate(productId).getFirst();
        BigDecimal avg = BigDecimal.valueOf(((Number) agg[0]).doubleValue()).setScale(2, RoundingMode.HALF_UP);
        products.updateRating(productId, avg, ((Number) agg[1]).intValue());
    }

    private void apply(Review review, ReviewRequest request) {
        review.setRating(request.rating());
        review.setTitle(TextSanitizer.plainText(request.title()));
        review.setBody(TextSanitizer.plainText(request.body()));
        if (review.getTitle().isBlank() || review.getBody().length() < 10) {
            throw ApiException.badRequest("INVALID_REVIEW", "Please write a short title and at least 10 characters");
        }
    }

    private Product resolvePublished(String key) {
        Product product = (key.matches("\\d{1,18}") ? products.findById(Long.valueOf(key)) : products.findBySlug(key))
                .orElseThrow(() -> ApiException.notFound("Product"));
        if (product.getStatus() != ProductStatus.PUBLISHED) {
            throw ApiException.notFound("Product");
        }
        return product;
    }

    private static ReviewDto toDto(Review r, User author, Long viewerId) {
        return new ReviewDto(r.getId(), r.getProductId(), r.getRating(), r.getTitle(), r.getBody(),
                displayName(author), r.isVerifiedPurchase(), viewerId != null && viewerId.equals(r.getUserId()),
                r.getCreatedAt(), r.getUpdatedAt());
    }

    /** "Ava T." — reviews never expose full surnames or e-mail addresses. */
    static String displayName(User user) {
        if (user == null) {
            return "Nexora customer";
        }
        String last = user.getLastName() == null || user.getLastName().isBlank() ? ""
                : " " + user.getLastName().charAt(0) + ".";
        return user.getFirstName() + last;
    }
}
