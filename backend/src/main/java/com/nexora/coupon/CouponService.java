package com.nexora.coupon;

import com.nexora.audit.AuditAction;
import com.nexora.audit.AuditService;
import com.nexora.common.exception.ApiException;
import com.nexora.common.util.Money;
import com.nexora.common.util.TextSanitizer;
import com.nexora.common.web.PageResponse;
import com.nexora.common.web.Pagination;
import com.nexora.coupon.CouponDtos.CouponDto;
import com.nexora.coupon.CouponDtos.CouponRequest;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.util.Locale;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** Coupon validation and discount maths. Discounts never exceed the merchandise subtotal. */
@Service
@RequiredArgsConstructor
public class CouponService {

    private final CouponRepository coupons;
    private final AuditService audit;
    private final Clock clock;

    @Transactional(readOnly = true)
    public Coupon validate(String code, BigDecimal subtotal) {
        if (code == null || code.isBlank()) {
            throw invalid("Enter a discount code");
        }
        Coupon coupon = coupons.findByCodeIgnoreCase(code.trim()).orElseThrow(() -> invalid("This code isn't valid"));
        return validate(coupon, subtotal);
    }

    public Coupon validate(Coupon coupon, BigDecimal subtotal) {
        Instant now = Instant.now(clock);
        if (!coupon.isActive()) {
            throw invalid("This code isn't valid");
        }
        if (coupon.getStartsAt() != null && coupon.getStartsAt().isAfter(now)) {
            throw invalid("This code isn't active yet");
        }
        if (coupon.getExpiresAt() != null && coupon.getExpiresAt().isBefore(now)) {
            throw invalid("This code has expired");
        }
        if (coupon.getUsageLimit() != null && coupon.getTimesUsed() >= coupon.getUsageLimit()) {
            throw invalid("This code has reached its usage limit");
        }
        if (coupon.getMinOrderAmount() != null && subtotal.compareTo(coupon.getMinOrderAmount()) < 0) {
            throw invalid("Spend $" + coupon.getMinOrderAmount().toPlainString() + " or more to use this code");
        }
        return coupon;
    }

    public BigDecimal discountFor(Coupon coupon, BigDecimal subtotal) {
        BigDecimal discount = switch (coupon.getDiscountType()) {
            case PERCENTAGE -> Money.percentOf(subtotal, coupon.getDiscountValue().min(BigDecimal.valueOf(100)));
            case FIXED_AMOUNT -> coupon.getDiscountValue();
        };
        if (coupon.getMaxDiscountAmount() != null) {
            discount = discount.min(coupon.getMaxDiscountAmount());
        }
        return Money.scale(discount.min(subtotal).max(BigDecimal.ZERO));
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void redeem(Long couponId) {
        if (coupons.redeem(couponId) == 0) {
            throw invalid("This code has reached its usage limit");
        }
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void release(Long couponId) {
        if (couponId != null) {
            coupons.release(couponId);
        }
    }

    @Transactional(readOnly = true)
    public PageResponse<CouponDto> list(Integer page, Integer size) {
        return PageResponse.from(coupons.findAllByOrderByCreatedAtDesc(Pagination.of(page, size, null)),
                CouponDto::from);
    }

    @Transactional
    public CouponDto create(CouponRequest request) {
        if (coupons.existsByCodeIgnoreCase(request.code())) {
            throw ApiException.conflict("COUPON_EXISTS", "A coupon with this code already exists");
        }
        Coupon coupon = new Coupon();
        apply(coupon, request);
        coupons.save(coupon);
        audit.success(AuditAction.COUPON_CHANGED, "coupon", coupon.getId(), "created " + coupon.getCode());
        return CouponDto.from(coupon);
    }

    @Transactional
    public CouponDto update(Long id, CouponRequest request) {
        Coupon coupon = coupons.findById(id).orElseThrow(() -> ApiException.notFound("Coupon"));
        if (!coupon.getCode().equalsIgnoreCase(request.code()) && coupons.existsByCodeIgnoreCase(request.code())) {
            throw ApiException.conflict("COUPON_EXISTS", "A coupon with this code already exists");
        }
        apply(coupon, request);
        audit.success(AuditAction.COUPON_CHANGED, "coupon", id, "updated " + coupon.getCode());
        return CouponDto.from(coupon);
    }

    /** Coupons that were used are deactivated rather than deleted so historical orders stay consistent. */
    @Transactional
    public void delete(Long id) {
        Coupon coupon = coupons.findById(id).orElseThrow(() -> ApiException.notFound("Coupon"));
        if (coupon.getTimesUsed() > 0) {
            coupon.setActive(false);
        } else {
            coupons.delete(coupon);
        }
        audit.success(AuditAction.COUPON_CHANGED, "coupon", id, "removed " + coupon.getCode());
    }

    private void apply(Coupon coupon, CouponRequest r) {
        if (r.discountType() == DiscountType.PERCENTAGE && r.discountValue().compareTo(BigDecimal.valueOf(100)) > 0) {
            throw ApiException.badRequest("INVALID_COUPON", "Percentage discounts cannot exceed 100%");
        }
        if (r.startsAt() != null && r.expiresAt() != null && !r.expiresAt().isAfter(r.startsAt())) {
            throw ApiException.badRequest("INVALID_COUPON", "Expiry must be after the start date");
        }
        coupon.setCode(r.code().trim().toUpperCase(Locale.ROOT));
        coupon.setDescription(TextSanitizer.plainText(r.description()));
        coupon.setDiscountType(r.discountType());
        coupon.setDiscountValue(r.discountValue());
        coupon.setMinOrderAmount(r.minOrderAmount());
        coupon.setMaxDiscountAmount(r.maxDiscountAmount());
        coupon.setStartsAt(r.startsAt());
        coupon.setExpiresAt(r.expiresAt());
        coupon.setUsageLimit(r.usageLimit());
        coupon.setActive(r.active());
    }

    private static ApiException invalid(String message) {
        return ApiException.unprocessable("COUPON_INVALID", message);
    }
}
