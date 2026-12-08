import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, CreditCard } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { toast } from 'sonner'
import { errorMessage, problemOf } from '@/api/client'
import { account } from '@/api/endpoints'
import { AddressLines } from '@/components/account/AddressForm'
import { OrderHeading, OrderItems, OrderProgress, OrderTimeline, OrderTotals, TrackingInfo } from '@/components/order/OrderParts'
import { Button, ButtonLink } from '@/components/ui/Button'
import { Alert, Card, EmptyState, ErrorState, PageSpinner } from '@/components/ui/Feedback'
import { Field, Textarea } from '@/components/ui/Field'
import { ConfirmDialog } from '@/components/ui/Overlay'
import { PaymentStatusBadge } from '@/components/ui/StatusBadge'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { formatDateTime, formatMoney } from '@/lib/format'
import { safeRedirect } from '@/lib/redirect'

export function OrderDetailPage() {
  const { id = '' } = useParams()
  const queryClient = useQueryClient()
  const [cancelOpen, setCancelOpen] = useState(false)
  const [reason, setReason] = useState('')
  const order = useQuery({ queryKey: ['orders', 'detail', id], queryFn: () => account.order(id) })
  useDocumentTitle(order.data ? `Order ${order.data.orderNumber}` : 'Order')

  const pay = useMutation({
    mutationFn: (orderId: number) => account.startCheckout(orderId),
    onSuccess: (session) => safeRedirect(session.checkoutUrl),
    onError: (error) => toast.error(errorMessage(error)),
  })
  const cancel = useMutation({
    mutationFn: (orderId: number) => account.cancelOrder(orderId, reason.trim() || undefined),
    onSuccess: (updated) => {
      queryClient.setQueryData(['orders', 'detail', id], updated)
      void queryClient.invalidateQueries({ queryKey: ['orders'] })
      setCancelOpen(false)
      toast.success('Order cancelled')
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  if (order.isPending) return <PageSpinner />
  if (order.isError) {
    return problemOf(order.error)?.status === 404 ? (
      <EmptyState title="Order not found" action={<ButtonLink to="/account/orders">Back to orders</ButtonLink>} />
    ) : (
      <ErrorState onRetry={() => void order.refetch()} />
    )
  }
  const data = order.data

  return (
    <div className="space-y-6">
      <Link to="/account/orders" className="inline-flex items-center gap-1 text-sm text-fg-muted hover:text-fg">
        <ArrowLeft className="h-4 w-4" /> All orders
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <OrderHeading order={data} />
        <div className="flex gap-2">
          {data.canCancel && (
            <Button variant="outline" onClick={() => setCancelOpen(true)}>
              Cancel order
            </Button>
          )}
          {data.canPay && (
            <Button onClick={() => pay.mutate(data.id)} loading={pay.isPending} icon={<CreditCard className="h-4 w-4" />}>
              Pay now
            </Button>
          )}
        </div>
      </div>

      {data.status === 'PENDING' && data.expiresAt && (
        <Alert tone="warning" title="Awaiting payment">
          Complete payment by {formatDateTime(data.expiresAt)} or the order will be cancelled automatically and the items released.
        </Alert>
      )}

      <Card>
        <OrderProgress order={data} />
        <div className="mt-4">
          <TrackingInfo order={data} />
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[1fr_18rem]">
        <Card>
          <h2 className="font-semibold">Items</h2>
          <OrderItems order={data} />
          <div className="mt-2 border-t border-line pt-4">
            <OrderTotals order={data} />
          </div>
        </Card>
        <div className="space-y-6">
          <Card>
            <h2 className="mb-3 font-semibold">Shipping address</h2>
            <AddressLines address={data.shippingAddress} />
            {data.customerNote && <p className="mt-3 text-sm text-fg-muted italic">“{data.customerNote}”</p>}
          </Card>
          {data.payments.length > 0 && (
            <Card>
              <h2 className="mb-3 font-semibold">Payments</h2>
              <ul className="space-y-3 text-sm">
                {data.payments.map((payment) => (
                  <li key={payment.id} className="flex items-center justify-between gap-2">
                    <span>
                      <span className="block tabular-nums">{formatMoney(payment.amount, data.currency)}</span>
                      <span className="text-xs text-fg-muted">{formatDateTime(payment.createdAt)}</span>
                      {payment.amountRefunded > 0 && (
                        <span className="block text-xs text-rose-600">Refunded {formatMoney(payment.amountRefunded, data.currency)}</span>
                      )}
                    </span>
                    <PaymentStatusBadge status={payment.status} />
                  </li>
                ))}
              </ul>
            </Card>
          )}
          <Card>
            <h2 className="mb-4 font-semibold">History</h2>
            <OrderTimeline timeline={data.timeline} />
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        onConfirm={() => cancel.mutate(data.id)}
        loading={cancel.isPending}
        title={`Cancel order ${data.orderNumber}?`}
        description={
          data.status === 'PENDING'
            ? 'The reserved items will be released. You have not been charged.'
            : 'Your payment will be refunded to the original payment method.'
        }
        confirmLabel="Cancel order"
      >
        <Field label="Reason (optional)" className="mt-4">
          {(p) => <Textarea {...p} value={reason} onChange={(e) => setReason(e.target.value)} rows={3} maxLength={300} />}
        </Field>
      </ConfirmDialog>
    </div>
  )
}
