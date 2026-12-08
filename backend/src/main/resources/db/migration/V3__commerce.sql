-- =====================================================================
-- Nexora V3: coupons, carts, wishlists, orders, payments, refunds, reviews
-- Money is DECIMAL(12,2); order lines snapshot price/name/SKU at purchase time.
-- =====================================================================

CREATE TABLE coupons (
    id                  BIGINT         NOT NULL AUTO_INCREMENT,
    code                VARCHAR(40)    NOT NULL,
    description         VARCHAR(255)   NULL,
    discount_type       VARCHAR(16)    NOT NULL,
    discount_value      DECIMAL(12, 2) NOT NULL,
    min_order_amount    DECIMAL(12, 2) NULL,
    max_discount_amount DECIMAL(12, 2) NULL,
    starts_at           DATETIME(6)    NULL,
    expires_at          DATETIME(6)    NULL,
    usage_limit         INT            NULL,
    times_used          INT            NOT NULL DEFAULT 0,
    active              BOOLEAN        NOT NULL DEFAULT TRUE,
    created_at          DATETIME(6)    NOT NULL,
    updated_at          DATETIME(6)    NOT NULL,
    CONSTRAINT pk_coupons PRIMARY KEY (id),
    CONSTRAINT uk_coupons_code UNIQUE (code),
    CONSTRAINT ck_coupons_type CHECK (discount_type IN ('PERCENTAGE', 'FIXED_AMOUNT')),
    CONSTRAINT ck_coupons_value CHECK (discount_value > 0),
    CONSTRAINT ck_coupons_usage CHECK (usage_limit IS NULL OR times_used <= usage_limit)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

CREATE TABLE carts (
    id         BIGINT      NOT NULL AUTO_INCREMENT,
    user_id    BIGINT      NOT NULL,
    coupon_id  BIGINT      NULL,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    CONSTRAINT pk_carts PRIMARY KEY (id),
    CONSTRAINT uk_carts_user UNIQUE (user_id),
    CONSTRAINT fk_carts_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT fk_carts_coupon FOREIGN KEY (coupon_id) REFERENCES coupons (id) ON DELETE SET NULL
) ENGINE = InnoDB;

CREATE TABLE cart_items (
    id         BIGINT      NOT NULL AUTO_INCREMENT,
    cart_id    BIGINT      NOT NULL,
    product_id BIGINT      NOT NULL,
    quantity   INT         NOT NULL,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    CONSTRAINT pk_cart_items PRIMARY KEY (id),
    CONSTRAINT uk_cart_items_cart_product UNIQUE (cart_id, product_id),
    CONSTRAINT fk_cart_items_cart FOREIGN KEY (cart_id) REFERENCES carts (id) ON DELETE CASCADE,
    CONSTRAINT fk_cart_items_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE,
    CONSTRAINT ck_cart_items_quantity CHECK (quantity > 0)
) ENGINE = InnoDB;

CREATE TABLE wishlists (
    id         BIGINT      NOT NULL AUTO_INCREMENT,
    user_id    BIGINT      NOT NULL,
    created_at DATETIME(6) NOT NULL,
    CONSTRAINT pk_wishlists PRIMARY KEY (id),
    CONSTRAINT uk_wishlists_user UNIQUE (user_id),
    CONSTRAINT fk_wishlists_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE = InnoDB;

CREATE TABLE wishlist_items (
    id          BIGINT      NOT NULL AUTO_INCREMENT,
    wishlist_id BIGINT      NOT NULL,
    product_id  BIGINT      NOT NULL,
    created_at  DATETIME(6) NOT NULL,
    CONSTRAINT pk_wishlist_items PRIMARY KEY (id),
    CONSTRAINT uk_wishlist_items UNIQUE (wishlist_id, product_id),
    CONSTRAINT fk_wishlist_items_wishlist FOREIGN KEY (wishlist_id) REFERENCES wishlists (id) ON DELETE CASCADE,
    CONSTRAINT fk_wishlist_items_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE
) ENGINE = InnoDB;

CREATE TABLE orders (
    id                 BIGINT         NOT NULL AUTO_INCREMENT,
    order_number       VARCHAR(20)    NOT NULL,
    user_id            BIGINT         NOT NULL,
    status             VARCHAR(16)    NOT NULL,
    customer_email     VARCHAR(254)   NOT NULL,
    customer_name      VARCHAR(160)   NOT NULL,
    customer_phone     VARCHAR(32)    NULL,
    ship_full_name     VARCHAR(160)   NOT NULL,
    ship_line1         VARCHAR(200)   NOT NULL,
    ship_line2         VARCHAR(200)   NULL,
    ship_city          VARCHAR(100)   NOT NULL,
    ship_state         VARCHAR(100)   NULL,
    ship_postal_code   VARCHAR(20)    NOT NULL,
    ship_country       CHAR(2)        NOT NULL,
    ship_phone         VARCHAR(32)    NULL,
    delivery_method    VARCHAR(16)    NOT NULL,
    subtotal           DECIMAL(12, 2) NOT NULL,
    discount_total     DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    shipping_total     DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    tax_total          DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    grand_total        DECIMAL(12, 2) NOT NULL,
    currency           CHAR(3)        NOT NULL DEFAULT 'USD',
    coupon_id          BIGINT         NULL,
    coupon_code        VARCHAR(40)    NULL,
    carrier            VARCHAR(60)    NULL,
    tracking_number    VARCHAR(100)   NULL,
    customer_note      VARCHAR(500)   NULL,
    cancellation_reason VARCHAR(255)  NULL,
    expires_at         DATETIME(6)    NULL,
    paid_at            DATETIME(6)    NULL,
    shipped_at         DATETIME(6)    NULL,
    delivered_at       DATETIME(6)    NULL,
    cancelled_at       DATETIME(6)    NULL,
    created_at         DATETIME(6)    NOT NULL,
    updated_at         DATETIME(6)    NOT NULL,
    version            BIGINT         NOT NULL DEFAULT 0,
    CONSTRAINT pk_orders PRIMARY KEY (id),
    CONSTRAINT uk_orders_number UNIQUE (order_number),
    CONSTRAINT fk_orders_user FOREIGN KEY (user_id) REFERENCES users (id),
    CONSTRAINT fk_orders_coupon FOREIGN KEY (coupon_id) REFERENCES coupons (id) ON DELETE SET NULL,
    CONSTRAINT ck_orders_status CHECK (status IN ('PENDING', 'PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'REFUNDED')),
    CONSTRAINT ck_orders_totals CHECK (grand_total >= 0 AND subtotal >= 0 AND discount_total >= 0 AND shipping_total >= 0),
    INDEX idx_orders_user_created (user_id, created_at),
    INDEX idx_orders_status_created (status, created_at),
    INDEX idx_orders_paid_at (paid_at),
    INDEX idx_orders_status_expires (status, expires_at)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

CREATE TABLE order_items (
    id           BIGINT         NOT NULL AUTO_INCREMENT,
    order_id     BIGINT         NOT NULL,
    product_id   BIGINT         NULL,
    product_name VARCHAR(160)   NOT NULL,
    product_sku  VARCHAR(64)    NOT NULL,
    image_url    VARCHAR(500)   NULL,
    unit_price   DECIMAL(12, 2) NOT NULL,
    quantity     INT            NOT NULL,
    line_total   DECIMAL(12, 2) NOT NULL,
    CONSTRAINT pk_order_items PRIMARY KEY (id),
    CONSTRAINT fk_order_items_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE CASCADE,
    CONSTRAINT fk_order_items_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE SET NULL,
    CONSTRAINT ck_order_items_quantity CHECK (quantity > 0),
    INDEX idx_order_items_product (product_id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

CREATE TABLE order_status_history (
    id          BIGINT       NOT NULL AUTO_INCREMENT,
    order_id    BIGINT       NOT NULL,
    from_status VARCHAR(16)  NULL,
    to_status   VARCHAR(16)  NOT NULL,
    note        VARCHAR(255) NULL,
    changed_by  BIGINT       NULL,
    created_at  DATETIME(6)  NOT NULL,
    CONSTRAINT pk_order_status_history PRIMARY KEY (id),
    CONSTRAINT fk_order_history_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE CASCADE,
    CONSTRAINT fk_order_history_user FOREIGN KEY (changed_by) REFERENCES users (id) ON DELETE SET NULL,
    INDEX idx_order_history_order (order_id, created_at)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

CREATE TABLE payments (
    id                  BIGINT         NOT NULL AUTO_INCREMENT,
    order_id            BIGINT         NOT NULL,
    provider            VARCHAR(16)    NOT NULL DEFAULT 'STRIPE',
    provider_session_id VARCHAR(255)   NULL,
    provider_payment_id VARCHAR(255)   NULL,
    amount              DECIMAL(12, 2) NOT NULL,
    amount_refunded     DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    currency            CHAR(3)        NOT NULL,
    status              VARCHAR(24)    NOT NULL,
    failure_reason      VARCHAR(255)   NULL,
    created_at          DATETIME(6)    NOT NULL,
    updated_at          DATETIME(6)    NOT NULL,
    version             BIGINT         NOT NULL DEFAULT 0,
    CONSTRAINT pk_payments PRIMARY KEY (id),
    CONSTRAINT uk_payments_session UNIQUE (provider_session_id),
    CONSTRAINT fk_payments_order FOREIGN KEY (order_id) REFERENCES orders (id),
    INDEX idx_payments_order (order_id),
    INDEX idx_payments_status_created (status, created_at)
) ENGINE = InnoDB;

CREATE TABLE refunds (
    id                 BIGINT         NOT NULL AUTO_INCREMENT,
    payment_id         BIGINT         NOT NULL,
    order_id           BIGINT         NOT NULL,
    amount             DECIMAL(12, 2) NOT NULL,
    provider_refund_id VARCHAR(255)   NULL,
    status             VARCHAR(16)    NOT NULL,
    reason             VARCHAR(255)   NULL,
    requested_by       BIGINT         NULL,
    created_at         DATETIME(6)    NOT NULL,
    updated_at         DATETIME(6)    NOT NULL,
    CONSTRAINT pk_refunds PRIMARY KEY (id),
    CONSTRAINT uk_refunds_provider UNIQUE (provider_refund_id),
    CONSTRAINT fk_refunds_payment FOREIGN KEY (payment_id) REFERENCES payments (id),
    CONSTRAINT fk_refunds_order FOREIGN KEY (order_id) REFERENCES orders (id),
    CONSTRAINT fk_refunds_user FOREIGN KEY (requested_by) REFERENCES users (id) ON DELETE SET NULL,
    CONSTRAINT ck_refunds_amount CHECK (amount > 0),
    INDEX idx_refunds_order (order_id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- Idempotency ledger for Stripe webhooks: a unique event id is inserted in the same
-- transaction that applies its effect, so a redelivered event is a no-op.
CREATE TABLE payment_webhook_events (
    id          BIGINT       NOT NULL AUTO_INCREMENT,
    event_id    VARCHAR(255) NOT NULL,
    event_type  VARCHAR(100) NOT NULL,
    received_at DATETIME(6)  NOT NULL,
    CONSTRAINT pk_payment_webhook_events PRIMARY KEY (id),
    CONSTRAINT uk_payment_webhook_events_event UNIQUE (event_id)
) ENGINE = InnoDB;

CREATE TABLE reviews (
    id                BIGINT       NOT NULL AUTO_INCREMENT,
    product_id        BIGINT       NOT NULL,
    user_id           BIGINT       NOT NULL,
    rating            TINYINT      NOT NULL,
    title             VARCHAR(120) NOT NULL,
    body              VARCHAR(2000) NOT NULL,
    verified_purchase BOOLEAN      NOT NULL DEFAULT FALSE,
    created_at        DATETIME(6)  NOT NULL,
    updated_at        DATETIME(6)  NOT NULL,
    CONSTRAINT pk_reviews PRIMARY KEY (id),
    CONSTRAINT uk_reviews_product_user UNIQUE (product_id, user_id),
    CONSTRAINT fk_reviews_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE,
    CONSTRAINT fk_reviews_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT ck_reviews_rating CHECK (rating BETWEEN 1 AND 5),
    INDEX idx_reviews_product_created (product_id, created_at),
    INDEX idx_reviews_rating_created (rating, created_at)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
