package com.nexora.order;

import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface OrderRepository extends JpaRepository<Order, Long> {

    Optional<Order> findByIdAndUserId(Long id, Long userId);

    Optional<Order> findByOrderNumber(String orderNumber);

    Optional<Order> findByOrderNumberAndUserId(String orderNumber, Long userId);

    Page<Order> findByUserIdOrderByCreatedAtDesc(Long userId, Pageable pageable);

    Page<Order> findByUserIdAndStatusNotOrderByCreatedAtDesc(Long userId, OrderStatus excluded, Pageable pageable);

    /** Serialises webhook processing, expiry and admin actions on the same order. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select o from Order o where o.id = :id")
    Optional<Order> findByIdForUpdate(@Param("id") Long id);

    @Query("""
            select o from Order o
            where (:q is null or o.orderNumber like concat('%', :q, '%')
                   or lower(o.customerEmail) like lower(concat('%', :q, '%'))
                   or lower(o.customerName) like lower(concat('%', :q, '%')))
              and (:status is null or o.status = :status)
              and (:userId is null or o.userId = :userId)
              and o.createdAt >= :from and o.createdAt < :to
            """)
    Page<Order> search(@Param("q") String q, @Param("status") OrderStatus status, @Param("userId") Long userId,
            @Param("from") Instant from, @Param("to") Instant to, Pageable pageable);

    @Query("select o.id from Order o where o.status = com.nexora.order.OrderStatus.PENDING and o.expiresAt < :now order by o.expiresAt")
    List<Long> findExpiredPendingIds(@Param("now") Instant now, Pageable pageable);

    @Query("""
            select o.userId as userId, count(o) as orders, coalesce(sum(o.grandTotal), 0) as spent
            from Order o where o.userId in :userIds and o.status in :statuses group by o.userId
            """)
    List<CustomerOrderStats> statsByUser(@Param("userIds") Collection<Long> userIds,
            @Param("statuses") Collection<OrderStatus> statuses);

    long countByStatus(OrderStatus status);

    long countByStatusIn(Collection<OrderStatus> statuses);

    @Query("""
            select count(i) > 0 from OrderItem i
            where i.productId = :productId and i.order.userId = :userId and i.order.status in :statuses
            """)
    boolean hasPurchased(@Param("userId") Long userId, @Param("productId") Long productId,
            @Param("statuses") Collection<OrderStatus> statuses);

    @Query("select count(i) > 0 from OrderItem i where i.productId = :productId")
    boolean isProductOrdered(@Param("productId") Long productId);

    interface CustomerOrderStats {
        Long getUserId();

        long getOrders();

        java.math.BigDecimal getSpent();
    }
}
