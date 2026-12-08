package com.nexora.analytics;

import com.nexora.analytics.AnalyticsDtos.CategorySales;
import com.nexora.analytics.AnalyticsDtos.ProductPerformance;
import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

/**
 * Read-only reporting queries in native SQL (aggregations are far clearer here than in JPQL).
 * All values are bound parameters; only constant bucket expressions are interpolated.
 * Revenue = grand total of orders that were paid and not cancelled/refunded, dated by payment time.
 */
@Repository
@RequiredArgsConstructor
public class AnalyticsRepository {

    static final String REVENUE_STATUSES = "('PAID','PROCESSING','SHIPPED','DELIVERED')";

    private final NamedParameterJdbcTemplate jdbc;

    public record Totals(BigDecimal revenue, long orders) {
    }

    public record Bucket(String period, BigDecimal revenue, long orders) {
    }

    public Totals revenueTotals(Instant from, Instant to) {
        return jdbc.queryForObject("""
                select coalesce(sum(grand_total), 0) as revenue, count(*) as orders from orders
                where status in %s and paid_at >= :from and paid_at < :to
                """.formatted(REVENUE_STATUSES), range(from, to),
                (rs, i) -> new Totals(rs.getBigDecimal("revenue"), rs.getLong("orders")));
    }

    public long unitsSold(Instant from, Instant to) {
        Long units = jdbc.queryForObject("""
                select coalesce(sum(oi.quantity), 0) from order_items oi join orders o on o.id = oi.order_id
                where o.status in %s and o.paid_at >= :from and o.paid_at < :to
                """.formatted(REVENUE_STATUSES), range(from, to), Long.class);
        return units == null ? 0 : units;
    }

    public List<Bucket> revenueSeries(Granularity granularity, Instant from, Instant to) {
        String bucket = granularity.bucket("paid_at");
        return jdbc.query("""
                select %s as period, coalesce(sum(grand_total), 0) as revenue, count(*) as orders from orders
                where status in %s and paid_at >= :from and paid_at < :to
                group by period order by period
                """.formatted(bucket, REVENUE_STATUSES), range(from, to),
                (rs, i) -> new Bucket(rs.getString("period"), rs.getBigDecimal("revenue"), rs.getLong("orders")));
    }

    public Map<String, Long> newCustomers(Granularity granularity, Instant from, Instant to) {
        String bucket = granularity.bucket("u.created_at");
        Map<String, Long> result = new LinkedHashMap<>();
        jdbc.query("""
                select %s as period, count(*) as customers from users u
                join user_roles ur on ur.user_id = u.id join roles r on r.id = ur.role_id and r.name = 'CUSTOMER'
                where u.created_at >= :from and u.created_at < :to
                group by period order by period
                """.formatted(bucket), range(from, to),
                rs -> {
                    result.put(rs.getString("period"), rs.getLong("customers"));
                });
        return result;
    }

    public long customersBefore(Instant before) {
        Long count = jdbc.queryForObject("""
                select count(*) from users u
                join user_roles ur on ur.user_id = u.id join roles r on r.id = ur.role_id and r.name = 'CUSTOMER'
                where u.created_at < :before
                """, new MapSqlParameterSource("before", Timestamp.from(before)), Long.class);
        return count == null ? 0 : count;
    }

    /** Products ranked by units sold ({@link ProductRanking#UNITS}) or by revenue. */
    public List<ProductPerformance> topProducts(Instant from, Instant to, int limit, ProductRanking ranking) {
        String order = ranking == ProductRanking.REVENUE ? "revenue desc, units desc" : "units desc, revenue desc";
        return jdbc.query("""
                select oi.product_id, max(oi.product_name) as name, sum(oi.quantity) as units,
                       sum(oi.line_total) as revenue
                from order_items oi join orders o on o.id = oi.order_id
                where o.status in %s and o.paid_at >= :from and o.paid_at < :to
                group by oi.product_id order by %s, oi.product_id limit :limit
                """.formatted(REVENUE_STATUSES, order), range(from, to).addValue("limit", limit),
                (rs, i) -> new ProductPerformance(rs.getObject("product_id", Long.class), rs.getString("name"),
                        rs.getLong("units"), rs.getBigDecimal("revenue")));
    }

    public List<CategorySales> categorySales(Instant from, Instant to) {
        return jdbc.query("""
                select c.name as category, sum(oi.quantity) as units, sum(oi.line_total) as revenue
                from order_items oi
                join orders o on o.id = oi.order_id
                join products p on p.id = oi.product_id
                join categories c on c.id = p.category_id
                where o.status in %s and o.paid_at >= :from and o.paid_at < :to
                group by c.name order by revenue desc
                """.formatted(REVENUE_STATUSES), range(from, to),
                (rs, i) -> new CategorySales(rs.getString("category"), rs.getLong("units"), rs.getBigDecimal("revenue")));
    }

    public List<Map<String, Object>> inventoryPerformance(Instant from, Instant to, int limit) {
        return jdbc.queryForList("""
                select p.id as productId, p.name as name, i.quantity as stock,
                       coalesce(s.units, 0) as unitsSold
                from products p
                join inventory i on i.product_id = p.id
                left join (
                    select oi.product_id, sum(oi.quantity) as units from order_items oi
                    join orders o on o.id = oi.order_id
                    where o.status in %s and o.paid_at >= :from and o.paid_at < :to
                    group by oi.product_id
                ) s on s.product_id = p.id
                where p.status = 'PUBLISHED'
                order by unitsSold desc, stock asc limit :limit
                """.formatted(REVENUE_STATUSES), range(from, to).addValue("limit", limit));
    }

    public Map<String, Long> ordersByStatus() {
        Map<String, Long> result = new LinkedHashMap<>();
        jdbc.query("select status, count(*) as total from orders group by status", Map.of(),
                rs -> {
                    result.put(rs.getString("status"), rs.getLong("total"));
                });
        return result;
    }

    private static MapSqlParameterSource range(Instant from, Instant to) {
        return new MapSqlParameterSource().addValue("from", Timestamp.from(from)).addValue("to", Timestamp.from(to));
    }
}
