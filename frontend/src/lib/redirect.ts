/** Only follows redirects to an https URL (the Stripe-hosted checkout page); anything else is rejected. */
export function safeRedirect(url: string, assign: (href: string) => void = (href) => window.location.assign(href)) {
  const parsed = new URL(url)
  if (parsed.protocol !== 'https:') throw new Error('Unexpected payment redirect')
  assign(parsed.toString())
}
