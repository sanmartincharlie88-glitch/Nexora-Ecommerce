package com.nexora.analytics;

import com.nexora.analytics.AnalyticsDtos.Dashboard;
import com.nexora.analytics.AnalyticsDtos.Report;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "Admin · Analytics")
@RestController
@RequestMapping("/api/v1/admin")
@PreAuthorize("hasRole('ADMIN')")
@RequiredArgsConstructor
public class AdminAnalyticsController {

    private final AnalyticsService service;

    @Operation(summary = "Dashboard KPIs, charts and recent activity (live database metrics)")
    @GetMapping("/dashboard")
    public Dashboard dashboard() {
        return service.dashboard();
    }

    @Operation(summary = "Analytics report for a date range (granularity DAY | WEEK | MONTH, auto if omitted)")
    @GetMapping("/analytics")
    public Report analytics(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) Granularity granularity) {
        return service.report(from, to, granularity);
    }

    @Operation(summary = "Export a report as CSV (report: revenue | products | categories | customers | inventory)")
    @GetMapping(value = "/analytics/export", produces = "text/csv")
    public ResponseEntity<byte[]> export(
            @RequestParam(defaultValue = "revenue") String report,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) Granularity granularity) {
        Report data = service.report(from, to, granularity);
        CsvWriter csv = new CsvWriter();
        String name;
        switch (report) {
            case "products" -> {
                name = "top-products";
                csv.row(List.of("product_id", "product", "units_sold", "revenue"));
                data.topProducts().forEach(p -> csv.row(List.of(p.productId(), p.name(), p.unitsSold(), p.revenue())));
            }
            case "categories" -> {
                name = "sales-by-category";
                csv.row(List.of("category", "units_sold", "revenue"));
                data.categories().forEach(c -> csv.row(List.of(c.category(), c.unitsSold(), c.revenue())));
            }
            case "customers" -> {
                name = "customer-growth";
                csv.row(List.of("period", "new_customers", "cumulative_customers"));
                data.customerGrowth().forEach(c -> csv.row(List.of(c.period(), c.newCustomers(),
                        c.cumulativeCustomers())));
            }
            case "inventory" -> {
                name = "inventory-performance";
                csv.row(List.of("product_id", "product", "stock", "units_sold", "sell_through_pct", "days_of_cover"));
                data.inventory().forEach(i -> csv.row(java.util.Arrays.asList(i.productId(), i.name(), i.stock(),
                        i.unitsSold(), i.sellThroughRate(), i.daysOfCover())));
            }
            default -> {
                name = "revenue";
                csv.row(List.of("period", "revenue", "orders", "average_order_value"));
                data.revenue().forEach(r -> csv.row(List.of(r.period(), r.revenue(), r.orders(),
                        r.averageOrderValue())));
            }
        }
        String filename = "nexora-" + name + "-" + data.from() + "-to-" + data.to() + ".csv";
        return ResponseEntity.ok()
                .contentType(new MediaType("text", "csv", StandardCharsets.UTF_8))
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(filename).build()
                        .toString())
                .body(csv.toString().getBytes(StandardCharsets.UTF_8));
    }
}
