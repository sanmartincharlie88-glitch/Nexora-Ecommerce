package com.nexora.review;

import com.nexora.common.web.PageResponse;
import com.nexora.review.ReviewDtos.ReviewDto;
import com.nexora.review.ReviewDtos.ReviewRequest;
import com.nexora.review.ReviewDtos.ReviewSummary;
import com.nexora.review.ReviewDtos.Testimonial;
import com.nexora.security.CurrentUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "Reviews")
@RestController
@RequiredArgsConstructor
public class ReviewController {

    private final ReviewService service;

    @Operation(summary = "Reviews for a product (sort: newest | highest | lowest)")
    @GetMapping("/api/v1/products/{productId}/reviews")
    public PageResponse<ReviewDto> list(@PathVariable String productId, @RequestParam(required = false) String sort,
            @RequestParam(required = false) Integer page, @RequestParam(required = false) Integer size) {
        return service.list(productId, sort, page, size, viewerId());
    }

    @Operation(summary = "Rating average and star distribution")
    @GetMapping("/api/v1/products/{productId}/reviews/summary")
    public ReviewSummary summary(@PathVariable String productId) {
        return service.summary(productId);
    }

    @Operation(summary = "Write a review (one per customer per product)")
    @PostMapping("/api/v1/products/{productId}/reviews")
    @ResponseStatus(HttpStatus.CREATED)
    public ReviewDto create(@PathVariable String productId, @Valid @RequestBody ReviewRequest request) {
        return service.create(productId, CurrentUser.id(), request);
    }

    @PutMapping("/api/v1/reviews/{id}")
    public ReviewDto update(@PathVariable Long id, @Valid @RequestBody ReviewRequest request) {
        return service.update(id, CurrentUser.id(), request);
    }

    @DeleteMapping("/api/v1/reviews/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        service.delete(id, CurrentUser.id(), CurrentUser.isAdmin());
        return ResponseEntity.noContent().build();
    }

    @Operation(summary = "Highly rated recent reviews, used as homepage testimonials")
    @GetMapping("/api/v1/reviews/featured")
    public List<Testimonial> featured(@RequestParam(defaultValue = "6") int limit) {
        return service.featured(limit);
    }

    private static Long viewerId() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        return auth != null && auth.getPrincipal() instanceof Jwt jwt ? Long.valueOf(jwt.getSubject()) : null;
    }
}
