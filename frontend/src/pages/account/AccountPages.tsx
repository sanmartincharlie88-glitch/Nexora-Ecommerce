import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bell, CheckCheck, ChevronRight, Heart, MapPin, Package } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { errorMessage } from '@/api/client'
import { account } from '@/api/endpoints'
import type { NotificationItem, OrderSummary } from '@/api/types'
import { AddressLines } from '@/components/account/AddressForm'
import { VerifyEmailBanner } from '@/components/account/VerifyEmailBanner'
import { ProductGrid, ProductGridSkeleton } from '@/components/product/ProductCard'
import { Button, ButtonLink } from '@/components/ui/Button'
import { Pagination } from '@/components/ui/Commerce'
import { Card, EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback'
import { OrderStatusBadge } from '@/components/ui/StatusBadge'
import { useAuth } from '@/hooks/useAuth'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { cn } from '@/lib/cn'
import { formatDate, formatMoney, formatRelative, imageAt } from '@/lib/format'
import { AccountHeader } from './AccountLayout'

export function AccountOverviewPage() {
  useDocumentTitle('My account')
  const { user } = useAuth()
  const orders = useQuery({ queryKey: ['orders', 0], queryFn: () => account.orders(0) })
  const wishlist = useQuery({ queryKey: ['wishlist', 'ids'], queryFn: account.wishlistIds })
  const addresses = useQuery({ queryKey: ['addresses'], queryFn: account.addresses })
  const defaultAddress = addresses.data?.find((a) => a.isDefault) ?? addresses.data?.[0]

  return (
    <div className="space-y-8">
      <AccountHeader title={`Hi, ${user?.firstName ?? 'there'}`} description="Here's what's happening with your account." />
      <VerifyEmailBanner context="account" />
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard icon={<Package className="h-5 w-5" />} label="Orders" value={orders.data?.totalElements} to="/account/orders" />
        <StatCard icon={<Heart className="h-5 w-5" />} label="Saved items" value={wishlist.data?.length} to="/account/wishlist" />
        <StatCard icon={<MapPin className="h-5 w-5" />} label="Addresses" value={addresses.data?.length} to="/account/addresses" />
      </div>
      <Card padded={false}>
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <h2 className="font-semibold">Recent orders</h2>
          <Link to="/account/orders" className="text-sm text-fg-muted hover:text-fg">
            View all
          </Link>
        </div>
        {orders.isPending ? (
          <div className="space-y-3 p-6">
            <Skeleton className="h-14" />
            <Skeleton className="h-14" />
          </div>
        ) : orders.data && orders.data.content.length > 0 ? (
          <OrderList orders={orders.data.content.slice(0, 3)} />
        ) : (
          <EmptyState
            className="py-10"
            icon={<Package className="h-6 w-6" />}
            title="No orders yet"
            action={<ButtonLink to="/products">Start shopping</ButtonLink>}
          />
        )}
      </Card>
      <Card>
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Default shipping address</h2>
          <Link to="/account/addresses" className="text-sm text-fg-muted hover:text-fg">
            Manage
          </Link>
        </div>
        <div className="mt-4">
          {defaultAddress ? <AddressLines address={defaultAddress} /> : <p className="text-sm text-fg-muted">No saved addresses yet.</p>}
        </div>
      </Card>
    </div>
  )
}

function StatCard({ icon, label, value, to }: { icon: React.ReactNode; label: string; value?: number; to: string }) {
  return (
    <Link to={to} className="group rounded-2xl border border-line bg-surface p-5 transition hover:shadow-soft">
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-700 dark:bg-brand-950 dark:text-brand-300">{icon}</span>
      <p className="mt-4 text-2xl font-semibold tabular-nums">{value ?? '—'}</p>
      <p className="flex items-center justify-between text-sm text-fg-muted">
        {label}
        <ChevronRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
      </p>
    </Link>
  )
}

function OrderList({ orders }: { orders: OrderSummary[] }) {
  return (
    <ul className="divide-y divide-line">
      {orders.map((order) => (
        <li key={order.id}>
          <Link to={`/account/orders/${order.id}`} className="flex items-center gap-4 px-6 py-4 transition hover:bg-subtle">
            {order.previewImage ? (
              <img src={imageAt(order.previewImage, 120)} alt="" className="h-12 w-12 rounded-xl bg-subtle object-cover" />
            ) : (
              <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-subtle">
                <Package className="h-5 w-5 text-fg-subtle" />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{order.orderNumber}</p>
              <p className="truncate text-xs text-fg-muted">
                {formatDate(order.createdAt)} · {order.itemCount} {order.itemCount === 1 ? 'item' : 'items'}
                {order.previewName && ` · ${order.previewName}`}
              </p>
            </div>
            <OrderStatusBadge status={order.status} />
            <span className="hidden w-24 text-right text-sm font-medium tabular-nums sm:block">{formatMoney(order.grandTotal, order.currency)}</span>
            <ChevronRight className="h-4 w-4 text-fg-subtle" />
          </Link>
        </li>
      ))}
    </ul>
  )
}

export function OrdersPage() {
  useDocumentTitle('My orders')
  const [page, setPage] = useState(0)
  const orders = useQuery({ queryKey: ['orders', page], queryFn: () => account.orders(page), placeholderData: keepPreviousData })
  return (
    <div>
      <AccountHeader title="Orders" description="Track, pay for or cancel your orders." />
      {orders.isPending ? (
        <Skeleton className="h-64" />
      ) : orders.isError ? (
        <ErrorState onRetry={() => void orders.refetch()} />
      ) : orders.data.content.length === 0 ? (
        <EmptyState icon={<Package className="h-6 w-6" />} title="No orders yet" description="When you place an order it will show up here." action={<ButtonLink to="/products">Start shopping</ButtonLink>} />
      ) : (
        <>
          <Card padded={false} className={cn(orders.isPlaceholderData && 'opacity-60')}>
            <OrderList orders={orders.data.content} />
          </Card>
          <Pagination className="mt-6" page={orders.data.page} totalPages={orders.data.totalPages} onChange={setPage} />
        </>
      )}
    </div>
  )
}

export function WishlistPage() {
  useDocumentTitle('Wishlist')
  const wishlist = useQuery({ queryKey: ['wishlist', 'items'], queryFn: account.wishlist })
  return (
    <div>
      <AccountHeader title="Wishlist" description="Products you've saved for later." />
      {wishlist.isPending ? (
        <ProductGridSkeleton count={6} columns={3} />
      ) : wishlist.isError ? (
        <ErrorState onRetry={() => void wishlist.refetch()} />
      ) : wishlist.data.items.length === 0 ? (
        <EmptyState
          icon={<Heart className="h-6 w-6" />}
          title="Your wishlist is empty"
          description="Tap the heart on any product to save it here."
          action={<ButtonLink to="/products">Discover products</ButtonLink>}
        />
      ) : (
        <ProductGrid products={wishlist.data.items} columns={3} animateChanges />
      )}
    </div>
  )
}

export function NotificationsPage() {
  useDocumentTitle('Notifications')
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [page, setPage] = useState(0)
  const notifications = useQuery({
    queryKey: ['notifications', 'list', page],
    queryFn: () => account.notifications(page),
    placeholderData: keepPreviousData,
  })
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['notifications'] })
  const markAll = useMutation({
    mutationFn: account.markAllRead,
    onSuccess: refresh,
    onError: (error) => toast.error(errorMessage(error)),
  })
  const open = async (item: NotificationItem) => {
    if (!item.read) {
      await account.markRead(item.id).catch(() => undefined)
      void refresh()
    }
    // Only follow in-app links.
    if (item.link?.startsWith('/') && !item.link.startsWith('//')) navigate(item.link)
  }
  const hasUnread = notifications.data?.content.some((n) => !n.read)

  return (
    <div>
      <AccountHeader
        title="Notifications"
        description="Order updates and security alerts."
        action={
          hasUnread && (
            <Button variant="outline" size="sm" onClick={() => markAll.mutate()} loading={markAll.isPending} icon={<CheckCheck className="h-4 w-4" />}>
              Mark all as read
            </Button>
          )
        }
      />
      {notifications.isPending ? (
        <Skeleton className="h-64" />
      ) : notifications.isError ? (
        <ErrorState onRetry={() => void notifications.refetch()} />
      ) : notifications.data.content.length === 0 ? (
        <EmptyState icon={<Bell className="h-6 w-6" />} title="You're all caught up" description="We'll let you know when something happens." />
      ) : (
        <>
          <Card padded={false}>
            <ul className="divide-y divide-line">
              {notifications.data.content.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => void open(item)}
                    className={cn('flex w-full items-start gap-4 px-6 py-4 text-left transition hover:bg-subtle', !item.read && 'bg-brand-50/50 dark:bg-brand-950/20')}
                  >
                    <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', item.read ? 'bg-transparent' : 'bg-brand-600')} aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className={cn('block text-sm', !item.read && 'font-semibold')}>
                        {item.title}
                        {!item.read && <span className="sr-only"> (unread)</span>}
                      </span>
                      <span className="mt-0.5 block text-sm text-fg-muted">{item.message}</span>
                    </span>
                    <time dateTime={item.createdAt} className="shrink-0 text-xs text-fg-subtle">
                      {formatRelative(item.createdAt)}
                    </time>
                  </button>
                </li>
              ))}
            </ul>
          </Card>
          <Pagination className="mt-6" page={notifications.data.page} totalPages={notifications.data.totalPages} onChange={setPage} />
        </>
      )}
    </div>
  )
}
