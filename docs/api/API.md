# Nexora REST API

Base path: `/api/v1`. JSON in and out (UTF-8). 96 endpoints.

The interactive OpenAPI reference is generated from the code. It is on in the `dev` profile (`API_DOCS_ENABLED`):

- Swagger UI: `http://localhost:8080/swagger-ui/index.html`
- OpenAPI JSON: `http://localhost:8080/v3/api-docs`

This page is a map; the OpenAPI document has every field and constraint.

## Conventions

### Authentication

| Access | Meaning |
| --- | --- |
| Public | No token needed |
| Customer | Any signed-in user: `Authorization: Bearer <accessToken>` |
| Admin | Signed-in user with the `ADMIN` role |

- `POST /auth/login` or `/auth/register` returns `{ accessToken, tokenType, expiresIn, user }` and sets the
  refresh cookie `nexora_rt` (`HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth`).
- Access tokens are HS256 JWTs valid for 15 minutes. Call `POST /auth/refresh` with the cookie to get a
  new one; the cookie rotates on every call.
- **CSRF:** the two cookie-authenticated endpoints, `/auth/refresh` and `/auth/logout`, require the
  header `X-Requested-With: XMLHttpRequest`, and an `Origin` header (when present) must be an allowed
  origin. Every other endpoint uses the `Authorization` header, which browsers never send on their own.
- Customer endpoints only ever return the caller's own data. Asking for someone else's order, address
  or payment returns `404`, so resource IDs cannot be probed.

### Pagination

List endpoints accept `page` (0-based, default 0) and `size` (default 20, max 100) and return:

```json
{ "content": [ ... ], "page": 0, "size": 20, "totalElements": 45, "totalPages": 3, "first": true, "last": false }
```

### Errors

Errors use RFC 9457 problem details (`application/problem+json`) with a stable machine-readable
`code` and the `requestId` that also appears in the `X-Request-Id` response header and the server logs:

```json
{
  "type": "https://nexora.dev/problems/validation-failed",
  "title": "Bad Request",
  "status": 400,
  "detail": "Request validation failed",
  "code": "VALIDATION_FAILED",
  "requestId": "65fd1d80-cf85-47cb-ab56-427e8155ffb0",
  "timestamp": "2026-12-08T09:19:47.394Z",
  "errors": [ { "field": "email", "message": "must be a well-formed email address" } ]
}
```

| Status | Typical codes |
| --- | --- |
| 400 | `VALIDATION_FAILED`, `INVALID_TOKEN`, `WEAK_PASSWORD`, `PASSWORD_REUSED`, `INVALID_RANGE`, `RANGE_TOO_LARGE`, `INVALID_SIGNATURE`, `UNSUPPORTED_FILE_TYPE`, `CONTENT_TYPE_MISMATCH` |
| 401 | `UNAUTHENTICATED`, `INVALID_CREDENTIALS`, `INVALID_REFRESH_TOKEN` |
| 403 | `FORBIDDEN`, `CSRF_REJECTED`, `ACCOUNT_DISABLED` |
| 404 | `NOT_FOUND` (also returned for resources that belong to someone else) |
| 409 | `EMAIL_IN_USE`, `SKU_IN_USE`, `SLUG_IN_USE`, `COUPON_EXISTS`, `PRODUCT_HAS_ORDERS`, `INSUFFICIENT_STOCK`, `OUT_OF_STOCK`, `ORDER_NOT_PAYABLE`, `ORDER_EXPIRED` |
| 422 | `EMAIL_NOT_VERIFIED`, `CART_EMPTY`, `CART_NOT_READY`, `NEGATIVE_STOCK`, `INVALID_STATUS_TRANSITION`, `SELF_DEMOTION`, `SELF_DEACTIVATION`, `DEMO_PAYMENT` |
| 423 | `ACCOUNT_LOCKED` |
| 429 | `RATE_LIMITED` (see `Retry-After`) |
| 502 | `PAYMENT_PROVIDER_ERROR`, `REFUND_FAILED` (Stripe call failed) |
| 503 | `PAYMENTS_UNAVAILABLE`, `WEBHOOKS_UNAVAILABLE` (Stripe not configured) |

### Rate limits

Per client IP, in tokens per minute: authentication 10, token refresh 30, everything else 300. Responses
carry `X-RateLimit-Remaining`; a `429` carries `Retry-After`. Stripe webhooks are not limited.

## Endpoints

