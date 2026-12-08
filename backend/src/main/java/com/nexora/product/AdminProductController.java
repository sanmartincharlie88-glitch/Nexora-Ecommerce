package com.nexora.product;

import com.nexora.common.web.PageResponse;
import com.nexora.product.ProductDtos.AdminProductDto;
import com.nexora.product.ProductDtos.ImageOrderRequest;
import com.nexora.product.ProductDtos.ImageUrlRequest;
import com.nexora.product.ProductDtos.StatusRequest;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@Tag(name = "Admin · Products")
@RestController
@RequestMapping("/api/v1/admin/products")
@PreAuthorize("hasRole('ADMIN')")
@RequiredArgsConstructor
public class AdminProductController {

    private final ProductAdminService service;

    @Operation(summary = "List products in any status (draft, published, archived)")
    @GetMapping
    public PageResponse<AdminProductDto> list(@RequestParam(required = false) String q,
            @RequestParam(required = false) ProductStatus status, @RequestParam(required = false) String category,
            @RequestParam(required = false) String sort, @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size) {
        return service.list(q, status, category, sort, page, size);
    }

    @GetMapping("/{id}")
    public AdminProductDto get(@PathVariable Long id) {
        return service.get(id);
    }

    @Operation(summary = "Publish, unpublish (draft) or archive a product")
    @PatchMapping("/{id}/status")
    public AdminProductDto status(@PathVariable Long id, @Valid @RequestBody StatusRequest request) {
        return service.changeStatus(id, request.status());
    }

    @Operation(summary = "Upload a product image (JPEG, PNG or WebP, max 5 MB)")
    @PostMapping(value = "/{id}/images", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public AdminProductDto upload(@PathVariable Long id, @RequestPart("file") MultipartFile file,
            @RequestParam(required = false) String altText) {
        return service.uploadImage(id, file, altText);
    }

    @Operation(summary = "Attach an image by https URL")
    @PostMapping(value = "/{id}/images/url")
    public AdminProductDto addImageUrl(@PathVariable Long id, @Valid @RequestBody ImageUrlRequest request) {
        return service.addImageUrl(id, request.url(), request.altText());
    }

    @PutMapping("/{id}/images/order")
    public AdminProductDto reorder(@PathVariable Long id, @Valid @RequestBody ImageOrderRequest request) {
        return service.reorderImages(id, request.imageIds());
    }

    @DeleteMapping("/{id}/images/{imageId}")
    public AdminProductDto deleteImage(@PathVariable Long id, @PathVariable Long imageId) {
        return service.deleteImage(id, imageId);
    }
}
