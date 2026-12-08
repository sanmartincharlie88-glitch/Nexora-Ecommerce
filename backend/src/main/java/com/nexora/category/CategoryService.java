package com.nexora.category;

import com.nexora.audit.AuditAction;
import com.nexora.audit.AuditService;
import com.nexora.category.CategoryDtos.CategoryDto;
import com.nexora.category.CategoryDtos.CategoryRequest;
import com.nexora.common.exception.ApiException;
import com.nexora.common.util.Slugs;
import com.nexora.common.util.TextSanitizer;
import com.nexora.product.ProductRepository;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class CategoryService {

    private final CategoryRepository categories;
    private final ProductRepository products;
    private final AuditService audit;

    @Transactional(readOnly = true)
    public List<CategoryDto> list(boolean includeInactive) {
        Map<Long, Long> counts = products.countPublishedByCategory().stream()
                .collect(Collectors.toMap(row -> (Long) row[0], row -> (Long) row[1]));
        List<Category> all = includeInactive ? categories.findAllByOrderBySortOrderAscNameAsc()
                : categories.findByActiveTrueOrderBySortOrderAscNameAsc();
        // A category's count includes its descendants, matching how catalogue filtering works.
        Map<Long, List<Long>> children = all.stream().filter(c -> c.getParentId() != null)
                .collect(Collectors.groupingBy(Category::getParentId,
                        Collectors.mapping(Category::getId, Collectors.toList())));
        return all.stream().map(c -> CategoryDto.from(c, subtreeCount(c.getId(), counts, children, 0))).toList();
    }

    private static long subtreeCount(Long id, Map<Long, Long> counts, Map<Long, List<Long>> children, int depth) {
        if (depth > 16) {
            return 0; // defensive: category trees are shallow and acyclic
        }
        long total = counts.getOrDefault(id, 0L);
        for (Long child : children.getOrDefault(id, List.of())) {
            total += subtreeCount(child, counts, children, depth + 1);
        }
        return total;
    }

    @Transactional(readOnly = true)
    public CategoryDto get(String idOrSlug) {
        Category category = resolve(idOrSlug);
        if (!category.isActive()) {
            throw ApiException.notFound("Category");
        }
        return CategoryDto.from(category, 0);
    }

    /** Ids of the category and all its descendants, used for catalogue filtering. */
    @Transactional(readOnly = true)
    public List<Long> selfAndDescendantIds(String idOrSlug) {
        Category root = resolve(idOrSlug);
        List<Long> ids = new ArrayList<>();
        collect(root.getId(), ids, 0);
        return ids;
    }

    @Transactional
    public CategoryDto create(CategoryRequest request) {
        if (categories.existsByNameIgnoreCase(request.name().trim())) {
            throw ApiException.conflict("CATEGORY_EXISTS", "A category with this name already exists");
        }
        Category category = new Category();
        apply(category, request);
        categories.save(category);
        audit.success(AuditAction.CATEGORY_CHANGED, "category", category.getId(), "created " + category.getSlug());
        return CategoryDto.from(category, 0);
    }

    @Transactional
    public CategoryDto update(Long id, CategoryRequest request) {
        Category category = categories.findById(id).orElseThrow(() -> ApiException.notFound("Category"));
        if (request.parentId() != null && request.parentId().equals(id)) {
            throw ApiException.badRequest("INVALID_PARENT", "A category cannot be its own parent");
        }
        apply(category, request);
        audit.success(AuditAction.CATEGORY_CHANGED, "category", id, "updated " + category.getSlug());
        return CategoryDto.from(category, 0);
    }

    @Transactional
    public void delete(Long id) {
        Category category = categories.findById(id).orElseThrow(() -> ApiException.notFound("Category"));
        if (products.existsByCategoryId(id)) {
            throw ApiException.conflict("CATEGORY_IN_USE",
                    "This category still has products. Move or archive them, or deactivate the category instead.");
        }
        categories.findByParentId(id).forEach(child -> child.setParentId(null));
        categories.delete(category);
        audit.success(AuditAction.CATEGORY_CHANGED, "category", id, "deleted " + category.getSlug());
    }

    public Category resolve(String idOrSlug) {
        if (idOrSlug != null && idOrSlug.matches("\\d{1,18}")) {
            return categories.findById(Long.valueOf(idOrSlug)).orElseThrow(() -> ApiException.notFound("Category"));
        }
        return categories.findBySlug(idOrSlug).orElseThrow(() -> ApiException.notFound("Category"));
    }

    private void collect(Long id, List<Long> ids, int depth) {
        if (depth > 5 || ids.contains(id)) {
            return;
        }
        ids.add(id);
        categories.findByParentId(id).forEach(child -> collect(child.getId(), ids, depth + 1));
    }

    private void apply(Category category, CategoryRequest request) {
        String slug = request.slug() == null || request.slug().isBlank() ? Slugs.slugify(request.name())
                : request.slug();
        if (!slug.equals(category.getSlug()) && categories.existsBySlug(slug)) {
            throw ApiException.conflict("SLUG_IN_USE", "Another category already uses this slug");
        }
        if (request.parentId() != null && !categories.existsById(request.parentId())) {
            throw ApiException.badRequest("INVALID_PARENT", "Parent category does not exist");
        }
        category.setName(TextSanitizer.plainText(request.name()));
        category.setSlug(slug);
        category.setDescription(TextSanitizer.plainText(request.description()));
        category.setImageUrl(request.imageUrl());
        category.setParentId(Objects.equals(request.parentId(), category.getId()) ? null : request.parentId());
        category.setSortOrder(request.sortOrder());
        category.setActive(request.active());
    }
}
