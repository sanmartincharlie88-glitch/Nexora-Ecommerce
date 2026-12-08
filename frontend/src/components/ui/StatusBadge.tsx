import type { OrderStatus, PaymentStatus, StockStatus } from '@/api/types'
import { titleCase } from '@/lib/format'
import { Badge } from './Feedback'

const ORDER_TONES: Record<OrderStatus, Parameters<typeof Badge>[0]['tone']> = {
  PENDING: 'warning',
  PAID: 'info',
  PROCESSING: 'brand',
  SHIPPED: 'info',
  DELIVERED: 'success',
  CANCELLED: 'neutral',
  REFUNDED: 'danger',
}

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  return <Badge tone={ORDER_TONES[status]}>{titleCase(status)}</Badge>
}

const PAYMENT_TONES: Record<PaymentStatus, Parameters<typeof Badge>[0]['tone']> = {
  PENDING: 'warning',
  SUCCEEDED: 'success',
  FAILED: 'danger',
  EXPIRED: 'neutral',
  PARTIALLY_REFUNDED: 'warning',
  REFUNDED: 'danger',
  REQUIRES_REVIEW: 'danger',
}

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  return <Badge tone={PAYMENT_TONES[status]}>{titleCase(status)}</Badge>
}

export function StockBadge({ status, quantity }: { status: StockStatus; quantity?: number | null }) {
  if (status === 'OUT_OF_STOCK') return <Badge tone="danger">Out of stock</Badge>
  if (status === 'LOW_STOCK') return <Badge tone="warning">{quantity ? `Only ${quantity} left` : 'Low stock'}</Badge>
  return <Badge tone="success">In stock</Badge>
}

/** Availability as a sentence with a status dot, for product pages where the stock level drives the decision. */
export function Availability({ status, quantity, className }: { status: StockStatus; quantity?: number | null; className?: string }) {
  const [dot, text] =
    status === 'OUT_OF_STOCK'
      ? ['bg-fg-subtle', 'Out of stock']
      : status === 'LOW_STOCK'
        ? ['bg-amber-500', quantity ? `Low stock: only ${quantity} left` : 'Low stock']
        : ['bg-emerald-500', 'In stock']
  return (
    <p className={`flex items-center gap-2 text-sm font-medium text-fg ${className ?? ''}`}>
      <span className={`h-2 w-2 shrink-0 rounded-full ${dot}`} aria-hidden />
      {text}
    </p>
  )
}
