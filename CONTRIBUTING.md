# Contributing to Nexora

Thanks for helping. This guide covers setup, conventions and the checks a change must pass.

## Setup

Requirements: JDK 21 or newer, Node 22 or newer (CI uses 24), Docker.

```bash
./scripts/init-env.sh && docker compose up --build -d   # full stack on http://localhost:8080
```

For a faster loop, run only MySQL and Mailpit in Docker, and run the API (`./mvnw spring-boot:run`) and
Vite (`npm run dev`) on your machine. See the README's *Local development* section.

## Workflow

1. Branch from `main`: `feat/...`, `fix/...`, `docs/...` or `chore/...`.
2. Keep each pull request to one change, with tests.
3. Write commit messages in the imperative mood ("Add coupon expiry check"). Conventional prefixes are
   welcome (`feat:`, `fix:`, `docs:`).
4. Open a pull request. CI must be green, and one review is required.

## Checks to run before pushing

```bash
# backend: unit + integration tests (Docker must be running for Testcontainers)
cd backend && ./mvnw verify

# frontend
cd frontend && npm run lint && npm run typecheck && npm test && npm run build

# end-to-end, against the running Compose stack
cd frontend && npm run e2e
```

## Conventions

**Backend**
- Code is organised by feature package (`order`, `payment`, ...); controllers stay thin and services own
  transactions and rules.
- Every schema change is a new Flyway migration (`V5__short_description.sql`). Never edit a migration
  that has been merged.
- Money is `BigDecimal` with scale 2 and the helpers in `common.util.Money`. Prices are always computed on
  the server.
- Errors are `ApiException`s with a stable `UPPER_SNAKE_CASE` code. Never return internal messages.
- Customer-facing queries must be scoped to the current user. Add a case to `AuthorizationIT` for any new
  customer resource.
- Security-relevant actions write an audit event (`AuditService`). Never log secrets, tokens or personal
  data beyond what the audit trail needs.
- Unit tests are `*Test.java` (Surefire); integration tests are `*IT.java` (Failsafe + Testcontainers).

**Frontend**
- TypeScript strict mode; ESLint must pass with zero warnings.
- All API calls go through `src/api`. Server state lives in TanStack Query, never copied into component
  state.
- Forms use React Hook Form and Zod, with schemas in `src/lib` that mirror the API's validation.
- Component files export only components (helpers go in `src/lib`) so Fast Refresh keeps working.
- Accessibility: every control has a label, every chart has a table view, and motion respects
  `prefers-reduced-motion`.
- Tests use React Testing Library and query by role or label, the way a user would.

**Docker and CI**
- Pin base images by digest and GitHub Actions by full commit SHA, with the version in a comment.
  Dependabot keeps the pins current.
- Never put secrets in workflows, Dockerfiles or Compose files. Add new settings to `.env.example`, with
  a comment.

## Security issues

Do not open public issues for vulnerabilities. See [SECURITY.md](SECURITY.md).

## License

By contributing you agree that your contributions are licensed under the [MIT License](LICENSE).
