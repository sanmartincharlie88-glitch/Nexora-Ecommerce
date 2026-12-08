import { beforeEach, describe, expect, it, vi } from 'vitest'
import { guestCart } from './guestCart'

const KEY = 'nexora-guest-cart'

describe('guestCart', () => {
  beforeEach(() => guestCart.clear())

  it('adds lines and merges quantities for the same product', () => {
    guestCart.add(1, 2)
    guestCart.add(1, 3)
    guestCart.add(2, 1)
    expect(guestCart.getSnapshot().items).toEqual([
      { productId: 1, quantity: 5 },
      { productId: 2, quantity: 1 },
    ])
  })

  it('caps quantities and removes lines set to zero', () => {
    guestCart.add(1, 50)
    expect(guestCart.getSnapshot().items[0].quantity).toBe(20)
    guestCart.setQuantity(1, 0)
    expect(guestCart.getSnapshot().items).toEqual([])
  })

  it('persists only ids, quantities and the coupon code', () => {
    guestCart.add(7, 1)
    guestCart.setCoupon('WELCOME10')
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual({ items: [{ productId: 7, quantity: 1 }], couponCode: 'WELCOME10' })
    guestCart.clear()
    expect(localStorage.getItem(KEY)).toBeNull()
  })

  it('notifies subscribers and ignores tampered storage from other tabs', () => {
    const listener = vi.fn()
    const unsubscribe = guestCart.subscribe(listener)
    guestCart.add(3, 1)
    expect(listener).toHaveBeenCalledTimes(1)

    localStorage.setItem(KEY, JSON.stringify({ items: [{ productId: 'x', quantity: 1 }, { productId: 4, quantity: -2 }, { productId: 5, quantity: 2 }] }))
    window.dispatchEvent(new StorageEvent('storage', { key: KEY }))
    expect(guestCart.getSnapshot().items).toEqual([{ productId: 5, quantity: 2 }])

    localStorage.setItem(KEY, '{not json')
    window.dispatchEvent(new StorageEvent('storage', { key: KEY }))
    expect(guestCart.getSnapshot().items).toEqual([])
    unsubscribe()
  })
})
