package com.nexora.analytics;

import com.nexora.analytics.AnalyticsDtos.CustomerPoint;
import com.nexora.analytics.AnalyticsDtos.Dashboard;
import com.nexora.analytics.AnalyticsDtos.InventoryPerformance;
import com.nexora.analytics.AnalyticsDtos.Report;
import com.nexora.analytics.AnalyticsDtos.RevenuePoint;
import com.nexora.analytics.AnalyticsDtos.Summary;
import com.nexora.common.exception.ApiException;
import com.nexora.inventory.InventoryService;
import com.nexora.order.Order;
import com.nexora.order.OrderRepository;
import com.nexora.order.OrderStatus;
import com.nexora.payment.PaymentDtos.RecentTransaction;
import com.nexora.payment.PaymentRepository;
import com.nexora.product.ProductRepository;
import com.nexora.product.ProductStatus;
import com.nexora.user.RoleName;
import com.nexora.user.UserRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Business metrics computed live from the database — nothing here is hard-coded. */
@Service
@RequiredArgsConstructor
public class AnalyticsService {

    private final AnalyticsRepository analytics;
    private final OrderRepository orders;
    private final UserRepository users;
    private final ProductRepository products;
    private final PaymentRepository payments;
    private final InventoryService inventory;
    private final Clock clock;

    @Transactional(readOnly = true)
    public Dashboard dashboard() {
        Instant now = Instant.now(clock);
        var allTime = analytics.revenueTotals(Instant.EPOCH, now.plusSeconds(1));
        var last30 = analytics.revenueTotals(now.minus(Duration.ofDays(30)), now.plusSeconds(1));
        var prior30 = analytics.revenueTotals(now.minus(Duration.ofDays(60)), now.minus(Duration.ofDays(30)));
        BigDecimal change = prior30.revenue().signum() == 0 ? null
                : last30.revenue().subtract(prior30.revenue()).multiply(BigDecimal.valueOf(100))
                        .divide(prior30.revenue(), 1, RoundingMode.HALF_UP);

        LocalDate today = LocalDate.now(clock);
        LocalDate twelveMonthsAgo = today.minusMonths(11).withDayOfMonth(1);
        Instant yearStart = twelveMonthsAgo.atStartOfDay().toInstant(ZoneOffset.UTC);
        List<RevenuePoint> monthly = series(Granularity.MONTH, twelveMonthsAgo, today);

        List<RecentTransaction> recent = recentTransactions();
        var lowStock = inventory.search(null, "ATTENTION", 0, 5, null).content();

        return new Dashboard(
                allTime.revenue(),
                orders.count(),
                users.countByRole(RoleName.CUSTOMER),
                products.countByStatusNot(ProductStatus.ARCHIVED),
                aov(allTime.revenue(), allTime.orders()),
                orders.countByStatus(OrderStatus.PENDING),
                orders.countByStatusIn(EnumSet.of(OrderStatus.PAID, OrderStatus.PROCESSING)),
                orders.countByStatus(OrderStatus.DELIVERED),
                inventory.lowStockCount(),
                inventory.outOfStockCount(),
                last30.revenue(),
                change,
                analytics.ordersByStatus(),
                monthly,
                analytics.categorySales(yearStart, now.plusSeconds(1)),
                analytics.topProducts(yearStart, now.plusSeconds(1), 5, ProductRanking.UNITS),
                recent,
                lowStock);
    }

