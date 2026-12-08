# Nexora database schema

MySQL 8.4, `utf8mb4`, all timestamps in UTC. The schema is owned by Flyway; the migrations in
[`backend/src/main/resources/db/migration`](../../backend/src/main/resources/db/migration) are the source of truth:

| Migration | Contents |
| --- | --- |
| `V1__identity_and_access.sql` | roles, users, user_roles, refresh_tokens, user_tokens, addresses |
| `V2__catalogue_and_inventory.sql` | categories, products, product_images, product_specifications, inventory, inventory_transactions |
| `V3__commerce.sql` | coupons, carts, cart_items, wishlists, wishlist_items, orders, order_items, order_status_history, payments, refunds, payment_webhook_events, reviews |
| `V4__notifications_and_audit.sql` | notifications, newsletter_subscribers, audit_logs |

Hibernate never alters the schema (`ddl-auto: none`). A change means a new `V5__...sql` migration.

## Entity-relationship diagram

Key columns only. `PK` primary key, `FK` foreign key, `UK` unique.

```mermaid
erDiagram
    users ||--o{ user_roles : has
    roles ||--o{ user_roles : grants
    users ||--o{ refresh_tokens : "signs in with"
    users ||--o{ user_tokens : "verifies / resets with"
    users ||--o{ addresses : saves
    users ||--o| carts : owns
    users ||--o| wishlists : owns
    users ||--o{ orders : places
    users ||--o{ reviews : writes
    users ||--o{ notifications : receives

    categories ||--o{ categories : "parent of"
    categories ||--o{ products : contains
    products ||--o{ product_images : shows
    products ||--o{ product_specifications : describes
    products ||--|| inventory : "stocked as"
    products ||--o{ inventory_transactions : "ledger of"
    products ||--o{ reviews : "reviewed in"

    carts ||--o{ cart_items : holds
    products ||--o{ cart_items : "added as"
    coupons |o--o{ carts : "applied to"
    wishlists ||--o{ wishlist_items : holds
    products ||--o{ wishlist_items : "saved as"

    orders ||--|{ order_items : contains
    products ||--o{ order_items : "sold as"
    coupons |o--o{ orders : discounts
    orders ||--o{ order_status_history : "moves through"
    orders ||--o{ payments : "paid by"
    payments ||--o{ refunds : "reversed by"
    orders ||--o{ refunds : "refunded by"

    users {
        bigint id PK
        varchar email UK
        varchar password_hash "BCrypt"
        boolean enabled
        boolean email_verified
        int failed_login_attempts
        datetime locked_until
        bigint version "optimistic lock"
    }
    roles {
        bigint id PK
        varchar name UK "CUSTOMER, ADMIN"
    }
    user_roles {
        bigint user_id PK, FK
        bigint role_id PK, FK
    }
    refresh_tokens {
        bigint id PK
        bigint user_id FK
        char token_hash UK "SHA-256, never the token"
        char family_id "rotation chain"
        datetime expires_at
        datetime revoked_at
        char replaced_by_hash
    }
    user_tokens {
        bigint id PK
        bigint user_id FK
        char token_hash UK
        varchar type "EMAIL_VERIFICATION, PASSWORD_RESET"
        datetime expires_at
        datetime used_at
    }
    addresses {
        bigint id PK
        bigint user_id FK
        varchar line1
        char country "ISO 3166-1 alpha-2"
        boolean is_default
    }
    categories {
        bigint id PK
        bigint parent_id FK
        varchar slug UK
        varchar name UK
    }
    products {
        bigint id PK
        bigint category_id FK
        varchar sku UK
        varchar slug UK
        decimal price
        decimal discount_price
        decimal effective_price "generated: COALESCE(discount_price, price)"
        varchar status "DRAFT, PUBLISHED, ARCHIVED"
        decimal average_rating
        int sold_count
        bigint version
    }
    product_images {
        bigint id PK
        bigint product_id FK
        varchar url
        varchar storage_key
        int sort_order
    }
    product_specifications {
        bigint id PK
        bigint product_id FK
        varchar name
        varchar value
    }
    inventory {
        bigint id PK
        bigint product_id FK, UK
        int quantity "never negative"
        int low_stock_threshold
        bigint version
    }
    inventory_transactions {
        bigint id PK
        bigint product_id FK
        varchar type "INITIAL, RESTOCK, SALE, RELEASE, RETURN, ADJUSTMENT, DAMAGE"
        int quantity_change
        int quantity_after
        bigint performed_by FK
    }
    coupons {
        bigint id PK
        varchar code UK
        varchar discount_type "PERCENTAGE, FIXED_AMOUNT"
        decimal discount_value
        int usage_limit
        int times_used
    }
    carts {
        bigint id PK
        bigint user_id FK, UK
        bigint coupon_id FK
    }
    cart_items {
        bigint id PK
        bigint cart_id FK "UK with product_id"
        bigint product_id FK
        int quantity
    }
    wishlists {
        bigint id PK
        bigint user_id FK, UK
    }
    wishlist_items {
        bigint id PK
        bigint wishlist_id FK "UK with product_id"
        bigint product_id FK
    }
    orders {
        bigint id PK
        varchar order_number UK "NX-yymmdd-XXXXX"
        bigint user_id FK
        varchar status
        varchar ship_line1 "address snapshot"
        decimal subtotal
        decimal discount_total
        decimal shipping_total
        decimal tax_total "always 0 for now"
        decimal grand_total
        datetime expires_at "unpaid orders"
        bigint version
    }
    order_items {
        bigint id PK
        bigint order_id FK
        bigint product_id FK
        varchar product_name "snapshot"
        decimal unit_price "snapshot"
        int quantity
        decimal line_total
    }
    order_status_history {
        bigint id PK
        bigint order_id FK
        varchar from_status
        varchar to_status
        bigint changed_by FK
    }
    payments {
        bigint id PK
        bigint order_id FK
        varchar provider_session_id UK
        varchar provider_payment_id
        decimal amount
        decimal amount_refunded
        varchar status
    }
    refunds {
        bigint id PK
        bigint payment_id FK
        bigint order_id FK
        varchar provider_refund_id UK
        decimal amount
        bigint requested_by FK
    }
    payment_webhook_events {
        bigint id PK
        varchar event_id UK "idempotency"
        varchar event_type
    }
    reviews {
        bigint id PK
        bigint product_id FK "UK with user_id"
        bigint user_id FK
        tinyint rating "1 to 5"
        boolean verified_purchase
    }
    notifications {
        bigint id PK
        bigint user_id FK
        varchar type
        varchar link "relative in-app path"
        datetime read_at
    }
    newsletter_subscribers {
        bigint id PK
        varchar email UK
    }
    audit_logs {
        bigint id PK
        varchar category "AUTH, ACCOUNT, ADMIN, SECURITY, PAYMENT"
        varchar action
        varchar outcome
        bigint actor_user_id
        varchar ip_address
        varchar details "never secrets"
    }
```

