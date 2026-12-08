package com.nexora.category;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public final class CategoryDtos {

    public static final String IMAGE_URL_PATTERN = "^(https://|/api/v1/files/)[^\\s<>\"']{1,480}$";

    private CategoryDtos() {
    }

    public record CategoryDto(Long id, String name, String slug, String description, String imageUrl, Long parentId,
            int sortOrder, boolean active, long productCount) {

        public static CategoryDto from(Category c, long productCount) {
            return new CategoryDto(c.getId(), c.getName(), c.getSlug(), c.getDescription(), c.getImageUrl(),
                    c.getParentId(), c.getSortOrder(), c.isActive(), productCount);
        }
    }

    public record CategoryRef(Long id, String name, String slug) {

        public static CategoryRef from(Category c) {
            return c == null ? null : new CategoryRef(c.getId(), c.getName(), c.getSlug());
        }
    }

    public record CategoryRequest(
            @NotBlank @Size(max = 100) String name,
            @Size(max = 120) @Pattern(regexp = "^[a-z0-9]+(?:-[a-z0-9]+)*$", message = "Slug must be kebab-case")
            String slug,
            @Size(max = 500) String description,
            @Pattern(regexp = IMAGE_URL_PATTERN, message = "Image must be an https:// URL or an uploaded file")
            String imageUrl,
            Long parentId,
            @Min(0) @Max(10_000) int sortOrder,
            boolean active) {
    }
}
