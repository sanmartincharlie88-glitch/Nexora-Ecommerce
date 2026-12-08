package com.nexora.review;

import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ReviewRepository extends JpaRepository<Review, Long> {

    Page<Review> findByProductId(Long productId, Pageable pageable);

    Optional<Review> findByProductIdAndUserId(Long productId, Long userId);

    boolean existsByProductIdAndUserId(Long productId, Long userId);

    @Query("select coalesce(avg(r.rating), 0), count(r) from Review r where r.productId = :productId")
    List<Object[]> aggregate(@Param("productId") Long productId);

    @Query("select r.rating, count(r) from Review r where r.productId = :productId group by r.rating")
    List<Object[]> distribution(@Param("productId") Long productId);

    @Query("""
            select r from Review r
            where r.rating >= 4 and length(r.body) >= 60
            order by r.verifiedPurchase desc, r.createdAt desc
            """)
    List<Review> findFeatured(Pageable pageable);
}
