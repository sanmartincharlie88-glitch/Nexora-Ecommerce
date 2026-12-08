import { useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { hasSessionHint, onSessionChange, refreshSession, setSession } from '@/api/client'
import { auth } from '@/api/endpoints'
import type { AuthResponse, User } from '@/api/types'
import { USER_SCOPED_KEYS } from '@/lib/queryClient'

type AuthStatus = 'loading' | 'authenticated' | 'anonymous'

interface AuthContextValue {
  status: AuthStatus
  user: User | null
  isAdmin: boolean
  login: (email: string, password: string) => Promise<User>
  register: (input: { email: string; password: string; firstName: string; lastName: string }) => Promise<User>
  logout: () => Promise<void>
  /** Adopts a session returned by another endpoint (e.g. password change). */
  adoptSession: (session: AuthResponse) => void
  updateUser: (user: User) => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [status, setStatus] = useState<AuthStatus>('loading')
  const [user, setUser] = useState<User | null>(null)
  const refreshTimer = useRef<number | undefined>(undefined)

  useEffect(() => {
    const unsubscribe = onSessionChange((session) => {
      window.clearTimeout(refreshTimer.current)
      setUser(session?.user ?? null)
      setStatus(session ? 'authenticated' : 'anonymous')
      if (session) {
        // Renew a minute before the short-lived access token expires.
        const delay = Math.max(session.expiresIn - 60, 15) * 1000
        refreshTimer.current = window.setTimeout(() => void refreshSession(), delay)
      }
    })
    // Restore the session from the HttpOnly refresh cookie, if this browser had one.
    if (hasSessionHint()) void refreshSession()
    else setSession(null)
    return () => {
      unsubscribe()
      window.clearTimeout(refreshTimer.current)
    }
  }, [])

  const clearUserData = useCallback(() => {
    USER_SCOPED_KEYS.forEach((key) => queryClient.removeQueries({ queryKey: [key] }))
  }, [queryClient])

  const login = useCallback(async (email: string, password: string) => {
    const session = await auth.login(email, password)
    setSession(session)
    return session.user
  }, [])

  const register = useCallback(
    async (input: { email: string; password: string; firstName: string; lastName: string }) => {
      const session = await auth.register(input)
      setSession(session)
      return session.user
    },
    [],
  )

  const logout = useCallback(async () => {
    try {
      await auth.logout()
    } finally {
      setSession(null)
      clearUserData()
    }
  }, [clearUserData])

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      isAdmin: user?.roles.includes('ADMIN') ?? false,
      login,
      register,
      logout,
      adoptSession: setSession,
      updateUser: setUser,
    }),
    [status, user, login, register, logout],
  )

  return <AuthContext value={value}>{children}</AuthContext>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>')
  return context
}