## Design notes

- **Money** is `DECIMAL(12,2)` and handled as `BigDecimal` with HALF_UP rounding. Stripe amounts are
  converted to and from minor units in exactly one place (`Money`).
- **Orders are snapshots.** Shipping address, customer details, product names, SKUs, unit prices and
  coupon codes are copied into the order. Later edits to products, addresses or coupons never change
  past orders.
- **Stock** lives in `inventory`, one row per product with an optimistic-lock `version`. Every change
  writes an `inventory_transactions` row, so the ledger explains every quantity.
- **Idempotency.** `payment_webhook_events.event_id` is unique, so a webhook Stripe redelivers is
  applied once. `payments.provider_session_id` and `refunds.provider_refund_id` are unique as well.
- **Tokens are hashed.** Refresh, verification and reset tokens are stored as SHA-256 hashes, so a
  database leak exposes no usable token.
- **Concurrency.** `users`, `products`, `inventory`, `orders` and `payments` carry a `version` column
  (JPA optimistic locking).
- **Audit logs** have no foreign keys on purpose: the trail survives when a user or product is
  deleted.
- **Archiving over deleting.** A product that appears in any order can only be archived
  (`PRODUCT_HAS_ORDERS`), so order history keeps working.

## Demo data

With the `dev` profile, `DevDataSeeder` inserts 12 categories, 47 products, about 60 synthetic customers
(reserved `example.com` addresses with unusable passwords), about 430 orders spread over the previous 12
months, and about 140 reviews. It runs only when the catalogue is empty. Never enable `dev` in production.
