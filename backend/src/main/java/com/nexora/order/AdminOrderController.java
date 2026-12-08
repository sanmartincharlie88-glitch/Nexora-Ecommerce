package com.nexora.order;

import com.nexora.common.web.PageResponse;
import com.nexora.order.OrderDtos.AdminOrderSummaryDto;
import com.nexora.order.OrderDtos.CancelRequest;
import com.nexora.order.OrderDtos.OrderDetailDto;
import com.nexora.order.OrderDtos.RefundRequest;
import com.nexora.order.OrderDtos.ShippingUpdateRequest;
import com.nexora.order.OrderDtos.UpdateStatusRequest;
import com.nexora.payment.PaymentService;
import com.nexora.security.CurrentUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.time.LocalDate;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "Admin · Orders")
@RestController
@RequestMapping("/api/v1/admin/orders")
@PreAuthorize("hasRole('ADMIN')")
@RequiredArgsConstructor
public class AdminOrderController {

    private final OrderService orderService;
    private final PaymentService paymentService;

    @Operation(summary = "Search orders by number, customer, status and date range")
    @GetMapping
    public PageResponse<AdminOrderSummaryDto> search(@RequestParam(required = false) String q,
            @RequestParam(required = false) OrderStatus status, @RequestParam(required = false) Long userId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) String sort, @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size) {
        return orderService.search(q, status, userId, from, to, sort, page, size);
    }

    @GetMapping("/{id}")
    public OrderDetailDto get(@PathVariable Long id) {
        return orderService.adminGet(id);
    }

    @Operation(summary = "Advance fulfilment status (validated state transition)")
    @PatchMapping("/{id}/status")
    public OrderDetailDto updateStatus(@PathVariable Long id, @Valid @RequestBody UpdateStatusRequest request) {
        return orderService.adminUpdateStatus(id, request, CurrentUser.id());
    }

    @PatchMapping("/{id}/shipping")
    public OrderDetailDto updateShipping(@PathVariable Long id, @Valid @RequestBody ShippingUpdateRequest request) {
        return orderService.adminUpdateShipping(id, request.carrier(), request.trackingNumber());
    }

    @Operation(summary = "Issue a full or partial Stripe refund")
    @PostMapping("/{id}/refund")
    public OrderDetailDto refund(@PathVariable Long id, @Valid @RequestBody RefundRequest request) {
        return paymentService.refund(id, request, CurrentUser.id(), false);
    }

    @Operation(summary = "Cancel an order: unpaid orders are released; paid orders are fully refunded and restocked")
    @PostMapping("/{id}/cancel")
    public OrderDetailDto cancel(@PathVariable Long id, @Valid @RequestBody(required = false) CancelRequest request) {
        String reason = request == null ? null : request.reason();
        OrderDetailDto current = orderService.adminGet(id);
        if (current.status() == OrderStatus.PENDING) {
            return orderService.adminUpdateStatus(id, new UpdateStatusRequest(OrderStatus.CANCELLED, reason, null, null),
                    CurrentUser.id());
        }
        return paymentService.refund(id, new RefundRequest(null, reason, true), CurrentUser.id(), true);
    }
}
