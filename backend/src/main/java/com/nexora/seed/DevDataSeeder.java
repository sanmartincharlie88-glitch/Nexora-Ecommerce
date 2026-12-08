package com.nexora.seed;

import com.nexora.auth.PasswordPolicy;
import com.nexora.cart.DeliveryMethod;
import com.nexora.category.Category;
import com.nexora.category.CategoryRepository;
import com.nexora.common.config.NexoraProperties;
import com.nexora.common.exception.ApiException;
import com.nexora.common.util.Money;
import com.nexora.common.util.SecureTokens;
import com.nexora.common.util.Slugs;
import com.nexora.coupon.Coupon;
import com.nexora.coupon.CouponRepository;
import com.nexora.coupon.CouponService;
import com.nexora.coupon.DiscountType;
import com.nexora.inventory.Inventory;
import com.nexora.inventory.InventoryRepository;
import com.nexora.inventory.InventoryTransaction;
import com.nexora.inventory.InventoryTransactionRepository;
import com.nexora.inventory.InventoryTransactionType;
import com.nexora.order.Order;
import com.nexora.order.OrderItem;
import com.nexora.order.OrderRepository;
import com.nexora.order.OrderStatus;
import com.nexora.payment.Payment;
import com.nexora.payment.PaymentRepository;
import com.nexora.payment.PaymentStatus;
import com.nexora.payment.Refund;
import com.nexora.payment.RefundRepository;
import com.nexora.payment.RefundStatus;
import com.nexora.product.Product;
import com.nexora.product.ProductImage;
import com.nexora.product.ProductRepository;
import com.nexora.product.ProductSpecification;
import com.nexora.product.ProductStatus;
import com.nexora.review.Review;
import com.nexora.review.ReviewRepository;
import com.nexora.user.Address;
import com.nexora.user.AddressRepository;
import com.nexora.user.Role;
import com.nexora.user.RoleName;
import com.nexora.user.RoleRepository;
import com.nexora.user.User;
import com.nexora.user.UserRepository;
import com.nexora.wishlist.Wishlist;
import com.nexora.wishlist.WishlistItem;
import com.nexora.wishlist.WishlistRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Random;
import java.util.Set;
import java.util.function.ToDoubleFunction;

/**
 * Development-only demonstration data, active solely under the {@code dev} profile.
 * <ul>
 *   <li>Creates the admin and demo customer accounts from the {@code SEED_*} environment variables. Credentials
 *       are never hard-coded; if they are unset the accounts are skipped with a warning.</li>
 *   <li>On an empty catalogue, generates categories, products, inventory, coupons, ~60 synthetic customers and
 *       ~12 months of orders with payments, refunds, reviews and a consistent inventory ledger, so the storefront
 *       and admin analytics have realistic data.</li>
 * </ul>
 * Synthetic customers use reserved {@code example.com} addresses and an unguessable random password, so nobody can
 * sign in as them. Seeded payments use provider {@code SEED}: they never touch Stripe and cannot be refunded.
 * The generator uses a fixed random seed; dates are relative to the moment it runs.
 */
@Slf4j
@Component
@Profile("dev")
@RequiredArgsConstructor
public class DevDataSeeder implements ApplicationRunner {

    static final String PROVIDER = "SEED";
    private static final int SYNTHETIC_CUSTOMERS = 60;
    private static final int HISTORICAL_ORDERS = 420;
    private static final int RECENT_ORDERS = 6;
    private static final int TARGET_REVIEWS = 130;
    private static final int UNVERIFIED_REVIEWS = 10;
    private static final String CURRENCY = "USD";
    private static final char[] CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789".toCharArray();
    private static final DateTimeFormatter NUMBER_DATE = DateTimeFormatter.ofPattern("yyMMdd");
    private static final Set<String> NEW_ARRIVALS = Set.of("AUD-1005", "WRB-2003", "BTY-9005", "FIT-1104");

    private final NexoraProperties properties;
    private final PasswordEncoder passwordEncoder;
    private final TransactionTemplate transactionTemplate;
    private final Clock clock;
    private final UserRepository users;
    private final RoleRepository roles;
    private final AddressRepository addresses;
    private final CategoryRepository categories;
    private final ProductRepository products;
    private final InventoryRepository inventory;
    private final InventoryTransactionRepository inventoryTransactions;
    private final CouponRepository coupons;
    private final CouponService couponService;
    private final OrderRepository orders;
    private final PaymentRepository payments;
    private final RefundRepository refunds;
    private final ReviewRepository reviews;
    private final WishlistRepository wishlists;

    @Override
    public void run(ApplicationArguments args) {
        Instant now = Instant.now(clock);
        Accounts accounts = transactionTemplate.execute(status -> seedAccounts(now));
        if (products.count() > 0) {
            log.info("Demo catalogue already present; skipping demo data generation");
            return;
        }
        long started = System.nanoTime();
        Run run = new Run(accounts, now);
        transactionTemplate.executeWithoutResult(status -> run.seed());
        log.info("Seeded demo data in {} ms: {} categories, {} products, {} customers, {} orders, {} reviews",
                Duration.ofNanos(System.nanoTime() - started).toMillis(), run.categoryByKey.size(),
                run.catalogue.size(), run.shoppers.size(), run.planned.size(), run.reviewCount);
    }

    // ------------------------------------------------------------------------------------------------ accounts

    private record Accounts(Long adminId, User customer, Address customerAddress) {
    }

