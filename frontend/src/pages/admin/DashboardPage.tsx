import { useReducedMotion } from 'framer-motion'
import { useQuery } from '@tanstack/react-query'
import { CircleAlert, DollarSign, Package, Receipt, ShoppingCart, Users } from 'lucide-react'
import { Link } from 'react-router'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { admin } from '@/api/endpoints'
import type { OrderStatus } from '@/api/types'
import { AdminPageHeader, CategoryTick, ChartCard, ChartTooltip, DataTable, StatTile, Td, Th } from '@/components/admin/AdminUI'
import { ButtonLink } from '@/components/ui/Button'
import { Card, ErrorState } from '@/components/ui/Feedback'
import { OrderStatusBadge, PaymentStatusBadge, StockBadge } from '@/components/ui/StatusBadge'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { axisProps } from '@/lib/chart'
import { formatCompactMoney, formatDateTime, formatMoney, formatNumber, formatPeriod } from '@/lib/format'

const STATUS_ORDER: OrderStatus[] = ['PENDING', 'PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'REFUNDED']

export function DashboardPage() {
  // Recharts animates regardless of OS settings; honour prefers-reduced-motion explicitly.
  const reduceMotion = useReducedMotion()
  useDocumentTitle('Admin overview')
  const dashboard = useQuery({ queryKey: ['admin', 'dashboard'], queryFn: admin.dashboard, refetchInterval: 60_000 })
  const d = dashboard.data

  if (dashboard.isError) return <ErrorState onRetry={() => void dashboard.refetch()} />

  const revenue = (d?.monthlyRevenue ?? []).map((p) => ({ ...p, label: formatPeriod(p.period, 'MONTH') }))
  const categories = [...(d?.salesByCategory ?? [])].sort((a, b) => b.revenue - a.revenue).slice(0, 8)
  const totalStatus = Object.values(d?.ordersByStatus ?? {}).reduce((a, b) => a + b, 0)

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Overview"
        description="Store performance at a glance. Revenue counts paid, fulfilled and delivered orders."
        actions={
          <ButtonLink to="/admin/analytics" variant="outline" size="sm">
            Open analytics
          </ButtonLink>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          loading={!d}
          label="Revenue, last 30 days"
          value={d && formatMoney(d.revenueLast30Days)}
          delta={d?.revenueChangePercent}
          deltaLabel="vs previous 30 days"
          icon={<DollarSign className="h-4 w-4" />}
        />
        <StatTile loading={!d} label="Total revenue" value={d && formatCompactMoney(d.totalRevenue)} hint={d && `${formatNumber(d.totalOrders)} orders`} icon={<Receipt className="h-4 w-4" />} />
        <StatTile loading={!d} label="Average order value" value={d && formatMoney(d.averageOrderValue)} icon={<ShoppingCart className="h-4 w-4" />} />
        <StatTile loading={!d} label="Customers" value={d && formatNumber(d.totalCustomers)} hint={d && `${formatNumber(d.totalProducts)} products in catalogue`} icon={<Users className="h-4 w-4" />} />
      </div>

      {d && (d.awaitingFulfilment > 0 || d.lowStockProducts > 0 || d.outOfStockProducts > 0 || d.pendingOrders > 0) && (
        <div className="grid gap-3 sm:grid-cols-3">
          <AttentionLink to="/admin/orders?status=PAID" count={d.awaitingFulfilment} label={plural(d.awaitingFulfilment, 'order') + ' awaiting fulfilment'} />
          <AttentionLink to="/admin/orders?status=PENDING" count={d.pendingOrders} label={plural(d.pendingOrders, 'order') + ' awaiting payment'} />
          <AttentionLink
            to="/admin/inventory?status=ATTENTION"
            count={d.lowStockProducts + d.outOfStockProducts}
            label={`${plural(d.lowStockProducts + d.outOfStockProducts, 'product')} low or out of stock (${d.outOfStockProducts} out)`}
          />
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-3">
        <ChartCard
          className="xl:col-span-2"
          title="Monthly revenue"
          subtitle="Paid orders, last 12 months"
          table={
            <DataTable>
              <thead>
                <tr>
                  <Th>Month</Th>
                  <Th className="text-right">Revenue</Th>
                  <Th className="text-right">Orders</Th>
                  <Th className="text-right">Avg. order</Th>
                </tr>
              </thead>
              <tbody>
                {revenue.map((p) => (
                  <tr key={p.period}>
                    <Td>{p.label}</Td>
                    <Td className="text-right tabular-nums">{formatMoney(p.revenue)}</Td>
                    <Td className="text-right tabular-nums">{p.orders}</Td>
                    <Td className="text-right tabular-nums">{formatMoney(p.averageOrderValue)}</Td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
          }
        >
          <div className="h-72" role="img" aria-label="Area chart of monthly revenue for the last 12 months">
            {d && (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={revenue} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
                  <XAxis dataKey="label" {...axisProps} minTickGap={16} />
                  <YAxis {...axisProps} axisLine={false} width={56} tickFormatter={(v: number) => formatCompactMoney(v)} />
                  <Tooltip
                    cursor={{ stroke: 'var(--chart-axis)' }}
                    content={({ active, payload, label }) => (
                      <ChartTooltip active={active} payload={payload} label={label} format={(v) => formatMoney(v)} />
                    )}
                  />
                  <Area isAnimationActive={!reduceMotion}
                    type="monotone"
                    dataKey="revenue"
                    name="Revenue"
                    stroke="var(--chart-1)"
                    strokeWidth={2}
                    fill="var(--chart-1)"
                    fillOpacity={0.1}
                    activeDot={{ r: 5, strokeWidth: 2, stroke: 'var(--nx-surface)' }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </ChartCard>

        <Card>
          <h2 className="font-semibold">Orders by status</h2>
          <p className="text-sm text-fg-muted">All time · {formatNumber(totalStatus)} orders</p>
          <ul className="mt-5 space-y-3">
            {STATUS_ORDER.map((status) => {
              const count = d?.ordersByStatus[status] ?? 0
              const pct = totalStatus ? (count / totalStatus) * 100 : 0
              return (
                <li key={status}>
                  <Link to={`/admin/orders?status=${status}`} className="group block">
                    <div className="flex items-center justify-between text-sm">
                      <OrderStatusBadge status={status} />
                      <span className="tabular-nums group-hover:underline">{formatNumber(count)}</span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-subtle">
                      <div className="h-full rounded-full bg-[var(--chart-1)]" style={{ width: `${pct}%` }} />
                    </div>
                  </Link>
                </li>
              )
            })}
          </ul>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <ChartCard
          title="Revenue by category"
          subtitle="Paid orders, all time"
          table={
            <DataTable>
              <thead>
                <tr>
                  <Th>Category</Th>
                  <Th className="text-right">Units</Th>
                  <Th className="text-right">Revenue</Th>
                </tr>
              </thead>
              <tbody>
                {categories.map((c) => (
                  <tr key={c.category}>
                    <Td>{c.category}</Td>
                    <Td className="text-right tabular-nums">{formatNumber(c.unitsSold)}</Td>
                    <Td className="text-right tabular-nums">{formatMoney(c.revenue)}</Td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
          }
        >
          <div style={{ height: Math.max(180, categories.length * 36) }} role="img" aria-label="Bar chart of revenue by category">
            {d && (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categories} layout="vertical" margin={{ top: 0, right: 64, left: 0, bottom: 0 }}>
                  <XAxis type="number" hide />
                  <YAxis type="category" dataKey="category" {...axisProps} axisLine={false} width={146} tick={<CategoryTick maxChars={20} />} />
                  <Tooltip
                    cursor={{ fill: 'var(--nx-subtle)' }}
                    content={({ active, payload, label }) => (
                      <ChartTooltip active={active} payload={payload} label={label} format={(v) => formatMoney(v)} />
                    )}
                  />
                  <Bar isAnimationActive={!reduceMotion} dataKey="revenue" name="Revenue" fill="var(--chart-1)" barSize={18} radius={[0, 4, 4, 0]}>
                    <LabelList dataKey="revenue" position="right" formatter={(v: unknown) => formatCompactMoney(Number(v))} className="fill-[var(--nx-fg-muted)] text-xs" />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </ChartCard>

        <Card padded={false}>
          <div className="flex items-center justify-between px-6 pt-6 pb-3">
            <h2 className="font-semibold">Best sellers</h2>
            <Link to="/admin/analytics" className="text-sm text-fg-muted hover:text-fg">
              More
            </Link>
          </div>
          <DataTable className="px-2" compact>
            <thead>
              <tr>
                <Th>Product</Th>
                <Th className="text-right">Units</Th>
                <Th className="text-right">Revenue</Th>
              </tr>
            </thead>
            <tbody>
              {(d?.bestSellers ?? []).slice(0, 6).map((p) => (
                <tr key={p.productId}>
                  <Td>
                    <Link to={`/admin/products/${p.productId}`} className="font-medium hover:underline">
                      {p.name}
                    </Link>
                  </Td>
                  <Td className="text-right tabular-nums">{formatNumber(p.unitsSold)}</Td>
                  <Td className="text-right tabular-nums">{formatMoney(p.revenue)}</Td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-[2fr_1fr]">
        <Card padded={false}>
          <div className="flex items-center justify-between px-6 pt-6 pb-3">
            <h2 className="font-semibold">Recent transactions</h2>
            <Link to="/admin/orders" className="text-sm text-fg-muted hover:text-fg">
              All orders
            </Link>
          </div>
          <DataTable className="px-2">
            <thead>
              <tr>
                <Th>Order</Th>
                <Th>Customer</Th>
                <Th>Date</Th>
                <Th>Status</Th>
                <Th className="text-right">Amount</Th>
              </tr>
            </thead>
            <tbody>
              {(d?.recentTransactions ?? []).map((t) => (
                <tr key={t.paymentId}>
                  <Td>
                    <Link to={`/admin/orders/${t.orderId}`} className="font-medium hover:underline">
                      {t.orderNumber}
                    </Link>
                  </Td>
                  <Td>{t.customerName}</Td>
                  <Td className="text-fg-muted">{formatDateTime(t.createdAt)}</Td>
                  <Td>
                    <PaymentStatusBadge status={t.status} />
                  </Td>
                  <Td className="text-right tabular-nums">{formatMoney(t.amount, t.currency)}</Td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        </Card>
        <Card>
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Low stock</h2>
            <Link to="/admin/inventory?status=ATTENTION" className="text-sm text-fg-muted hover:text-fg">
              Inventory
            </Link>
          </div>
          {(d?.lowStockItems.length ?? 0) === 0 ? (
            <p className="mt-6 flex items-center gap-2 text-sm text-fg-muted">
              <Package className="h-4 w-4" /> All products are well stocked.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-line">
              {d!.lowStockItems.map((item) => (
                <li key={item.productId} className="flex items-center justify-between gap-3 py-3">
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{item.productName}</span>
                    <span className="text-xs text-fg-muted">
                      {item.sku} · threshold {item.lowStockThreshold}
                    </span>
                  </span>
                  <StockBadge status={item.stockStatus} quantity={item.quantity} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  )
}

const plural = (count: number, noun: string) => (count === 1 ? noun : `${noun}s`)

function AttentionLink({ to, count, label }: { to: string; count: number; label: string }) {
  if (count === 0) return <span />
  return (
    <Link to={to} className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 hover:bg-amber-100 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
      <CircleAlert className="h-4 w-4 shrink-0" />
      <span>
        <span className="font-semibold">{count}</span> {label}
      </span>
    </Link>
  )
}
