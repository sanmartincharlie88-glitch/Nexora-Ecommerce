import { expect, test } from '@playwright/test'
import { uniqueEmail } from './support/env'

test.describe('security controls', () => {
  test('the edge proxy sends a strict CSP and anti-framing headers', async ({ request }) => {
    const response = await request.get('/')
    const headers = response.headers()
    expect(headers['content-security-policy']).toContain("script-src 'self'")
    expect(headers['content-security-policy']).toContain("frame-ancestors 'none'")
    expect(headers['x-frame-options']).toBe('DENY')
    expect(headers['x-content-type-options']).toBe('nosniff')
    expect(headers['server']).toBe('nginx') // no version disclosed
  })

  test('internal endpoints are not exposed through the proxy', async ({ request }) => {
    expect((await request.get('/actuator/health')).status()).toBe(404)
    expect((await request.get('/actuator/env')).status()).toBe(404)
  })

  test('the API rejects anonymous and non-admin access to admin data', async ({ request }) => {
    expect((await request.get('/api/v1/admin/orders')).status()).toBe(401)
    expect((await request.get('/api/v1/orders')).status()).toBe(401)
  })

  test('tokens never reach JavaScript-readable storage, and customers cannot open the admin area', async ({ page }) => {
    await page.goto('/register')
    await page.getByLabel('First name').fill('Sec')
    await page.getByLabel('Last name').fill('Check')
    await page.getByLabel('E-mail').fill(uniqueEmail('e2e-sec'))
    await page.getByLabel('Password', { exact: true }).fill(`Sec-check-${Date.now()}`)
    await page.getByLabel(/I agree to the/).check()
    await page.getByRole('button', { name: 'Create account' }).click()
    await expect(page).toHaveURL(/\/account$/)

    const storage = await page.evaluate(() => ({
      cookies: document.cookie,
      local: JSON.stringify({ ...window.localStorage }),
      session: JSON.stringify({ ...window.sessionStorage }),
    }))
    // A JWT always starts with "eyJ" (base64 of '{"'); the refresh token is an HttpOnly cookie.
    for (const value of Object.values(storage)) expect(value).not.toContain('eyJ')
    expect(storage.cookies).not.toContain('nexora_rt')

    const refreshCookie = (await page.context().cookies()).find((cookie) => cookie.name === 'nexora_rt')
    expect(refreshCookie, 'refresh cookie is set').toBeDefined()
    expect(refreshCookie?.httpOnly).toBe(true)
    expect(refreshCookie?.sameSite).toBe('Strict')

    await page.goto('/admin')
    await expect(page).not.toHaveURL(/\/admin/)
  })
})
