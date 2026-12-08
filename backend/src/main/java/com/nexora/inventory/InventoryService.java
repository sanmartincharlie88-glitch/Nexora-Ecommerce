package com.nexora.inventory;

import com.nexora.audit.AuditAction;
import com.nexora.audit.AuditService;
import com.nexora.common.exception.ApiException;
import com.nexora.common.web.PageResponse;
import com.nexora.common.web.Pagination;
import com.nexora.inventory.InventoryDtos.AdjustmentRequest;
import com.nexora.inventory.InventoryDtos.InventoryRowDto;
import com.nexora.inventory.InventoryDtos.StockLevel;
import com.nexora.inventory.InventoryDtos.TransactionDto;
import java.time.Clock;
import java.time.Instant;
import java.util.Collection;
import java.util.Map;
import java.util.TreeMap;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Transactional stock management. Reservations must run inside the caller's order transaction
 * ({@code MANDATORY}) so a failure on any line rolls back every decrement made for that order.
 */
@Service
@RequiredArgsConstructor
public class InventoryService {

    private final InventoryRepository inventory;
    private final InventoryTransactionRepository transactions;
    private final AuditService audit;
    private final Clock clock;

    @Transactional
    public void initialize(Long productId, int quantity, int lowStockThreshold, Long performedBy) {
        Inventory row = new Inventory();
        row.setProductId(productId);
        row.setQuantity(Math.max(0, quantity));
        row.setLowStockThreshold(Math.max(0, lowStockThreshold));
        inventory.save(row);
        record(productId, InventoryTransactionType.INITIAL, row.getQuantity(), row.getQuantity(), "product",
                String.valueOf(productId), "Opening balance", performedBy);
    }

    /**
     * Atomically reserves stock for every line of an order. Lines are processed in product-id order
     * so concurrent orders lock rows in the same sequence and cannot deadlock.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void reserve(Map<Long, Integer> quantitiesByProduct, String orderNumber,
            Function<Long, String> productName) {
        Instant now = Instant.now(clock);
        for (Map.Entry<Long, Integer> line : new TreeMap<>(quantitiesByProduct).entrySet()) {
            int updated = inventory.decrementIfAvailable(line.getKey(), line.getValue(), now);
            if (updated == 0) {
                int available = inventory.currentQuantity(line.getKey()).orElse(0);
                throw ApiException.conflict("INSUFFICIENT_STOCK", available == 0
                        ? productName.apply(line.getKey()) + " just sold out"
                        : "Only " + available + " of " + productName.apply(line.getKey()) + " left in stock");
            }
            int after = inventory.currentQuantity(line.getKey()).orElse(0);
            record(line.getKey(), InventoryTransactionType.SALE, -line.getValue(), after, "order", orderNumber, null,
                    null);
        }
    }

    /** Returns previously reserved stock (cancelled/expired order, or restock after a refund). */
    @Transactional(propagation = Propagation.MANDATORY)
    public void release(Map<Long, Integer> quantitiesByProduct, String orderNumber, InventoryTransactionType type,
            Long performedBy) {
        Instant now = Instant.now(clock);
        for (Map.Entry<Long, Integer> line : new TreeMap<>(quantitiesByProduct).entrySet()) {
            if (inventory.applyDelta(line.getKey(), line.getValue(), now) == 1) {
                int after = inventory.currentQuantity(line.getKey()).orElse(0);
                record(line.getKey(), type, line.getValue(), after, "order", orderNumber, null, performedBy);
            }
        }
    }

