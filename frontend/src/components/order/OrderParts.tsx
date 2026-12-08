import { Check, CircleX, Package, RotateCcw, Truck } from 'lucide-react'
import { Link } from 'react-router'
import type { OrderDetail, OrderStatus } from '@/api/types'
import { cn } from '@/lib/cn'
import { formatDateTime, formatMoney, imageAt, titleCase } from '@/lib/format'
import { OrderStatusBadge } from '../ui/StatusBadge'

const FLOW: OrderStatus[] = ['PENDING', 'PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED']
const FLOW_LABEL: Record<string, string> = {
  PENDING: 'Placed',
  PAID: 'Paid',
  PROCESSING: 'Processing',
  SHIPPED: 'Shipped',
  DELIVERED: 'Delivered',
}

/** Horizontal progress tracker for the happy path; terminal states get a banner instead. */
export function OrderProgress({ order }: { order: OrderDetail }) {
  if (order.status === 'CANCELLED' || order.status === 'REFUNDED') {
    const Icon = order.status === 'CANCELLED' ? CircleX : RotateCcw
    return (
      <div className="flex items-start gap-3 rounded-2xl bg-subtle p-4 text-sm">
        <Icon className="mt-0.5 h-5 w-5 shrink-0 text-fg-muted" />
        <div>
          <p className="font-medium">
            {order.status === 'CANCELLED' ? 'This order was cancelled' : 'This order was refunded'}
            {order.cancelledAt && ` on ${formatDateTime(order.cancelledAt)}`}
          </p>
          {order.cancellationReason && <p className="mt-0.5 text-fg-muted">{order.cancellationReason}</p>}
        </div>
      </div>
    )
  }
  const current = FLOW.indexOf(order.status)
  return (
    <ol className="grid grid-cols-5 gap-2" aria-label="Order progress">
      {FLOW.map((status, index) => {
        const done = index <= current
        return (
          <li key={status} className="flex flex-col gap-2">
            <span className={cn('h-1.5 rounded-full', done ? 'bg-brand-600' : 'bg-subtle')} />
            <span className={cn('text-xs font-medium', done ? 'text-fg' : 'text-fg-subtle')}>
              {FLOW_LABEL[status]}
              <span className="sr-only">{done ? ' (complete)' : ' (pending)'}</span>
            </span>
          </li>
        )
      })}
    </ol>
  )
}

export function OrderTimeline({ timeline }: { timeline: OrderDetail['timeline'] }) {
  const entries = [...timeline].reverse()
  return (
    <ol className="relative space-y-5 border-l border-line pl-6">
      {entries.map((entry, index) => (
        <li key={`${entry.status}-${entry.at}-${index}`} className="relative">
          <span
            className={cn(
              'absolute top-1 -left-[1.95rem] flex h-4 w-4 items-center justify-center rounded-full ring-4 ring-surface',
              index === 0 ? 'bg-brand-600' : 'bg-line',
            )}
          >
            {index === 0 && <Check className="h-2.5 w-2.5 text-white" />}
          </span>
          <p className="text-sm font-medium">{titleCase(entry.status)}</p>
          {entry.note && <p className="text-sm text-fg-muted">{entry.note}</p>}
          <time dateTime={entry.at} className="text-xs text-fg-subtle">
            {formatDateTime(entry.at)}
          </time>
        </li>
      ))}
    </ol>
  )
}

export function OrderItems({ order, linkProducts = true }: { order: OrderDetail; linkProducts?: boolean }) {
  return (
    <ul className="divide-y divide-line">
      {order.items.map((item, index) => (
        <li key={`${item.sku}-${index}`} className="flex items-center gap-4 py-4">
          {item.imageUrl ? (
            <img src={imageAt(item.imageUrl, 160)} alt="" className="h-16 w-16 rounded-xl bg-subtle object-cover" />
          ) : (
            <span className="flex h-16 w-16 items-center justify-center rounded-xl bg-subtle">
              <Package className="h-5 w-5 text-fg-subtle" />
            </span>
          )}
          <div className="min-w-0 flex-1">
            {linkProducts && item.productId ? (
              <Link to={`/products/${item.productId}`} className="text-sm font-medium hover:underline">
                {item.name}
              </Link>
            ) : (
              <p className="text-sm font-medium">{item.name}</p>
            )}
            <p className="text-xs text-fg-muted">
              SKU {item.sku} · {formatMoney(item.unitPrice, order.currency)} × {item.quantity}
            </p>
          </div>
          <p className="text-sm font-medium tabular-nums">{formatMoney(item.lineTotal, order.currency)}</p>
        </li>
      ))}
    </ul>
  )
}

export function OrderTotals({ order }: { order: OrderDetail }) {
  const row = 'flex justify-between gap-4'
  return (
    <dl className="space-y-2 text-sm">
      <div className={row}>
        <dt className="text-fg-muted">Subtotal</dt>
        <dd className="tabular-nums">{formatMoney(order.subtotal, order.currency)}</dd>
      </div>
      {order.discountTotal > 0 && (
        <div className={cn(row, 'text-emerald-700 dark:text-emerald-400')}>
          <dt>Discount{order.couponCode && ` (${order.couponCode})`}</dt>
          <dd className="tabular-nums">−{formatMoney(order.discountTotal, order.currency)}</dd>
        </div>
      )}
      <div className={row}>
        <dt className="text-fg-muted">Shipping ({order.deliveryMethod.toLowerCase()})</dt>
        <dd className="tabular-nums">{order.shippingTotal === 0 ? 'Free' : formatMoney(order.shippingTotal, order.currency)}</dd>
      </div>
      <div className={row}>
        <dt className="text-fg-muted">Tax</dt>
        <dd className="tabular-nums">{formatMoney(order.taxTotal, order.currency)}</dd>
      </div>
      <div className={cn(row, 'border-t border-line pt-2 text-base font-semibold')}>
        <dt>Total</dt>
        <dd className="tabular-nums">{formatMoney(order.grandTotal, order.currency)}</dd>
      </div>
    </dl>
  )
}

export function TrackingInfo({ order }: { order: OrderDetail }) {
  if (!order.trackingNumber) return null
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-sky-50 p-4 text-sm text-sky-900 dark:bg-sky-950/40 dark:text-sky-200">
      <Truck className="h-5 w-5 shrink-0" />
      <p>
        Shipped with <span className="font-semibold">{order.carrier}</span> · tracking{' '}
        <span className="font-mono font-semibold">{order.trackingNumber}</span>
        {order.shippedAt && <span className="block text-xs opacity-80">Shipped {formatDateTime(order.shippedAt)}</span>}
      </p>
    </div>
  )
}

export function OrderHeading({ order }: { order: OrderDetail }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <h1 className="text-2xl font-semibold tracking-tight">Order {order.orderNumber}</h1>
      <OrderStatusBadge status={order.status} />
      <span className="text-sm text-fg-muted">Placed {formatDateTime(order.createdAt)}</span>
    </div>
  )
}
