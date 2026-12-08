import { AxiosError, AxiosHeaders, type AxiosAdapter, type InternalAxiosRequestConfig } from 'axios'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { api, errorMessage, getAccessToken, hasSessionHint, problemOf, setSession } from './client'
import type { AuthResponse } from './types'

const session = (token: string): AuthResponse => ({
  accessToken: token,
  tokenType: 'Bearer',
  expiresIn: 900,
  user: {
    id: 1,
    email: 'shopper@example.com',
    firstName: 'Sam',
    lastName: 'Shopper',
    phone: null,
    emailVerified: true,
    roles: ['CUSTOMER'],
    notificationPreferences: { orderUpdates: true, promotions: false, securityAlerts: true },
    createdAt: '2026-01-01T00:00:00Z',
  },
})

function reply(config: InternalAxiosRequestConfig, status: number, data: unknown) {
  const response = { status, statusText: '', data, headers: {}, config }
  if (status >= 400) {
    return Promise.reject(new AxiosError('failed', AxiosError.ERR_BAD_REQUEST, config, null, response))
  }
  return Promise.resolve(response)
}

const originalAdapter = api.defaults.adapter

describe('api client token refresh', () => {
  let refreshCalls = 0
  let refreshSucceeds = true

  beforeEach(() => {
    refreshCalls = 0
    refreshSucceeds = true
    setSession(session('expired-token'))
    const adapter: AxiosAdapter = async (config) => {
      if (config.url === '/auth/refresh') {
        refreshCalls++
        await new Promise((r) => setTimeout(r, 5))
        return refreshSucceeds ? reply(config, 200, session('fresh-token')) : reply(config, 401, { status: 401, code: 'INVALID_REFRESH_TOKEN' })
      }
      const auth = AxiosHeaders.from(config.headers).get('Authorization')
      if (auth === 'Bearer fresh-token') return reply(config, 200, { ok: true, url: config.url })
      return reply(config, 401, { status: 401, detail: 'Token expired' })
    }
    api.defaults.adapter = adapter
  })

  afterEach(() => {
    api.defaults.adapter = originalAdapter
    setSession(null)
  })

  it('refreshes once for concurrent 401s and retries each request', async () => {
    const [a, b] = await Promise.all([api.get('/orders'), api.get('/wishlist')])
    expect(a.data).toEqual({ ok: true, url: '/orders' })
    expect(b.data).toEqual({ ok: true, url: '/wishlist' })
    expect(refreshCalls).toBe(1)
    expect(getAccessToken()).toBe('fresh-token')
  })

  it('does not try to refresh anonymous requests', async () => {
    setSession(null)
    await expect(api.get('/orders')).rejects.toBeInstanceOf(AxiosError)
    expect(refreshCalls).toBe(0)
  })

  it('clears the session when the refresh token is rejected', async () => {
    refreshSucceeds = false
    await expect(api.get('/orders')).rejects.toMatchObject({ response: { status: 401 } })
    expect(refreshCalls).toBe(1)
    expect(getAccessToken()).toBeNull()
  })

  it('sends the CSRF header and credentials on every request', async () => {
    const seen: InternalAxiosRequestConfig[] = []
    api.defaults.adapter = async (config) => {
      seen.push(config)
      return reply(config, 200, {})
    }
    await api.post('/cart/items', { productId: 1, quantity: 1 })
    expect(AxiosHeaders.from(seen[0].headers).get('X-Requested-With')).toBe('XMLHttpRequest')
    expect(seen[0].withCredentials).toBe(true)
  })
})

describe('session hint', () => {
  it('records only a flag, never the token, and clears it on sign-out', () => {
    setSession(session('secret-access-token'))
    expect(hasSessionHint()).toBe(true)
    expect(JSON.stringify({ ...window.localStorage })).not.toContain('secret-access-token')

    setSession(null)
    expect(hasSessionHint()).toBe(false)
  })
})

describe('error helpers', () => {
  const config = { headers: new AxiosHeaders() } as InternalAxiosRequestConfig
  const err = (status: number, data: unknown) =>
    new AxiosError('x', 'ERR', config, null, { status, statusText: '', data, headers: {}, config })

  it('prefers field errors, then detail, then a fallback', () => {
    expect(errorMessage(err(400, { status: 400, errors: [{ field: 'email', message: 'Invalid e-mail' }] }))).toBe('Invalid e-mail')
    expect(errorMessage(err(409, { status: 409, detail: 'Already reviewed' }))).toBe('Already reviewed')
    expect(errorMessage(err(500, ''))).toBe('Something went wrong. Please try again.')
  })

  it('maps rate limiting and network failures to friendly messages', () => {
    expect(errorMessage(err(429, { status: 429 }))).toMatch(/too many requests/i)
    expect(problemOf(new AxiosError('Network Error', 'ERR_NETWORK', config))).toMatchObject({ status: 0 })
    expect(errorMessage(new Error('boom'))).toBe('boom')
  })
})
