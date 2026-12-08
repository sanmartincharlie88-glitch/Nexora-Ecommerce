package com.nexora.payment;

import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public final class PaymentDtos {

    private PaymentDtos() {
    }

    public record CheckoutRequest(@NotNull Long orderId) {
    }

    public record CheckoutResponse(Long paymentId, String sessionId, String checkoutUrl) {
    }

    public record RefundDto(Long id, BigDecimal amount, RefundStatus status, String reason, Instant createdAt) {

        static RefundDto from(Refund r) {
            return new RefundDto(r.getId(), r.getAmount(), r.getStatus(), r.getReason(), r.getCreatedAt());
        }
    }

    public record PaymentDto(Long id, Long orderId, String provider, PaymentStatus status, BigDecimal amount,
            BigDecimal amountRefunded, String currency, String failureReason, Instant createdAt, Instant updatedAt,
            List<RefundDto> refunds) {
    }

    public record RecentTransaction(Long paymentId, Long orderId, String orderNumber, String customerName,
            BigDecimal amount, String currency, PaymentStatus status, Instant createdAt) {
    }
}
