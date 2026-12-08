package com.nexora.product;

/**
 * Port implemented by the order module so the product module can ask "has this product been sold?"
 * without depending on order internals (dependency inversion between modules).
 */
public interface OrderReferenceChecker {

    boolean isReferencedByOrders(Long productId);
}
