package com.nexora.inventory;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface InventoryTransactionRepository extends JpaRepository<InventoryTransaction, Long> {

    Page<InventoryTransaction> findByProductIdOrderByCreatedAtDescIdDesc(Long productId, Pageable pageable);

    Page<InventoryTransaction> findAllByOrderByCreatedAtDescIdDesc(Pageable pageable);
}
