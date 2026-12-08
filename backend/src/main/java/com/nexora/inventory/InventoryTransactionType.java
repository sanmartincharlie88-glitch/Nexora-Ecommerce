package com.nexora.inventory;

public enum InventoryTransactionType {
    /** Opening balance when a product is created. */
    INITIAL,
    /** Goods received. */
    RESTOCK,
    /** Stock committed to a customer order. */
    SALE,
    /** Reservation returned to stock because an unpaid order was cancelled or expired. */
    RELEASE,
    /** Goods returned after a refund. */
    RETURN,
    /** Manual correction after a stock count (positive or negative). */
    ADJUSTMENT,
    /** Written off as damaged or lost. */
    DAMAGE
}
