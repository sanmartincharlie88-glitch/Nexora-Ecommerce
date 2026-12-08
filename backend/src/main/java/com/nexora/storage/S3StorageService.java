package com.nexora.storage;

import com.nexora.common.config.NexoraProperties;
import java.util.UUID;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;

/**
 * Amazon S3 storage. Credentials come from the default provider chain — on EC2 that is the
 * instance's IAM role, so no access keys are configured anywhere.
 */
@Service
@ConditionalOnProperty(prefix = "nexora.storage", name = "type", havingValue = "s3")
public class S3StorageService implements StorageService {

    private final S3Client s3;
    private final String bucket;
    private final String publicBaseUrl;

    public S3StorageService(NexoraProperties properties) {
        NexoraProperties.Storage config = properties.storage();
        this.bucket = config.s3Bucket();
        this.s3 = S3Client.builder().region(Region.of(config.s3Region())).build();
        this.publicBaseUrl = config.s3PublicBaseUrl() != null && !config.s3PublicBaseUrl().isBlank()
                ? config.s3PublicBaseUrl().replaceAll("/+$", "")
                : "https://" + bucket + ".s3." + config.s3Region() + ".amazonaws.com";
    }

    @Override
    public StoredFile store(byte[] content, ImageType type, String folder) {
        String key = folder + "/" + UUID.randomUUID() + "." + type.extension();
        s3.putObject(PutObjectRequest.builder()
                        .bucket(bucket)
                        .key(key)
                        .contentType(type.contentType())
                        .cacheControl("public, max-age=31536000, immutable")
                        .build(),
                RequestBody.fromBytes(content));
        return new StoredFile(key, publicBaseUrl + "/" + key);
    }

    @Override
    public void delete(String key) {
        if (key != null && LocalStorageService.KEY.matcher(key).matches()) {
            s3.deleteObject(DeleteObjectRequest.builder().bucket(bucket).key(key).build());
        }
    }
}
