package com.nexora.common.util;

import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThat;

class UtilitiesTest {

    @Test
    void sanitizerStripsMarkupAndScripts() {
        assertThat(TextSanitizer.plainText("<b>Great</b> <script>alert(1)</script>headphones"))
                .isEqualTo("Great headphones");
        assertThat(TextSanitizer.plainText("<img src=x onerror=alert(1)>Nice")).isEqualTo("Nice");
        assertThat(TextSanitizer.plainText("Fish &amp; chips 5 < 6")).isEqualTo("Fish & chips 5 < 6");
        assertThat(TextSanitizer.plainText(null)).isNull();
    }

    @Test
    void moneyConvertsToMinorUnitsExactly() {
        assertThat(Money.toMinorUnits(new BigDecimal("173.99"))).isEqualTo(17_399L);
        assertThat(Money.toMinorUnits(new BigDecimal("0.005"))).isEqualTo(1L);
        assertThat(Money.fromMinorUnits(12_345L)).isEqualByComparingTo("123.45");
        assertThat(Money.percentOf(new BigDecimal("33.33"), new BigDecimal("10"))).isEqualByComparingTo("3.33");
    }

    @Test
    void slugsAreUrlSafe() {
        assertThat(Slugs.slugify("Rosé Minimalist Watch!")).isEqualTo("rose-minimalist-watch");
        assertThat(Slugs.slugify("  --Hello,   World--  ")).isEqualTo("hello-world");
        assertThat(Slugs.slugify("x".repeat(300))).hasSize(170);
    }

    @Test
    void secureTokensAreRandomAndHashedConsistently() {
        String a = SecureTokens.generate();
        String b = SecureTokens.generate();
        assertThat(a).isNotEqualTo(b).hasSize(43).matches("[A-Za-z0-9_-]+");
        assertThat(SecureTokens.sha256(a)).hasSize(64).isEqualTo(SecureTokens.sha256(a));
    }
}
