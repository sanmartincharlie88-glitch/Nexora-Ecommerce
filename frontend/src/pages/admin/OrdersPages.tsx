import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Ban, Receipt, RotateCcw, Truck } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { toast } from 'sonner'
import { errorCode, errorMessage, problemOf } from '@/api/client'
import { admin } from '@/api/endpoints'
import type { OrderDetail, OrderStatus } from '@/api/types'
import { AdminPageHeader, DataTable, SearchField, TableSkeleton, Td, Th, Toolbar } from '@/components/admin/AdminUI'
import { AddressLines } from '@/components/account/AddressForm'
import { OrderHeading, OrderItems, OrderProgress, OrderTimeline, OrderTotals, TrackingInfo } from '@/components/order/OrderParts'
import { Button } from '@/components/ui/Button'
import { Pagination } from '@/components/ui/Commerce'
import { Alert, Card, EmptyState, ErrorState, PageSpinner } from '@/components/ui/Feedback'
import { Checkbox, Field, Input, Select, Textarea } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Overlay'
import { OrderStatusBadge, PaymentStatusBadge } from '@/components/ui/StatusBadge'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { cn } from '@/lib/cn'
import { formatDateTime, formatMoney, formatNumber, titleCase } from '@/lib/format'
import { useListParams } from '@/lib/listParams'

