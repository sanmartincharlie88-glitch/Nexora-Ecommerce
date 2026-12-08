# Nexora

**Commerce, reimagined.** A full-stack e-commerce platform: a React storefront and admin dashboard on a
Spring Boot REST API, with Stripe Checkout (test mode), MySQL, Docker and a security-first design.

![Nexora storefront](docs/images/storefront-home.jpg)

| Catalogue | Product | Cart | Mobile |
| --- | --- | --- | --- |
| ![Catalogue with category filters and quick add](docs/images/storefront-catalogue.jpg) | ![Product page with image gallery and zoom](docs/images/storefront-product.jpg) | ![Cart drawer with free-shipping progress](docs/images/storefront-cart.jpg) | ![Catalogue on a phone](docs/images/storefront-mobile.jpg) |

| Admin overview | Analytics | Security monitoring | Dark mode |
| --- | --- | --- | --- |
| ![Admin overview](docs/images/admin-overview.jpg) | ![Analytics](docs/images/admin-analytics.jpg) | ![Security monitoring](docs/images/admin-security.jpg) | ![Admin overview in dark mode](docs/images/admin-overview-dark.jpg) |

> Nexora is a portfolio project and demo store. Payments run in **Stripe test mode** only, and the
> dev profile fills the store with synthetic products, customers and orders.

## Contents

