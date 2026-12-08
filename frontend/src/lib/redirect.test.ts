import { describe, expect, it, vi } from 'vitest'
import { safeRedirect } from './redirect'

describe('safeRedirect', () => {
  it('follows https payment URLs', () => {
    const assign = vi.fn()
    safeRedirect('https://checkout.stripe.com/c/pay/cs_test_123', assign)
    expect(assign).toHaveBeenCalledWith('https://checkout.stripe.com/c/pay/cs_test_123')
  })

  it.each(['javascript:alert(1)', 'http://checkout.stripe.com/x', 'data:text/html,hi'])('rejects %s', (url) => {
    const assign = vi.fn()
    expect(() => safeRedirect(url, assign)).toThrow()
    expect(assign).not.toHaveBeenCalled()
  })
})
