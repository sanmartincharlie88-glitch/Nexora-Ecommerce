package com.nexora.order;

import com.nexora.cart.DeliveryMethod;
import com.nexora.user.UserDtos.AddressRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Set;

public final class OrderDtos {

    private OrderDtos() {
    }

    /** Either an saved address id or a full address must be supplied. Prices are never accepted. */
    public record CreateOrderRequest(
            Long addressId,
            @Valid AddressRequest shippingAddress,
            @NotNull DeliveryMethod deliveryMethod,
            @Size(max = 32) @Pattern(regexp = "^[0-9+()\\-\\s]*$", message = "Invalid phone number") String phone,
            @Size(max = 500) String customerNote,
            boolean saveAddress) {
    }

    public record OrderItemDto(Long productId, String name, String sku, String imageUrl, BigDecimal unitPrice,
            int quantity, BigDecimal lineTotal) {

        static OrderItemDto from(OrderItem i) {
            return new OrderItemDto(i.getProductId(), i.getProductName(), i.getProductSku(), i.getImageUrl(),
                    i.getUnitPrice(), i.getQuantity(), i.getLineTotal());
        }
    }

    public record ShippingAddressDto(String fullName, String line1, String line2, String city, String state,
            String postalCode, String country, String phone) {

        static ShippingAddressDto from(Order o) {
            return new ShippingAddressDto(o.getShipFullName(), o.getShipLine1(), o.getShipLine2(), o.getShipCity(),
                    o.getShipState(), o.getShipPostalCode(), o.getShipCountry(), o.getShipPhone());
        }
    }

    public record StatusEventDto(OrderStatus status, String note, Instant at) {
    }

    public record PaymentSummaryDto(Long id, String status, BigDecimal amount, BigDecimal amountRefunded,
            String provider, Instant createdAt) {
    }

    public record OrderSummaryDto(Long id, String orderNumber, OrderStatus status, int itemCount,
            BigDecimal grandTotal, String currency, String previewImage, String previewName, Instant createdAt) {

        public static OrderSummaryDto from(Order o) {
            OrderItem first = o.getItems().isEmpty() ? null : o.getItems().getFirst();
            return new OrderSummaryDto(o.getId(), o.getOrderNumber(), o.getStatus(), o.itemCount(), o.getGrandTotal(),
                    o.getCurrency(), first == null ? null : first.getImageUrl(),
                    first == null ? null : first.getProductName(), o.getCreatedAt());
        }
    }

    public record OrderDetailDto(Long id, String orderNumber, OrderStatus status, List<OrderItemDto> items,
            BigDecimal subtotal, BigDecimal discountTotal, BigDecimal shippingTotal, BigDecimal taxTotal,
            BigDecimal grandTotal, String currency, String couponCode, ShippingAddressDto shippingAddress,
            DeliveryMethod deliveryMethod, String customerName, String customerEmail, String customerPhone,
            String carrier, String trackingNumber, String customerNote, String cancellationReason,
            List<StatusEventDto> timeline, List<PaymentSummaryDto> payments, Instant expiresAt, Instant paidAt,
            Instant shippedAt, Instant deliveredAt, Instant cancelledAt, Instant createdAt, boolean canCancel,
            boolean canPay, Long userId, Set<OrderStatus> allowedTransitions) {
    }

    public record AdminOrderSummaryDto(Long id, String orderNumber, OrderStatus status, Long userId,
            String customerName, String customerEmail, int itemCount, BigDecimal grandTotal, String currency,
            Instant createdAt, Instant paidAt) {

        public static AdminOrderSummaryDto from(Order o) {
            return new AdminOrderSummaryDto(o.getId(), o.getOrderNumber(), o.getStatus(), o.getUserId(),
                    o.getCustomerName(), o.getCustomerEmail(), o.itemCount(), o.getGrandTotal(), o.getCurrency(),
                    o.getCreatedAt(), o.getPaidAt());
        }
    }

    public record UpdateStatusRequest(@NotNull OrderStatus status, @Size(max = 255) String note,
            @Size(max = 60) String carrier, @Size(max = 100) String trackingNumber) {
    }

    public record ShippingUpdateRequest(@Size(max = 60) String carrier, @Size(max = 100) String trackingNumber) {
    }

    public record CancelRequest(@Size(max = 255) String reason) {
    }

    public record RefundRequest(
            @DecimalMin("0.01") @Digits(integer = 10, fraction = 2) BigDecimal amount,
            @Size(max = 255) String reason,
            boolean restock) {
    }
}