- [Features](#features)
- [Quick start (Docker)](#quick-start-docker)
- [Local development](#local-development)
- [Testing](#testing)
- [Tech stack](#tech-stack)
- [Repository layout](#repository-layout)
- [Implemented vs. planned](#implemented-vs-planned)
- [Known limitations](#known-limitations)
- [Documentation](#documentation)

## Features

**Storefront**
- Home page, catalogue with category tree, price, rating and stock filters, sorting, search and pagination;
  quick add to cart from every product card
- Product pages with image gallery and full-screen zoom, specifications, related products and
  verified-purchase reviews; on phones a purchase bar appears once the main buy button scrolls away
- Guest cart that merges into the account cart on sign-in; coupons; free-shipping progress that confirms
  when the threshold is reached
- Light and dark themes, layouts from 320 px phones to wide desktops, keyboard and screen-reader support
- Short animations confirm each action (added to cart, saved to wishlist, filters applied, order placed)
  and switch off when the system asks for reduced motion
- Multi-step checkout (cart → address → delivery → review → payment → confirmation) with all prices
  recalculated on the server, then Stripe Checkout
- Accounts: registration with e-mail verification, password reset, profile, saved addresses, order
  history and tracking, wishlist, in-app notifications, password change that signs out other sessions

**Admin dashboard** (role `ADMIN`)
- Overview KPIs and charts computed live from the database
- Products (drafts, publishing, archiving, image upload with signature checks), inventory with an
  adjustment ledger and low-stock thresholds, orders (fulfilment, shipping, refunds, cancellation),
  customers (disable, unlock, roles), coupons
- Analytics by day, week or month with CSV exports; every chart has an accessible table view
- Security monitoring: sign-in activity, suspicious events (token reuse, CSRF, rate limits, forged
  webhooks) and a searchable audit log

**Security** (details in [SECURITY.md](SECURITY.md))
- Short-lived JWT access tokens kept in memory; rotating refresh tokens in an `HttpOnly`, `Secure`,
  `SameSite=Strict` cookie with reuse detection
- BCrypt (cost 12), password policy, account lockout, rate limiting, CSRF guard, strict CORS and CSP
- Role-based access control plus ownership checks on every customer resource (IDOR tests included)
- Stripe webhooks verified by signature, deduplicated, and checked against the order amount
- Secrets only from environment variables or AWS Secrets Manager; containers run as non-root

## Quick start (Docker)

Requirements: Docker with Compose v2, and `openssl` for the setup script.

```bash
./scripts/init-env.sh          # writes .env with random secrets and prints the demo logins
docker compose up --build      # first build takes a few minutes
```

| What | Where |
| --- | --- |
| Store and admin | http://localhost:8080 |
| Demo e-mail inbox (Mailpit) | http://localhost:8025 |
| API docs (Swagger UI, dev profile) | http://localhost:8080/swagger-ui/index.html |

Sign in with the admin or customer account printed by `init-env.sh` (also in `.env`), or register a new
account and confirm it from the Mailpit inbox.

**Payments.** Without Stripe keys, checkout stops at a "payments unavailable" step and the order stays
reserved. To pay with Stripe test cards, put an `sk_test_...` key in `.env`, run
`stripe listen --forward-to localhost:8080/api/v1/payments/webhook`, copy the `whsec_...` it prints into
`STRIPE_WEBHOOK_SECRET`, and restart with `docker compose up -d`.

## Local development

Run MySQL however you like (the Compose service works), then:

```bash
# API on :8080. The dev profile seeds demo data and enables Swagger UI.
cd backend
export SPRING_PROFILES_ACTIVE=dev DB_URL='jdbc:mysql://localhost:3306/nexora' DB_PASSWORD=... \
       JWT_SECRET="$(openssl rand -base64 48)" REFRESH_COOKIE_SECURE=false \
       SEED_ADMIN_EMAIL=admin@nexora.local SEED_ADMIN_PASSWORD=...
./mvnw spring-boot:run

# Storefront on :5173; /api is proxied to the API.
cd frontend
npm ci
npm run dev
```

Every setting is an environment variable; [.env.example](.env.example) lists and explains them.

## Testing

| Suite | Command | Result (latest run) |
| --- | --- | --- |
| Backend unit (JUnit 6, Mockito) | `cd backend && ./mvnw test` | 61 passed |
| Backend integration (Spring Boot + Testcontainers MySQL) | `cd backend && ./mvnw verify` | 31 passed |
| Frontend unit (Vitest, React Testing Library) | `cd frontend && npm test` | 73 passed |
| Lint and types | `npm run lint && npm run typecheck` | clean |
| End-to-end (Playwright, desktop and mobile) | `docker compose up -d` then `cd frontend && npm run e2e` | 15 passed |

The end-to-end suite registers a customer, confirms the e-mail through Mailpit, buys a product, simulates
Stripe's signed `checkout.session.completed` webhook, and checks that the order is paid. It also checks
the security headers, cookie flags and access control. It writes test orders and `@example.com`
accounts to whatever database it runs against.

Backend coverage (JaCoCo, unit and integration combined): 44.5% of instructions, 33.6% of branches. The
report is written to `backend/target/site/jacoco-merged`.

CI runs all of the above on every push, builds every image for `linux/amd64` and `linux/arm64`, scans
them with Trivy, and runs CodeQL. OWASP Dependency-Check, `npm audit` and a Trivy configuration scan run
weekly. See [.github/workflows](.github/workflows).

## Tech stack

| Layer | Technology |
| --- | --- |
| API | Java 21, Spring Boot 4.2 (Web MVC, Security, Data JPA / Hibernate 7.4, Validation, Actuator, Mail), Flyway 12, springdoc-openapi 3, stripe-java 34, Bucket4j, jsoup, AWS SDK v2 (S3) |
| Database | MySQL 8.4 |
| Frontend | React 19, TypeScript 6, Vite 8, Tailwind CSS 4, React Router 8, TanStack Query 5, Axios, React Hook Form + Zod, Recharts 3, Framer Motion 15, Lucide icons |
| Testing | JUnit 6, Mockito, Testcontainers 2, Vitest 5, React Testing Library, Playwright 1.65 |
| Delivery | Docker (multi-stage, multi-arch, non-root), Docker Compose, Nginx 1.29, GitHub Actions, Dependabot |
| Cloud (documented, not provisioned) | AWS EC2, RDS, S3 + CloudFront, Secrets Manager, CloudWatch, IAM, VPC, ECR, SSM |

## Repository layout

```
backend/                 Spring Boot API (feature packages: auth, product, cart, order, payment, ...)
  src/main/resources/db/migration/   Flyway schema migrations
frontend/                React app (storefront + admin), Vitest unit tests, Playwright e2e/
infrastructure/nginx/    Local edge proxy (security headers, routing, rate limits)
infrastructure/aws/      Production compose file, deploy script, IAM/S3/SSM/CloudWatch templates
docs/                    Architecture, database, API and deployment guides
scripts/init-env.sh      Generates a local .env with strong random secrets
docker-compose.yml       Full local stack: MySQL, API, SPA, proxy, Mailpit
```

## Implemented vs. planned

**Implemented and tested:** everything under [Features](#features), the Docker stack, CI workflows, and
the AWS deployment files.

**Documented, never applied:** the AWS production setup. [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) and
`infrastructure/aws/` describe it, but nothing here creates cloud resources, and the deploy workflow
only runs when a person starts it and a reviewer approves it.

**Planned, not built:**
- Tax calculation (orders carry a `tax_total` column that is always 0)
- Shared rate-limit store (Redis) for running more than one API instance
- Full-text search with relevance ranking (search is a case-insensitive substring match today)
- Multiple currencies and languages (USD and English only)
- Transactional e-mail templates beyond verification, password reset and order updates
- Infrastructure as code (Terraform or CDK) for the AWS environment

## Known limitations

- **Stripe needs your own test keys.** Without them checkout stops before payment. Tests simulate Stripe
  with signed webhooks instead.
- **Seeded orders were never paid through Stripe**, so refunding them from the admin shows an explanation
  instead of calling Stripe.
- **Rate limits are in memory**, per API instance. They reset on restart and are not shared between
  instances.
- **Access tokens are stateless.** After sign-out, the token held in that browser tab stays valid until it
  expires (15 minutes or less). Disabled accounts are rejected immediately on every request.
- **No tax is calculated.**
- **Backend test coverage is 44.5%** (instructions). The money, auth and access-control paths are covered
  by integration tests; many admin and analytics paths are not.
- **Main JavaScript bundle is about 229 KB gzipped.** Admin pages and charts are split into separate
  chunks.

## Documentation

| Document | For |
| --- | --- |
| [docs/architecture/ARCHITECTURE.md](docs/architecture/ARCHITECTURE.md) | How the system fits together, with diagrams |
| [docs/database/SCHEMA.md](docs/database/SCHEMA.md) | Entity-relationship diagram and table notes |
| [docs/api/API.md](docs/api/API.md) | REST endpoints, authentication, errors |
| [SECURITY.md](SECURITY.md) | Security controls, threat model, reporting vulnerabilities |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Running in production on AWS, with cost estimates |
| [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) | Setup, workflow, conventions and checks |

## License

[MIT](LICENSE)
