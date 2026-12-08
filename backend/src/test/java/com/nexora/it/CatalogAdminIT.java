package com.nexora.it;

import com.nexora.support.IntegrationTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MvcResult;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Product lifecycle, inventory ledger, catalogue search and user-generated content handling. */
class CatalogAdminIT extends IntegrationTest {

    private Session admin;
    private long categoryId;

    @BeforeEach
    void setUp() throws Exception {
        admin = admin();
        categoryId = createCategory(admin);
    }

    private String productBody(long n, String status, String price) {
        return """
                {"name":"Lifecycle Lamp %d","sku":"LIFE-%d","description":"A lamp.","price":%s,
                 "categoryId":%d,"status":"%s","initialStock":5,"lowStockThreshold":2,
                 "specifications":[{"name":"Bulb","value":"E27"}]}""".formatted(n, n, price, categoryId, status);
    }

    @Test
    void draftProductsStayHiddenUntilPublished() throws Exception {
        long n = nextId();
        MvcResult created = mvc.perform(as(admin, json(post("/api/v1/products"), productBody(n, "DRAFT", "80.00"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.slug").value("lifecycle-lamp-" + n))
                .andExpect(jsonPath("$.stockQuantity").value(5))
                .andReturn();
        long id = readLong(created, "$.id");
        String slug = read(created, "$.slug");

        mvc.perform(get("/api/v1/products/" + slug)).andExpect(status().isNotFound());
        mvc.perform(as(admin, json(patch("/api/v1/admin/products/" + id + "/status"), "{\"status\":\"PUBLISHED\"}")))
                .andExpect(status().isOk());
        mvc.perform(get("/api/v1/products/" + slug)).andExpect(status().isOk())
                .andExpect(jsonPath("$.finalPrice").value(80.00))
                .andExpect(jsonPath("$.specifications[0].name").value("Bulb"));

        mvc.perform(as(admin, json(put("/api/v1/products/" + id), productBody(n, "PUBLISHED", "64.00")
                        .replace("\"initialStock\":5,", "\"discountPrice\":59.00,"))))
                .andExpect(status().isOk());
        mvc.perform(get("/api/v1/products/" + slug))
                .andExpect(jsonPath("$.finalPrice").value(59.00))
                .andExpect(jsonPath("$.discountPercent").value(8));

        mvc.perform(as(admin, delete("/api/v1/products/" + id))).andExpect(status().isNoContent());
        mvc.perform(get("/api/v1/products/" + slug)).andExpect(status().isNotFound());
        mvc.perform(as(admin, get("/api/v1/admin/products/" + id))).andExpect(jsonPath("$.status").value("ARCHIVED"));
    }

    @Test
    void validatesProductInput() throws Exception {
        long n = nextId();
        mvc.perform(as(admin, json(post("/api/v1/products"), productBody(n, "PUBLISHED", "-1"))))
                .andExpect(status().isBadRequest());
        mvc.perform(as(admin, json(post("/api/v1/products"),
                        productBody(n, "PUBLISHED", "10.00").replace("LIFE-", "bad sku "))))
                .andExpect(status().isBadRequest());
        mvc.perform(as(admin, json(post("/api/v1/products"), productBody(n, "PUBLISHED", "10.00")
                        .replace("\"initialStock\":5", "\"imageUrls\":[\"javascript:alert(1)\"],\"initialStock\":5"))))
                .andExpect(status().isBadRequest());
    }

    @Test
    void inventoryAdjustmentsAreLedgeredAndCannotGoNegative() throws Exception {
        long productId = createProduct(admin, categoryId, "12.00", 4);
        mvc.perform(as(admin, json(post("/api/v1/admin/inventory/" + productId + "/adjustments"),
                        "{\"type\":\"RESTOCK\",\"quantity\":6,\"note\":\"Supplier delivery\"}")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.quantity").value(10));
        mvc.perform(as(admin, json(post("/api/v1/admin/inventory/" + productId + "/adjustments"),
                        "{\"type\":\"DAMAGE\",\"quantity\":11,\"note\":\"Flood\"}")))
                .andExpect(status().is4xxClientError());
        mvc.perform(as(admin, get("/api/v1/admin/inventory/" + productId + "/transactions")))
                .andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.content[0].type").value("RESTOCK"))
                .andExpect(jsonPath("$.content[0].quantityAfter").value(10));
        mvc.perform(as(admin, get("/api/v1/admin/audit-logs?action=INVENTORY_ADJUSTED")))
                .andExpect(jsonPath("$.totalElements").isNumber());
    }

    @Test
    void searchEscapesWildcardsAndFiltersByPrice() throws Exception {
        long id = createProduct(admin, categoryId, "333.33", 3);
        String name = read(mvc.perform(as(admin, get("/api/v1/admin/products/" + id))).andReturn(), "$.name");
        mvc.perform(get("/api/v1/products").param("q", name)).andExpect(jsonPath("$.totalElements").value(1));
        mvc.perform(get("/api/v1/products").param("q", "%")).andExpect(jsonPath("$.totalElements").value(0));
        mvc.perform(get("/api/v1/products").param("q", name).param("maxPrice", "300"))
                .andExpect(jsonPath("$.totalElements").value(0));
        mvc.perform(get("/api/v1/products").param("size", "1000")).andExpect(jsonPath("$.size").value(100));
    }

    @Test
    void reviewsAreSanitisedAndLimitedToOnePerCustomer() throws Exception {
        long productId = createProduct(admin, categoryId, "20.00", 3);
        Session customer = customer();
        String review = """
                {"rating":4,"title":"<img src=x onerror=alert(1)>Lovely","body":"Works well <script>alert(1)</script>for me."}""";
        mvc.perform(as(customer, json(post("/api/v1/products/" + productId + "/reviews"), review)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.title").value("Lovely"))
                .andExpect(jsonPath("$.body").value("Works well for me."))
                .andExpect(jsonPath("$.verifiedPurchase").value(false));
        mvc.perform(as(customer, json(post("/api/v1/products/" + productId + "/reviews"), review)))
                .andExpect(status().isConflict());
        mvc.perform(post("/api/v1/products/" + productId + "/reviews").contentType("application/json").content(review))
                .andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/products/" + productId + "/reviews/summary"))
                .andExpect(jsonPath("$.averageRating").value(4.0))
                .andExpect(jsonPath("$.reviewCount").value(1));
    }
}
