package com.nexora.payment;

import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface PaymentRepository extends JpaRepository<Payment, Long> {

    List<Payment> findByOrderIdOrderByCreatedAtDesc(Long orderId);

    Optional<Payment> findByProviderSessionId(String sessionId);

    List<Payment> findByOrderIdAndStatus(Long orderId, PaymentStatus status);

    @Modifying
    @Query("""
            update Payment p set p.status = com.nexora.payment.PaymentStatus.EXPIRED, p.version = p.version + 1
            where p.orderId = :orderId and p.status = com.nexora.payment.PaymentStatus.PENDING
            """)
    int expireOpenForOrder(@Param("orderId") Long orderId);

    @Query("select p from Payment p order by p.createdAt desc, p.id desc")
    List<Payment> findRecent(Pageable pageable);
}
