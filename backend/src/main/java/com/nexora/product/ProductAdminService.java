package com.nexora.product;

import com.nexora.audit.AuditAction;
import com.nexora.audit.AuditService;
import com.nexora.category.Category;
import com.nexora.category.CategoryRepository;
import com.nexora.common.exception.ApiException;
import com.nexora.common.util.Slugs;
import com.nexora.common.util.TextSanitizer;
import com.nexora.common.web.PageResponse;
import com.nexora.common.web.Pagination;
import com.nexora.inventory.InventoryDtos.StockLevel;
import com.nexora.inventory.InventoryService;
import com.nexora.product.ProductDtos.AdminProductDto;
import com.nexora.product.ProductDtos.ProductRequest;
import com.nexora.product.ProductDtos.SpecRequest;
import com.nexora.storage.ImageUploadValidator;
import com.nexora.storage.StorageService;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

@Service
@RequiredArgsConstructor
public class ProductAdminService {

    private static final int MAX_IMAGES = 10;

    private final ProductRepository products;
    private final CategoryRepository categories;
    private final InventoryService inventory;
    private final StorageService storage;
    private final ImageUploadValidator uploadValidator;
    private final OrderReferenceChecker orderReferences;
    private final AuditService audit;
    private final Clock clock;

    @Transactional(readOnly = true)
    public PageResponse<AdminProductDto> list(String q, ProductStatus status, String category, String sort,
            Integer page, Integer size) {
        ProductQuery query = new ProductQuery(q, category, null, null, null, null, null, null, sort, page, size);
        List<ProductStatus> statuses = status == null ? List.copyOf(EnumSet.allOf(ProductStatus.class)) : List.of(status);
        List<Long> categoryIds = category == null || category.isBlank() ? null
                : List.of(categories.findBySlug(category).map(Category::getId)
                        .orElseThrow(() -> ApiException.notFound("Category")));
        Page<Product> result = products.findAll(ProductQuerySpecs.matching(query, statuses, categoryIds),
                Pagination.of(page, size, ProductService.sortFor(sort)));
        Map<Long, StockLevel> stock = inventory.levels(result.getContent().stream().map(Product::getId).toList());
        return PageResponse.from(result, p -> AdminProductDto.from(p, stock.get(p.getId())));
    }

    @Transactional(readOnly = true)
    public AdminProductDto get(Long id) {
        Product product = find(id);
        return AdminProductDto.from(product, inventory.level(id));
    }

    @Transactional
    public AdminProductDto create(ProductRequest request, Long adminId) {
        if (products.existsBySku(request.sku())) {
            throw ApiException.conflict("SKU_IN_USE", "Another product already uses this SKU");
        }
        Product product = new Product();
        apply(product, request);
        if (request.imageUrls() != null) {
            int order = 0;
            for (String url : request.imageUrls().stream().limit(MAX_IMAGES).toList()) {
                product.getImages().add(image(product, url, null, product.getName(), order++));
            }
        }
        products.save(product);
        inventory.initialize(product.getId(), request.initialStock() == null ? 0 : request.initialStock(),
                request.lowStockThreshold() == null ? 5 : request.lowStockThreshold(), adminId);
        audit.success(AuditAction.PRODUCT_CREATED, "product", product.getId(), product.getSku());
        return AdminProductDto.from(product, inventory.level(product.getId()));
    }

    @Transactional
    public AdminProductDto update(Long id, ProductRequest request) {
        Product product = find(id);
        if (!product.getSku().equals(request.sku()) && products.existsBySku(request.sku())) {
            throw ApiException.conflict("SKU_IN_USE", "Another product already uses this SKU");
        }
        apply(product, request);
        if (request.lowStockThreshold() != null) {
            inventory.updateThreshold(id, request.lowStockThreshold());
        }
        audit.success(AuditAction.PRODUCT_UPDATED, "product", id, product.getSku());
        return AdminProductDto.from(product, inventory.level(id));
    }

    @Transactional
    public AdminProductDto changeStatus(Long id, ProductStatus status) {
        Product product = find(id);
        setStatus(product, status);
        audit.success(status == ProductStatus.ARCHIVED ? AuditAction.PRODUCT_ARCHIVED : AuditAction.PRODUCT_UPDATED,
                "product", id, "status=" + status);
        return AdminProductDto.from(product, inventory.level(id));
    }

    /**
     * Archives by default (keeps order history intact). A permanent delete is only allowed when the
     * product has never been ordered.
     */
    @Transactional
    public void delete(Long id, boolean permanent) {
        Product product = find(id);
        if (!permanent) {
            setStatus(product, ProductStatus.ARCHIVED);
            audit.success(AuditAction.PRODUCT_ARCHIVED, "product", id, product.getSku());
            return;
        }
        if (orderReferences.isReferencedByOrders(id)) {
            throw ApiException.conflict("PRODUCT_HAS_ORDERS",
                    "This product appears in past orders and can only be archived");
        }
        product.getImages().stream().map(ProductImage::getStorageKey).forEach(storage::delete);
        products.delete(product);
        audit.success(AuditAction.PRODUCT_DELETED, "product", id, product.getSku());
    }

