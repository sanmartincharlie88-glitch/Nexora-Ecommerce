import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { useAuth } from '@/hooks/useAuth'
import { PageSpinner } from '../ui/Feedback'

/** Client-side guard for UX only: the API enforces every permission server-side. */
export function RequireAuth({ children, admin = false }: { children: ReactNode; admin?: boolean }) {
  const { status, isAdmin } = useAuth()
  const location = useLocation()
  if (status === 'loading') return <PageSpinner />
  if (status === 'anonymous') {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  }
  if (admin && !isAdmin) return <Navigate to="/" replace />
  return children
}

/**
 * Keeps signed-in users off the login/register pages. It also fires the moment a sign-in succeeds,
 * so its destination must match the login page's: the page they came from, else their home area.
 */
export function RedirectIfAuthenticated({ children }: { children: ReactNode }) {
  const { status, isAdmin } = useAuth()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from
  if (status === 'loading') return <PageSpinner />
  if (status === 'authenticated') {
    const sameOrigin = from && from.startsWith('/') && !from.startsWith('//')
    return <Navigate to={sameOrigin ? from : isAdmin ? '/admin' : '/account'} replace />
  }
  return children
}
