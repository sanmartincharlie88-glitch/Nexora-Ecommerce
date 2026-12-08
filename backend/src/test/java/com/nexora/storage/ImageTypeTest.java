package com.nexora.storage;

import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.util.Arrays;

import static org.assertj.core.api.Assertions.assertThat;

/** Uploads are identified by their bytes, never by the client-supplied name or content type. */
class ImageTypeTest {

    private static byte[] padded(int... header) {
        byte[] bytes = new byte[32];
        for (int i = 0; i < header.length; i++) {
            bytes[i] = (byte) header[i];
        }
        return bytes;
    }

    @Test
    void detectsJpegPngAndWebp() {
        assertThat(ImageType.detect(padded(0xFF, 0xD8, 0xFF, 0xE0))).contains(ImageType.JPEG);
        assertThat(ImageType.detect(padded(0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A))).contains(ImageType.PNG);
        assertThat(ImageType.detect(padded('R', 'I', 'F', 'F', 0, 0, 0, 0, 'W', 'E', 'B', 'P')))
                .contains(ImageType.WEBP);
    }

    @Test
    void rejectsDisguisedOrTruncatedFiles() {
        byte[] svg = "<svg xmlns=\"http://www.w3.org/2000/svg\"><script>alert(1)</script></svg>"
                .getBytes(StandardCharsets.UTF_8);
        byte[] html = "<!DOCTYPE html><html></html>".getBytes(StandardCharsets.UTF_8);
        byte[] gif = Arrays.copyOf("GIF89a".getBytes(StandardCharsets.US_ASCII), 32);
        assertThat(ImageType.detect(svg)).isEmpty();
        assertThat(ImageType.detect(html)).isEmpty();
        assertThat(ImageType.detect(gif)).isEmpty();
        assertThat(ImageType.detect(new byte[] {(byte) 0xFF, (byte) 0xD8})).isEmpty();
        assertThat(ImageType.detect(null)).isEmpty();
    }
}
