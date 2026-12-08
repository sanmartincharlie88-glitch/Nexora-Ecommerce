# Nexora architecture

How the pieces fit together and why. For the data model see [../database/SCHEMA.md](../database/SCHEMA.md);
for the endpoints see [../api/API.md](../api/API.md); for the security controls see
[../../SECURITY.md](../../SECURITY.md).

## 1. System overview

A single-page React application and a stateless Spring Boot API, served from one origin behind Nginx.
Because the browser only ever talks to its own origin, the refresh cookie can be `SameSite=Strict` and no
cross-origin requests are needed in production.

```mermaid
flowchart LR
    customer([Customer browser])
    admin([Admin browser])
    stripe[(Stripe<br/>Checkout + webhooks)]
    smtp[(SMTP<br/>Mailpit locally)]
    s3[(S3 + CloudFront<br/>product images, AWS only)]

    subgraph host[Docker host]
        proxy[Nginx edge proxy<br/>TLS, security headers,<br/>coarse rate limits]
        web[Nginx static server<br/>React SPA]
        api[Spring Boot API<br/>Java 21]
        db[(MySQL 8.4<br/>internal network only)]
    end

    customer -->|HTTPS| proxy
    admin -->|HTTPS| proxy
    proxy -->|"/"| web
    proxy -->|"/api/*"| api
    api -->|JDBC| db
    api -->|create Checkout session, refunds| stripe
    stripe -->|signed webhook<br/>/api/v1/payments/webhook| proxy
    api -->|verification, reset, order e-mails| smtp
    api -->|uploads| s3
```

| Component | Responsibility |
| --- | --- |
| Edge proxy (`infrastructure/nginx`) | The only published port. Routes `/api/*` to the API and everything else to the SPA, sets CSP and other security headers, hides `/actuator`, rate-limits per IP and replaces any client-supplied `X-Forwarded-For`. |
| SPA server (`frontend/nginx`) | Serves the built files. Fingerprinted assets are cached for a year; `index.html` is always revalidated. |
| API (`backend`) | All business rules, pricing, authentication, authorization and persistence. Holds no session state, so it can be scaled horizontally once rate limits move to a shared store. |
| MySQL | System of record. The schema is owned by Flyway migrations; Hibernate never alters it (`ddl-auto: none`). |

## 2. Backend

### Package layout

The code is organised by feature, not by layer. Each feature package holds its controller, service,
repository, entities and DTOs:

```
com.nexora
├── auth          registration, login, refresh tokens, verification and reset tokens, password policy
├── user          profile, addresses, roles, admin user management
├── category      category tree
├── product       catalogue, search specifications, admin product management, images
├── inventory     stock levels, thresholds, adjustment ledger
├── cart          server cart, guest-cart quotes, delivery methods, pricing engine
├── coupon        discount codes
├── order         order placement, state machine, expiry job, admin fulfilment
├── payment       Stripe gateway, Checkout sessions, webhooks, refunds
├── review        product reviews and rating aggregates
├── wishlist      saved products
├── notification  in-app notifications and transactional e-mail
├── analytics     dashboard and report queries, CSV export
├── audit         security audit log
├── storage       local disk or S3 image storage, upload validation
├── security      filter chain, JWT, rate limiting, CSRF guard
├── seed          demo data (dev profile only)
└── common        configuration properties, errors (RFC 9457 problem details), money, pagination
```

Controllers validate input (Bean Validation) and map DTOs. Services own transactions and rules.
Repositories use Spring Data JPA, plus `NamedParameterJdbcTemplate` for the analytics aggregates.

### Request pipeline

```mermaid
flowchart LR
    req[HTTP request] --> cid[CorrelationIdFilter<br/>X-Request-Id]
    cid --> rl[RateLimitFilter<br/>per-IP token buckets]
    rl --> csrf[CookieCsrfGuardFilter<br/>refresh and logout only]
    csrf --> jwt[Bearer JWT authentication<br/>HS256, issuer, expiry]
    jwt --> active[ActiveUserJwtValidator<br/>disabled users and revoked roles rejected]
    active --> authz[URL rules + PreAuthorize<br/>role checks]
    authz --> ctrl[Controller -> Service<br/>ownership checks]
```

