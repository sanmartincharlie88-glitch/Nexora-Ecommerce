package com.nexora.inventory;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/**
 * Stock is only mutated through guarded single-statement UPDATEs. The {@code quantity >= :qty} guard is
 * evaluated under the row lock InnoDB takes for the UPDATE, so two concurrent buyers can never both
 * take the last unit: the second UPDATE affects zero rows and the order is rejected.
 */
public interface InventoryRepository extends JpaRepository<Inventory, Long> {

    Optional<Inventory> findByProductId(Long productId);

    List<Inventory> findByProductIdIn(Collection<Long> productIds);

    @Modifying(flushAutomatically = true)
    @Query("""
            update Inventory i set i.quantity = i.quantity - :qty, i.version = i.version + 1, i.updatedAt = :now
            where i.productId = :productId and i.quantity >= :qty
            """)
    int decrementIfAvailable(@Param("productId") Long productId, @Param("qty") int qty, @Param("now") Instant now);

    @Modifying(flushAutomatically = true)
    @Query("""
            update Inventory i set i.quantity = i.quantity + :delta, i.version = i.version + 1, i.updatedAt = :now
            where i.productId = :productId and i.quantity + :delta >= 0
            """)
    int applyDelta(@Param("productId") Long productId, @Param("delta") int delta, @Param("now") Instant now);

    @Query("select i.quantity from Inventory i where i.productId = :productId")
    Optional<Integer> currentQuantity(@Param("productId") Long productId);

    @Query("""
            select new com.nexora.inventory.InventoryDtos$InventoryRow(
                p.id, p.name, p.sku, cast(p.status as string), i.quantity, i.lowStockThreshold, i.updatedAt, p.soldCount)
            from Inventory i join com.nexora.product.Product p on p.id = i.productId
            where (:q is null or lower(p.name) like lower(concat('%', :q, '%')) or lower(p.sku) like lower(concat('%', :q, '%')))
              and (:filter = 'ALL'
                   or (:filter = 'OUT' and i.quantity = 0)
                   or (:filter = 'LOW' and i.quantity > 0 and i.quantity <= i.lowStockThreshold)
                   or (:filter = 'ATTENTION' and i.quantity <= i.lowStockThreshold))
              and p.status <> com.nexora.product.ProductStatus.ARCHIVED
            """)
    Page<InventoryDtos.InventoryRow> search(@Param("q") String q, @Param("filter") String filter, Pageable pageable);

    @Query("""
            select count(i) from Inventory i join com.nexora.product.Product p on p.id = i.productId
            where i.quantity > 0 and i.quantity <= i.lowStockThreshold
              and p.status = com.nexora.product.ProductStatus.PUBLISHED
            """)
    long countLowStock();

    @Query("""
            select count(i) from Inventory i join com.nexora.product.Product p on p.id = i.productId
            where i.quantity = 0 and p.status = com.nexora.product.ProductStatus.PUBLISHED
            """)
    long countOutOfStock();
}
