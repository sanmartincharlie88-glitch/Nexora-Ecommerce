package com.nexora.it;

import com.nexora.support.IntegrationTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Many shoppers racing for the last units: stock must never be oversold or go negative. */
class ConcurrencyIT extends IntegrationTest {

    private static final int SHOPPERS = 10;
    private static final int STOCK = 3;

    @Autowired
    private JdbcTemplate jdbc;

    @Test
    void lastUnitsAreSoldExactlyOnce() throws Exception {
        Session admin = admin();
        long productId = createProduct(admin, createCategory(admin), "25.00", STOCK);
        List<Session> shoppers = new ArrayList<>();
        for (int i = 0; i < SHOPPERS; i++) {
            Session shopper = customer();
            mvc.perform(as(shopper, json(post("/api/v1/cart/items"),
                    "{\"productId\":%d,\"quantity\":1}".formatted(productId)))).andExpect(status().isOk());
            shoppers.add(shopper);
        }

        CountDownLatch start = new CountDownLatch(1);
        List<Future<Integer>> results = new ArrayList<>();
        try (ExecutorService pool = Executors.newFixedThreadPool(SHOPPERS)) {
            for (Session shopper : shoppers) {
                results.add(pool.submit(() -> {
                    start.await();
                    return placeOrderFromCart(shopper).andReturn().getResponse().getStatus();
                }));
            }
            start.countDown();
        }
        List<Integer> statuses = new ArrayList<>();
        for (Future<Integer> result : results) {
            statuses.add(result.get());
        }

        assertThat(statuses).filteredOn(s -> s == 201).hasSize(STOCK);
        assertThat(statuses).filteredOn(s -> s != 201).allMatch(s -> s == 409);
        assertThat(stockOf(admin, productId)).isZero();
        assertThat(jdbc.queryForObject("select count(*) from orders o join order_items i on i.order_id = o.id"
                + " where i.product_id = ?", Integer.class, productId)).isEqualTo(STOCK);
        assertThat(jdbc.queryForObject("select min(quantity_after) from inventory_transactions where product_id = ?",
                Integer.class, productId)).isZero();
    }
}
