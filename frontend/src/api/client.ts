import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios'
import type { AuthResponse, Problem } from './types'

/**
 * Access tokens live only in memory (never localStorage). The long-lived refresh token is an HttpOnly,
 * SameSite=Strict cookie scoped to /api/v1/auth that JavaScript cannot read. The X-Requested-With header
 * is required by the backend's CSRF guard on cookie-authenticated endpoints.
 */
export const api = axios.create({
  baseURL: '/api/v1',
  withCredentials: true,
  timeout: 20_000,
  headers: { 'X-Requested-With': 'XMLHttpRequest' },
})

let accessToken: string | null = null
type SessionListener = (session: AuthResponse | null) => void
const listeners = new Set<SessionListener>()

export function getAccessToken() {
  return accessToken
}

/**
 * A plain "this browser had a session" flag (never a token). Without it a visitor has no refresh cookie
 * to restore, so the app skips the startup /auth/refresh call that would only answer 401.
 */
const SESSION_HINT_KEY = 'nexora.signed-in'

export function hasSessionHint() {
  try {
    return window.localStorage.getItem(SESSION_HINT_KEY) === '1'
  } catch {
    return true // storage blocked: fall back to always trying the cookie
  }
}

function writeSessionHint(signedIn: boolean) {
  try {
    if (signedIn) window.localStorage.setItem(SESSION_HINT_KEY, '1')
    else window.localStorage.removeItem(SESSION_HINT_KEY)
  } catch {
    // storage blocked (private mode policies): the hint is only an optimisation
  }
}

export function setSession(session: AuthResponse | null) {
  accessToken = session?.accessToken ?? null
  writeSessionHint(session !== null)
  listeners.forEach((listener) => listener(session))
}

export function onSessionChange(listener: SessionListener) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

let inFlightRefresh: Promise<AuthResponse | null> | null = null

/** Rotates the refresh cookie. Concurrent callers share one request (single-flight). */
export function refreshSession(): Promise<AuthResponse | null> {
  inFlightRefresh ??= api
    .post<AuthResponse>('/auth/refresh', null, { skipAuthRefresh: true })
    .then((response) => {
      setSession(response.data)
      return response.data
    })
    .catch(() => {
      setSession(null)
      return null
    })
    .finally(() => {
      inFlightRefresh = null
    })
  return inFlightRefresh
}

declare module 'axios' {
  interface AxiosRequestConfig {
    /** Do not attempt a token refresh + retry when this request returns 401. */
    skipAuthRefresh?: boolean
  }
}

api.interceptors.request.use((config) => {
  if (accessToken && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${accessToken}`
  }
  return config
})

api.interceptors.response.use(undefined, async (error: AxiosError) => {
  const original = error.config as (InternalAxiosRequestConfig & { _retried?: boolean }) | undefined
  if (
    error.response?.status === 401 &&
    original &&
    !original._retried &&
    !original.skipAuthRefresh &&
    original.headers.Authorization
  ) {
    original._retried = true
    const session = await refreshSession()
    if (session) {
      original.headers.Authorization = `Bearer ${session.accessToken}`
      return api(original)
    }
  }
  throw error
})

export function problemOf(error: unknown): Problem | null {
  if (error instanceof AxiosError) {
    const data = error.response?.data as Problem | undefined
    if (data && typeof data === 'object') {
      return { ...data, status: error.response?.status ?? data.status }
    }
    if (error.response) return { status: error.response.status }
    return { status: 0, detail: 'Network error. Check your connection and try again.' }
  }
  return null
}

/** A human-readable message for any error thrown by the API layer. */
export function errorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  const problem = problemOf(error)
  if (!problem) return error instanceof Error ? error.message : fallback
  if (problem.status === 429) return problem.detail ?? 'Too many requests. Please wait a moment.'
  if (problem.errors?.length) return problem.errors[0].message
  return problem.detail ?? fallback
}

export function errorCode(error: unknown): string | undefined {
  return problemOf(error)?.code
}