    @Transactional
    public StockLevel adjust(Long productId, AdjustmentRequest request, Long adminId) {
        inventory.findByProductId(productId).orElseThrow(() -> ApiException.notFound("Inventory record"));
        int delta = switch (request.type()) {
            case RESTOCK, RETURN -> Math.abs(request.quantity());
            case DAMAGE -> -Math.abs(request.quantity());
            case ADJUSTMENT -> request.quantity();
            default -> throw ApiException.badRequest("INVALID_ADJUSTMENT",
                    "Manual adjustments must be RESTOCK, RETURN, DAMAGE or ADJUSTMENT");
        };
        if (delta == 0) {
            throw ApiException.badRequest("INVALID_ADJUSTMENT", "Quantity must not be zero");
        }
        if (inventory.applyDelta(productId, delta, Instant.now(clock)) == 0) {
            throw ApiException.unprocessable("NEGATIVE_STOCK", "Adjustment would make stock negative");
        }
        int after = inventory.currentQuantity(productId).orElse(0);
        record(productId, request.type(), delta, after, "manual", null, request.note(), adminId);
        audit.success(AuditAction.INVENTORY_ADJUSTED, "product", productId,
                request.type() + " " + (delta > 0 ? "+" : "") + delta + " -> " + after);
        Inventory row = inventory.findByProductId(productId).orElseThrow();
        return new StockLevel(after, row.getLowStockThreshold());
    }

    @Transactional
    public StockLevel updateThreshold(Long productId, int threshold) {
        Inventory row = inventory.findByProductId(productId)
                .orElseThrow(() -> ApiException.notFound("Inventory record"));
        row.setLowStockThreshold(threshold);
        return new StockLevel(row.getQuantity(), threshold);
    }

    @Transactional(readOnly = true)
    public Map<Long, StockLevel> levels(Collection<Long> productIds) {
        if (productIds.isEmpty()) {
            return Map.of();
        }
        return inventory.findByProductIdIn(productIds).stream()
                .collect(Collectors.toMap(Inventory::getProductId,
                        i -> new StockLevel(i.getQuantity(), i.getLowStockThreshold())));
    }

    @Transactional(readOnly = true)
    public StockLevel level(Long productId) {
        return inventory.findByProductId(productId)
                .map(i -> new StockLevel(i.getQuantity(), i.getLowStockThreshold()))
                .orElse(new StockLevel(0, 0));
    }

    @Transactional(readOnly = true)
    public PageResponse<InventoryRowDto> search(String q, String filter, Integer page, Integer size, String sort) {
        String normalizedFilter = switch (filter == null ? "ALL" : filter.toUpperCase()) {
            case "LOW", "OUT", "ATTENTION" -> filter.toUpperCase();
            default -> "ALL";
        };
        Sort order = switch (sort == null ? "" : sort) {
            case "quantity_desc" -> Sort.by(Sort.Direction.DESC, "i.quantity");
            case "name" -> Sort.by("p.name");
            case "sold" -> Sort.by(Sort.Direction.DESC, "p.soldCount");
            default -> Sort.by(Sort.Direction.ASC, "i.quantity");
        };
        String query = q == null || q.isBlank() ? null : q.trim();
        return PageResponse.from(inventory.search(query, normalizedFilter, Pagination.of(page, size, order)),
                InventoryRowDto::from);
    }

    @Transactional(readOnly = true)
    public PageResponse<TransactionDto> history(Long productId, Integer page, Integer size) {
        var pageable = Pagination.of(page, size, null);
        var result = productId == null ? transactions.findAllByOrderByCreatedAtDescIdDesc(pageable)
                : transactions.findByProductIdOrderByCreatedAtDescIdDesc(productId, pageable);
        return PageResponse.from(result, TransactionDto::from);
    }

    @Transactional(readOnly = true)
    public long lowStockCount() {
        return inventory.countLowStock();
    }

    @Transactional(readOnly = true)
    public long outOfStockCount() {
        return inventory.countOutOfStock();
    }

    private void record(Long productId, InventoryTransactionType type, int change, int after, String refType,
            String refId, String note, Long performedBy) {
        InventoryTransaction tx = new InventoryTransaction();
        tx.setProductId(productId);
        tx.setType(type);
        tx.setQuantityChange(change);
        tx.setQuantityAfter(after);
        tx.setReferenceType(refType);
        tx.setReferenceId(refId);
        tx.setNote(note == null ? null : note.length() > 255 ? note.substring(0, 255) : note);
        tx.setPerformedBy(performedBy);
        tx.setCreatedAt(Instant.now(clock));
        transactions.save(tx);
    }
}