    private Accounts seedAccounts(Instant now) {
        NexoraProperties.Seed seed = properties.seed();
        if (seed == null) {
            log.warn("No nexora.seed configuration; demo accounts not created");
            return new Accounts(null, null, null);
        }
        User admin = ensureAccount(seed.adminEmail(), seed.adminPassword(), "Store", "Admin",
                List.of(RoleName.ADMIN, RoleName.CUSTOMER), now.minus(400, ChronoUnit.DAYS), "SEED_ADMIN");
        User customer = ensureAccount(seed.customerEmail(), seed.customerPassword(), "Jordan", "Lee",
                List.of(RoleName.CUSTOMER), now.minus(120, ChronoUnit.DAYS), "SEED_CUSTOMER");
        Address address = null;
        if (customer != null) {
            address = addresses.findByUserIdOrderByDefaultAddressDescCreatedAtDesc(customer.getId()).stream()
                    .findFirst().orElseGet(() -> {
                        Address created = new Address();
                        created.setUserId(customer.getId());
                        created.setLabel("Home");
                        created.setFullName(customer.fullName());
                        created.setLine1("221 Market Street");
                        created.setLine2("Apt 5C");
                        created.setCity("San Francisco");
                        created.setState("CA");
                        created.setPostalCode("94105");
                        created.setCountry("US");
                        created.setPhone("+1 555-0142");
                        created.setDefaultAddress(true);
                        created.setCreatedAt(customer.getCreatedAt());
                        return addresses.save(created);
                    });
        }
        return new Accounts(admin == null ? null : admin.getId(), customer, address);
    }

    private User ensureAccount(String email, String password, String firstName, String lastName,
            List<RoleName> roleNames, Instant createdAt, String envPrefix) {
        if (isBlank(email) || isBlank(password)) {
            log.warn("{}_EMAIL / {}_PASSWORD are not set; that demo account was not created", envPrefix, envPrefix);
            return null;
        }
        String normalized = email.trim().toLowerCase(Locale.ROOT);
        User existing = users.findByEmailIgnoreCase(normalized).orElse(null);
        if (existing != null) {
            return existing;
        }
        try {
            PasswordPolicy.validate(password, normalized);
        } catch (ApiException e) {
            log.warn("{}_PASSWORD does not meet the password policy (10-72 characters with letters and digits, "
                    + "not a common password); that demo account was not created", envPrefix);
            return null;
        }
        User user = new User();
        user.setEmail(normalized);
        user.setPasswordHash(passwordEncoder.encode(password));
        user.setFirstName(firstName);
        user.setLastName(lastName);
        user.setEmailVerified(true);
        user.setCreatedAt(createdAt);
        user.setUpdatedAt(createdAt);
        for (RoleName roleName : roleNames) {
            user.getRoles().add(role(roleName));
        }
        users.save(user);
        log.info("Created demo account from {}_EMAIL with roles {}", envPrefix, roleNames);
        return user;
    }

    private Role role(RoleName name) {
        return roles.findByName(name).orElseThrow(() -> new IllegalStateException("Missing role " + name));
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }

    // ------------------------------------------------------------------------------------------------ generator

    private record CatalogItem(Product product, DemoCatalog.ProductSeed seed, double weight, double ratingBias,
            Instant availableFrom, Instant availableUntil) {
    }

    private record Shopper(User user, Address address, double loyalty) {
    }

    private enum Fate {
        RANDOM, COMPLETE, CANCEL
    }

    private record StockEvent(Instant at, InventoryTransactionType type, int change, String orderNumber) {
    }

    private static final class PlannedOrder {
        private Order order;
        private Coupon coupon;
        private Instant paidAt;
        private Instant cancelledAt;
        private Instant refundedAt;
        private String refundReason;
    }

    private final class Run {

        private final Random random = new Random(42);
        private final Accounts accounts;
        private final Instant now;
        private final Instant launch;
        private final Map<String, Category> categoryByKey = new LinkedHashMap<>();
        private final List<CatalogItem> catalogue = new ArrayList<>();
        private final Map<Long, CatalogItem> catalogueById = new HashMap<>();
        private final List<Shopper> shoppers = new ArrayList<>();
        private final List<PlannedOrder> planned = new ArrayList<>();
        private final Set<String> orderNumbers = new HashSet<>();
        private final Map<Long, List<StockEvent>> stockEvents = new HashMap<>();
        private final Map<Long, Integer> soldCounts = new HashMap<>();
        private final List<Coupon> seededCoupons = new ArrayList<>();
        private int reviewCount;

        Run(Accounts accounts, Instant now) {
            this.accounts = accounts;
            this.now = now;
            this.launch = now.minus(400, ChronoUnit.DAYS);
        }

        void seed() {
            seedCategories();
            seedProducts();
            seedCoupons();
            seedShoppers();
            seedOrders();
            seedPayments();
            seedInventory();
            seedReviews();
            seedWishlist();
        }

        // ---- catalogue

        private void seedCategories() {
            int order = 0;
            for (DemoCatalog.CategorySeed seed : DemoCatalog.CATEGORIES) {
                Category category = new Category();
                category.setName(seed.name());
                category.setSlug(Slugs.slugify(seed.name()));
                category.setDescription(seed.description());
                category.setImageUrl(DemoCatalog.imageUrl(seed.imageId(), 800));
                category.setParentId(seed.parentKey() == null ? null : categoryByKey.get(seed.parentKey()).getId());
                category.setSortOrder(order++);
                category.setCreatedAt(launch);
                category.setUpdatedAt(launch);
                categoryByKey.put(seed.key(), categories.save(category));
            }
        }