### Authentication: `/auth`

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| POST | `/auth/register` | Public | Create a customer account and start a session; sends a verification e-mail |
| POST | `/auth/login` | Public | Sign in (5 failures lock the account for 15 minutes) |
| POST | `/auth/refresh` | Cookie | Rotate the refresh cookie and get a new access token |
| POST | `/auth/logout` | Cookie | Revoke the refresh-token family and clear the cookie |
| POST | `/auth/forgot-password` | Public | Request a reset e-mail; always `202`, so it does not reveal which e-mails exist |
| POST | `/auth/reset-password` | Public | Set a new password with a reset token (valid 30 minutes, single use) |
| POST | `/auth/verify-email` | Public | Confirm an e-mail address with a verification token (valid 24 hours) |
| POST | `/auth/resend-verification` | Customer | Send a fresh verification e-mail |

### Account: `/users/me`, `/notifications`, `/wishlist`

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/users/me` | Customer | Profile |
| PUT | `/users/me` | Customer | Update name and phone |
| PUT | `/users/me/password` | Customer | Change password; revokes all other sessions and returns a fresh one |
| PUT | `/users/me/notification-preferences` | Customer | E-mail preferences |
| GET | `/users/me/addresses` | Customer | Saved addresses |
| POST | `/users/me/addresses` | Customer | Add an address |
| PUT | `/users/me/addresses/{id}` | Customer | Update an address |
| PATCH | `/users/me/addresses/{id}/default` | Customer | Make an address the default |
| DELETE | `/users/me/addresses/{id}` | Customer | Delete an address |
| GET | `/notifications` | Customer | Notifications, newest first |
| GET | `/notifications/unread-count` | Customer | Badge count |
| PATCH | `/notifications/{id}/read` | Customer | Mark one as read |
| POST | `/notifications/read-all` | Customer | Mark all as read |
| GET | `/wishlist` | Customer | Wishlist (archived products are hidden) |
| GET | `/wishlist/ids` | Customer | Product IDs only, for heart toggles |
| POST | `/wishlist/items` | Customer | Add a product |
| DELETE | `/wishlist/items/{productId}` | Customer | Remove a product |

### Catalogue: `/products`, `/categories`, reviews

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/products` | Public | Browse: `q`, `category`, `minPrice`, `maxPrice`, `minRating`, `inStock`, `onSale`, `featured`, `sort`, pagination |
| GET | `/products/search` | Public | Type-ahead suggestions |
| GET | `/products/{idOrSlug}` | Public | Product details |
| GET | `/products/{idOrSlug}/related` | Public | Related products from the same category |
| POST | `/products` | Admin | Create a product |
| PUT | `/products/{id}` | Admin | Update a product |
| DELETE | `/products/{id}` | Admin | Archive (default) or permanently delete a never-ordered product |
| GET | `/categories` | Public | Category tree with product counts (subcategories included) |
| GET | `/categories/{idOrSlug}` | Public | One category |
| POST | `/categories` | Admin | Create a category |
| PUT | `/categories/{id}` | Admin | Update a category |
| DELETE | `/categories/{id}` | Admin | Delete a category |
| GET | `/products/{productId}/reviews` | Public | Reviews (`sort`: newest, highest, lowest) |
| GET | `/products/{productId}/reviews/summary` | Public | Average and star distribution |
| POST | `/products/{productId}/reviews` | Customer | Write a review (one per customer per product) |
| PUT | `/reviews/{id}` | Customer | Edit your review |
| DELETE | `/reviews/{id}` | Customer | Delete your review |
| GET | `/reviews/featured` | Public | Highly rated recent reviews for the home page |
| GET | `/files/{folder}/{filename}` | Public | Uploaded images (local storage only; S3 serves them in AWS) |