    @Transactional
    public AdminProductDto uploadImage(Long id, MultipartFile file, String altText) {
        Product product = find(id);
        ensureImageCapacity(product);
        var validated = uploadValidator.validate(file);
        var stored = storage.store(validated.bytes(), validated.type(), "products");
        product.getImages().add(image(product, stored.url(), stored.key(),
                altText == null || altText.isBlank() ? product.getName() : TextSanitizer.plainText(altText),
                product.getImages().size()));
        audit.success(AuditAction.PRODUCT_IMAGE_UPLOADED, "product", id, stored.key());
        return AdminProductDto.from(product, inventory.level(id));
    }

    @Transactional
    public AdminProductDto addImageUrl(Long id, String url, String altText) {
        Product product = find(id);
        ensureImageCapacity(product);
        product.getImages().add(image(product, url, null,
                altText == null || altText.isBlank() ? product.getName() : TextSanitizer.plainText(altText),
                product.getImages().size()));
        return AdminProductDto.from(product, inventory.level(id));
    }

    @Transactional
    public AdminProductDto deleteImage(Long id, Long imageId) {
        Product product = find(id);
        ProductImage image = product.getImages().stream().filter(i -> i.getId().equals(imageId)).findFirst()
                .orElseThrow(() -> ApiException.notFound("Image"));
        product.getImages().remove(image);
        storage.delete(image.getStorageKey());
        renumber(product.getImages());
        return AdminProductDto.from(product, inventory.level(id));
    }

    @Transactional
    public AdminProductDto reorderImages(Long id, List<Long> imageIds) {
        Product product = find(id);
        List<ProductImage> reordered = new ArrayList<>();
        for (Long imageId : imageIds) {
            product.getImages().stream().filter(i -> i.getId().equals(imageId)).findFirst().ifPresent(reordered::add);
        }
        product.getImages().stream().filter(i -> !reordered.contains(i)).forEach(reordered::add);
        renumber(reordered);
        product.getImages().sort((a, b) -> Integer.compare(a.getSortOrder(), b.getSortOrder()));
        return AdminProductDto.from(product, inventory.level(id));
    }

    private void apply(Product product, ProductRequest r) {
        if (r.discountPrice() != null && r.discountPrice().compareTo(r.price()) >= 0) {
            throw ApiException.badRequest("INVALID_DISCOUNT", "Discount price must be lower than the regular price");
        }
        Category category = categories.findById(r.categoryId())
                .orElseThrow(() -> ApiException.badRequest("INVALID_CATEGORY", "Category does not exist"));
        String slug = r.slug() == null || r.slug().isBlank() ? Slugs.slugify(r.name()) : r.slug();
        if (!slug.equals(product.getSlug()) && products.existsBySlug(slug)) {
            if (r.slug() != null && !r.slug().isBlank()) {
                throw ApiException.conflict("SLUG_IN_USE", "Another product already uses this slug");
            }
            slug = slug + "-" + r.sku().toLowerCase();
        }
        product.setName(TextSanitizer.plainText(r.name()));
        product.setSku(r.sku());
        product.setSlug(slug);
        product.setShortDescription(TextSanitizer.plainText(r.shortDescription()));
        product.setDescription(TextSanitizer.plainText(r.description()));
        product.setBrand(TextSanitizer.plainText(r.brand()));
        product.setPrice(r.price());
        product.setDiscountPrice(r.discountPrice() == null || r.discountPrice().signum() == 0 ? null : r.discountPrice());
        product.setCategory(category);
        product.setFeatured(r.featured());
        setStatus(product, r.status());
        product.getSpecifications().clear();
        if (r.specifications() != null) {
            int order = 0;
            for (SpecRequest spec : r.specifications()) {
                ProductSpecification s = new ProductSpecification();
                s.setProduct(product);
                s.setName(TextSanitizer.plainText(spec.name()));
                s.setValue(TextSanitizer.plainText(spec.value()));
                s.setSortOrder(order++);
                product.getSpecifications().add(s);
            }
        }
    }

    private void setStatus(Product product, ProductStatus status) {
        product.setStatus(status);
        if (status == ProductStatus.PUBLISHED && product.getPublishedAt() == null) {
            product.setPublishedAt(Instant.now(clock));
        }
    }

    private void ensureImageCapacity(Product product) {
        if (product.getImages().size() >= MAX_IMAGES) {
            throw ApiException.unprocessable("IMAGE_LIMIT", "A product can have at most " + MAX_IMAGES + " images");
        }
    }

    private static ProductImage image(Product product, String url, String key, String alt, int order) {
        ProductImage image = new ProductImage();
        image.setProduct(product);
        image.setUrl(url);
        image.setStorageKey(key);
        image.setAltText(alt == null ? null : alt.length() > 200 ? alt.substring(0, 200) : alt);
        image.setSortOrder(order);
        return image;
    }

    private static void renumber(List<ProductImage> images) {
        for (int i = 0; i < images.size(); i++) {
            images.get(i).setSortOrder(i);
        }
    }

    private Product find(Long id) {
        return products.findWithCategoryById(id).orElseThrow(() -> ApiException.notFound("Product"));
    }
}