        private void seedProducts() {
            List<Product> entities = new ArrayList<>();
            List<CatalogItem> pending = new ArrayList<>();
            for (DemoCatalog.ProductSeed seed : DemoCatalog.PRODUCTS) {
                Instant created = NEW_ARRIVALS.contains(seed.sku())
                        ? now.minus(4 + random.nextInt(18), ChronoUnit.DAYS).minusSeconds(random.nextInt(86_400))
                        : launch.plus(random.nextInt(30), ChronoUnit.DAYS).plusSeconds(random.nextInt(86_400));
                Product product = new Product();
                product.setSku(seed.sku());
                product.setSlug(Slugs.slugify(seed.name()));
                product.setName(seed.name());
                product.setBrand(seed.brand());
                product.setShortDescription(seed.shortDescription());
                product.setDescription(seed.description());
                product.setPrice(Money.of(seed.price()));
                product.setDiscountPrice(seed.discountPrice() == null ? null : Money.of(seed.discountPrice()));
                product.setCategory(categoryByKey.get(seed.categoryKey()));
                product.setStatus(seed.status());
                product.setFeatured(seed.featured());
                product.setCreatedAt(created);
                product.setUpdatedAt(created);
                if (seed.status() != ProductStatus.DRAFT) {
                    product.setPublishedAt(created);
                }
                for (int i = 0; i < seed.imageIds().size(); i++) {
                    ProductImage image = new ProductImage();
                    image.setProduct(product);
                    image.setUrl(DemoCatalog.imageUrl(seed.imageIds().get(i), 1200));
                    image.setAltText(seed.name());
                    image.setSortOrder(i);
                    image.setCreatedAt(created);
                    product.getImages().add(image);
                }
                for (int i = 0; i < seed.specs().size(); i++) {
                    ProductSpecification spec = new ProductSpecification();
                    spec.setProduct(product);
                    spec.setName(seed.specs().get(i)[0]);
                    spec.setValue(seed.specs().get(i)[1]);
                    spec.setSortOrder(i);
                    product.getSpecifications().add(spec);
                }
                Instant availableUntil = null;
                if (seed.status() == ProductStatus.ARCHIVED) {
                    availableUntil = now.minus(60, ChronoUnit.DAYS);
                    product.setUpdatedAt(availableUntil);
                }
                double price = product.currentPrice().doubleValue();
                double weight = price < 50 ? 2.2 : price < 150 ? 1.6 : price < 400 ? 1.0 : 0.45;
                if (seed.featured()) {
                    weight *= 1.6;
                }
                Instant availableFrom = seed.status() == ProductStatus.DRAFT ? Instant.MAX : created;
                entities.add(product);
                pending.add(new CatalogItem(product, seed, weight, 3.7 + random.nextDouble() * 1.2,
                        availableFrom, availableUntil));
            }
            products.saveAll(entities);
            for (CatalogItem item : pending) {
                catalogue.add(item);
                catalogueById.put(item.product().getId(), item);
            }
        }

        private void seedCoupons() {
            seededCoupons.add(coupon("WELCOME10", "10% off your order (up to $50)", DiscountType.PERCENTAGE, "10",
                    null, "50.00", launch, null, null));
            seededCoupons.add(coupon("NEXORA25", "$25 off orders of $150 or more", DiscountType.FIXED_AMOUNT, "25",
                    "150.00", null, now.minus(90, ChronoUnit.DAYS), now.plus(90, ChronoUnit.DAYS), 1000));
            seededCoupons.add(coupon("SUMMER15", "Summer sale: 15% off (expired)", DiscountType.PERCENTAGE, "15",
                    "60.00", "75.00", now.minus(200, ChronoUnit.DAYS), now.minus(110, ChronoUnit.DAYS), null));
            coupons.saveAll(seededCoupons);
        }

        private Coupon coupon(String code, String description, DiscountType type, String value, String minOrder,
                String maxDiscount, Instant startsAt, Instant expiresAt, Integer usageLimit) {
            Coupon coupon = new Coupon();
            coupon.setCode(code);
            coupon.setDescription(description);
            coupon.setDiscountType(type);
            coupon.setDiscountValue(Money.of(value));
            coupon.setMinOrderAmount(minOrder == null ? null : Money.of(minOrder));
            coupon.setMaxDiscountAmount(maxDiscount == null ? null : Money.of(maxDiscount));
            coupon.setStartsAt(startsAt);
            coupon.setExpiresAt(expiresAt);
            coupon.setUsageLimit(usageLimit);
            coupon.setCreatedAt(startsAt);
            coupon.setUpdatedAt(startsAt);
            return coupon;
        }

        // ---- customers