Errors are returned as RFC 9457 `application/problem+json` with a stable `code` field (for example
`INSUFFICIENT_STOCK` or `PAYMENTS_UNAVAILABLE`). Stack traces and internal messages are never returned.

### Background jobs

| Job | Schedule | Purpose |
| --- | --- | --- |
| Pending-order expiry | every 60 s | Cancels `PENDING` orders older than 35 minutes and returns their reserved stock |
| Refresh-token cleanup | daily, 03:15 | Deletes expired and long-revoked refresh tokens |
| Rate-limit bucket cleanup | every 10 min | Drops idle in-memory buckets |

## 3. Authentication and session flow

Access tokens are short-lived JWTs held only in JavaScript memory. The refresh token is opaque, random
(256 bits) and stored only as a SHA-256 hash. It travels in an `HttpOnly`, `Secure`, `SameSite=Strict`
cookie scoped to `/api/v1/auth`, and is rotated on every use.

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser (SPA)
    participant A as API
    participant D as MySQL

    B->>A: POST /auth/login {email, password}
    A->>D: verify BCrypt hash, check lockout
    A->>D: store hash of new refresh token (new family)
    A-->>B: 200 {accessToken (15 min), user} + Set-Cookie nexora_rt (HttpOnly)
    Note over B: access token kept in memory only

    B->>A: GET /api/v1/orders (Authorization: Bearer ...)
    A-->>B: 200

    Note over B: a minute before expiry, or after a 401
    B->>A: POST /auth/refresh (cookie + X-Requested-With)
    A->>D: revoke presented token, issue its successor in the same family
    A-->>B: 200 {new accessToken} + rotated cookie

    Note over A,D: If an already-rotated token is presented again (theft or replay),<br/>the whole family is revoked and a REFRESH_TOKEN_REUSE audit event is written.
```

Concurrent 401s in the SPA share one refresh request (single flight). A plain `nexora.signed-in` flag in
`localStorage` (never a token) lets the SPA skip the startup refresh call for visitors who were never
signed in.

## 4. Checkout and payment

Prices, discounts, shipping and totals are always computed on the server. The client never sends a price.

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser
    participant A as API
    participant D as MySQL
    participant S as Stripe

    B->>A: POST /api/v1/orders {address, deliveryMethod}
    A->>D: re-price cart, check stock, reserve stock,<br/>create order PENDING (expires in 35 min)
    A-->>B: 201 order
    B->>A: POST /api/v1/payments/checkout {orderId}
    A->>S: create Checkout Session (amount from the order)
    S-->>A: session URL
    A-->>B: {checkoutUrl}
    B->>S: redirect (https only), customer pays with a test card
    S->>A: POST /payments/webhook checkout.session.completed (Stripe-Signature)
    A->>A: verify signature, deduplicate event id,<br/>compare amount and currency with the order
    A->>D: payment SUCCEEDED, order PAID, sold counts, clear purchased cart items, notify
    A-->>S: 200
    S-->>B: redirect to /checkout/success?order=NX-...
    B->>A: poll GET /orders/number/{n} until PAID
```

- If the amount in the webhook does not match the order, the payment is recorded as a mismatch and the
  order is **not** fulfilled (`PAYMENT_AMOUNT_MISMATCH` audit event).
- A second successful payment for an already-paid order is refunded automatically.
- Unpaid orders expire after 35 minutes, slightly longer than Stripe's minimum session lifetime, and
  their stock is released.

### Order lifecycle

