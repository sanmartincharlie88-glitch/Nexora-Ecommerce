# Security

## Reporting a vulnerability

Please do not open a public issue. Use GitHub's **private vulnerability reporting** (Security tab, then
"Report a vulnerability") and include steps to reproduce, the affected endpoint or file, and the
impact. Expect an acknowledgement within a few days.

Nexora is a demo store: it runs Stripe in **test mode** only and must never process real card payments
or real customer data without the hardening listed under [Before going live](#before-going-live).

## Security controls

Everything in this section is implemented, and the key paths are covered by integration tests
(`backend/src/test/java/com/nexora/it`) and end-to-end tests (`frontend/e2e/security.spec.ts`).

### Authentication and sessions

- **Passwords:** BCrypt with cost 12. The policy requires 10 to 72 characters with a letter and a digit,
  rejects common passwords and passwords that contain the e-mail's local part, and forbids reusing the
  current password.
- **Lockout:** 5 consecutive failed sign-ins lock the account for 15 minutes (configurable). The user is
  notified, the event is audited, and an admin can unlock it.
- **Timing-safe failures:** unknown e-mails and wrong passwords take the same path and return the same
  error. Password-reset requests always answer `202`, so the API does not reveal which e-mails exist.
- **Access tokens:** HS256 JWTs, valid 15 minutes, signed with a key of at least 256 bits that comes
  only from the environment. The SPA keeps them in memory, never in `localStorage` or cookies.
- **Refresh tokens:** 256-bit random values stored only as SHA-256 hashes, sent in an `HttpOnly`,
  `Secure`, `SameSite=Strict` cookie scoped to `/api/v1/auth`, and rotated on every use. Presenting an
  already-rotated token revokes the whole token family and raises a `REFRESH_TOKEN_REUSE` security event.
- **Revocation:** sign-out revokes the refresh-token family. Password changes and resets revoke every
  other session. Disabling an account, or removing a role, takes effect on the next request:
  `ActiveUserJwtValidator` checks each token against the user's current status and roles.
- **E-mail verification and password reset** use single-use, hashed tokens valid for 24 hours and 30
  minutes respectively. The SPA removes the token from the address bar after use.
- **Checkout requires a verified e-mail address.**

### Authorization (OWASP A01)

- Two roles, `CUSTOMER` and `ADMIN`. `/api/v1/admin/**` requires `ADMIN` in the URL rules, and catalogue
  writes are also protected with `@PreAuthorize`.
- **IDOR prevention:** every customer resource (orders, payments, addresses, reviews, notifications,
  wishlist, cart) is loaded by `id` **and** the caller's user ID. Another user's resource returns `404`,
  so IDs cannot be probed. `AuthorizationIT` tests this for each resource type.
- Admins cannot remove their own admin role or disable their own account.
- The React route guards exist only for UX; the API enforces every rule again.

### Input, output and injection (A03)

- Bean Validation on every request DTO, with sizes, patterns and ranges. Unknown enum values and
  malformed JSON return `400`.
- JPA and named parameters everywhere. Sort options are matched against allow-lists (unknown values
  fall back to the default), and dynamic SQL fragments come only from enums. Search terms are escaped
  before being used in `LIKE`.
- User-supplied text (reviews, addresses, notes, names) is stripped of markup with jsoup before it is
  stored. React's output encoding is the main XSS control, and there is no `dangerouslySetInnerHTML`.
- **Uploads:** allow-list of JPEG, PNG and WebP. The declared type must match the file signature (magic
  bytes); maximum 5 MB; files are renamed to random UUIDs; served with `nosniff`.
- Images attached by URL must be `https` and are stored as links only. The server never fetches them, so
  this feature cannot be used for SSRF.
- Notification links and the post-login redirect accept only same-origin paths, and `//host` is
  rejected. The payment redirect accepts only `https` URLs.

### Payments

- Stripe Checkout (hosted page): card data never reaches Nexora (PCI SAQ A scope).
- Totals are always recalculated on the server from current prices, coupons and delivery rules. The
  client never sends a price.
- Webhooks are verified with the endpoint secret (`Stripe-Signature`, with timestamp tolerance), then
  deduplicated by event ID. Amount and currency are compared with the order: a mismatch is held and
  audited (`PAYMENT_AMOUNT_MISMATCH`) instead of fulfilled. A duplicate payment is refunded
  automatically.
- Forged or unsigned webhooks are rejected with `400` and audited (`INVALID_WEBHOOK_SIGNATURE`).

### CSRF, CORS and browser hardening

- Bearer-token endpoints are not CSRF-exposed. The two cookie endpoints (`/auth/refresh`,
  `/auth/logout`) require `X-Requested-With`, check `Origin` against an allow-list, and rely on
  `SameSite=Strict`.
- CORS allows only the configured origins. In the Docker and AWS setups the SPA and API share an origin,
  so no cross-origin access is needed at all.
- The edge proxy sends: `Content-Security-Policy` (`script-src 'self'`, `frame-ancestors 'none'`,
  `object-src 'none'`, images from self and the image CDN), `X-Frame-Options: DENY`,
  `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, a restrictive
  `Permissions-Policy`, `Cross-Origin-Opener-Policy: same-origin`, and HSTS in production. The Nginx
  version is hidden.
- `style-src` allows `'unsafe-inline'` for styles injected at runtime by the toast and animation
  libraries. Scripts are never inline.

### Abuse protection

- **API rate limits** (Bucket4j, per client IP, per minute): authentication 10, token refresh 30,
  everything else 300. Exceeding a limit returns `429` with `Retry-After` and is audited.
- **Edge limits** (Nginx) absorb floods before they reach the JVM.
- Client IPs come from `X-Forwarded-For` only when the request arrives from a trusted private proxy
  address. The edge proxy overwrites anything the client sent itself.

### Secrets

- No secret exists in the code, images, Compose files or workflows. Locally they live in a git-ignored
  `.env` generated with random values (`scripts/init-env.sh`). In AWS they come from Secrets Manager,
  rendered into tmpfs at deploy time, and GitHub reaches AWS through OIDC with no stored keys.
- The API refuses to start without a valid JWT key: missing, not base64, or shorter than 256 bits.
- Logs never contain passwords, tokens, secrets, card data or e-mail bodies. Recipient addresses in mail
  logs are masked.

### Logging, monitoring and audit (A09)

- An `audit_logs` table records sign-ins (success and failure), lockouts, registrations, password and
  profile changes, token reuse, CSRF and rate-limit rejections, access denials, invalid webhooks, payment
  mismatches, refunds, and every admin change to products, inventory, orders, coupons, users and roles.
  Each entry has the actor, IP address, user agent and outcome.
- The admin **Security** page charts sign-in activity, lists suspicious events and the top failing IP
  addresses, and searches the full audit trail.
- Every response carries an `X-Request-Id` that also appears in the logs. The production profile writes
  structured JSON logs (ECS format) for CloudWatch.

### Infrastructure and supply chain

- Containers run as non-root users, with read-only root filesystems, all Linux capabilities dropped and
  `no-new-privileges`. MySQL sits on an internal Docker network with no published port and no route to
  the internet. Only the proxy and Mailpit listen, and both bind to `127.0.0.1`.
- Actuator is not reachable through the proxy. Health details and metrics require `ADMIN`.
- Base images and GitHub Actions are pinned by digest or commit SHA. Dependabot proposes updates as pull
  requests, so nothing changes without review.
- CI runs CodeQL (Java, TypeScript, workflows), Trivy image scans (fails on fixable critical
  vulnerabilities), dependency review on pull requests, OWASP Dependency-Check (fails on CVSS 9 or
  higher), `npm audit`, and Trivy misconfiguration and secret scanning.

## OWASP Top 10 (2021) mapping

| Risk | Main controls |
| --- | --- |
| A01 Broken Access Control | Role rules plus `@PreAuthorize`, ownership-scoped queries (404 for others' data), self-demotion guard, IDOR integration tests |
| A02 Cryptographic Failures | BCrypt, hashed tokens, HS256 key of at least 256 bits from the environment, TLS at the edge, Secure cookies, RDS TLS in production |
| A03 Injection | Parameterized JPA and JDBC, escaped `LIKE`, allow-listed sorting, markup stripping, React encoding, CSP |
| A04 Insecure Design | Server-side pricing, stock reservation, order state machine, webhook amount checks, idempotency keys |
| A05 Security Misconfiguration | Hardened headers, actuator hidden, API docs off outside dev, generic error bodies, non-root read-only containers |
| A06 Vulnerable Components | Pinned dependencies, Dependabot, Dependency-Check, `npm audit`, Trivy, CodeQL |
| A07 Identification and Authentication Failures | Password policy, lockout, rate limits, rotating refresh tokens with reuse detection, immediate revocation |
| A08 Software and Data Integrity Failures | Signed webhooks, SHA-pinned actions, digest-pinned images, approval-gated deploys, provenance and SBOM on pushed images |
| A09 Logging and Monitoring Failures | Audit trail, security dashboard, request IDs, structured logs, CloudWatch |
| A10 SSRF | The server never fetches user-supplied URLs; outbound calls go only to Stripe, SMTP and S3 |

## Known gaps

These are real limitations, not oversights:

- Rate-limit counters live in memory. They reset on restart and are not shared between API instances
  (use Redis or AWS WAF for that).
- An access token stays valid until it expires (15 minutes or less) after the user signs out in that
  tab. Account disablement and role changes are still enforced immediately.
- There is no multi-factor authentication for admins yet.
- The CSP allows inline styles (see above).
- The local Compose stack serves plain HTTP on `localhost`, and `REFRESH_COOKIE_SECURE=false` there is
  meant for Safari on localhost only.

## Before going live

1. Use the `prod` profile and serve only over HTTPS (HSTS is on in the AWS proxy).
2. Use live Stripe keys only after reviewing Stripe's go-live checklist. Restrict the webhook endpoint to
   the needed event types.
3. Put AWS WAF (managed rules plus rate-based rules) in front of the load balancer, and move rate-limit
   state to a shared store if you run more than one instance.
4. Add MFA for admin accounts, and review who holds the `ADMIN` role.
5. Configure log retention and alarms (see `docs/DEPLOYMENT.md`), and make sure someone receives them.
6. Rotate `JWT_SECRET`, the database password and SMTP credentials. Rotating `JWT_SECRET` signs everyone
   out.
