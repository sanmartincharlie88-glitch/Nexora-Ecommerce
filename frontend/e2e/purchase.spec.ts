import { expect, test } from '@playwright/test'
import { env, uniqueEmail } from './support/env'
import { linkFromEmail } from './support/mailpit'
import { deliverCheckoutCompleted } from './support/stripe'

interface PlacedOrder {
  id: number
  orderNumber: string
  grandTotal: number
  currency: string
  status: string
}

test.describe('purchase journey', () => {
  test.skip(!env.webhookSecret, 'Set STRIPE_WEBHOOK_SECRET (or E2E_STRIPE_WEBHOOK_SECRET) to simulate Stripe')

  test('a new customer registers, verifies their e-mail, buys a product and sees it paid', async ({ page, request }) => {
    const email = uniqueEmail()
    const password = `E2e-pass-${Date.now()}`

    // Stripe Checkout is never opened from tests: if test keys are configured, the redirect is stubbed
    // and payment is confirmed below with a signed webhook, exactly as Stripe would.
    await page.route('https://checkout.stripe.com/**', (route) =>
      route.fulfill({ status: 200, contentType: 'text/html', body: '<h1>Stripe Checkout (stubbed in E2E)</h1>' }),
    )

    await test.step('register', async () => {
      await page.goto('/register')
      await page.getByLabel('First name').fill('Ada')
      await page.getByLabel('Last name').fill('Tester')
      await page.getByLabel('E-mail').fill(email)
      await page.getByLabel('Password', { exact: true }).fill(password)
      await page.getByLabel(/I agree to the/).check()
      await page.getByRole('button', { name: 'Create account' }).click()
      await expect(page).toHaveURL(/\/account$/)
    })

    await test.step('verify the e-mail address from the Mailpit inbox', async () => {
      const link = await linkFromEmail(request, email, '/verify-email')
      await page.goto(link.pathname + link.search)
      await expect(page.getByText('Your e-mail address is verified.')).toBeVisible()
      // The one-time token is removed from the address bar once used.
      await expect(page).not.toHaveURL(/token=/)
    })

    await test.step('browse and add a product to the cart', async () => {
      await page.goto('/products')
      const firstProduct = page.getByRole('region', { name: 'Products' }).locator('a[href^="/products/"]').first()
      await firstProduct.click()
      await expect(page).toHaveURL(/\/products\/[a-z0-9-]+$/)
      await page.getByRole('button', { name: 'Add to cart', exact: true }).click()
      await expect(page.getByRole('dialog', { name: /Your cart \(1\)/ })).toBeVisible()
      await page.getByRole('link', { name: 'Checkout', exact: true }).click()
    })

    let order!: PlacedOrder
    await test.step('check out: cart, address, delivery, review', async () => {
      await expect(page.getByRole('heading', { name: 'Checkout' })).toBeVisible()
      await page.getByRole('button', { name: 'Continue to address' }).click()

      await page.getByLabel('Full name').fill('Ada Tester')
      await page.getByLabel('Street address').fill('1 Market Street')
      await page.getByLabel('City').fill('Austin')
      await page.getByLabel('State / region').fill('TX')
      await page.getByLabel('Postal code').fill('78701')
      await page.getByLabel('Country').selectOption('US')
      await page.getByRole('button', { name: 'Continue to delivery' }).click()

      await page.getByRole('button', { name: 'Review order' }).click()

      const placed = page.waitForResponse((r) => r.url().endsWith('/api/v1/orders') && r.request().method() === 'POST')
      await page.getByRole('button', { name: /^Place order/ }).click()
      const response = await placed
      expect(response.status()).toBe(201)
      order = (await response.json()) as PlacedOrder
      expect(order.status).toBe('PENDING')
      expect(order.orderNumber).toMatch(/^NX-\d{6}-[A-Z2-9]{5}$/)
    })

    await test.step('Stripe confirms the payment (signed webhook)', async () => {
      const delivered = await deliverCheckoutCompleted(request, order)
      expect(delivered.status()).toBe(200)
    })

    await test.step('the confirmation page and order history show the order as paid', async () => {
      await page.goto(`/checkout/success?order=${order.orderNumber}`)
      await expect(page.getByRole('heading', { name: 'Thank you for your order!' })).toBeVisible()

      await page.goto(`/account/orders/${order.id}`)
      await expect(page.getByText(order.orderNumber).first()).toBeVisible()
      await expect(page.getByText('Paid', { exact: true }).first()).toBeVisible()

      // Purchased items leave the cart once the payment succeeds.
      await page.goto('/cart')
      await expect(page.getByText('Your cart is empty')).toBeVisible()
    })
  })

  test('a forged webhook is rejected', async ({ request }) => {
    const response = await request.post('/api/v1/payments/webhook', {
      data: JSON.stringify({ id: 'evt_forged', type: 'checkout.session.completed' }),
      headers: { 'Content-Type': 'application/json', 'Stripe-Signature': 't=1,v1=deadbeef' },
    })
    expect(response.status()).toBe(400)
  })
})
