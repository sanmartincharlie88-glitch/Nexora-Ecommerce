import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderRoutes } from '@/test/render'
import { RedirectIfAuthenticated, RequireAuth } from '../layout/Guards'

const authState = vi.hoisted(() => ({ status: 'anonymous', isAdmin: false }))
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => authState }))

function setup(path: string, admin = false) {
  return renderRoutes(
    [
      { path: '/login', element: <p>login page</p> },
      { path: '/', element: <p>home page</p> },
      { path: '/secret', element: <RequireAuth admin={admin}><p>secret</p></RequireAuth> },
    ],
    [path],
  )
}

describe('RequireAuth', () => {
  it('sends anonymous visitors to login and remembers where they were going', async () => {
    Object.assign(authState, { status: 'anonymous', isAdmin: false })
    const { router } = setup('/secret?tab=1')
    expect(await screen.findByText('login page')).toBeInTheDocument()
    expect(router.state.location.state).toEqual({ from: '/secret?tab=1' })
  })

  it('keeps customers out of admin routes', async () => {
    Object.assign(authState, { status: 'authenticated', isAdmin: false })
    setup('/secret', true)
    expect(await screen.findByText('home page')).toBeInTheDocument()
  })

  it('lets admins through', async () => {
    Object.assign(authState, { status: 'authenticated', isAdmin: true })
    setup('/secret', true)
    expect(await screen.findByText('secret')).toBeInTheDocument()
  })

  it('waits while the session is being restored', async () => {
    Object.assign(authState, { status: 'loading', isAdmin: false })
    setup('/secret')
    expect(await screen.findByRole('status')).toBeInTheDocument()
    expect(screen.queryByText('login page')).not.toBeInTheDocument()
  })
})

describe('RedirectIfAuthenticated', () => {
  function signIn(entry: string | { pathname: string; state: unknown }) {
    return renderRoutes(
      [
        { path: '/login', element: <RedirectIfAuthenticated><p>login page</p></RedirectIfAuthenticated> },
        { path: '/admin', element: <p>admin home</p> },
        { path: '/account', element: <p>account home</p> },
        { path: '/cart', element: <p>cart page</p> },
      ],
      [entry],
    )
  }

  it('sends a signed-in admin to the admin area by default', async () => {
    Object.assign(authState, { status: 'authenticated', isAdmin: true })
    signIn('/login')
    expect(await screen.findByText('admin home')).toBeInTheDocument()
  })

  it('sends a signed-in customer to their account by default', async () => {
    Object.assign(authState, { status: 'authenticated', isAdmin: false })
    signIn('/login')
    expect(await screen.findByText('account home')).toBeInTheDocument()
  })

  it('returns to the page the user came from', async () => {
    Object.assign(authState, { status: 'authenticated', isAdmin: false })
    signIn({ pathname: '/login', state: { from: '/cart' } })
    expect(await screen.findByText('cart page')).toBeInTheDocument()
  })

  it('ignores protocol-relative targets', async () => {
    Object.assign(authState, { status: 'authenticated', isAdmin: false })
    signIn({ pathname: '/login', state: { from: '//evil.example/phish' } })
    expect(await screen.findByText('account home')).toBeInTheDocument()
  })
})
