/** Settings shared by the specs. See playwright.config.ts for where they come from. */
export const env = {
  mailpitUrl: process.env.E2E_MAILPIT_URL ?? `http://localhost:${process.env.MAILPIT_PORT ?? '8025'}`,
  webhookSecret: process.env.E2E_STRIPE_WEBHOOK_SECRET ?? process.env.STRIPE_WEBHOOK_SECRET ?? '',
  adminEmail: process.env.E2E_ADMIN_EMAIL ?? process.env.SEED_ADMIN_EMAIL ?? '',
  adminPassword: process.env.E2E_ADMIN_PASSWORD ?? process.env.SEED_ADMIN_PASSWORD ?? '',
}

/** A unique address on the reserved example.com domain, so no real person is ever e-mailed. */
export function uniqueEmail(prefix = 'e2e') {
  return `${prefix}+${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`
}
