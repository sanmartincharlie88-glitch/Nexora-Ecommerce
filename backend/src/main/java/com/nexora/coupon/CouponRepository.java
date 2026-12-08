package com.nexora.coupon;

import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface CouponRepository extends JpaRepository<Coupon, Long> {

    Optional<Coupon> findByCodeIgnoreCase(String code);

    boolean existsByCodeIgnoreCase(String code);

    Page<Coupon> findAllByOrderByCreatedAtDesc(Pageable pageable);

    /** Atomic redemption: fails (0 rows) once the usage limit is reached, even under concurrency. */
    @Modifying(flushAutomatically = true)
    @Query("""
            update Coupon c set c.timesUsed = c.timesUsed + 1
            where c.id = :id and (c.usageLimit is null or c.timesUsed < c.usageLimit)
            """)
    int redeem(@Param("id") Long id);

    @Modifying(flushAutomatically = true)
    @Query("update Coupon c set c.timesUsed = c.timesUsed - 1 where c.id = :id and c.timesUsed > 0")
    int release(@Param("id") Long id);
}
