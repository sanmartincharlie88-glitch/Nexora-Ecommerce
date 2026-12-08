import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { motion, useReducedMotion } from 'framer-motion'
import { CircleX, Clock } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { errorMessage } from '@/api/client'
import { account } from '@/api/endpoints'
import type { OrderDetail } from '@/api/types'
import { AddressLines } from '@/components/account/AddressForm'
import { CheckoutSteps } from '@/components/checkout/CheckoutSteps'
import { Button, ButtonLink } from '@/components/ui/Button'
import { EmptyState, PageSpinner } from '@/components/ui/Feedback'
import { ConfirmDialog } from '@/components/ui/Overlay'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { formatDateTime, formatMoney, imageAt } from '@/lib/format'
import { ease } from '@/lib/motion'
import { safeRedirect } from '@/lib/redirect'

const ORDER_NUMBER = /^[A-Za-z0-9-]{4,40}$/
const POLL_FOR_MS = 60_000

function useOrderParam() {
  const [params] = useSearchParams()
  const value = params.get('order') ?? ''
  return ORDER_NUMBER.test(value) ? value : null
}

export function CheckoutSuccessPage() {
  useDocumentTitle('Order confirmed')
  const orderNumber = useOrderParam()
  const queryClient = useQueryClient()
  const [startedAt] = useState(() => Date.now())
  const order = useQuery({
    queryKey: ['orders', 'number', orderNumber],
    queryFn: () => account.orderByNumber(orderNumber!),
    enabled: orderNumber !== null,
    // The webhook marks the order paid asynchronously; poll briefly until it lands.
    refetchInterval: (query) =>
      query.state.data?.status === 'PENDING' && Date.now() - startedAt < POLL_FOR_MS ? 2000 : false,
  })
  const paid = order.data && order.data.status !== 'PENDING' && order.data.status !== 'CANCELLED'

  useEffect(() => {
    if (paid) {
      void queryClient.invalidateQueries({ queryKey: ['cart'] })
      void queryClient.invalidateQueries({ queryKey: ['orders'] })
      void queryClient.invalidateQueries({ queryKey: ['notifications'] })
    }
  }, [paid, queryClient])

  if (!orderNumber) return <MissingOrder />
  if (order.isPending) return <PageSpinner />
  if (order.isError) return <MissingOrder />
  const data = order.data

  return (
    <div className="container-page py-10">
      <CheckoutSteps current={paid ? 6 : 5} />
      {/* No entrance animation: the order details are there to read straight away. */}
      <div className="mx-auto mt-12 max-w-2xl rounded-3xl border border-line bg-surface p-8 shadow-soft">
        <div className="text-center">
          {paid ? (
            <ConfirmedMark />
          ) : (
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300">
              <Clock className="h-7 w-7" />
            </span>
          )}
          <h1 className="mt-4 text-2xl font-semibold tracking-tight sm:text-3xl">
            {paid ? 'Thank you for your order!' : 'Confirming your payment…'}
          </h1>
          <p className="mt-2 text-fg-muted" aria-live="polite">
            {paid
              ? `Order ${data.orderNumber} is confirmed. We'll e-mail you when it ships.`
              : `We're waiting for Stripe to confirm payment for order ${data.orderNumber}. This usually takes a few seconds — you can safely leave this page.`}
          </p>
        </div>
        <OrderRecap order={data} />
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <ButtonLink to={`/account/orders/${data.id}`} variant="outline">
            View order details
          </ButtonLink>
          <ButtonLink to="/products">Continue shopping</ButtonLink>
        </div>
      </div>
    </div>
  )
}

/**
 * Drawn once when the payment is confirmed (it replaces the waiting clock, or appears on arrival if the payment
 * was already confirmed): the circle traces round from the top, then the tick, about half a second in all.
 * With reduced motion it is simply there.
 */
function ConfirmedMark() {
  const reduceMotion = useReducedMotion()
  const hidden = reduceMotion ? false : { pathLength: 0, opacity: 0 }
  const shown = { pathLength: 1, opacity: 1 }
  return (
    <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
      <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <motion.circle
          cx="12"
          cy="12"
          r="10"
          transform="rotate(-90 12 12)"
          initial={hidden}
          animate={shown}
          transition={{ pathLength: { duration: 0.32, ease: ease.inOut }, opacity: { duration: 0.01 } }}
        />
        <motion.path
          d="m8.5 12.5 2.5 2.5 4.5-5"
          initial={hidden}
          animate={shown}
          transition={{ pathLength: { duration: 0.22, ease: ease.out, delay: 0.3 }, opacity: { duration: 0.01, delay: 0.3 } }}
        />
      </svg>
    </span>
  )
}

