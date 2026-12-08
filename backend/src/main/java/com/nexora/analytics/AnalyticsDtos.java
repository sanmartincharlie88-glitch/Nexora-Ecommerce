package com.nexora.analytics;

import com.nexora.inventory.InventoryDtos.InventoryRowDto;
import com.nexora.payment.PaymentDtos.RecentTransaction;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

public final class AnalyticsDtos {

    private AnalyticsDtos() {
    }

    public record RevenuePoint(String period, BigDecimal revenue, long orders, BigDecimal averageOrderValue) {
    }

    public record CustomerPoint(String period, long newCustomers, long cumulativeCustomers) {
    }

    public record ProductPerformance(Long productId, String name, long unitsSold, BigDecimal revenue) {
    }

    public record CategorySales(String category, long unitsSold, BigDecimal revenue) {
    }

    public record InventoryPerformance(Long productId, String name, int stock, long unitsSold,
            BigDecimal sellThroughRate, Integer daysOfCover) {
    }

    public record Dashboard(
            BigDecimal totalRevenue,
            long totalOrders,
            long totalCustomers,
            long totalProducts,
            BigDecimal averageOrderValue,
            long pendingOrders,
            long awaitingFulfilment,
            long completedOrders,
            long lowStockProducts,
            long outOfStockProducts,
            BigDecimal revenueLast30Days,
            BigDecimal revenueChangePercent,
            Map<String, Long> ordersByStatus,
            List<RevenuePoint> monthlyRevenue,
            List<CategorySales> salesByCategory,
            List<ProductPerformance> bestSellers,
            List<RecentTransaction> recentTransactions,
            List<InventoryRowDto> lowStockItems) {
    }

    public record Summary(BigDecimal revenue, long orders, BigDecimal averageOrderValue, long unitsSold,
            long newCustomers) {
    }

    public record Report(LocalDate from, LocalDate to, Granularity granularity, Summary summary,
            List<RevenuePoint> revenue, List<CustomerPoint> customerGrowth, List<ProductPerformance> topProducts,
            List<CategorySales> categories, List<InventoryPerformance> inventory) {
    }
}