### Cart, orders and payments

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/cart` | Customer | Cart with server-calculated totals (`deliveryMethod` query parameter) |
| POST | `/cart/items` | Customer | Add a product (checked against stock) |
| PUT | `/cart/items/{id}` | Customer | Change the quantity |
| DELETE | `/cart/items/{id}` | Customer | Remove a line |
| DELETE | `/cart` | Customer | Empty the cart |
| POST | `/cart/coupon` | Customer | Apply a coupon |
| DELETE | `/cart/coupon` | Customer | Remove the coupon |
| POST | `/cart/merge` | Customer | Merge a guest cart after sign-in |
| POST | `/cart/quote` | Public | Price a guest cart (nothing is stored) |
| GET | `/meta/delivery-methods` | Public | Delivery options and prices |
| POST | `/orders` | Customer (verified e-mail) | Place an order from the cart; prices recalculated, stock reserved |
| GET | `/orders` | Customer | Order history |
| GET | `/orders/{id}` | Customer | Order details with timeline and payments |
| GET | `/orders/number/{orderNumber}` | Customer | Look up by order number (confirmation page) |
| POST | `/orders/{id}/cancel` | Customer | Cancel an unpaid order |
| POST | `/payments/checkout` | Customer | Create a Stripe Checkout session for your pending order |
| GET | `/payments/{id}` | Customer or Admin | Payment details (owner or admin) |
| POST | `/payments/webhook` | Stripe signature | Stripe events; signature-verified, deduplicated, amount-checked |
| GET | `/meta/payments` | Public | `{ enabled, provider: "stripe", mode: "test" }` |
| POST | `/newsletter/subscribe` | Public | Newsletter sign-up |

### Administration: `/admin` (Admin only)

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/admin/dashboard` | KPIs, charts and recent activity |
| GET | `/admin/analytics` | Report for `from`/`to` (`yyyy-MM-dd`) and `granularity` (DAY, WEEK, MONTH; up to 10 years) |
| GET | `/admin/analytics/export` | CSV export (`report`: revenue, products, categories, customers, inventory) |
| GET | `/admin/products` | Products in any status |
| GET | `/admin/products/{id}` | One product, any status |
| PATCH | `/admin/products/{id}/status` | Publish, unpublish or archive |
| POST | `/admin/products/{id}/images` | Upload an image (JPEG, PNG or WebP, max 5 MB, content checked) |
| POST | `/admin/products/{id}/images/url` | Attach an image by `https` URL |
| PUT | `/admin/products/{id}/images/order` | Reorder images |
| DELETE | `/admin/products/{id}/images/{imageId}` | Remove an image |
| GET | `/admin/inventory` | Stock levels (`q`, `status`: ALL, LOW, OUT, ATTENTION) |
| GET | `/admin/inventory/summary` | Totals for the inventory page |
| POST | `/admin/inventory/{productId}/adjustments` | RESTOCK, RETURN, DAMAGE or signed ADJUSTMENT |
| PATCH | `/admin/inventory/{productId}/threshold` | Low-stock threshold |
| GET | `/admin/inventory/{productId}/transactions` | Ledger for one product |
| GET | `/admin/inventory/transactions` | Ledger for all products |
| GET | `/admin/orders` | Search by number, customer, `userId`, status and dates |
| GET | `/admin/orders/{id}` | Order details |
| PATCH | `/admin/orders/{id}/status` | Advance fulfilment (validated transition) |
| PATCH | `/admin/orders/{id}/shipping` | Carrier and tracking number |
| POST | `/admin/orders/{id}/refund` | Full or partial Stripe refund |
| POST | `/admin/orders/{id}/cancel` | Cancel (paid orders are refunded and restocked) |
| GET | `/admin/users` | Search users by name or e-mail, role and status |
| GET | `/admin/users/{id}` | User details |
| PATCH | `/admin/users/{id}/status` | Enable or disable, not yourself (disabling revokes sessions immediately) |
| POST | `/admin/users/{id}/unlock` | Clear a sign-in lockout |
| PUT | `/admin/users/{id}/roles` | Replace roles (an admin cannot remove their own admin role) |
| GET | `/admin/coupons` | Coupons |
| POST | `/admin/coupons` | Create a coupon |
| PUT | `/admin/coupons/{id}` | Update a coupon |
| DELETE | `/admin/coupons/{id}` | Delete a coupon |
| GET | `/admin/audit-logs` | Search the audit log (`category`, `action`, `outcome`, `actor`, `ip`, `from`, `to`) |
| GET | `/admin/security/overview` | Sign-in activity and suspicious events (`days`, default 7) |

### Operations (not under `/api`)

| Path | Access | Purpose |
| --- | --- | --- |
| `/actuator/health`, `/actuator/health/readiness` | Inside the Docker network | Container health checks. The edge proxy returns `404` for `/actuator/*`. |
| `/actuator/metrics`, `/actuator/prometheus` | Admin | Metrics |

## Example: from sign-in to an order

```bash
BASE=http://localhost:8080/api/v1
TOKEN=$(curl -s -c cookies.txt -X POST "$BASE/auth/login" -H 'Content-Type: application/json' \
  -d '{"email":"customer@nexora.local","password":"<from .env>"}' | jq -r .accessToken)

curl -s -X POST "$BASE/cart/items" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"productId": 1, "quantity": 2}'

curl -s -X POST "$BASE/orders" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"deliveryMethod":"STANDARD","shippingAddress":{"fullName":"Jordan Lee","line1":"1 Main St",
       "city":"Austin","state":"TX","postalCode":"78701","country":"US"}}'
```
