package com.nexora.it;

import com.nexora.support.IntegrationTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MvcResult;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Role-based access control, object-level authorization (IDOR) and immediate revocation. */
class AuthorizationIT extends IntegrationTest {

    @Autowired
    private JdbcTemplate jdbc;

    private Session admin;
    private long productId;

    @BeforeEach
    void setUp() throws Exception {
        admin = admin();
        productId = createProduct(admin, createCategory(admin), "40.00", 50);
    }

    @Test
    void adminEndpointsRequireTheAdminRole() throws Exception {
        Session customer = customer();
        mvc.perform(get("/api/v1/admin/dashboard")).andExpect(status().isUnauthorized());
        mvc.perform(as(customer, get("/api/v1/admin/dashboard"))).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        mvc.perform(as(customer, get("/api/v1/admin/users"))).andExpect(status().isForbidden());
        mvc.perform(as(customer, json(post("/api/v1/products"), "{}"))).andExpect(status().isForbidden());
        mvc.perform(as(customer, get("/actuator/prometheus"))).andExpect(status().isForbidden());
        mvc.perform(as(admin, get("/api/v1/admin/dashboard"))).andExpect(status().isOk());

        Integer denied = jdbc.queryForObject(
                "select count(*) from audit_logs where action = 'ACCESS_DENIED' and actor_user_id = ?",
                Integer.class, customer.userId());
        assertThat(denied).isGreaterThanOrEqualTo(1);
    }

    @Test
    void customersCannotSeeOrChangeEachOthersOrders() throws Exception {
        Session alice = customer();
        Session mallory = customer();
        MvcResult order = placeOrder(alice, productId, 1).andExpect(status().isCreated()).andReturn();
        long orderId = readLong(order, "$.id");
        String orderNumber = read(order, "$.orderNumber");

        // 404 rather than 403, so order ids cannot be enumerated.
        mvc.perform(as(mallory, get("/api/v1/orders/" + orderId))).andExpect(status().isNotFound());
        mvc.perform(as(mallory, get("/api/v1/orders/number/" + orderNumber))).andExpect(status().isNotFound());
        mvc.perform(as(mallory, json(post("/api/v1/orders/" + orderId + "/cancel"), "{}")))
                .andExpect(status().isNotFound());
        mvc.perform(as(mallory, get("/api/v1/orders"))).andExpect(jsonPath("$.totalElements").value(0));

        mvc.perform(as(alice, get("/api/v1/orders/" + orderId))).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PENDING"));
        mvc.perform(as(admin, get("/api/v1/admin/orders/" + orderId))).andExpect(status().isOk());
    }

    @Test
    void customersCannotTouchEachOthersAddresses() throws Exception {
        Session alice = customer();
        Session mallory = customer();
        String address = """
                {"fullName":"Alice","line1":"1 Main St","city":"Austin","postalCode":"78701","country":"US"}""";
        long addressId = readLong(mvc.perform(as(alice, json(post("/api/v1/users/me/addresses"), address)))
                .andExpect(status().isCreated()).andReturn(), "$.id");
        mvc.perform(as(mallory, json(put("/api/v1/users/me/addresses/" + addressId), address)))
                .andExpect(status().isNotFound());
        mvc.perform(as(mallory, get("/api/v1/users/me/addresses"))).andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void deactivationRevokesExistingSessionsImmediately() throws Exception {
        Session customer = customer();
        mvc.perform(as(customer, get("/api/v1/users/me"))).andExpect(status().isOk());

        mvc.perform(as(admin, json(patch("/api/v1/admin/users/" + customer.userId() + "/status"),
                        "{\"enabled\":false,\"reason\":\"Fraud review\"}")))
                .andExpect(status().isOk());

        mvc.perform(as(customer, get("/api/v1/users/me"))).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/auth/refresh").cookie(customer.refreshCookie())
                .header("X-Requested-With", "XMLHttpRequest")).andExpect(status().isUnauthorized());
        mvc.perform(json(post("/api/v1/auth/login"),
                        "{\"email\":\"%s\",\"password\":\"%s\"}".formatted(customer.email(), PASSWORD)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("ACCOUNT_DISABLED"));
    }

    @Test
    void removingTheAdminRoleInvalidatesOutstandingAdminTokens() throws Exception {
        Session other = admin();
        mvc.perform(as(other, get("/api/v1/admin/dashboard"))).andExpect(status().isOk());
        mvc.perform(as(admin, json(put("/api/v1/admin/users/" + other.userId() + "/roles"),
                "{\"roles\":[\"CUSTOMER\"]}"))).andExpect(status().isOk());
        mvc.perform(as(other, get("/api/v1/admin/dashboard"))).andExpect(status().isUnauthorized());
    }

    @Test
    void adminsCannotLockThemselvesOut() throws Exception {
        mvc.perform(as(admin, json(patch("/api/v1/admin/users/" + admin.userId() + "/status"),
                "{\"enabled\":false}"))).andExpect(status().is4xxClientError());
        mvc.perform(as(admin, json(put("/api/v1/admin/users/" + admin.userId() + "/roles"),
                "{\"roles\":[\"CUSTOMER\"]}"))).andExpect(status().is4xxClientError());
        mvc.perform(as(admin, get("/api/v1/admin/dashboard"))).andExpect(status().isOk());
    }

    @Test
    void responsesCarrySecurityHeaders() throws Exception {
        mvc.perform(get("/api/v1/categories"))
                .andExpect(status().isOk())
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(header().string("X-Frame-Options", "DENY"))
                .andExpect(header().string("Referrer-Policy", "no-referrer"))
                .andExpect(header().exists("Content-Security-Policy"))
                .andExpect(header().exists("X-Request-Id"));
    }

    @Test
    void corsOnlyAllowsConfiguredOrigins() throws Exception {
        mvc.perform(options("/api/v1/products").header("Origin", "http://localhost:5173")
                        .header("Access-Control-Request-Method", "GET"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:5173"))
                .andExpect(header().string("Access-Control-Allow-Credentials", "true"));
        mvc.perform(options("/api/v1/products").header("Origin", "https://evil.example")
                        .header("Access-Control-Request-Method", "GET"))
                .andExpect(status().isForbidden());
    }
}
