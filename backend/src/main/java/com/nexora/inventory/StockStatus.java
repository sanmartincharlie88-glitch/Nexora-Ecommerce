package com.nexora.inventory;

public enum StockStatus {
    IN_STOCK,
    LOW_STOCK,
    OUT_OF_STOCK;

    public static StockStatus of(int quantity, int threshold) {
        if (quantity <= 0) {
            return OUT_OF_STOCK;
        }
        return quantity <= threshold ? LOW_STOCK : IN_STOCK;
    }
}
