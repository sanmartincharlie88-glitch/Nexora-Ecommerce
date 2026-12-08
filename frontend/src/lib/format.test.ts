import { describe, expect, it } from 'vitest'
import { formatMoney, formatPercent, formatPeriod, formatRelative, imageAt, initials, titleCase } from './format'

describe('format helpers', () => {
  it('formats money in the order currency', () => {
    expect(formatMoney(1234.5)).toBe('$1,234.50')
    expect(formatMoney(null)).toBe('$0.00')
    expect(formatMoney(10, 'eur')).toBe('€10.00')
  })

  it('signs percentages', () => {
    expect(formatPercent(12.345)).toBe('+12.3%')
    expect(formatPercent(-4)).toBe('-4.0%')
  })

  it('formats analytics buckets without a timezone shift', () => {
    expect(formatPeriod('2026-07-01', 'MONTH')).toBe("Jul 26")
    expect(formatPeriod('2026-01-31', 'DAY')).toBe('Jan 31')
    expect(formatPeriod('not-a-date')).toBe('not-a-date')
  })

  it('describes relative times', () => {
    const now = Date.parse('2026-12-07T12:00:00Z')
    expect(formatRelative('2026-12-07T11:59:30Z', now)).toBe('just now')
    expect(formatRelative('2026-12-07T10:00:00Z', now)).toBe('2 hours ago')
    expect(formatRelative('2026-12-06T12:00:00Z', now)).toBe('yesterday')
  })

  it('resizes Unsplash images and leaves other URLs alone', () => {
    expect(imageAt('https://images.unsplash.com/photo-1?auto=format&w=2000', 400)).toBe(
      'https://images.unsplash.com/photo-1?auto=format&fit=crop&w=400&q=75',
    )
    expect(imageAt('/api/v1/files/products/a.webp', 400)).toBe('/api/v1/files/products/a.webp')
    expect(imageAt(null, 400)).toBeUndefined()
  })

  it('title-cases enum values and builds initials', () => {
    expect(titleCase('REFRESH_TOKEN_REUSE')).toBe('Refresh Token Reuse')
    expect(initials('jordan', 'lee')).toBe('JL')
    expect(initials(null, undefined)).toBe('?')
  })
})
