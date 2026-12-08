import { Outlet, ScrollRestoration } from 'react-router'
import { AuthProvider } from '@/hooks/useAuth'
import { CartProvider } from '@/hooks/useCart'
import { CartDrawer } from './CartDrawer'
import { SiteFooter } from './SiteFooter'
import { SiteHeader } from './SiteHeader'

export function StoreLayout() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main id="main" className="flex-1">
        <Outlet />
      </main>
      <SiteFooter />
      <CartDrawer />
      <ScrollRestoration />
    </div>
  )
}

export function MinimalLayout() {
  return (
    <div className="flex min-h-dvh flex-col">
      <Outlet />
      <ScrollRestoration />
    </div>
  )
}

/** Auth and cart hooks navigate, so their providers live inside the router. */
export function RootLayout() {
  return (
    <AuthProvider>
      <CartProvider>
        <Outlet />
      </CartProvider>
    </AuthProvider>
  )
}
