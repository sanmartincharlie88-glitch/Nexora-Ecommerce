-- =====================================================================
-- Nexora V2: catalogue (categories, products, images, specifications)
--            and inventory with an append-only transaction ledger
-- =====================================================================

CREATE TABLE categories (
    id          BIGINT       NOT NULL AUTO_INCREMENT,
    name        VARCHAR(100) NOT NULL,
    slug        VARCHAR(120) NOT NULL,
    description VARCHAR(500) NULL,
    image_url   VARCHAR(500) NULL,
    parent_id   BIGINT       NULL,
    sort_order  INT          NOT NULL DEFAULT 0,
    active      BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at  DATETIME(6)  NOT NULL,
    updated_at  DATETIME(6)  NOT NULL,
    CONSTRAINT pk_categories PRIMARY KEY (id),
    CONSTRAINT uk_categories_slug UNIQUE (slug),
    CONSTRAINT uk_categories_name UNIQUE (name),
    CONSTRAINT fk_categories_parent FOREIGN KEY (parent_id) REFERENCES categories (id) ON DELETE SET NULL
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

CREATE TABLE products (
    id                BIGINT        NOT NULL AUTO_INCREMENT,
    sku               VARCHAR(64)   NOT NULL,
    slug              VARCHAR(180)  NOT NULL,
    name              VARCHAR(160)  NOT NULL,
    short_description VARCHAR(300)  NULL,
    description       TEXT          NOT NULL,
    brand             VARCHAR(80)   NULL,
    price             DECIMAL(12, 2) NOT NULL,
    discount_price    DECIMAL(12, 2) NULL,
    -- Stored generated column so price filters/sorts use an index and always honour discounts.
    effective_price   DECIMAL(12, 2) AS (COALESCE(discount_price, price)) STORED,
    category_id       BIGINT        NOT NULL,
    status            VARCHAR(16)   NOT NULL DEFAULT 'DRAFT',
    featured          BOOLEAN       NOT NULL DEFAULT FALSE,
    average_rating    DECIMAL(3, 2) NOT NULL DEFAULT 0.00,
    review_count      INT           NOT NULL DEFAULT 0,
    sold_count        INT           NOT NULL DEFAULT 0,
    published_at      DATETIME(6)   NULL,
    created_at        DATETIME(6)   NOT NULL,
    updated_at        DATETIME(6)   NOT NULL,
    version           BIGINT        NOT NULL DEFAULT 0,
    CONSTRAINT pk_products PRIMARY KEY (id),
    CONSTRAINT uk_products_sku UNIQUE (sku),
    CONSTRAINT uk_products_slug UNIQUE (slug),
    CONSTRAINT fk_products_category FOREIGN KEY (category_id) REFERENCES categories (id),
    CONSTRAINT ck_products_price CHECK (price >= 0),
    CONSTRAINT ck_products_discount CHECK (discount_price IS NULL OR (discount_price >= 0 AND discount_price < price)),
    CONSTRAINT ck_products_status CHECK (status IN ('DRAFT', 'PUBLISHED', 'ARCHIVED')),
    INDEX idx_products_status_category (status, category_id),
    INDEX idx_products_status_price (status, effective_price),
    INDEX idx_products_status_created (status, created_at),
    INDEX idx_products_status_sold (status, sold_count),
    INDEX idx_products_status_rating (status, average_rating),
    INDEX idx_products_featured (featured, status)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

CREATE TABLE product_images (
    id          BIGINT       NOT NULL AUTO_INCREMENT,
    product_id  BIGINT       NOT NULL,
    url         VARCHAR(500) NOT NULL,
    storage_key VARCHAR(255) NULL,
    alt_text    VARCHAR(200) NULL,
    sort_order  INT          NOT NULL DEFAULT 0,
    created_at  DATETIME(6)  NOT NULL,
    CONSTRAINT pk_product_images PRIMARY KEY (id),
    CONSTRAINT fk_product_images_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE,
    INDEX idx_product_images_product (product_id, sort_order)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

CREATE TABLE product_specifications (
    id         BIGINT       NOT NULL AUTO_INCREMENT,
    product_id BIGINT       NOT NULL,
    name       VARCHAR(80)  NOT NULL,
    value      VARCHAR(255) NOT NULL,
    sort_order INT          NOT NULL DEFAULT 0,
    CONSTRAINT pk_product_specifications PRIMARY KEY (id),
    CONSTRAINT fk_product_specs_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE,
    INDEX idx_product_specs_product (product_id, sort_order)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- One row per product. Stock is only ever changed through guarded UPDATE statements
-- (quantity >= requested) inside a transaction, which makes overselling impossible.
CREATE TABLE inventory (
    id                  BIGINT      NOT NULL AUTO_INCREMENT,
    product_id          BIGINT      NOT NULL,
    quantity            INT         NOT NULL DEFAULT 0,
    low_stock_threshold INT         NOT NULL DEFAULT 5,
    updated_at          DATETIME(6) NOT NULL,
    version             BIGINT      NOT NULL DEFAULT 0,
    CONSTRAINT pk_inventory PRIMARY KEY (id),
    CONSTRAINT uk_inventory_product UNIQUE (product_id),
    CONSTRAINT fk_inventory_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE,
    CONSTRAINT ck_inventory_quantity CHECK (quantity >= 0),
    CONSTRAINT ck_inventory_threshold CHECK (low_stock_threshold >= 0),
    INDEX idx_inventory_quantity (quantity)
) ENGINE = InnoDB;

CREATE TABLE inventory_transactions (
    id              BIGINT       NOT NULL AUTO_INCREMENT,
    product_id      BIGINT       NOT NULL,
    type            VARCHAR(24)  NOT NULL,
    quantity_change INT          NOT NULL,
    quantity_after  INT          NOT NULL,
    reference_type  VARCHAR(32)  NULL,
    reference_id    VARCHAR(64)  NULL,
    note            VARCHAR(255) NULL,
    performed_by    BIGINT       NULL,
    created_at      DATETIME(6)  NOT NULL,
    CONSTRAINT pk_inventory_transactions PRIMARY KEY (id),
    CONSTRAINT fk_inventory_tx_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE,
    CONSTRAINT fk_inventory_tx_user FOREIGN KEY (performed_by) REFERENCES users (id) ON DELETE SET NULL,
    INDEX idx_inventory_tx_product_created (product_id, created_at),
    INDEX idx_inventory_tx_created (created_at)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
