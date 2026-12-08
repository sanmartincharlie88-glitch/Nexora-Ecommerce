import type { ComponentType, ReactNode } from 'react'
import { createBrowserRouter, Outlet } from 'react-router'
import { RequireAuth, RedirectIfAuthenticated } from '@/components/layout/Guards'
import { MinimalLayout, RootLayout, StoreLayout } from '@/components/layout/Layouts'
import { RouteError } from '@/components/layout/RouteError'
import { HomePage } from '@/pages/HomePage'

/** Code-splits a route: the module is fetched the first time the route matches. */
function lazyPage<M extends Record<string, unknown>>(loader: () => Promise<M>, name: keyof M) {
  return async () => ({ Component: (await loader())[name] as ComponentType })
}

const auth = () => import('@/pages/auth/AuthPages')
const account = () => import('@/pages/account/AccountPages')
const info = () => import('@/pages/info/InfoPages')
const settings = () => import('@/pages/account/SettingsPages')
const checkoutResults = () => import('@/pages/checkout/CheckoutResultPages')

const guestOnly = (element: ReactNode) => <RedirectIfAuthenticated>{element}</RedirectIfAuthenticated>

export const router = createBrowserRouter([
  {
    element: <RootLayout />,
    errorElement: <RouteError />,
    children: [
      {
        element: <StoreLayout />,
        children: [
          { index: true, element: <HomePage /> },
          { path: 'products', lazy: lazyPage(() => import('@/pages/CatalogPage'), 'CatalogPage') },
          { path: 'products/:slug', lazy: lazyPage(() => import('@/pages/ProductDetailPage'), 'ProductDetailPage') },
          { path: 'cart', lazy: lazyPage(() => import('@/pages/CartPage'), 'CartPage') },
          {
            path: 'checkout',
            element: (
              <RequireAuth>
                <Outlet />
              </RequireAuth>
            ),
            children: [
              { index: true, lazy: lazyPage(() => import('@/pages/checkout/CheckoutPage'), 'CheckoutPage') },
              { path: 'success', lazy: lazyPage(checkoutResults, 'CheckoutSuccessPage') },
              { path: 'cancelled', lazy: lazyPage(checkoutResults, 'CheckoutCancelledPage') },
            ],
          },
          {
            path: 'account',
            element: (
              <RequireAuth>
                <Outlet />
              </RequireAuth>
            ),
            children: [
              {
                lazy: lazyPage(() => import('@/pages/account/AccountLayout'), 'AccountLayout'),
                children: [
                  { index: true, lazy: lazyPage(account, 'AccountOverviewPage') },
                  { path: 'orders', lazy: lazyPage(account, 'OrdersPage') },
                  { path: 'orders/:id', lazy: lazyPage(() => import('@/pages/account/OrderDetailPage'), 'OrderDetailPage') },
                  { path: 'wishlist', lazy: lazyPage(account, 'WishlistPage') },
                  { path: 'notifications', lazy: lazyPage(account, 'NotificationsPage') },
                  { path: 'addresses', lazy: lazyPage(() => import('@/pages/account/AddressesPage'), 'AddressesPage') },
                  { path: 'profile', lazy: lazyPage(settings, 'ProfilePage') },
                  { path: 'security', lazy: lazyPage(settings, 'SecurityPage') },
                ],
              },
            ],
          },
          { path: 'about', lazy: lazyPage(info, 'AboutPage') },
          { path: 'contact', lazy: lazyPage(info, 'ContactPage') },
          { path: 'faq', lazy: lazyPage(info, 'FaqPage') },
          { path: 'shipping', lazy: lazyPage(info, 'ShippingPage') },
          { path: 'returns', lazy: lazyPage(info, 'ReturnsPage') },
          { path: 'privacy', lazy: lazyPage(info, 'PrivacyPage') },
          { path: 'terms', lazy: lazyPage(info, 'TermsPage') },
          { path: '*', lazy: lazyPage(info, 'NotFoundPage') },
        ],
      },
      {
        element: <MinimalLayout />,
        children: [
          { path: 'login', element: guestOnly(<Outlet />), children: [{ index: true, lazy: lazyPage(auth, 'LoginPage') }] },
          { path: 'register', element: guestOnly(<Outlet />), children: [{ index: true, lazy: lazyPage(auth, 'RegisterPage') }] },
          { path: 'forgot-password', lazy: lazyPage(auth, 'ForgotPasswordPage') },
          { path: 'reset-password', lazy: lazyPage(auth, 'ResetPasswordPage') },
          { path: 'verify-email', lazy: lazyPage(auth, 'VerifyEmailPage') },
        ],
      },
      {
        path: 'admin',
        element: (
          <RequireAuth admin>
            <Outlet />
          </RequireAuth>
        ),
        children: [
          {
            lazy: lazyPage(() => import('@/pages/admin/AdminLayout'), 'AdminLayout'),
            children: [
              { index: true, lazy: lazyPage(() => import('@/pages/admin/DashboardPage'), 'DashboardPage') },
              { path: 'products', lazy: lazyPage(() => import('@/pages/admin/ProductsPage'), 'AdminProductsPage') },
              { path: 'products/new', lazy: lazyPage(() => import('@/pages/admin/ProductEditorPage'), 'ProductEditorPage') },
              { path: 'products/:id', lazy: lazyPage(() => import('@/pages/admin/ProductEditorPage'), 'ProductEditorPage') },
              { path: 'inventory', lazy: lazyPage(() => import('@/pages/admin/InventoryPage'), 'InventoryPage') },
              { path: 'orders', lazy: lazyPage(() => import('@/pages/admin/OrdersPages'), 'AdminOrdersPage') },
              { path: 'orders/:id', lazy: lazyPage(() => import('@/pages/admin/OrdersPages'), 'AdminOrderDetailPage') },
              { path: 'customers', lazy: lazyPage(() => import('@/pages/admin/CustomersPages'), 'AdminCustomersPage') },
              { path: 'customers/:id', lazy: lazyPage(() => import('@/pages/admin/CustomersPages'), 'AdminCustomerDetailPage') },
              { path: 'coupons', lazy: lazyPage(() => import('@/pages/admin/CouponsPage'), 'CouponsPage') },
              { path: 'analytics', lazy: lazyPage(() => import('@/pages/admin/AnalyticsPage'), 'AnalyticsPage') },
              { path: 'security', lazy: lazyPage(() => import('@/pages/admin/SecurityPage'), 'AdminSecurityPage') },
            ],
          },
        ],
      },
    ],
  },
])
