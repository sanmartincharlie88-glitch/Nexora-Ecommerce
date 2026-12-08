package com.nexora.storage;

import com.nexora.common.config.NexoraProperties;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.io.PathResource;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;

/**
 * Stores files in a dedicated directory outside the application and web roots (a Docker volume in
 * Compose). Keys are server-generated UUIDs and are re-validated on read to prevent path traversal.
 */
@Slf4j
@Service
@ConditionalOnProperty(prefix = "nexora.storage", name = "type", havingValue = "local", matchIfMissing = true)
public class LocalStorageService implements StorageService {

    static final Pattern KEY = Pattern.compile("^[a-z]{1,20}/[0-9a-f\\-]{36}\\.(jpg|png|webp)$");

    private final Path root;
    private final String publicPath;

    public LocalStorageService(NexoraProperties properties) {
        this.root = Path.of(properties.storage().localDirectory()).toAbsolutePath().normalize();
        this.publicPath = properties.storage().localPublicPath();
        try {
            Files.createDirectories(root);
        } catch (IOException e) {
            throw new UncheckedIOException("Cannot create upload directory " + root, e);
        }
        log.info("Local file storage at {}", root);
    }

    @Override
    public StoredFile store(byte[] content, ImageType type, String folder) {
        String key = folder + "/" + UUID.randomUUID() + "." + type.extension();
        Path target = resolve(key);
        try {
            Files.createDirectories(target.getParent());
            Files.write(target, content, StandardOpenOption.CREATE_NEW, StandardOpenOption.WRITE);
        } catch (IOException e) {
            throw new UncheckedIOException("Failed to store file", e);
        }
        return new StoredFile(key, publicPath + "/" + key);
    }

    @Override
    public void delete(String key) {
        if (key == null || !KEY.matcher(key).matches()) {
            return;
        }
        try {
            Files.deleteIfExists(resolve(key));
        } catch (IOException e) {
            log.warn("Could not delete stored file {}", key);
        }
    }

    @Override
    public Optional<Resource> load(String key) {
        if (key == null || !KEY.matcher(key).matches()) {
            return Optional.empty();
        }
        Path path = resolve(key);
        return Files.isRegularFile(path) ? Optional.of(new PathResource(path)) : Optional.empty();
    }

    private Path resolve(String key) {
        Path path = root.resolve(key).normalize();
        if (!path.startsWith(root)) {
            throw new IllegalArgumentException("Invalid storage key");
        }
        return path;
    }
}
