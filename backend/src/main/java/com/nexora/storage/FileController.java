package com.nexora.storage;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.Duration;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "Files")
@RestController
@RequestMapping("/api/v1/files")
@RequiredArgsConstructor
public class FileController {

    private final StorageService storage;

    @Operation(summary = "Serve an uploaded image (local storage only)")
    @GetMapping("/{folder}/{filename}")
    public ResponseEntity<org.springframework.core.io.Resource> get(@PathVariable String folder,
            @PathVariable String filename) {
        String key = folder + "/" + filename;
        return storage.load(key).map(resource -> {
            String ext = filename.substring(filename.lastIndexOf('.') + 1);
            MediaType type = ImageType.fromExtension(ext).map(t -> MediaType.parseMediaType(t.contentType()))
                    .orElse(MediaType.APPLICATION_OCTET_STREAM);
            return ResponseEntity.ok()
                    .contentType(type)
                    .cacheControl(CacheControl.maxAge(Duration.ofDays(365)).cachePublic().immutable())
                    .header("X-Content-Type-Options", "nosniff")
                    .header(HttpHeaders.CONTENT_DISPOSITION, "inline")
                    .body(resource);
        }).orElseGet(() -> ResponseEntity.notFound().build());
    }
}