        private void seedShoppers() {
            String unusableHash = passwordEncoder.encode(SecureTokens.generate());
            Role customerRole = role(RoleName.CUSTOMER);
            List<int[]> names = new ArrayList<>();
            for (int f = 0; f < SeedNames.FIRST.length; f++) {
                for (int l = 0; l < SeedNames.LAST.length; l++) {
                    names.add(new int[] {f, l});
                }
            }
            Collections.shuffle(names, random);
            Set<String> emails = new HashSet<>();
            List<User> created = new ArrayList<>();
            List<Address> createdAddresses = new ArrayList<>();
            for (int i = 0; i < SYNTHETIC_CUSTOMERS; i++) {
                String first = SeedNames.FIRST[names.get(i)[0]];
                String last = SeedNames.LAST[names.get(i)[1]];
                String base = (first + "." + last).toLowerCase(Locale.ROOT);
                String email = base + "@example.com";
                for (int n = 2; !emails.add(email) || users.existsByEmailIgnoreCase(email); n++) {
                    email = base + n + "@example.com";
                }
                long daysAgo = i < 8 ? 380 + random.nextInt(15) : 3 + random.nextInt(377);
                Instant joined = now.minus(daysAgo, ChronoUnit.DAYS).minusSeconds(random.nextInt(86_400));
                User user = new User();
                user.setEmail(email);
                user.setPasswordHash(unusableHash);
                user.setFirstName(first);
                user.setLastName(last);
                user.setPhone(String.format(Locale.ROOT, "+1 555-01%02d", random.nextInt(100)));
                user.setEmailVerified(true);
                user.setNotifyPromotions(random.nextDouble() < 0.3);
                user.setCreatedAt(joined);
                user.setUpdatedAt(joined);
                user.setLastLoginAt(joined);
                user.getRoles().add(customerRole);
                created.add(user);
            }
            users.saveAll(created);
            for (User user : created) {
                SeedNames.City city = SeedNames.CITIES[random.nextInt(SeedNames.CITIES.length)];
                Address address = new Address();
                address.setUserId(user.getId());
                address.setLabel("Home");
                address.setFullName(user.fullName());
                address.setLine1((100 + random.nextInt(9_800)) + " "
                        + SeedNames.STREETS[random.nextInt(SeedNames.STREETS.length)]);
                address.setLine2(random.nextDouble() < 0.25 ? "Apt " + (1 + random.nextInt(30))
                        + (char) ('A' + random.nextInt(6)) : null);
                address.setCity(city.city());
                address.setState(city.state());
                address.setPostalCode(city.postalCode());
                address.setCountry(city.country());
                address.setPhone(user.getPhone());
                address.setDefaultAddress(true);
                address.setCreatedAt(user.getCreatedAt());
                createdAddresses.add(address);
                // A few loyal customers place many orders; most order once or twice.
                shoppers.add(new Shopper(user, address, 0.3 + Math.pow(random.nextDouble(), 3) * 4));
            }
            addresses.saveAll(createdAddresses);
        }

        // ---- orders

        private void seedOrders() {
            List<Instant> times = new ArrayList<>();
            for (int i = 0; i < HISTORICAL_ORDERS; i++) {
                // Half uniform, half skewed towards recent months: a store that is growing.
                double x = random.nextBoolean() ? random.nextDouble() : 1 - Math.sqrt(random.nextDouble());
                Instant day = now.minusSeconds((long) (x * 365 * 86_400)).truncatedTo(ChronoUnit.DAYS);
                times.add(day.plusSeconds((8 + random.nextInt(16)) * 3_600L + random.nextInt(3_600)));
            }
            for (int i = 0; i < RECENT_ORDERS; i++) {
                times.add(now.minusSeconds(3_600L + random.nextInt(40 * 3_600)));
            }
            Instant latest = now.minus(1, ChronoUnit.HOURS);
            times.replaceAll(t -> t.isAfter(latest) ? latest.minusSeconds(random.nextInt(7_200)) : t);
            Collections.sort(times);
            for (Instant t : times) {
                Shopper shopper = pickShopper(t);
                if (shopper != null) {
                    plan(shopper, t, Fate.RANDOM);
                }
            }
            if (accounts.customer() != null && accounts.customerAddress() != null) {
                Shopper demo = new Shopper(accounts.customer(), accounts.customerAddress(), 1);
                plan(demo, now.minus(46, ChronoUnit.DAYS).minusSeconds(37_000), Fate.COMPLETE);
                plan(demo, now.minus(31, ChronoUnit.DAYS).minusSeconds(12_000), Fate.CANCEL);
                plan(demo, now.minus(19, ChronoUnit.DAYS).minusSeconds(52_000), Fate.COMPLETE);
                plan(demo, now.minus(3, ChronoUnit.DAYS).minusSeconds(8_000), Fate.COMPLETE);
                plan(demo, now.minus(9, ChronoUnit.HOURS), Fate.COMPLETE);
            }
            orders.saveAll(planned.stream().map(p -> p.order).toList());
        }

        private Shopper pickShopper(Instant at) {
            Instant cutoff = at.minus(1, ChronoUnit.HOURS);
            List<Shopper> eligible = shoppers.stream().filter(s -> s.user().getCreatedAt().isBefore(cutoff)).toList();
            return eligible.isEmpty() ? null : weighted(eligible, Shopper::loyalty);
        }

