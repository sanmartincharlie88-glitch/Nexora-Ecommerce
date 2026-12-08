import { expect, test } from '@playwright/test'

// Runs on desktop and on a mobile viewport (see playwright.config.ts).
test.describe('storefront (guest)', () => {
  test('home page renders the catalogue entry points', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))

    await page.goto('/')
    await expect(page).toHaveTitle(/Nexora/)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(page.locator('a[href^="/products/"]').first()).toBeVisible()
    expect(errors).toEqual([])
  })

  test('search finds a product and its page shows price and stock', async ({ page }) => {
    await page.goto('/products?q=backpack')
    const results = page.getByRole('region', { name: 'Products' })
    const product = results.locator('a[href^="/products/"]').filter({ hasText: /backpack/i }).first()
    await expect(product).toBeVisible()
    await product.click()

    await expect(page.getByRole('heading', { level: 1 })).toContainText(/backpack/i)
    await expect(page.getByText(/\$\d+\.\d{2}/).first()).toBeVisible()
    await expect(page.getByRole('button', { name: 'Add to cart', exact: true })).toBeEnabled()
  })

  test('a guest cart survives navigation and checkout asks the guest to sign in', async ({ page }) => {
    await page.goto('/products')
    await page.getByRole('region', { name: 'Products' }).locator('a[href^="/products/"]').first().click()
    await page.getByRole('button', { name: 'Add to cart', exact: true }).click()
    await expect(page.getByRole('dialog', { name: /Your cart \(1\)/ })).toBeVisible()
    await page.keyboard.press('Escape')

    await page.goto('/cart')
    await expect(page.getByRole('heading', { name: /cart/i }).first()).toBeVisible()
    await expect(page.getByText('Your cart is empty')).toHaveCount(0)

    await page.goto('/checkout')
    await expect(page).toHaveURL(/\/login$/)
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible()
  })

  test('unknown pages show the not-found page', async ({ page }) => {
    await page.goto('/this-page-does-not-exist')
    await expect(page.getByText(/not found|could not find|doesn't exist/i).first()).toBeVisible()
  })
})
