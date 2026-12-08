import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderRoutes } from '@/test/render'
import { LoginPage } from '../auth/AuthPages'

// A hand-rolled stub rather than vi.fn(): in this setup Vitest 5 reported a rejected promise returned by a
// vi.fn() mock as a test failure even though the component awaited and handled it.
const auth = vi.hoisted(() => ({
  calls: [] as [string, string][],
  impl: (async () => undefined) as (email: string, password: string) => Promise<unknown>,
}))
vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({
    login: (email: string, password: string) => {
      auth.calls.push([email, password])
      return auth.impl(email, password)
    },
  }),
}))
vi.mock('sonner', () => ({ toast: Object.assign(() => undefined, { success: () => undefined, error: () => undefined }) }))

const user = (roles: string[] = ['CUSTOMER']) => ({ firstName: 'Sam', roles })

function setup(from?: string) {
  return renderRoutes(
    [
      { path: '/login', element: <LoginPage /> },
      { path: '*', element: <p>landed</p> },
    ],
    [{ pathname: '/login', state: from ? { from } : undefined }],
  )
}

async function fill(email: string, password: string) {
  await userEvent.type(await screen.findByLabelText('E-mail'), email)
  await userEvent.type(screen.getByLabelText('Password'), password)
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
}

describe('LoginPage', () => {
  beforeEach(() => {
    auth.calls = []
    auth.impl = async () => user()
  })

  it('validates before calling the API', async () => {
    setup()
    await userEvent.click(await screen.findByRole('button', { name: 'Sign in' }))
    expect(await screen.findByText('Enter your e-mail address')).toBeInTheDocument()
    expect(screen.getByText('Enter your password')).toBeInTheDocument()
    expect(auth.calls).toHaveLength(0)
  })

  it('returns the shopper to the page they came from', async () => {
    const { router } = setup('/checkout')
    await fill('sam@example.com', 'correct-horse-9')
    expect(auth.calls).toEqual([['sam@example.com', 'correct-horse-9']])
    expect(await screen.findByText('landed')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/checkout')
  })

  it('ignores protocol-relative redirects (open-redirect guard)', async () => {
    const { router } = setup('//evil.example/phish')
    await fill('sam@example.com', 'correct-horse-9')
    await screen.findByText('landed')
    expect(router.state.location.pathname).toBe('/account')
  })

  it('sends admins to the dashboard by default', async () => {
    auth.impl = async () => user(['CUSTOMER', 'ADMIN'])
    const { router } = setup()
    await fill('admin@example.com', 'correct-horse-9')
    await screen.findByText('landed')
    expect(router.state.location.pathname).toBe('/admin')
  })

  it('shows the server error without revealing which field was wrong', async () => {
    const config = { headers: new AxiosHeaders() } as InternalAxiosRequestConfig
    auth.impl = () =>
      Promise.reject(
        new AxiosError('Unauthorized', 'ERR_BAD_REQUEST', config, null, {
          status: 401,
          statusText: '',
          headers: {},
          config,
          data: { status: 401, code: 'INVALID_CREDENTIALS', detail: 'Invalid e-mail or password' },
        }),
      )
    const { router } = setup()
    await fill('sam@example.com', 'wrong-password-1')
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid e-mail or password')
    expect(router.state.location.pathname).toBe('/login')
  })
})