        private void plan(Shopper shopper, Instant placedAt, Fate fate) {
            List<CatalogItem> available = catalogue.stream()
                    .filter(c -> c.availableFrom().isBefore(placedAt)
                            && (c.availableUntil() == null || c.availableUntil().isAfter(placedAt)))
                    .toList();
            if (available.isEmpty()) {
                return;
            }
            double lineRoll = random.nextDouble();
            int lineCount = lineRoll < 0.55 ? 1 : lineRoll < 0.83 ? 2 : lineRoll < 0.95 ? 3 : 4;
            Map<Long, Integer> lines = new LinkedHashMap<>();
            for (int attempt = 0; attempt < lineCount * 4 && lines.size() < lineCount; attempt++) {
                double qtyRoll = random.nextDouble();
                lines.putIfAbsent(weighted(available, CatalogItem::weight).product().getId(),
                        qtyRoll < 0.8 ? 1 : qtyRoll < 0.97 ? 2 : 3);
            }

            User user = shopper.user();
            Address address = shopper.address();
            Order order = new Order();
            order.setOrderNumber(nextOrderNumber(placedAt));
            order.setUserId(user.getId());
            order.setCustomerEmail(user.getEmail());
            order.setCustomerName(user.fullName());
            order.setCustomerPhone(user.getPhone());
            order.setShipFullName(address.getFullName());
            order.setShipLine1(address.getLine1());
            order.setShipLine2(address.getLine2());
            order.setShipCity(address.getCity());
            order.setShipState(address.getState());
            order.setShipPostalCode(address.getPostalCode());
            order.setShipCountry(address.getCountry());
            order.setShipPhone(address.getPhone());
            order.setDeliveryMethod(random.nextDouble() < 0.18 ? DeliveryMethod.EXPRESS : DeliveryMethod.STANDARD);
            order.setCurrency(CURRENCY);
            order.setCreatedAt(placedAt);
            if (random.nextDouble() < 0.05) {
                order.setCustomerNote(SeedNames.NOTES[random.nextInt(SeedNames.NOTES.length)]);
            }

            BigDecimal subtotal = Money.ZERO;
            for (Map.Entry<Long, Integer> line : lines.entrySet()) {
                Product product = catalogueById.get(line.getKey()).product();
                OrderItem item = new OrderItem();
                item.setOrder(order);
                item.setProductId(product.getId());
                item.setProductName(product.getName());
                item.setProductSku(product.getSku());
                item.setImageUrl(product.primaryImageUrl());
                item.setUnitPrice(product.currentPrice());
                item.setQuantity(line.getValue());
                item.setLineTotal(Money.scale(product.currentPrice().multiply(BigDecimal.valueOf(line.getValue()))));
                order.getItems().add(item);
                subtotal = subtotal.add(item.getLineTotal());
            }

            PlannedOrder plan = new PlannedOrder();
            plan.order = order;
            BigDecimal discount = Money.ZERO;
            if (random.nextDouble() < 0.15) {
                BigDecimal sub = subtotal;
                List<Coupon> valid = seededCoupons.stream()
                        .filter(c -> !c.getStartsAt().isAfter(placedAt)
                                && (c.getExpiresAt() == null || c.getExpiresAt().isAfter(placedAt))
                                && (c.getMinOrderAmount() == null || sub.compareTo(c.getMinOrderAmount()) >= 0))
                        .toList();
                if (!valid.isEmpty()) {
                    plan.coupon = valid.get(random.nextInt(valid.size()));
                    discount = couponService.discountFor(plan.coupon, subtotal);
                    order.setCouponId(plan.coupon.getId());
                    order.setCouponCode(plan.coupon.getCode());
                }
            }
            BigDecimal afterDiscount = subtotal.subtract(discount);
            DeliveryMethod method = order.getDeliveryMethod();
            BigDecimal shipping = method.freeAboveThreshold()
                    && afterDiscount.compareTo(properties.orders().freeShippingThreshold()) >= 0
                    ? Money.ZERO : Money.scale(method.price());
            order.setSubtotal(subtotal);
            order.setDiscountTotal(discount);
            order.setShippingTotal(shipping);
            order.setTaxTotal(Money.ZERO);
            order.setGrandTotal(Money.scale(afterDiscount.add(shipping)));

            applyTimeline(plan, fate, user.getId());
            planned.add(plan);

            if (plan.paidAt != null && user.getLastLoginAt() != null && placedAt.isAfter(user.getLastLoginAt())) {
                user.setLastLoginAt(placedAt);
            }
            if (plan.coupon != null && plan.cancelledAt == null) {
                plan.coupon.setTimesUsed(plan.coupon.getTimesUsed() + 1);
            }
            for (OrderItem item : order.getItems()) {
                List<StockEvent> events = stockEvents.computeIfAbsent(item.getProductId(), k -> new ArrayList<>());
                events.add(new StockEvent(placedAt, InventoryTransactionType.SALE, -item.getQuantity(),
                        order.getOrderNumber()));
                if (plan.cancelledAt != null) {
                    events.add(new StockEvent(plan.cancelledAt, InventoryTransactionType.RELEASE, item.getQuantity(),
                            order.getOrderNumber()));
                } else {
                    soldCounts.merge(item.getProductId(), item.getQuantity(), Integer::sum);
                }
                if (plan.refundedAt != null) {
                    events.add(new StockEvent(plan.refundedAt, InventoryTransactionType.RETURN, item.getQuantity(),
                            order.getOrderNumber()));
                }
            }
        }

