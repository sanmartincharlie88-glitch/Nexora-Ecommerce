import { expect, test, type Page } from '@playwright/test'
import { env } from './support/env'

async function signInAsAdmin(page: Page) {
  await page.goto('/login')
  await page.getByLabel('E-mail').fill(env.adminEmail)
  await page.getByLabel('Password', { exact: true }).fill(env.adminPassword)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/admin$/)
}

test.describe('admin dashboard', () => {
  test.skip(!env.adminEmail || !env.adminPassword, 'Set SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD (dev profile seeds this account)')

  test('overview, analytics export and the security audit trail', async ({ page }) => {
    await signInAsAdmin(page)

    await test.step('overview shows live metrics', async () => {
      await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible()
      await expect(page.getByText('Monthly revenue')).toBeVisible()
    })

    await test.step('analytics charts have a table view and a CSV export', async () => {
      await page.getByRole('link', { name: 'Analytics', exact: true }).click()
      await expect(page.getByRole('heading', { name: 'Analytics', exact: true })).toBeVisible()
      await page.getByRole('button', { name: 'Show table' }).first().click()
      await expect(page.getByRole('table').first()).toBeVisible()

      const download = page.waitForEvent('download')
      await page.getByRole('button', { name: 'Revenue CSV' }).click()
      expect((await download).suggestedFilename()).toMatch(/\.csv$/)
    })

    await test.step('the security page lists this sign-in in the audit log', async () => {
      await page.getByRole('link', { name: 'Security', exact: true }).click()
      await expect(page.getByRole('heading', { name: 'Security', exact: true })).toBeVisible()
      await expect(page.getByText(env.adminEmail).first()).toBeVisible()
    })
  })
})
