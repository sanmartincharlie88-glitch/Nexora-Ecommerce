package com.nexora.storage;

import com.nexora.common.config.NexoraProperties;
import com.nexora.common.exception.ApiException;
import java.io.IOException;
import java.util.Set;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

/**
 * Validates uploads: size limit, declared content type allow-list and a matching file signature.
 * The client-supplied filename is ignored entirely; storage generates a random name.
 */
@Component
public class ImageUploadValidator {

    private static final Set<String> ALLOWED_DECLARED = Set.of("image/jpeg", "image/png", "image/webp");

    private final long maxBytes;

    public ImageUploadValidator(NexoraProperties properties) {
        this.maxBytes = properties.storage().maxFileSizeBytes();
    }

    public ValidatedImage validate(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw ApiException.badRequest("FILE_REQUIRED", "Choose an image to upload");
        }
        if (file.getSize() > maxBytes) {
            throw ApiException.badRequest("FILE_TOO_LARGE", "Images must be " + (maxBytes / 1024 / 1024) + " MB or smaller");
        }
        if (file.getContentType() == null || !ALLOWED_DECLARED.contains(file.getContentType())) {
            throw ApiException.badRequest("UNSUPPORTED_FILE_TYPE", "Only JPEG, PNG and WebP images are allowed");
        }
        byte[] bytes;
        try {
            bytes = file.getBytes();
        } catch (IOException e) {
            throw ApiException.badRequest("UNREADABLE_FILE", "The file could not be read");
        }
        ImageType type = ImageType.detect(bytes).orElseThrow(
                () -> ApiException.badRequest("UNSUPPORTED_FILE_TYPE", "The file is not a valid JPEG, PNG or WebP image"));
        if (!type.contentType().equals(file.getContentType())) {
            throw ApiException.badRequest("CONTENT_TYPE_MISMATCH", "File content does not match its declared type");
        }
        return new ValidatedImage(bytes, type);
    }

    public record ValidatedImage(byte[] bytes, ImageType type) {
    }
}