        /** Walks an order through its lifecycle, stopping at whichever step lies in the future. */
        private void applyTimeline(PlannedOrder plan, Fate fate, Long customerId) {
            Order order = plan.order;
            Instant placedAt = order.getCreatedAt();
            Long adminId = accounts.adminId();
            double roll = random.nextDouble();
            boolean cancel = fate == Fate.CANCEL || (fate == Fate.RANDOM && roll < 0.06);
            boolean refund = fate == Fate.RANDOM && !cancel && roll < 0.10;

            order.addHistory(null, OrderStatus.PENDING, "Order placed — awaiting payment", customerId, placedAt);
            if (cancel) {
                boolean byCustomer = random.nextBoolean();
                Instant at = byCustomer ? placedAt.plusSeconds(300 + random.nextInt(1_500))
                        : placedAt.plus(properties.orders().pendingExpiry());
                String reason = byCustomer ? "Cancelled by customer" : "Payment not completed in time";
                order.setStatus(OrderStatus.CANCELLED);
                order.setCancelledAt(at);
                order.setCancellationReason(reason);
                order.addHistory(OrderStatus.PENDING, OrderStatus.CANCELLED, reason, byCustomer ? customerId : null, at);
                order.setUpdatedAt(at);
                plan.cancelledAt = at;
                return;
            }

            Instant paidAt = placedAt.plusSeconds(60 + random.nextInt(840));
            order.setStatus(OrderStatus.PAID);
            order.setPaidAt(paidAt);
            order.addHistory(OrderStatus.PENDING, OrderStatus.PAID, "Payment confirmed", null, paidAt);
            order.setUpdatedAt(paidAt);
            plan.paidAt = paidAt;

            Instant processingAt = paidAt.plusSeconds(3_600L + random.nextInt(17 * 3_600));
            if (processingAt.isAfter(now)) {
                return;
            }
            order.setStatus(OrderStatus.PROCESSING);
            order.addHistory(OrderStatus.PAID, OrderStatus.PROCESSING, null, adminId, processingAt);
            order.setUpdatedAt(processingAt);

            Instant shippedAt = processingAt.plusSeconds(4 * 3_600L + random.nextInt(26 * 3_600));
            if (shippedAt.isAfter(now)) {
                return;
            }
            String carrier = SeedNames.CARRIERS[random.nextInt(SeedNames.CARRIERS.length)];
            order.setStatus(OrderStatus.SHIPPED);
            order.setShippedAt(shippedAt);
            order.setCarrier(carrier);
            order.setTrackingNumber(trackingNumber());
            order.addHistory(OrderStatus.PROCESSING, OrderStatus.SHIPPED, "Shipped with " + carrier, adminId, shippedAt);
            order.setUpdatedAt(shippedAt);

            int transitDays = order.getDeliveryMethod() == DeliveryMethod.EXPRESS ? 1 + random.nextInt(2)
                    : 3 + random.nextInt(3);
            Instant deliveredAt = shippedAt.plus(transitDays, ChronoUnit.DAYS).plusSeconds(random.nextInt(8 * 3_600));
            if (deliveredAt.isAfter(now)) {
                return;
            }
            order.setStatus(OrderStatus.DELIVERED);
            order.setDeliveredAt(deliveredAt);
            order.addHistory(OrderStatus.SHIPPED, OrderStatus.DELIVERED, null, adminId, deliveredAt);
            order.setUpdatedAt(deliveredAt);

            if (refund) {
                Instant refundedAt = deliveredAt.plus(2 + random.nextInt(11), ChronoUnit.DAYS);
                if (refundedAt.isAfter(now)) {
                    return;
                }
                String reason = SeedNames.REFUND_REASONS[random.nextInt(SeedNames.REFUND_REASONS.length)];
                order.setStatus(OrderStatus.REFUNDED);
                order.addHistory(OrderStatus.DELIVERED, OrderStatus.REFUNDED,
                        "Refunded $" + order.getGrandTotal().toPlainString() + " — " + reason, adminId, refundedAt);
                order.setUpdatedAt(refundedAt);
                plan.refundedAt = refundedAt;
                plan.refundReason = reason;
            }
        }

        private String nextOrderNumber(Instant at) {
            String prefix = "NX-" + NUMBER_DATE.format(at.atZone(ZoneOffset.UTC)) + "-";
            String candidate;
            do {
                StringBuilder sb = new StringBuilder(prefix);
                for (int i = 0; i < 5; i++) {
                    sb.append(CODE_ALPHABET[random.nextInt(CODE_ALPHABET.length)]);
                }
                candidate = sb.toString();
            } while (!orderNumbers.add(candidate));
            return candidate;
        }

        private String trackingNumber() {
            StringBuilder sb = new StringBuilder("NXT");
            for (int i = 0; i < 12; i++) {
                sb.append(random.nextInt(10));
            }
            return sb.toString();
        }

        // ---- payments

        private void seedPayments() {
            List<Payment> created = new ArrayList<>();
            for (PlannedOrder plan : planned) {
                Order order = plan.order;
                Payment payment = new Payment();
                payment.setOrderId(order.getId());
                payment.setProvider(PROVIDER);
                payment.setAmount(order.getGrandTotal());
                payment.setCurrency(CURRENCY);
                payment.setCreatedAt(order.getCreatedAt());
                if (plan.cancelledAt != null) {
                    payment.setStatus(PaymentStatus.EXPIRED);
                    payment.setUpdatedAt(plan.cancelledAt);
                } else if (plan.refundedAt != null) {
                    payment.setProviderPaymentId("seed_" + order.getOrderNumber().toLowerCase(Locale.ROOT));
                    payment.setStatus(PaymentStatus.REFUNDED);
                    payment.setAmountRefunded(order.getGrandTotal());
                    payment.setUpdatedAt(plan.refundedAt);
                } else {
                    payment.setProviderPaymentId("seed_" + order.getOrderNumber().toLowerCase(Locale.ROOT));
                    payment.setStatus(PaymentStatus.SUCCEEDED);
                    payment.setUpdatedAt(plan.paidAt);
                }
                created.add(payment);
            }
            payments.saveAll(created);
            List<Refund> createdRefunds = new ArrayList<>();
            for (int i = 0; i < planned.size(); i++) {
                PlannedOrder plan = planned.get(i);
                if (plan.refundedAt == null) {
                    continue;
                }
                Refund refund = new Refund();
                refund.setPaymentId(created.get(i).getId());
                refund.setOrderId(plan.order.getId());
                refund.setAmount(plan.order.getGrandTotal());
                refund.setProviderRefundId("seed_re_" + plan.order.getOrderNumber().toLowerCase(Locale.ROOT));
                refund.setStatus(RefundStatus.SUCCEEDED);
                refund.setReason(plan.refundReason);
                refund.setRequestedBy(accounts.adminId());
                refund.setCreatedAt(plan.refundedAt);
                refund.setUpdatedAt(plan.refundedAt);
                createdRefunds.add(refund);
            }
            refunds.saveAll(createdRefunds);
        }