const STATUSES: OrderStatus[] = ['PENDING', 'PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'REFUNDED']
const CARRIERS = ['UPS', 'FedEx', 'USPS', 'DHL']

export function AdminOrdersPage() {
  useDocumentTitle('Orders')
  const { get, page, set, setPage } = useListParams()
  const query = { q: get('q'), status: get('status'), from: get('from'), to: get('to'), sort: get('sort'), page, size: 25 }
  const orders = useQuery({ queryKey: ['admin', 'orders', query], queryFn: () => admin.orders(query), placeholderData: keepPreviousData })

  return (
    <div>
      <AdminPageHeader title="Orders" description="Search, fulfil, refund and cancel orders." />
      <Card padded={false}>
        <Toolbar>
          <SearchField key={query.q} value={query.q} onChange={(q) => set({ q })} placeholder="Order number, name or e-mail" />
          <Select value={query.status} onChange={(e) => set({ status: e.target.value })} className="w-auto py-2" aria-label="Status">
            <option value="">All statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {titleCase(s)}
              </option>
            ))}
          </Select>
          <label className="flex items-center gap-2 text-sm text-fg-muted">
            From
            <Input type="date" value={query.from} max={query.to || undefined} onChange={(e) => set({ from: e.target.value })} className="w-auto py-2" />
          </label>
          <label className="flex items-center gap-2 text-sm text-fg-muted">
            To
            <Input type="date" value={query.to} min={query.from || undefined} onChange={(e) => set({ to: e.target.value })} className="w-auto py-2" />
          </label>
          <Select value={query.sort} onChange={(e) => set({ sort: e.target.value })} className="w-auto py-2" aria-label="Sort">
            <option value="">Newest</option>
            <option value="oldest">Oldest</option>
            <option value="total_desc">Highest total</option>
            <option value="total_asc">Lowest total</option>
          </Select>
          <span className="ml-auto text-sm text-fg-muted">{orders.data && `${formatNumber(orders.data.totalElements)} orders`}</span>
        </Toolbar>
        {orders.isPending ? (
          <TableSkeleton cols={6} />
        ) : orders.isError ? (
          <ErrorState onRetry={() => void orders.refetch()} />
        ) : orders.data.content.length === 0 ? (
          <EmptyState icon={<Receipt className="h-6 w-6" />} title="No orders found" />
        ) : (
          <DataTable className={cn(orders.isPlaceholderData && 'opacity-60')}>
            <thead>
              <tr>
                <Th>Order</Th>
                <Th>Customer</Th>
                <Th>Placed</Th>
                <Th>Status</Th>
                <Th className="text-right">Items</Th>
                <Th className="text-right">Total</Th>
              </tr>
            </thead>
            <tbody>
              {orders.data.content.map((o) => (
                <tr key={o.id} className="hover:bg-subtle/60">
                  <Td>
                    <Link to={`/admin/orders/${o.id}`} className="font-mono text-xs font-semibold hover:underline">
                      {o.orderNumber}
                    </Link>
                  </Td>
                  <Td>
                    <Link to={`/admin/customers/${o.userId}`} className="hover:underline">
                      {o.customerName}
                    </Link>
                    <span className="block text-xs text-fg-muted">{o.customerEmail}</span>
                  </Td>
                  <Td className="text-fg-muted">{formatDateTime(o.createdAt)}</Td>
                  <Td>
                    <OrderStatusBadge status={o.status} />
                  </Td>
                  <Td className="text-right tabular-nums">{o.itemCount}</Td>
                  <Td className="text-right font-medium tabular-nums">{formatMoney(o.grandTotal, o.currency)}</Td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        )}
      </Card>
      {orders.data && <Pagination className="mt-6" page={orders.data.page} totalPages={orders.data.totalPages} onChange={setPage} />}
    </div>
  )
}

export function AdminOrderDetailPage() {
  const { id = '' } = useParams()
  const queryClient = useQueryClient()
  const key = ['admin', 'order', id]
  const order = useQuery({ queryKey: key, queryFn: () => admin.order(Number(id)) })
  useDocumentTitle(order.data ? `Order ${order.data.orderNumber}` : 'Order')
  const [dialog, setDialog] = useState<'status' | 'shipping' | 'refund' | 'cancel' | null>(null)

  const onUpdated = (updated: OrderDetail, message: string) => {
    queryClient.setQueryData(key, updated)
    void queryClient.invalidateQueries({ queryKey: ['admin', 'orders'] })
    void queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] })
    setDialog(null)
    toast.success(message)
  }

  if (order.isPending) return <PageSpinner />
  if (order.isError) {
    return problemOf(order.error)?.status === 404 ? (
      <EmptyState title="Order not found" action={<Link to="/admin/orders" className="underline">Back to orders</Link>} />
    ) : (
      <ErrorState onRetry={() => void order.refetch()} />
    )
  }
  const o = order.data
  const transitions = (o.allowedTransitions ?? []).filter((s) => s !== 'CANCELLED' && s !== 'REFUNDED')
  const paid = o.payments.some((p) => p.status === 'SUCCEEDED' || p.status === 'PARTIALLY_REFUNDED')
  const canRefund = paid && ['PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED'].includes(o.status)
  const canCancel = ['PENDING', 'PAID', 'PROCESSING'].includes(o.status)

  return (
    <div className="space-y-6">
      <Link to="/admin/orders" className="inline-flex items-center gap-1 text-sm text-fg-muted hover:text-fg">
        <ArrowLeft className="h-4 w-4" /> Orders
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <OrderHeading order={o} />
        <div className="flex flex-wrap gap-2">
          {transitions.length > 0 && <Button onClick={() => setDialog('status')}>Update status</Button>}
          {['PAID', 'PROCESSING', 'SHIPPED'].includes(o.status) && (
            <Button variant="outline" onClick={() => setDialog('shipping')} icon={<Truck className="h-4 w-4" />}>
              Shipping
            </Button>
          )}
          {canRefund && (
            <Button variant="outline" onClick={() => setDialog('refund')} icon={<RotateCcw className="h-4 w-4" />}>
              Refund
            </Button>
          )}
          {canCancel && (
            <Button variant="outline" onClick={() => setDialog('cancel')} icon={<Ban className="h-4 w-4" />}>
              Cancel
            </Button>
          )}
        </div>
      </div>

      <Card>
        <OrderProgress order={o} />
        <div className="mt-4">
          <TrackingInfo order={o} />
        </div>
      </Card>

      <div className="grid gap-6 xl:grid-cols-[1fr_20rem]">
        <div className="space-y-6">
          <Card>
            <h2 className="font-semibold">Items</h2>
            <OrderItems order={o} linkProducts={false} />
            <div className="mt-2 border-t border-line pt-4">
              <OrderTotals order={o} />
            </div>
          </Card>
          <Card padded={false}>
            <h2 className="px-6 pt-6 pb-2 font-semibold">Payments</h2>
            {o.payments.length === 0 ? (
              <p className="px-6 pb-6 text-sm text-fg-muted">No payment attempts yet.</p>
            ) : (
              <DataTable className="px-2">
                <thead>
                  <tr>
                    <Th>Created</Th>
                    <Th>Provider</Th>
                    <Th>Status</Th>
                    <Th className="text-right">Amount</Th>
                    <Th className="text-right">Refunded</Th>
                  </tr>
                </thead>
                <tbody>
                  {o.payments.map((p) => (
                    <tr key={p.id}>
                      <Td className="text-fg-muted">{formatDateTime(p.createdAt)}</Td>
                      <Td>{p.provider}</Td>
                      <Td>
                        <PaymentStatusBadge status={p.status} />
                      </Td>
                      <Td className="text-right tabular-nums">{formatMoney(p.amount, o.currency)}</Td>
                      <Td className="text-right tabular-nums">{p.amountRefunded > 0 ? formatMoney(p.amountRefunded, o.currency) : '—'}</Td>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
            )}
          </Card>
        </div>
        <div className="space-y-6">
          <Card className="space-y-1 text-sm">
            <h2 className="mb-2 font-semibold">Customer</h2>
            <Link to={`/admin/customers/${o.userId}`} className="font-medium hover:underline">
              {o.customerName}
            </Link>
            <p className="text-fg-muted">{o.customerEmail}</p>
            {o.customerPhone && <p className="text-fg-muted">{o.customerPhone}</p>}
          </Card>
          <Card>
            <h2 className="mb-3 font-semibold">Ship to · {titleCase(o.deliveryMethod)}</h2>
            <AddressLines address={o.shippingAddress} />
            {o.customerNote && <p className="mt-3 rounded-xl bg-subtle p-3 text-sm italic">“{o.customerNote}”</p>}
          </Card>
          <Card>
            <h2 className="mb-4 font-semibold">Timeline</h2>
            <OrderTimeline timeline={o.timeline} />
          </Card>
        </div>
      </div>

      {dialog === 'status' && <StatusDialog order={o} transitions={transitions} onClose={() => setDialog(null)} onDone={onUpdated} />}
      {dialog === 'shipping' && <ShippingDialog order={o} onClose={() => setDialog(null)} onDone={onUpdated} />}
      {dialog === 'refund' && <RefundDialog order={o} onClose={() => setDialog(null)} onDone={onUpdated} />}
      {dialog === 'cancel' && <CancelDialog order={o} onClose={() => setDialog(null)} onDone={onUpdated} />}
    </div>
  )
}

type DialogProps = { order: OrderDetail; onClose: () => void; onDone: (order: OrderDetail, message: string) => void }

function StatusDialog({ order, transitions, onClose, onDone }: DialogProps & { transitions: OrderStatus[] }) {
  const [status, setStatus] = useState<OrderStatus>(transitions[0])
  const [note, setNote] = useState('')
  const [carrier, setCarrier] = useState(order.carrier ?? CARRIERS[0])
  const [tracking, setTracking] = useState(order.trackingNumber ?? '')
  const shipping = status === 'SHIPPED'
  const save = useMutation({
    mutationFn: () =>
      admin.updateOrderStatus(order.id, {
        status,
        note: note.trim() || undefined,
        ...(shipping ? { carrier, trackingNumber: tracking.trim() } : {}),
      }),
    onSuccess: (updated) => onDone(updated, `Order marked ${status.toLowerCase()}`),
    onError: (error) => toast.error(errorMessage(error)),
  })
  return (
    <Modal
      open
      onClose={onClose}
      title="Update status"
      description={`Currently ${titleCase(order.status)}. The customer is notified of each change.`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => save.mutate()} loading={save.isPending} disabled={shipping && !tracking.trim()}>
            Update
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="New status">
          {(p) => (
            <Select {...p} value={status} onChange={(e) => setStatus(e.target.value as OrderStatus)}>
              {transitions.map((s) => (
                <option key={s} value={s}>
                  {titleCase(s)}
                </option>
              ))}
            </Select>
          )}
        </Field>
        {shipping && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Carrier">
              {(p) => (
                <Select {...p} value={carrier} onChange={(e) => setCarrier(e.target.value)}>
                  {CARRIERS.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Tracking number">
              {(p) => <Input {...p} value={tracking} onChange={(e) => setTracking(e.target.value)} maxLength={80} className="font-mono" />}
            </Field>
          </div>
        )}
        <Field label="Note" hint="Optional; added to the order timeline.">
          {(p) => <Textarea {...p} value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={300} />}
        </Field>
      </div>
    </Modal>
  )
}

function ShippingDialog({ order, onClose, onDone }: DialogProps) {
  const [carrier, setCarrier] = useState(order.carrier ?? CARRIERS[0])
  const [tracking, setTracking] = useState(order.trackingNumber ?? '')
  const save = useMutation({
    mutationFn: () => admin.updateShipping(order.id, carrier, tracking.trim()),
    onSuccess: (updated) => onDone(updated, 'Shipping details saved'),
    onError: (error) => toast.error(errorMessage(error)),
  })
  return (
    <Modal
      open
      onClose={onClose}
      title="Shipping details"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => save.mutate()} loading={save.isPending} disabled={!tracking.trim()}>
            Save
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Carrier">
          {(p) => (
            <Select {...p} value={carrier} onChange={(e) => setCarrier(e.target.value)}>
              {CARRIERS.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Tracking number">
          {(p) => <Input {...p} value={tracking} onChange={(e) => setTracking(e.target.value)} maxLength={80} className="font-mono" />}
        </Field>
      </div>
    </Modal>
  )
}

function RefundDialog({ order, onClose, onDone }: DialogProps) {
  const refunded = order.payments.reduce((sum, p) => sum + p.amountRefunded, 0)
  const refundable = Math.max(0, Math.round((order.grandTotal - refunded) * 100) / 100)
  const [mode, setMode] = useState<'full' | 'partial'>('full')
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [restock, setRestock] = useState(true)
  const parsed = Number(amount)
  const amountValid = mode === 'full' || (/^\d+(\.\d{1,2})?$/.test(amount) && parsed > 0 && parsed <= refundable)
  const save = useMutation({
    mutationFn: () => admin.refundOrder(order.id, { amount: mode === 'full' ? null : parsed, reason: reason.trim() || undefined, restock }),
    onSuccess: (updated) => onDone(updated, 'Refund issued'),
    onError: (error) =>
      toast.error(
        errorCode(error) === 'DEMO_PAYMENT' ? 'Seeded demo orders have no real Stripe payment to refund.' : errorMessage(error),
      ),
  })
  return (
    <Modal
      open
      onClose={onClose}
      title="Issue a refund"
      description={`Up to ${formatMoney(refundable, order.currency)} can be refunded through Stripe.`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="danger" onClick={() => save.mutate()} loading={save.isPending} disabled={!amountValid || refundable === 0}>
            Refund {mode === 'full' ? formatMoney(refundable, order.currency) : amountValid ? formatMoney(parsed, order.currency) : ''}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex rounded-full border border-line p-0.5 text-sm" role="radiogroup" aria-label="Refund amount">
          {(['full', 'partial'] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={mode === m}
              onClick={() => setMode(m)}
              className={cn('flex-1 rounded-full px-3 py-1.5 transition', mode === m ? 'bg-fg text-canvas' : 'text-fg-muted')}
            >
              {m === 'full' ? 'Full refund' : 'Partial refund'}
            </button>
          ))}
        </div>
        {mode === 'partial' && (
          <Field label="Amount" error={amount && !amountValid ? `Enter up to ${formatMoney(refundable, order.currency)}` : undefined}>
            {(p) => <Input {...p} value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="0.00" autoFocus />}
          </Field>
        )}
        <Field label="Reason" hint="Shown to the customer and recorded in the audit log.">
          {(p) => <Textarea {...p} value={reason} onChange={(e) => setReason(e.target.value)} rows={2} maxLength={300} />}
        </Field>
        <Checkbox checked={restock} onChange={(e) => setRestock(e.target.checked)} label="Return items to stock" description="Use for unopened returns; untick for damaged goods." />
        <Alert tone="warning">Refunds are sent to the original payment method and can't be undone.</Alert>
      </div>
    </Modal>
  )
}

function CancelDialog({ order, onClose, onDone }: DialogProps) {
  const [reason, setReason] = useState('')
  const save = useMutation({
    mutationFn: () => admin.cancelOrder(order.id, reason.trim() || undefined),
    onSuccess: (updated) => onDone(updated, 'Order cancelled'),
    onError: (error) =>
      toast.error(
        errorCode(error) === 'DEMO_PAYMENT' ? 'Seeded demo orders have no real Stripe payment to refund.' : errorMessage(error),
      ),
  })
  return (
    <Modal
      open
      onClose={onClose}
      title={`Cancel order ${order.orderNumber}?`}
      description={
        order.status === 'PENDING'
          ? 'The reserved stock is released. The customer has not been charged.'
          : 'The payment is refunded in full and all items are returned to stock.'
      }
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Keep order
          </Button>
          <Button variant="danger" onClick={() => save.mutate()} loading={save.isPending}>
            Cancel order
          </Button>
        </>
      }
    >
      <Field label="Reason" hint="Shown to the customer.">
        {(p) => <Textarea {...p} value={reason} onChange={(e) => setReason(e.target.value)} rows={3} maxLength={300} />}
      </Field>
    </Modal>
  )
}
