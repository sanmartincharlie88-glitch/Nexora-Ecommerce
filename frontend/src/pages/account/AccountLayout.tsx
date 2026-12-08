import { useQuery } from '@tanstack/react-query'
import { Bell, Heart, LayoutDashboard, LogOut, MapPin, Package, Shield, User } from 'lucide-react'
import { NavLink, Outlet, useNavigate } from 'react-router'
import { account } from '@/api/endpoints'
import { useAuth } from '@/hooks/useAuth'
import { cn } from '@/lib/cn'
import { initials } from '@/lib/format'

const NAV = [
  { to: '/account', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/account/orders', label: 'Orders', icon: Package },
  { to: '/account/wishlist', label: 'Wishlist', icon: Heart },
  { to: '/account/addresses', label: 'Addresses', icon: MapPin },
  { to: '/account/notifications', label: 'Notifications', icon: Bell, badge: true },
  { to: '/account/profile', label: 'Profile', icon: User },
  { to: '/account/security', label: 'Security', icon: Shield },
]

export function AccountLayout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const unread = useQuery({ queryKey: ['notifications', 'unread'], queryFn: account.unreadCount, refetchInterval: 60_000 })

  return (
    <div className="container-page py-10">
      <div className="grid gap-10 lg:grid-cols-[15rem_1fr]">
        <aside>
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-brand-600 text-sm font-semibold text-white">
              {initials(user?.firstName, user?.lastName)}
            </span>
            <div className="min-w-0">
              <p className="truncate font-semibold">
                {user?.firstName} {user?.lastName}
              </p>
              <p className="truncate text-xs text-fg-muted">{user?.email}</p>
            </div>
          </div>
          <nav aria-label="Account" className="mt-6 flex gap-1 overflow-x-auto pb-2 lg:flex-col lg:overflow-visible">
            {NAV.map(({ to, label, icon: Icon, end, badge }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  cn(
                    'flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition',
                    isActive ? 'bg-subtle text-fg' : 'text-fg-muted hover:bg-subtle hover:text-fg',
                  )
                }
              >
                <Icon className="h-4 w-4" />
                {label}
                {badge && (unread.data?.count ?? 0) > 0 && (
                  <span className="ml-auto rounded-full bg-brand-600 px-1.5 text-[0.65rem] font-semibold text-white">
                    {unread.data!.count}
                    <span className="sr-only"> unread</span>
                  </span>
                )}
              </NavLink>
            ))}
            <button
              type="button"
              onClick={() => void logout().then(() => navigate('/'))}
              className="flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-fg-muted transition hover:bg-subtle hover:text-fg"
            >
              <LogOut className="h-4 w-4" /> Sign out
            </button>
          </nav>
        </aside>
        <div className="min-w-0">
          <Outlet />
        </div>
      </div>
    </div>
  )
}

export function AccountHeader({ title, description, action }: { title: string; description?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1 text-fg-muted">{description}</p>}
      </div>
      {action}
    </div>
  )
}
