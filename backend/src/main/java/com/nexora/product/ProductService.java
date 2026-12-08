package com.nexora.product;

import com.nexora.category.CategoryService;
import com.nexora.common.config.NexoraProperties;
import com.nexora.common.exception.ApiException;
import com.nexora.common.web.PageResponse;
import com.nexora.common.web.Pagination;
import com.nexora.inventory.InventoryDtos.StockLevel;
import com.nexora.inventory.InventoryService;
import com.nexora.product.ProductDtos.ProductDetailDto;
import com.nexora.product.ProductDtos.ProductSummaryDto;
import com.nexora.product.ProductDtos.SearchSuggestion;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Public catalogue: only PUBLISHED products are ever visible here. */
@Service
@RequiredArgsConstructor
public class ProductService {

    private static final List<ProductStatus> PUBLIC = List.of(ProductStatus.PUBLISHED);

    private final ProductRepository products;
    private final CategoryService categories;
    private final InventoryService inventory;
    private final NexoraProperties properties;

    @Transactional(readOnly = true)
    public PageResponse<ProductSummaryDto> search(ProductQuery query) {
        List<Long> categoryIds = query.category() == null || query.category().isBlank() ? null
                : categories.selfAndDescendantIds(query.category());
        Page<Product> page = products.findAll(ProductQuerySpecs.matching(query, PUBLIC, categoryIds),
                Pagination.of(query.page(), query.size(), sortFor(query.sort())));
        Map<Long, StockLevel> stock = inventory.levels(page.getContent().stream().map(Product::getId).toList());
        return PageResponse.from(page, p -> ProductSummaryDto.from(p, stock.get(p.getId())));
    }

    @Transactional(readOnly = true)
    public ProductDetailDto get(String idOrSlug) {
        Product product = resolvePublished(idOrSlug);
        return ProductDetailDto.from(product, inventory.level(product.getId()),
                properties.orders().maxQuantityPerItem());
    }

    @Transactional(readOnly = true)
    public List<ProductSummaryDto> related(String idOrSlug) {
        Product product = resolvePublished(idOrSlug);
        List<Product> related = products.findTop8ByCategoryIdAndStatusAndIdNotOrderBySoldCountDesc(
                product.getCategory().getId(), ProductStatus.PUBLISHED, product.getId()).stream().limit(4).toList();
        return summaries(related);
    }

    @Transactional(readOnly = true)
    public List<SearchSuggestion> suggestions(String q, int limit) {
        if (q == null || q.trim().length() < 2) {
            return List.of();
        }
        ProductQuery query = new ProductQuery(q, null, null, null, null, null, null, null, "popular", 0,
                Math.max(1, Math.min(limit, 10)));
        return products.findAll(ProductQuerySpecs.matching(query, PUBLIC, null),
                        Pagination.of(0, query.size(), sortFor("popular")))
                .map(p -> new SearchSuggestion(p.getId(), p.getSlug(), p.getName(), p.currentPrice(),
                        p.primaryImageUrl(), p.getCategory().getName()))
                .getContent();
    }

    @Transactional(readOnly = true)
    public List<ProductSummaryDto> summaries(Collection<Product> list) {
        Map<Long, StockLevel> stock = inventory.levels(list.stream().map(Product::getId).toList());
        return list.stream().map(p -> ProductSummaryDto.from(p, stock.get(p.getId()))).toList();
    }

    private Product resolvePublished(String idOrSlug) {
        Product product = (idOrSlug.matches("\\d{1,18}")
                ? products.findWithCategoryById(Long.valueOf(idOrSlug))
                : products.findBySlug(idOrSlug))
                .orElseThrow(() -> ApiException.notFound("Product"));
        if (product.getStatus() != ProductStatus.PUBLISHED) {
            throw ApiException.notFound("Product");
        }
        return product;
    }

    static Sort sortFor(String sort) {
        Sort primary = switch (sort == null ? "newest" : sort) {
            case "price_asc" -> Sort.by(Sort.Direction.ASC, "effectivePrice");
            case "price_desc" -> Sort.by(Sort.Direction.DESC, "effectivePrice");
            case "popular" -> Sort.by(Sort.Direction.DESC, "soldCount");
            case "rating" -> Sort.by(Sort.Direction.DESC, "averageRating", "reviewCount");
            case "name" -> Sort.by(Sort.Direction.ASC, "name");
            default -> Sort.by(Sort.Direction.DESC, "createdAt");
        };
        return primary.and(Sort.by(Sort.Direction.DESC, "id"));
    }
}