export function CheckoutCancelledPage() {
  useDocumentTitle('Payment cancelled')
  const orderNumber = useOrderParam()
  const queryClient = useQueryClient()
  const [confirmCancel, setConfirmCancel] = useState(false)
  const order = useQuery({
    queryKey: ['orders', 'number', orderNumber],
    queryFn: () => account.orderByNumber(orderNumber!),
    enabled: orderNumber !== null,
  })
  const pay = useMutation({
    mutationFn: (id: number) => account.startCheckout(id),
    onSuccess: (session) => safeRedirect(session.checkoutUrl),
    onError: (error) => toast.error(errorMessage(error)),
  })
  const cancel = useMutation({
    mutationFn: (id: number) => account.cancelOrder(id, 'Cancelled by customer after leaving payment'),
    onSuccess: (updated) => {
      queryClient.setQueryData(['orders', 'number', orderNumber], updated)
      void queryClient.invalidateQueries({ queryKey: ['orders'] })
      setConfirmCancel(false)
      toast.success('Your order was cancelled and the items released')
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  if (!orderNumber) return <MissingOrder />
  if (order.isPending) return <PageSpinner />
  if (order.isError) return <MissingOrder />
  const data = order.data

  return (
    <div className="container-page py-10">
      <CheckoutSteps current={4} />
      <div className="mx-auto mt-12 max-w-2xl rounded-3xl border border-line bg-surface p-8 shadow-soft">
        <div className="text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-subtle text-fg-muted">
            <CircleX className="h-7 w-7" />
          </span>
          <h1 className="mt-4 text-2xl font-semibold tracking-tight">
            {data.status === 'CANCELLED' ? 'Order cancelled' : 'Payment not completed'}
          </h1>
          <p className="mt-2 text-fg-muted">
            {data.status === 'CANCELLED'
              ? `Order ${data.orderNumber} was cancelled. You have not been charged.`
              : data.canPay
                ? `You left the payment page, so you have not been charged. Order ${data.orderNumber} is reserved${data.expiresAt ? ` until ${formatDateTime(data.expiresAt)}` : ''}.`
                : `Order ${data.orderNumber} is ${data.status.toLowerCase()}.`}
          </p>
        </div>
        <OrderRecap order={data} />
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          {data.canCancel && data.status === 'PENDING' && (
            <Button variant="ghost" onClick={() => setConfirmCancel(true)}>
              Cancel order
            </Button>
          )}
          {data.canPay ? (
            <Button onClick={() => pay.mutate(data.id)} loading={pay.isPending}>
              Try payment again
            </Button>
          ) : (
            <ButtonLink to="/products">Continue shopping</ButtonLink>
          )}
        </div>
      </div>
      <ConfirmDialog
        open={confirmCancel}
        onClose={() => setConfirmCancel(false)}
        onConfirm={() => cancel.mutate(data.id)}
        loading={cancel.isPending}
        title="Cancel this order?"
        description="The reserved items will be released. Your cart is kept so you can check out again later."
        confirmLabel="Cancel order"
      />
    </div>
  )
}

function OrderRecap({ order }: { order: OrderDetail }) {
  return (
    <div className="mt-8 grid gap-6 border-t border-line pt-6 sm:grid-cols-[1fr_14rem]">
      <ul className="space-y-3">
        {order.items.map((item) => (
          <li key={`${item.sku}-${item.productId}`} className="flex items-center gap-3">
            <img src={imageAt(item.imageUrl, 120)} alt="" className="h-12 w-12 rounded-lg bg-subtle object-cover" />
            <span className="min-w-0 flex-1 truncate text-sm">
              {item.name} <span className="text-fg-muted">× {item.quantity}</span>
            </span>
            <span className="text-sm tabular-nums">{formatMoney(item.lineTotal, order.currency)}</span>
          </li>
        ))}
        <li className="flex justify-between border-t border-line pt-3 text-sm font-semibold">
          <span>Total</span>
          <span className="tabular-nums">{formatMoney(order.grandTotal, order.currency)}</span>
        </li>
      </ul>
      <div>
        <p className="mb-1 text-xs font-semibold tracking-wide text-fg-subtle uppercase">Shipping to</p>
        <AddressLines address={order.shippingAddress} />
      </div>
    </div>
  )
}

function MissingOrder() {
  return (
    <div className="container-page py-24">
      <EmptyState
        title="We couldn't find that order"
        description="Check your order history for the latest status."
        action={<ButtonLink to="/account/orders">View my orders</ButtonLink>}
      />
    </div>
  )
}