        // ---- inventory

        /**
         * Replays every reservation, release and return chronologically so the ledger always agrees with the
         * final quantity. Healthy products get supplier restocks whenever stock would run low; products meant to
         * end low or sold out open with just enough stock to sell down to their target.
         */
        private void seedInventory() {
            Long adminId = accounts.adminId();
            List<Inventory> levels = new ArrayList<>();
            List<InventoryTransaction> ledger = new ArrayList<>();
            for (CatalogItem item : catalogue) {
                Product product = item.product();
                boolean healthy = item.seed().stock() == DemoCatalog.Stock.HEALTHY;
                int threshold = product.currentPrice().compareTo(BigDecimal.valueOf(300)) > 0 ? 3 : 5;
                List<StockEvent> events = new ArrayList<>(stockEvents.getOrDefault(product.getId(), List.of()));
                events.sort(Comparator.comparing(StockEvent::at));
                int netDemand = -events.stream().mapToInt(StockEvent::change).sum();
                int desired = switch (item.seed().stock()) {
                    case HEALTHY -> -1;
                    case LOW -> 1 + random.nextInt(threshold);
                    case OUT -> 0;
                };
                int quantity = healthy ? 40 + random.nextInt(60) : Math.max(0, netDemand) + desired;
                Instant last = product.getCreatedAt();
                ledger.add(ledgerEntry(product.getId(), InventoryTransactionType.INITIAL, quantity, quantity, null,
                        "Opening stock", adminId, last));

                for (StockEvent event : events) {
                    boolean runningLow = healthy && quantity + event.change() < threshold + 2;
                    if (event.change() < 0 && (runningLow || quantity + event.change() < 0)) {
                        int restock = 30 + random.nextInt(50);
                        Instant at = event.at().minusSeconds(6 * 3_600L + random.nextInt(42 * 3_600));
                        if (!at.isAfter(last)) {
                            at = last.plusSeconds(1);
                        }
                        if (at.isAfter(event.at())) {
                            at = event.at();
                        }
                        quantity += restock;
                        ledger.add(ledgerEntry(product.getId(), InventoryTransactionType.RESTOCK, restock, quantity,
                                null, "Supplier delivery", adminId, at));
                        last = at;
                    }
                    quantity += event.change();
                    ledger.add(ledgerEntry(product.getId(), event.type(), event.change(), quantity,
                            event.orderNumber(), null,
                            event.type() == InventoryTransactionType.RETURN ? adminId : null, event.at()));
                    last = event.at();
                }

                if (!healthy && quantity != desired) {
                    // Rare: a returned unit arrived after the last sale. Reconcile with a stock count.
                    int delta = desired - quantity;
                    Instant at = last.plus(1, ChronoUnit.HOURS);
                    if (at.isAfter(now)) {
                        at = now;
                    }
                    ledger.add(ledgerEntry(product.getId(), delta < 0 ? InventoryTransactionType.DAMAGE
                            : InventoryTransactionType.ADJUSTMENT, delta, desired, null,
                            delta < 0 ? "Damaged units written off after stock count" : "Stock count correction",
                            adminId, at));
                    quantity = desired;
                }

                Inventory level = new Inventory();
                level.setProductId(product.getId());
                level.setQuantity(quantity);
                level.setLowStockThreshold(threshold);
                levels.add(level);
                product.setSoldCount(soldCounts.getOrDefault(product.getId(), 0));
            }
            inventory.saveAll(levels);
            ledger.sort(Comparator.comparing(InventoryTransaction::getCreatedAt));
            inventoryTransactions.saveAll(ledger);
        }

        private InventoryTransaction ledgerEntry(Long productId, InventoryTransactionType type, int change, int after,
                String orderNumber, String note, Long performedBy, Instant at) {
            InventoryTransaction tx = new InventoryTransaction();
            tx.setProductId(productId);
            tx.setType(type);
            tx.setQuantityChange(change);
            tx.setQuantityAfter(after);
            tx.setReferenceType(orderNumber == null ? null : "order");
            tx.setReferenceId(orderNumber);
            tx.setNote(note);
            tx.setPerformedBy(performedBy);
            tx.setCreatedAt(at);
            return tx;
        }

        // ---- reviews

