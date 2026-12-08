import { useQuery } from '@tanstack/react-query'
import { Heart, LayoutDashboard, LogOut, Menu, Moon, Package, ShoppingBag, Sun, User as UserIcon } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { catalog } from '@/api/endpoints'
import type { Category } from '@/api/types'
import { useAuth } from '@/hooks/useAuth'
import { useCart } from '@/hooks/useCart'
import { useIndicator } from '@/hooks/useIndicator'
import { usePulse } from '@/hooks/usePulse'
import { useTheme } from '@/hooks/useTheme'
import { cn } from '@/lib/cn'
import { initials } from '@/lib/format'
import { ButtonLink } from '../ui/Button'
import { Sheet } from '../ui/Overlay'
import { Logo } from './Logo'
import { SearchBox } from './SearchBox'

const iconButton =
  'relative flex h-11 w-11 items-center justify-center rounded-control text-fg-muted transition hover:bg-subtle hover:text-fg'

type Current = 'page' | 'true' | undefined

/**
 * Which navigation entry matches the URL, query included: on /products, ?category= selects the entry; without it
 * "Shop all" is current. Exact matches are 'page', an ancestor of the active category is 'true'. `key` changes
 * whenever the answer may have, for the sliding indicator.
 */
function useActiveCategory(categories: Category[]) {
  const location = useLocation()
  const onCatalog = location.pathname === '/products'
  const slug = onCatalog ? new URLSearchParams(location.search).get('category') : null
  const active = slug ? categories.find((c) => c.slug === slug) : undefined
  const current = (target: Category | 'all'): Current => {
    if (!onCatalog) return undefined
    if (target === 'all') return slug ? undefined : 'page'
    if (active?.id === target.id) return 'page'
    if (active?.parentId === target.id) return 'true'
    return undefined
  }
  return { current, key: `${onCatalog ? (slug ?? 'all') : 'none'}:${categories.length}` }
}

export function SiteHeader() {
  const { count, openDrawer, drawerOpen, addedCount } = useCart()
  const { theme, toggle } = useTheme()
  const { status } = useAuth()
  const [mobileOpen, setMobileOpen] = useState(false)
  const { data: categories = [] } = useQuery({ queryKey: ['categories'], queryFn: catalog.categories, staleTime: 300_000 })
  const topLevel = categories.filter((c) => c.parentId === null)
  const { current, key: navKey } = useActiveCategory(categories)
  const { container: nav, indicator } = useIndicator<HTMLElement, HTMLSpanElement>(navKey)
  const [badge, pulseBadge] = usePulse<HTMLSpanElement>()
  const pulsedFor = useRef(addedCount)
  const close = () => setMobileOpen(false)

  // One pulse per successful addition, once the badge can be seen: an addition opens the cart drawer over the
  // header, so the pulse waits for the drawer to slide away.
  useEffect(() => {
    if (drawerOpen || addedCount === pulsedFor.current) return
    pulsedFor.current = addedCount
    pulseBadge(1.3, 0.2)
  }, [addedCount, drawerOpen, pulseBadge])

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-line/80 bg-canvas/90 backdrop-blur-xl">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-control focus:bg-fg focus:px-4 focus:py-3 focus:text-canvas"
        >
          Skip to content
        </a>
        <div className="container-page flex h-14 items-center gap-2 md:h-16 md:gap-4">
          <button type="button" className={cn(iconButton, '-ml-2.5 lg:hidden')} onClick={() => setMobileOpen(true)} aria-label="Open menu">
            <Menu className="h-5 w-5" />
          </button>
          <Logo />
          <nav ref={nav} className="relative ml-6 hidden h-16 items-stretch gap-1 lg:flex" aria-label="Main">
            {/* One underline that slides to the current entry (see useIndicator). */}
            <span
              ref={indicator}
              aria-hidden
              className="pointer-events-none absolute top-0 left-0 opacity-0 transition-[translate,width,height,opacity] duration-200 ease-out after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full after:bg-brand-600 data-[shown=true]:opacity-100"
            />
            <HeaderLink to="/products" current={current('all')}>
              Shop all
            </HeaderLink>
            {topLevel.slice(0, 4).map((c, index) => (
              <HeaderLink key={c.id} to={`/products?category=${c.slug}`} current={current(c)} className={index >= 2 ? 'hidden xl:flex' : undefined}>
                {c.name}
              </HeaderLink>
            ))}
          </nav>
          <div className="-mr-2.5 ml-auto flex items-center gap-0.5 sm:mr-0 sm:gap-1">
            <SearchBox className="mr-2 hidden w-64 md:block xl:w-80" />
            <button
              type="button"
              onClick={toggle}
              className={iconButton}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            >
              {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </button>
            {status === 'authenticated' && (
              <Link to="/account/wishlist" className={cn(iconButton, 'hidden sm:flex')} aria-label="Wishlist">
                <Heart className="h-5 w-5" />
              </Link>
            )}
            <button type="button" onClick={openDrawer} className={iconButton} aria-label={`Open cart, ${count} item${count === 1 ? '' : 's'}`}>
              <ShoppingBag className="h-5 w-5" />
              {count > 0 && (
                <span
                  ref={badge}
                  className="absolute top-1 right-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-brand-600 px-1 text-[10px] font-semibold text-white tabular-nums ring-2 ring-canvas"
                  aria-hidden
                >
                  {count > 99 ? '99+' : count}
                </span>
              )}
            </button>
            <AccountMenu />
          </div>
        </div>
      </header>

      {/* Mobile search sits in the header area but scrolls away, so only the compact bar above stays pinned. */}
      <div className="container-page pt-3 md:hidden">
        <SearchBox />
      </div>

      <Sheet open={mobileOpen} onClose={close} title="Menu" side="left">
        <SearchBox className="mb-6" onNavigate={close} />
        <nav className="flex flex-col gap-1" aria-label="Mobile">
          <MobileLink to="/products" onClick={close} current={current('all')}>
            Shop all
          </MobileLink>
          {topLevel.map((c) => (
            <MobileLink key={c.id} to={`/products?category=${c.slug}`} onClick={close} current={current(c)}>
              {c.name}
            </MobileLink>
          ))}
          <div className="my-3 border-t border-line" />
          <MobileLink to="/account" onClick={close}>
            {status === 'authenticated' ? 'My account' : 'Sign in'}
          </MobileLink>
          <MobileLink to="/faq" onClick={close}>
            Help & FAQ
          </MobileLink>
        </nav>
      </Sheet>
    </>
  )
}

