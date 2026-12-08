package com.nexora.order;

import com.nexora.common.web.PageResponse;
import com.nexora.order.OrderDtos.CancelRequest;
import com.nexora.order.OrderDtos.CreateOrderRequest;
import com.nexora.order.OrderDtos.OrderDetailDto;
import com.nexora.order.OrderDtos.OrderSummaryDto;
import com.nexora.security.CurrentUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Customer order endpoints. Lookups are always scoped to the caller; other users' orders return 404. */
@Tag(name = "Orders")
@RestController
@RequestMapping("/api/v1/orders")
@RequiredArgsConstructor
public class OrderController {

    private final OrderService service;

    @Operation(summary = "Place an order from the current cart (prices are recalculated server-side)")
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public OrderDetailDto create(@Valid @RequestBody CreateOrderRequest request) {
        return service.create(CurrentUser.id(), request);
    }

    @Operation(summary = "The signed-in customer's order history")
    @GetMapping
    public PageResponse<OrderSummaryDto> list(@RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size) {
        return service.listMine(CurrentUser.id(), page, size);
    }

    @GetMapping("/{id}")
    public OrderDetailDto get(@PathVariable Long id) {
        return service.getMine(CurrentUser.id(), id);
    }

    @GetMapping("/number/{orderNumber}")
    public OrderDetailDto getByNumber(@PathVariable String orderNumber) {
        return service.getMineByNumber(CurrentUser.id(), orderNumber);
    }

    @Operation(summary = "Cancel an unpaid order")
    @PostMapping("/{id}/cancel")
    public OrderDetailDto cancel(@PathVariable Long id, @Valid @RequestBody(required = false) CancelRequest request) {
        return service.cancelMine(CurrentUser.id(), id, request == null ? null : request.reason());
    }
}
