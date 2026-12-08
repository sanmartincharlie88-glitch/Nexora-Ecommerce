package com.nexora.analytics;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import java.math.BigDecimal;
import java.util.Arrays;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class CsvWriterTest {

    @ParameterizedTest
    @ValueSource(strings = {"=HYPERLINK(\"http://evil\")", "+SUM(A1)", "@cmd", "-2+3", "\tTAB"})
    void neutralisesSpreadsheetFormulas(String value) {
        assertThat(CsvWriter.cell(value)).contains("'" + value.charAt(0));
    }

    @Test
    void keepsNegativeNumbersAsNumbers() {
        assertThat(CsvWriter.cell("-12.50")).isEqualTo("-12.50");
        assertThat(CsvWriter.cell(new BigDecimal("-3"))).isEqualTo("-3");
    }

    @Test
    void quotesAndEscapesPerRfc4180() {
        assertThat(CsvWriter.cell("Bowls, set of 4")).isEqualTo("\"Bowls, set of 4\"");
        assertThat(CsvWriter.cell("12\" vinyl")).isEqualTo("\"12\"\" vinyl\"");
        assertThat(CsvWriter.cell(null)).isEmpty();
    }

    @Test
    void writesRowsWithCrlf() {
        String csv = new CsvWriter().row(List.of("period", "revenue")).row(Arrays.asList("2026-01", null)).toString();
        assertThat(csv).isEqualTo("period,revenue\r\n2026-01,\r\n");
    }
}
