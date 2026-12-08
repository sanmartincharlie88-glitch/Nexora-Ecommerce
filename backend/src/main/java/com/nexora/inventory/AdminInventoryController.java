package com.nexora.inventory;

import com.nexora.common.web.PageResponse;
import com.nexora.inventory.InventoryDtos.AdjustmentRequest;
import com.nexora.inventory.InventoryDtos.InventoryRowDto;
import com.nexora.inventory.InventoryDtos.StockLevel;
import com.nexora.inventory.InventoryDtos.ThresholdRequest;
import com.nexora.inventory.InventoryDtos.TransactionDto;
import com.nexora.security.CurrentUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "Admin · Inventory")
@RestController
@RequestMapping("/api/v1/admin/inventory")
@PreAuthorize("hasRole('ADMIN')")
@RequiredArgsConstructor
public class AdminInventoryController {

    private final InventoryService service;

    @Operation(summary = "Stock levels with LOW / OUT / ATTENTION filters")
    @GetMapping
    public PageResponse<InventoryRowDto> list(@RequestParam(required = false) String q,
            @RequestParam(defaultValue = "ALL") String status, @RequestParam(required = false) String sort,
            @RequestParam(required = false) Integer page, @RequestParam(required = false) Integer size) {
        return service.search(q, status, page, size, sort);
    }

    @GetMapping("/summary")
    public Map<String, Long> summary() {
        return Map.of("lowStock", service.lowStockCount(), "outOfStock", service.outOfStockCount());
    }

    @Operation(summary = "Apply a stock adjustment (RESTOCK, RETURN, DAMAGE or signed ADJUSTMENT)")
    @PostMapping("/{productId}/adjustments")
    public StockLevel adjust(@PathVariable Long productId, @Valid @RequestBody AdjustmentRequest request) {
        return service.adjust(productId, request, CurrentUser.id());
    }

    @PatchMapping("/{productId}/threshold")
    public StockLevel threshold(@PathVariable Long productId, @Valid @RequestBody ThresholdRequest request) {
        return service.updateThreshold(productId, request.lowStockThreshold());
    }

    @Operation(summary = "Inventory ledger for one product")
    @GetMapping("/{productId}/transactions")
    public PageResponse<TransactionDto> productHistory(@PathVariable Long productId,
            @RequestParam(required = false) Integer page, @RequestParam(required = false) Integer size) {
        return service.history(productId, page, size);
    }

    @Operation(summary = "Inventory ledger across all products")
    @GetMapping("/transactions")
    public PageResponse<TransactionDto> history(@RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size) {
        return service.history(null, page, size);
    }
}