    @Transactional(readOnly = true)
    public Report report(LocalDate from, LocalDate to, Granularity granularity) {
        LocalDate end = to == null ? LocalDate.now(clock) : to;
        LocalDate start = from == null ? end.minusDays(29) : from;
        if (start.isAfter(end)) {
            throw ApiException.badRequest("INVALID_RANGE", "'from' must be on or before 'to'");
        }
        long days = ChronoUnit.DAYS.between(start, end) + 1;
        Granularity g = granularity == null ? (days > 120 ? Granularity.MONTH : days > 31 ? Granularity.WEEK
                : Granularity.DAY) : granularity;
        if (g == Granularity.DAY && days > 366) {
            throw ApiException.badRequest("RANGE_TOO_LARGE", "Daily granularity supports up to 366 days");
        }
        if (days > 3660) {
            throw ApiException.badRequest("RANGE_TOO_LARGE", "Choose a range of at most 10 years");
        }
        Instant fromInstant = start.atStartOfDay().toInstant(ZoneOffset.UTC);
        Instant toInstant = end.plusDays(1).atStartOfDay().toInstant(ZoneOffset.UTC);

        var totals = analytics.revenueTotals(fromInstant, toInstant);
        List<RevenuePoint> revenue = series(g, start, end);
        List<CustomerPoint> customers = customerSeries(g, start, end, fromInstant, toInstant);
        long newCustomers = customers.stream().mapToLong(CustomerPoint::newCustomers).sum();
        Summary summary = new Summary(totals.revenue(), totals.orders(), aov(totals.revenue(), totals.orders()),
                analytics.unitsSold(fromInstant, toInstant), newCustomers);

        List<InventoryPerformance> inventoryPerf = analytics.inventoryPerformance(fromInstant, toInstant, 15).stream()
                .map(row -> {
                    int stock = ((Number) row.get("stock")).intValue();
                    long sold = ((Number) row.get("unitsSold")).longValue();
                    BigDecimal sellThrough = sold + stock == 0 ? BigDecimal.ZERO
                            : BigDecimal.valueOf(sold * 100.0 / (sold + stock)).setScale(1, RoundingMode.HALF_UP);
                    double perDay = sold / (double) days;
                    Integer cover = perDay <= 0 ? null : (int) Math.floor(stock / perDay);
                    return new InventoryPerformance(((Number) row.get("productId")).longValue(),
                            (String) row.get("name"), stock, sold, sellThrough, cover);
                }).toList();

        return new Report(start, end, g, summary, revenue, customers,
                analytics.topProducts(fromInstant, toInstant, 10, ProductRanking.REVENUE),
                analytics.categorySales(fromInstant, toInstant),
                inventoryPerf);
    }

    private List<RevenuePoint> series(Granularity g, LocalDate start, LocalDate end) {
        Instant from = g.floor(start).atStartOfDay().toInstant(ZoneOffset.UTC);
        Instant to = end.plusDays(1).atStartOfDay().toInstant(ZoneOffset.UTC);
        Map<String, AnalyticsRepository.Bucket> buckets = analytics.revenueSeries(g, from, to).stream()
                .collect(Collectors.toMap(AnalyticsRepository.Bucket::period, Function.identity()));
        List<RevenuePoint> points = new ArrayList<>();
        for (LocalDate cursor = g.floor(start); !cursor.isAfter(end); cursor = g.next(cursor)) {
            var bucket = buckets.get(cursor.toString());
            BigDecimal revenue = bucket == null ? BigDecimal.ZERO.setScale(2) : bucket.revenue();
            long count = bucket == null ? 0 : bucket.orders();
            points.add(new RevenuePoint(cursor.toString(), revenue, count, aov(revenue, count)));
        }
        return points;
    }

    private List<CustomerPoint> customerSeries(Granularity g, LocalDate start, LocalDate end, Instant from,
            Instant to) {
        Map<String, Long> counts = analytics.newCustomers(g, g.floor(start).atStartOfDay().toInstant(ZoneOffset.UTC),
                to);
        long cumulative = analytics.customersBefore(g.floor(start).atStartOfDay().toInstant(ZoneOffset.UTC));
        List<CustomerPoint> points = new ArrayList<>();
        for (LocalDate cursor = g.floor(start); !cursor.isAfter(end); cursor = g.next(cursor)) {
            long added = counts.getOrDefault(cursor.toString(), 0L);
            cumulative += added;
            points.add(new CustomerPoint(cursor.toString(), added, cumulative));
        }
        return points;
    }

    private List<RecentTransaction> recentTransactions() {
        var recent = payments.findRecent(PageRequest.of(0, 8));
        Map<Long, Order> byId = orders.findAllById(recent.stream().map(p -> p.getOrderId()).toList()).stream()
                .collect(Collectors.toMap(Order::getId, Function.identity()));
        return recent.stream().map(p -> {
            Order o = byId.get(p.getOrderId());
            return new RecentTransaction(p.getId(), p.getOrderId(), o == null ? null : o.getOrderNumber(),
                    o == null ? null : o.getCustomerName(), p.getAmount(), p.getCurrency(), p.getStatus(),
                    p.getCreatedAt());
        }).toList();
    }

    private static BigDecimal aov(BigDecimal revenue, long orders) {
        return orders == 0 ? BigDecimal.ZERO.setScale(2) : revenue.divide(BigDecimal.valueOf(orders), 2,
                RoundingMode.HALF_UP);
    }
}
