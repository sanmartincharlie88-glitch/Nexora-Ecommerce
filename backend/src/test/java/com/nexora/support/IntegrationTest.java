package com.nexora.support;

import com.jayway.jsonpath.JsonPath;
import com.nexora.security.UserStatusCache;
import com.nexora.user.RoleName;
import com.nexora.user.RoleRepository;
import com.nexora.user.User;
import com.nexora.user.UserRepository;
import com.stripe.Stripe;
import jakarta.servlet.http.Cookie;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.mysql.MySQLContainer;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicLong;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Base class for integration tests: the full Spring context against a real MySQL 8.4 (Testcontainers) with
 * Flyway migrations, exercised through MockMvc so the complete security filter chain runs.
 * One container and one application context are shared by every {@code *IT} class.
 */
@SpringBootTest
@AutoConfigureMockMvc
public abstract class IntegrationTest {

    protected static final String PASSWORD = "Copper-Lantern-42";
    protected static final String WEBHOOK_SECRET = "whsec_" + UUID.randomUUID().toString().replace("-", "");
    private static final AtomicLong SEQUENCE = new AtomicLong(System.currentTimeMillis() % 100_000);

    private static final MySQLContainer MYSQL = new MySQLContainer("mysql:8.4")
            .withUrlParam("connectionTimeZone", "UTC")
            .withUrlParam("forceConnectionTimeZoneToSession", "true");