```mermaid
stateDiagram-v2
    [*] --> PENDING: order placed, stock reserved
    PENDING --> PAID: verified Stripe webhook
    PENDING --> CANCELLED: customer, admin or expiry
    PAID --> PROCESSING: admin
    PAID --> CANCELLED: admin (full refund, restock)
    PAID --> REFUNDED: refund
    PROCESSING --> SHIPPED: admin adds carrier and tracking
    PROCESSING --> CANCELLED: admin (full refund, restock)
    PROCESSING --> REFUNDED: refund
    SHIPPED --> DELIVERED: admin
    SHIPPED --> REFUNDED: refund
    DELIVERED --> REFUNDED: refund
    CANCELLED --> [*]
    REFUNDED --> [*]
```

Every change goes through `OrderStatus.canTransitionTo` and is recorded in `order_status_history`. Admins
can only trigger the fulfilment steps directly; payment states change only through the payment flow.

## 5. Frontend

```mermaid
flowchart TB
    main[main.tsx] --> app[App: QueryClientProvider, MotionConfig, Toaster]
    app --> router[React Router data router]
    router --> root[RootLayout: AuthProvider > CartProvider]
    root --> store[StoreLayout<br/>home, catalogue, product, cart, checkout, account, info pages]
    root --> minimal[MinimalLayout<br/>login, register, reset, verify]
    root --> adminL[AdminLayout, lazy loaded<br/>overview, products, inventory, orders,<br/>customers, coupons, analytics, security]
    store & minimal & adminL --> api[api/client.ts<br/>Axios, bearer token, single-flight refresh]
    api --> proxy[/api via the same origin/]
```

- **Server state** lives in TanStack Query. Query keys include the auth status where the data is
  per-user, so signing out cannot show a previous user's data.
- **Auth state** (`useAuth`) keeps the access token in memory and schedules a silent refresh.
- **Cart state** (`useCart`) uses the server cart when signed in. For guests it keeps a cart in
  `localStorage` that the API prices on demand (`POST /cart/quote`) and merges on sign-in.
- **Forms** use React Hook Form with Zod schemas that mirror the API's validation rules.
- **Admin list filters** live in the URL, so views can be bookmarked and shared.
- **Route guards** are only for UX: every permission is enforced again by the API.
- Pages are code-split; charts (Recharts) and validation schemas load as separate chunks.

## 6. Runtime environments

| | Local (Docker Compose) | Production (AWS, documented) |
| --- | --- | --- |
| Entry | `127.0.0.1:8080`, plain HTTP | ALB with an ACM certificate (HTTPS), then the proxy on EC2 |
| API profile | `dev`: demo data, Swagger UI | `prod`: no seeding, JSON logs, docs off, Secure cookie forced |
| Database | MySQL container on an `internal` network | RDS MySQL in private subnets, TLS required |
| Images | Docker volume | S3, served through CloudFront |
| Secrets | `.env` (git-ignored, generated) | Secrets Manager, rendered to tmpfs at deploy time |
| E-mail | Mailpit (nothing leaves the machine) | Any SMTP provider (for example Amazon SES) |
| Logs | `docker compose logs` | CloudWatch Logs (`awslogs` driver) |

See [../DEPLOYMENT.md](../DEPLOYMENT.md) for the AWS design and the steps to apply it yourself.

## 7. Key decisions

| Decision | Why | Trade-off |
| --- | --- | --- |
| Same-origin SPA + API behind one proxy | Strict cookies, no CORS in production, a single CSP | The SPA and API are deployed together |
| Access token in memory, refresh token in an HttpOnly cookie | Neither token can be read by an injected script; reuse detection limits a stolen refresh token | A page reload needs one refresh call |
| Flyway owns the schema (`ddl-auto: none`) | Reviewed, repeatable migrations; production never auto-alters tables | Every schema change needs a migration |
| Stock reserved when the order is placed | No overselling between checkout and payment | Abandoned checkouts hold stock for up to 35 minutes |
| Stripe Checkout (hosted page) | Card data never touches Nexora, which keeps PCI scope minimal | Less control over the payment page's look |
| Modular monolith | Simple to run, test and reason about at this size | Features scale together |
| In-memory rate limiting (Bucket4j) | No extra infrastructure | Per instance; a Redis-backed store is needed to scale out |
