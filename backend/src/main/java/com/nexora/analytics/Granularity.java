package com.nexora.analytics;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.temporal.TemporalAdjusters;

/** Time bucket for analytics series. The SQL expressions are constants, never built from user input. */
public enum Granularity {
    DAY("DATE_FORMAT(%s, '%%Y-%%m-%%d')"),
    WEEK("DATE_FORMAT(DATE_SUB(DATE(%s), INTERVAL WEEKDAY(%s) DAY), '%%Y-%%m-%%d')"),
    MONTH("DATE_FORMAT(%s, '%%Y-%%m-01')");

    private final String template;

    Granularity(String template) {
        this.template = template;
    }

    public String bucket(String column) {
        return this == WEEK ? template.formatted(column, column) : template.formatted(column);
    }

    public LocalDate floor(LocalDate date) {
        return switch (this) {
            case DAY -> date;
            case WEEK -> date.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
            case MONTH -> date.withDayOfMonth(1);
        };
    }

    public LocalDate next(LocalDate date) {
        return switch (this) {
            case DAY -> date.plusDays(1);
            case WEEK -> date.plusWeeks(1);
            case MONTH -> date.plusMonths(1);
        };
    }
}