    static {
        MYSQL.start();
    }

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) throws Exception {
        byte[] key = new byte[48];
        new SecureRandom().nextBytes(key);
        String jwtSecret = Base64.getEncoder().encodeToString(key);
        String uploads = Files.createTempDirectory("nexora-it-uploads").toString();
        registry.add("spring.datasource.url", MYSQL::getJdbcUrl);
        registry.add("spring.datasource.username", MYSQL::getUsername);
        registry.add("spring.datasource.password", MYSQL::getPassword);
        registry.add("nexora.security.jwt-secret", () -> jwtSecret);
        registry.add("nexora.security.rate-limit.enabled", () -> "false");
        registry.add("nexora.payments.stripe-webhook-secret", () -> WEBHOOK_SECRET);
        registry.add("nexora.storage.local-directory", () -> uploads);
    }

    @Autowired
    protected MockMvc mvc;
    @Autowired
    protected UserRepository users;
    @Autowired
    protected RoleRepository roles;
    @Autowired
    protected TransactionTemplate tx;
    @Autowired
    protected UserStatusCache statusCache;

    /** An authenticated browser session: bearer token plus the HttpOnly refresh cookie. */
    public record Session(Long userId, String email, String accessToken, Cookie refreshCookie) {
    }

    protected static String uniqueEmail(String prefix) {
        return prefix + "-" + SEQUENCE.incrementAndGet() + "@example.com";
    }

    protected static long nextId() {
        return SEQUENCE.incrementAndGet();
    }

    protected static <T> T read(MvcResult result, String path) throws Exception {
        return JsonPath.read(result.getResponse().getContentAsString(), path);
    }

    protected static long readLong(MvcResult result, String path) throws Exception {
        return ((Number) read(result, path)).longValue();
    }

    protected static MockHttpServletRequestBuilder as(Session session, MockHttpServletRequestBuilder request) {
        return request.header("Authorization", "Bearer " + session.accessToken());
    }

    protected static MockHttpServletRequestBuilder json(MockHttpServletRequestBuilder request, String body) {
        return request.contentType(MediaType.APPLICATION_JSON).content(body);
    }

    protected Session register(String email) throws Exception {
        MvcResult result = mvc.perform(json(post("/api/v1/auth/register"), """
                {"email":"%s","password":"%s","firstName":"Test","lastName":"Customer"}""".formatted(email, PASSWORD)))
                .andExpect(status().isCreated()).andReturn();
        return session(result, email);
    }

    protected Session login(String email) throws Exception {
        MvcResult result = mvc.perform(json(post("/api/v1/auth/login"), """
                {"email":"%s","password":"%s"}""".formatted(email, PASSWORD)))
                .andExpect(status().isOk()).andReturn();
        return session(result, email);
    }

    private static Session session(MvcResult result, String email) throws Exception {
        return new Session(readLong(result, "$.user.id"), email, read(result, "$.accessToken"),
                result.getResponse().getCookie("nexora_rt"));
    }

    /** A customer with a verified e-mail address, allowed to place orders. */
    protected Session customer() throws Exception {
        Session session = register(uniqueEmail("customer"));
        tx.executeWithoutResult(s -> users.findById(session.userId()).orElseThrow().setEmailVerified(true));
        return session;
    }

    protected Session admin() throws Exception {
        String email = uniqueEmail("admin");
        Session registered = register(email);
        tx.executeWithoutResult(s -> {
            User user = users.findById(registered.userId()).orElseThrow();
            user.getRoles().add(roles.findByName(RoleName.ADMIN).orElseThrow());
            user.setEmailVerified(true);
        });
        statusCache.evict(registered.userId());
        return login(email);
    }

    protected long createCategory(Session admin) throws Exception {
        long n = nextId();
        MvcResult result = mvc.perform(as(admin, json(post("/api/v1/categories"), """
                {"name":"Category %d","description":"Test category","sortOrder":0}""".formatted(n))))
                .andExpect(status().isCreated()).andReturn();
        return readLong(result, "$.id");
    }

    /** Creates a published product through the admin API and returns its id. */
    protected long createProduct(Session admin, long categoryId, String price, int stock) throws Exception {
        long n = nextId();
        MvcResult result = mvc.perform(as(admin, json(post("/api/v1/products"), """
                {"name":"Test Product %d","sku":"TST-%d","description":"A product used by integration tests.",
                 "price":%s,"categoryId":%d,"status":"PUBLISHED","initialStock":%d,
                 "imageUrls":["https://images.unsplash.com/photo-1505740420928-5e560c06d30e"]}"""
                .formatted(n, n, price, categoryId, stock))))
                .andExpect(status().isCreated()).andReturn();
        return readLong(result, "$.id");
    }

    protected int stockOf(Session admin, long productId) throws Exception {
        MvcResult result = mvc.perform(as(admin, get("/api/v1/admin/products/" + productId)))
                .andExpect(status().isOk()).andReturn();
        return ((Number) read(result, "$.stockQuantity")).intValue();
    }

    /** Adds to the cart and places an order with standard delivery; returns the raw result. */
    protected ResultActions placeOrder(Session customer, long productId, int quantity) throws Exception {
        mvc.perform(as(customer, json(post("/api/v1/cart/items"),
                "{\"productId\":%d,\"quantity\":%d}".formatted(productId, quantity))));
        return placeOrderFromCart(customer);
    }

    protected ResultActions placeOrderFromCart(Session customer) throws Exception {
        return mvc.perform(as(customer, json(post("/api/v1/orders"), """
                {"deliveryMethod":"STANDARD","shippingAddress":{"fullName":"Test Customer","line1":"1 Main St",
                 "city":"Austin","state":"TX","postalCode":"78701","country":"US"}}""")));
    }

    // ------------------------------------------------------------------ Stripe webhooks (signed like Stripe does)

    protected static String checkoutCompletedEvent(String eventId, String sessionId, long orderId, long amountMinor,
            String currency) {
        return """
                {"id":"%s","object":"event","api_version":"%s","created":%d,"livemode":false,"pending_webhooks":1,
                 "type":"checkout.session.completed",
                 "data":{"object":{"id":"%s","object":"checkout.session","client_reference_id":"%d",
                   "payment_status":"paid","status":"complete","amount_total":%d,"currency":"%s",
                   "payment_intent":"pi_test_%s","metadata":{"order_id":"%d"}}}}"""
                .formatted(eventId, Stripe.API_VERSION, Instant.now().getEpochSecond(), sessionId, orderId,
                        amountMinor, currency, UUID.randomUUID().toString().replace("-", ""), orderId);
    }

    protected static String sign(String payload, String secret) throws Exception {
        long timestamp = Instant.now().getEpochSecond();
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        String signature = HexFormat.of().formatHex(
                mac.doFinal((timestamp + "." + payload).getBytes(StandardCharsets.UTF_8)));
        return "t=" + timestamp + ",v1=" + signature;
    }

    protected ResultActions deliverWebhook(String payload, String signature) throws Exception {
        return mvc.perform(post("/api/v1/payments/webhook")
                .contentType(MediaType.APPLICATION_JSON)
                .header("Stripe-Signature", signature)
                .content(payload));
    }
}
