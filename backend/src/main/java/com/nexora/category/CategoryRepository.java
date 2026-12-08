package com.nexora.category;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CategoryRepository extends JpaRepository<Category, Long> {

    List<Category> findAllByOrderBySortOrderAscNameAsc();

    List<Category> findByActiveTrueOrderBySortOrderAscNameAsc();

    Optional<Category> findBySlug(String slug);

    List<Category> findByParentId(Long parentId);

    boolean existsBySlug(String slug);

    boolean existsByNameIgnoreCase(String name);
}
