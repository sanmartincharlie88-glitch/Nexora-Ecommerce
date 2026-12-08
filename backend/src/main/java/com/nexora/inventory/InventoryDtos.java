package com.nexora.inventory;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;

public final class InventoryDtos {

    private InventoryDtos() {
    }

    public record InventoryRow(Long productId, String productName, String sku, String productStatus, int quantity,
            int lowStockThreshold, Instant updatedAt, int soldCount) {

        public StockStatus stockStatus() {
            return StockStatus.of(quantity, lowStockThreshold);
        }
    }

    public record InventoryRowDto(Long productId, String productName, String sku, String productStatus, int quantity,
            int lowStockThreshold, StockStatus stockStatus, int soldCount, Instant updatedAt) {

        public static InventoryRowDto from(InventoryRow row) {
            return new InventoryRowDto(row.productId(), row.productName(), row.sku(), row.productStatus(),
                    row.quantity(), row.lowStockThreshold(), row.stockStatus(), row.soldCount(), row.updatedAt());
        }
    }

    public record AdjustmentRequest(
            @NotNull InventoryTransactionType type,
            @NotNull @Min(-100_000) @Max(100_000) Integer quantity,
            @Size(max = 255) String note) {
    }

    public record ThresholdRequest(@NotNull @Min(0) @Max(100_000) Integer lowStockThreshold) {
    }

    public record TransactionDto(Long id, Long productId, InventoryTransactionType type, int quantityChange,
            int quantityAfter, String referenceType, String referenceId, String note, Long performedBy,
            Instant createdAt) {

        public static TransactionDto from(InventoryTransaction t) {
            return new TransactionDto(t.getId(), t.getProductId(), t.getType(), t.getQuantityChange(),
                    t.getQuantityAfter(), t.getReferenceType(), t.getReferenceId(), t.getNote(), t.getPerformedBy(),
                    t.getCreatedAt());
        }
    }

    public record StockLevel(int quantity, int lowStockThreshold) {

        public StockStatus status() {
            return StockStatus.of(quantity, lowStockThreshold);
        }
    }
}
