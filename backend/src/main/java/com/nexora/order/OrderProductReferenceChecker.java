package com.nexora.order;

import com.nexora.product.OrderReferenceChecker;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@RequiredArgsConstructor
class OrderProductReferenceChecker implements OrderReferenceChecker {

    private final OrderRepository orders;

    @Override
    @Transactional(readOnly = true)
    public boolean isReferencedByOrders(Long productId) {
        return orders.isProductOrdered(productId);
    }
}
