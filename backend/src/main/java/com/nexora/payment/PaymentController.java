package com.nexora.payment;

import com.nexora.payment.PaymentDtos.CheckoutRequest;
import com.nexora.payment.PaymentDtos.CheckoutResponse;
import com.nexora.payment.PaymentDtos.PaymentDto;
import com.nexora.security.CurrentUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "Payments")
@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class PaymentController {

    private final PaymentService service;

    @Operation(summary = "Create a Stripe Checkout session for one of the caller's pending orders")
    @PostMapping("/payments/checkout")
    public CheckoutResponse checkout(@Valid @RequestBody CheckoutRequest request) {
        return service.startCheckout(CurrentUser.id(), request.orderId());
    }

    @Operation(summary = "Stripe webhook endpoint (signature-verified, idempotent)")
    @PostMapping("/payments/webhook")
    public ResponseEntity<Void> webhook(@RequestBody String payload,
            @RequestHeader(name = "Stripe-Signature", required = false) String signature) {
        service.handleWebhook(payload, signature == null ? "" : signature);
        return ResponseEntity.ok().build();
    }

    @Operation(summary = "Payment details (owner or admin)")
    @GetMapping("/payments/{id}")
    public PaymentDto get(@PathVariable Long id) {
        return service.get(id);
    }

    @Operation(summary = "Whether online payment is enabled in this environment")
    @GetMapping("/meta/payments")
    public Map<String, Object> status() {
        return Map.of("enabled", service.paymentsEnabled(), "provider", "stripe", "mode", "test");
    }
}
