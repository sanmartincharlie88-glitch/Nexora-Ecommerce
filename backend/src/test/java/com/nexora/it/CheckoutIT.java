package com.nexora.it;

import com.nexora.order.OrderService;
import com.nexora.support.IntegrationTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MvcResult;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Cart → order → signed Stripe webhook, with server-side pricing, idempotency and amount verification. */
class CheckoutIT extends IntegrationTest {

    @Autowired
    private JdbcTemplate jdbc;
    @Autowired
    private OrderService orderService;

    private Session admin;
    private long productId;

    @BeforeEach
    void setUp() throws Exception {
        admin = admin();
        productId = createProduct(admin, createCategory(admin), "49.50", 10);
    }

    private MvcResult order(Session customer, int quantity) throws Exception {
        return placeOrder(customer, productId, quantity).andExpect(status().isCreated()).andReturn();
    }

    private String orderStatus(Session customer, long orderId) throws Exception {
        return read(mvc.perform(as(customer, get("/api/v1/orders/" + orderId))).andReturn(), "$.status");
    }

    @Test
    void unverifiedCustomersCannotPlaceOrders() throws Exception {
        Session unverified = register(uniqueEmail("unverified"));
        placeOrder(unverified, productId, 1)
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("EMAIL_NOT_VERIFIED"));
        assertThat(stockOf(admin, productId)).isEqualTo(10);
    }

    @Test
    void ordersArePricedServerSideAndReserveStock() throws Exception {
        Session customer = customer();
        // Extra client-supplied price fields are ignored: amounts only come from the catalogue.
        mvc.perform(as(customer, json(post("/api/v1/cart/items"),
                "{\"productId\":%d,\"quantity\":2,\"unitPrice\":0.01,\"total\":0.01}".formatted(productId))))
                .andExpect(status().isOk());
        MvcResult order = placeOrderFromCart(customer).andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.subtotal").value(99.00))
                .andExpect(jsonPath("$.shippingTotal").value(0.00))
                .andExpect(jsonPath("$.grandTotal").value(99.00))
                .andExpect(jsonPath("$.items[0].unitPrice").value(49.50))
                .andReturn();
        assertThat(stockOf(admin, productId)).isEqualTo(8);
        assertThat((String) read(order, "$.orderNumber")).matches("NX-\\d{6}-[A-Z2-9]{5}");
        mvc.perform(as(customer, get("/api/v1/cart"))).andExpect(jsonPath("$.items.length()").value(1));
    }

    @Test
    void signedWebhookMarksTheOrderPaidExactlyOnce() throws Exception {
        Session customer = customer();
        long orderId = readLong(order(customer, 2), "$.id");
        String payload = checkoutCompletedEvent("evt_" + nextId(), "cs_test_" + nextId(), orderId, 9_900, "usd");

        deliverWebhook(payload, sign(payload, WEBHOOK_SECRET)).andExpect(status().isOk());
        MvcResult paid = mvc.perform(as(customer, get("/api/v1/orders/" + orderId)))
                .andExpect(jsonPath("$.status").value("PAID"))
                .andExpect(jsonPath("$.payments[0].status").value("SUCCEEDED"))
                .andReturn();
        int timeline = ((List<?>) read(paid, "$.timeline")).size();

        // Stripe retries deliveries: the same event must not be applied twice.
        deliverWebhook(payload, sign(payload, WEBHOOK_SECRET)).andExpect(status().isOk());
        mvc.perform(as(customer, get("/api/v1/orders/" + orderId)))
                .andExpect(jsonPath("$.payments.length()").value(1))
                .andExpect(jsonPath("$.timeline.length()").value(timeline));
        assertThat(jdbc.queryForObject("select sold_count from products where id = ?", Integer.class, productId))
                .isEqualTo(2);
        // Purchased items leave the cart once payment succeeds.
        mvc.perform(as(customer, get("/api/v1/cart"))).andExpect(jsonPath("$.items.length()").value(0));
        mvc.perform(as(customer, get("/api/v1/notifications"))).andExpect(jsonPath("$.totalElements").value(1));
    }

    @Test
    void rejectsUnsignedOrForgedWebhooks() throws Exception {
        Session customer = customer();
        long orderId = readLong(order(customer, 1), "$.id");
        String payload = checkoutCompletedEvent("evt_" + nextId(), "cs_test_" + nextId(), orderId, 5_449, "usd");

        deliverWebhook(payload, "t=1,v1=deadbeef").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_SIGNATURE"));
        deliverWebhook(payload, sign(payload, "whsec_attacker")).andExpect(status().isBadRequest());
        String tampered = payload.replace("\"amount_total\":5449", "\"amount_total\":1");
        deliverWebhook(tampered, sign(payload, WEBHOOK_SECRET)).andExpect(status().isBadRequest());

        assertThat(orderStatus(customer, orderId)).isEqualTo("PENDING");
        assertThat(jdbc.queryForObject("select count(*) from audit_logs where action = 'INVALID_WEBHOOK_SIGNATURE'",
                Integer.class)).isGreaterThanOrEqualTo(3);
    }

    @Test
    void amountMismatchIsHeldForReviewInsteadOfFulfilled() throws Exception {
        Session customer = customer();
        long orderId = readLong(order(customer, 1), "$.id");
        String payload = checkoutCompletedEvent("evt_" + nextId(), "cs_test_" + nextId(), orderId, 100, "usd");

        deliverWebhook(payload, sign(payload, WEBHOOK_SECRET)).andExpect(status().isOk());
        mvc.perform(as(admin, get("/api/v1/admin/orders/" + orderId)))
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.payments[0].status").value("REQUIRES_REVIEW"));
        assertThat(jdbc.queryForObject("select count(*) from audit_logs where action = 'PAYMENT_AMOUNT_MISMATCH'"
                + " and target_id = (select order_number from orders where id = ?)", Integer.class, orderId))
                .isOne();
    }

    @Test
    void cancellingAPendingOrderReleasesStock() throws Exception {
        Session customer = customer();
        long orderId = readLong(order(customer, 3), "$.id");
        assertThat(stockOf(admin, productId)).isEqualTo(7);
        mvc.perform(as(customer, json(post("/api/v1/orders/" + orderId + "/cancel"), "{\"reason\":\"Changed mind\"}")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED"));
        assertThat(stockOf(admin, productId)).isEqualTo(10);
        // A paid order can no longer be cancelled by the customer.
        mvc.perform(as(customer, json(post("/api/v1/orders/" + orderId + "/cancel"), "{}")))
                .andExpect(status().is4xxClientError());
    }

    @Test
    void unpaidOrdersExpireAndReturnTheirStock() throws Exception {
        Session customer = customer();
        long orderId = readLong(order(customer, 4), "$.id");
        assertThat(stockOf(admin, productId)).isEqualTo(6);
        jdbc.update("update orders set expires_at = utc_timestamp(6) - interval 1 minute where id = ?", orderId);

        orderService.expireUnpaidOrders();

        assertThat(orderStatus(customer, orderId)).isEqualTo("CANCELLED");
        assertThat(stockOf(admin, productId)).isEqualTo(10);
    }

    @Test
    void couponsAreValidatedAndRedeemedServerSide() throws Exception {
        String code = "IT" + nextId();
        mvc.perform(as(admin, json(post("/api/v1/admin/coupons"), """
                {"code":"%s","description":"10%% off","discountType":"PERCENTAGE","discountValue":10,
                 "minOrderAmount":50,"usageLimit":1,"active":true}""".formatted(code))))
                .andExpect(status().isCreated());

        Session first = customer();
        mvc.perform(as(first, json(post("/api/v1/cart/items"), "{\"productId\":%d,\"quantity\":1}".formatted(productId))));
        mvc.perform(as(first, json(post("/api/v1/cart/coupon"), "{\"code\":\"%s\"}".formatted(code))))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("COUPON_INVALID"));
        mvc.perform(as(first, json(post("/api/v1/cart/items"), "{\"productId\":%d,\"quantity\":1}".formatted(productId))));
        mvc.perform(as(first, json(post("/api/v1/cart/coupon"), "{\"code\":\"%s\"}".formatted(code.toLowerCase()))))
                .andExpect(status().isOk());
        placeOrderFromCart(first).andExpect(status().isCreated())
                .andExpect(jsonPath("$.discountTotal").value(9.90))
                .andExpect(jsonPath("$.grandTotal").value(89.10))
                .andExpect(jsonPath("$.couponCode").value(code));

        Session second = customer();
        mvc.perform(as(second, json(post("/api/v1/cart/items"), "{\"productId\":%d,\"quantity\":2}".formatted(productId))));
        mvc.perform(as(second, json(post("/api/v1/cart/coupon"), "{\"code\":\"%s\"}".formatted(code))))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.detail").value("This code has reached its usage limit"));
    }
}
