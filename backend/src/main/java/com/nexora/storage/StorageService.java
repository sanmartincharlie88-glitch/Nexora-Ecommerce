package com.nexora.storage;

import java.util.Optional;
import org.springframework.core.io.Resource;

/** Abstraction over product-image storage: local disk in development, Amazon S3 in production. */
public interface StorageService {

    StoredFile store(byte[] content, ImageType type, String folder);

    void delete(String key);

    /** Only local storage serves files through the API; S3 objects are served by S3/CloudFront. */
    default Optional<Resource> load(String key) {
        return Optional.empty();
    }

    record StoredFile(String key, String url) {
    }
}
