package com.nexora.product;

import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ProductRepository extends JpaRepository<Product, Long>, JpaSpecificationExecutor<Product> {

    @Override
    @EntityGraph(attributePaths = "category")
    Page<Product> findAll(Specification<Product> spec, Pageable pageable);

    @EntityGraph(attributePaths = "category")
    Optional<Product> findBySlug(String slug);

    @EntityGraph(attributePaths = "category")
    Optional<Product> findWithCategoryById(Long id);

    boolean existsBySku(String sku);

    boolean existsBySlug(String slug);

    boolean existsByCategoryId(Long categoryId);

    long countByStatusNot(ProductStatus status);

    @Query("select p.category.id, count(p) from Product p where p.status = com.nexora.product.ProductStatus.PUBLISHED group by p.category.id")
    List<Object[]> countPublishedByCategory();

    @EntityGraph(attributePaths = "category")
    List<Product> findTop8ByCategoryIdAndStatusAndIdNotOrderBySoldCountDesc(Long categoryId, ProductStatus status,
            Long id);

    @Modifying
    @Query("update Product p set p.soldCount = p.soldCount + :qty where p.id = :id")
    int incrementSoldCount(@Param("id") Long id, @Param("qty") int qty);

    @Modifying
    @Query("update Product p set p.averageRating = :avg, p.reviewCount = :count where p.id = :id")
    int updateRating(@Param("id") Long id, @Param("avg") java.math.BigDecimal avg, @Param("count") int count);
}