        private void seedReviews() {
            Long demoId = accounts.customer() == null ? null : accounts.customer().getId();
            record Candidate(Long userId, Long productId, Instant deliveredAt) {
            }
            List<Candidate> candidates = new ArrayList<>();
            for (PlannedOrder plan : planned) {
                Order order = plan.order;
                if (order.getStatus() != OrderStatus.DELIVERED
                        || order.getDeliveredAt().isAfter(now.minus(2, ChronoUnit.DAYS))) {
                    continue;
                }
                for (OrderItem item : order.getItems()) {
                    candidates.add(new Candidate(order.getUserId(), item.getProductId(), order.getDeliveredAt()));
                }
            }
            Collections.shuffle(candidates, random);

            Set<String> reviewed = new HashSet<>();
            Set<String> purchased = new HashSet<>();
            planned.forEach(p -> p.order.getItems()
                    .forEach(i -> purchased.add(p.order.getUserId() + ":" + i.getProductId())));
            boolean demoReviewed = false;
            List<Review> created = new ArrayList<>();
            for (Candidate candidate : candidates) {
                if (created.size() >= TARGET_REVIEWS) {
                    break;
                }
                boolean isDemo = candidate.userId().equals(demoId);
                if ((isDemo && demoReviewed) || !reviewed.add(candidate.userId() + ":" + candidate.productId())) {
                    continue;
                }
                demoReviewed |= isDemo;
                Instant at = candidate.deliveredAt().plus(1 + random.nextInt(10), ChronoUnit.DAYS)
                        .plusSeconds(random.nextInt(86_400));
                if (at.isAfter(now)) {
                    at = now.minus(1, ChronoUnit.HOURS);
                }
                created.add(review(candidate.userId(), catalogueById.get(candidate.productId()), true, at));
            }

            List<CatalogItem> published = catalogue.stream()
                    .filter(c -> c.seed().status() == ProductStatus.PUBLISHED).toList();
            for (int i = 0, attempts = 0; i < UNVERIFIED_REVIEWS && attempts < 200; attempts++) {
                Shopper shopper = shoppers.get(random.nextInt(shoppers.size()));
                CatalogItem item = published.get(random.nextInt(published.size()));
                String key = shopper.user().getId() + ":" + item.product().getId();
                if (purchased.contains(key) || !reviewed.add(key)) {
                    continue;
                }
                Instant earliest = later(shopper.user().getCreatedAt(), item.product().getCreatedAt());
                long window = Math.max(3_600, Duration.between(earliest, now).getSeconds() - 3_600);
                created.add(review(shopper.user().getId(), item, false,
                        earliest.plusSeconds((long) (random.nextDouble() * window))));
                i++;
            }
            reviews.saveAll(created);
            reviewCount = created.size();

            Map<Long, int[]> totals = new HashMap<>();
            for (Review review : created) {
                int[] sum = totals.computeIfAbsent(review.getProductId(), k -> new int[2]);
                sum[0] += review.getRating();
                sum[1]++;
            }
            totals.forEach((productId, sum) -> {
                Product product = catalogueById.get(productId).product();
                product.setAverageRating(BigDecimal.valueOf(sum[0])
                        .divide(BigDecimal.valueOf(sum[1]), 2, RoundingMode.HALF_UP));
                product.setReviewCount(sum[1]);
            });
        }

        private Review review(Long userId, CatalogItem item, boolean verified, Instant at) {
            int rating = (int) Math.round(item.ratingBias() + random.nextGaussian() * 0.8);
            rating = Math.clamp(rating, 1, 5);
            String[][] pool = switch (rating) {
                case 5 -> SeedNames.REVIEWS_5;
                case 4 -> SeedNames.REVIEWS_4;
                case 3 -> SeedNames.REVIEWS_3;
                default -> SeedNames.REVIEWS_LOW;
            };
            String[] text = pool[random.nextInt(pool.length)];
            Review review = new Review();
            review.setProductId(item.product().getId());
            review.setUserId(userId);
            review.setRating(rating);
            review.setTitle(text[0]);
            review.setBody(text[1]);
            review.setVerifiedPurchase(verified);
            review.setCreatedAt(at);
            review.setUpdatedAt(at);
            return review;
        }

        // ---- wishlist

        private void seedWishlist() {
            if (accounts.customer() == null || wishlists.findByUserId(accounts.customer().getId()).isPresent()) {
                return;
            }
            Long userId = accounts.customer().getId();
            Set<Long> bought = new HashSet<>();
            planned.stream().filter(p -> p.order.getUserId().equals(userId))
                    .forEach(p -> p.order.getItems().forEach(i -> bought.add(i.getProductId())));
            Wishlist wishlist = new Wishlist();
            wishlist.setUserId(userId);
            wishlist.setCreatedAt(now.minus(40, ChronoUnit.DAYS));
            catalogue.stream()
                    .filter(c -> c.seed().featured() && c.seed().status() == ProductStatus.PUBLISHED
                            && !bought.contains(c.product().getId()))
                    .limit(3)
                    .forEach(c -> {
                        WishlistItem item = new WishlistItem();
                        item.setWishlist(wishlist);
                        item.setProductId(c.product().getId());
                        item.setCreatedAt(now.minus(1 + random.nextInt(30), ChronoUnit.DAYS));
                        wishlist.getItems().add(item);
                    });
            wishlists.save(wishlist);
        }

        // ---- helpers

        private <T> T weighted(List<T> options, ToDoubleFunction<T> weight) {
            double total = 0;
            for (T option : options) {
                total += weight.applyAsDouble(option);
            }
            double target = random.nextDouble() * total;
            for (T option : options) {
                target -= weight.applyAsDouble(option);
                if (target <= 0) {
                    return option;
                }
            }
            return options.getLast();
        }

        private static Instant later(Instant a, Instant b) {
            return a.isAfter(b) ? a : b;
        }
    }
}