function HeaderLink({ to, current, children, className }: { to: string; current: Current; children: string; className?: string }) {
  return (
    <Link
      to={to}
      aria-current={current}
      className={cn(
        'relative flex items-center px-3 text-sm font-medium whitespace-nowrap transition-colors duration-200',
        'focus-visible:outline-offset-[-2px]',
        // Hover and keyboard focus preview the underline in a quiet colour; the current entry gets the sliding one.
        'after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full after:transition-colors after:duration-200',
        current
          ? 'text-fg after:bg-transparent'
          : 'text-fg-muted after:bg-transparent hover:text-fg hover:after:bg-line focus-visible:text-fg focus-visible:after:bg-line',
        className,
      )}
    >
      {children}
    </Link>
  )
}

function MobileLink({ to, onClick, current, children }: { to: string; onClick: () => void; current?: Current; children: ReactNode }) {
  return (
    <Link
      to={to}
      onClick={onClick}
      aria-current={current}
      className={cn(
        'flex min-h-11 items-center rounded-control px-3 text-base font-medium transition-colors duration-200',
        current ? 'bg-selected text-selected-fg' : 'text-fg hover:bg-subtle active:bg-subtle',
      )}
    >
      {children}
    </Link>
  )
}

/** A disclosure (button + panel of links): simpler and more predictable for assistive technology than a menu role. */
function AccountMenu() {
  const { status, user, isAdmin, logout } = useAuth()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const panelId = useId()

  useEffect(() => {
    if (!open) return
    const onClick = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      button.current?.focus()
    }
    const onFocus = (event: FocusEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    document.addEventListener('keydown', onKey)
    document.addEventListener('focusin', onFocus)
    return () => {
      document.removeEventListener('mousedown', onClick)
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('focusin', onFocus)
    }
  }, [open])

  if (status !== 'authenticated' || !user) {
    return (
      <ButtonLink to="/login" size="sm" variant="secondary" className="ml-1.5 hidden sm:inline-flex">
        Sign in
      </ButtonLink>
    )
  }

  const item = 'flex min-h-10 w-full items-center gap-3 rounded-control px-3 text-sm text-fg hover:bg-subtle'
  return (
    <div className="relative" ref={ref}>
      <button
        ref={button}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label="Account menu"
        className="flex h-11 w-11 items-center justify-center rounded-control"
      >
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-600 text-xs font-semibold text-white">
          {initials(user.firstName, user.lastName)}
        </span>
      </button>
      {open && (
        <div id={panelId} className="absolute top-12 right-0 z-50 w-60 rounded-panel border border-line bg-surface p-1.5 shadow-raised">
          <div className="px-3 py-2.5">
            <p className="truncate text-sm font-semibold">
              {user.firstName} {user.lastName}
            </p>
            <p className="truncate text-xs text-fg-muted">{user.email}</p>
          </div>
          <div className="my-1 border-t border-line" />
          <Link to="/account" className={item} onClick={() => setOpen(false)}>
            <UserIcon className="h-4 w-4 text-fg-muted" aria-hidden /> My account
          </Link>
          <Link to="/account/orders" className={item} onClick={() => setOpen(false)}>
            <Package className="h-4 w-4 text-fg-muted" aria-hidden /> Orders
          </Link>
          <Link to="/account/wishlist" className={item} onClick={() => setOpen(false)}>
            <Heart className="h-4 w-4 text-fg-muted" aria-hidden /> Wishlist
          </Link>
          {isAdmin && (
            <Link to="/admin" className={cn(item, 'text-brand-700 dark:text-brand-300')} onClick={() => setOpen(false)}>
              <LayoutDashboard className="h-4 w-4" aria-hidden /> Admin dashboard
            </Link>
          )}
          <div className="my-1 border-t border-line" />
          <button
            type="button"
            className={item}
            onClick={async () => {
              setOpen(false)
              await logout()
              navigate('/')
            }}
          >
            <LogOut className="h-4 w-4 text-fg-muted" aria-hidden /> Sign out
          </button>
        </div>
      )}
    </div>
  )
}
