import { useReducedMotion } from 'framer-motion'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Download } from 'lucide-react'
import { useState } from 'react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { toast } from 'sonner'
import { errorMessage } from '@/api/client'
import { admin } from '@/api/endpoints'
import type { Granularity } from '@/api/types'
import { AdminPageHeader, CategoryTick, ChartCard, ChartTooltip, DataTable, StatTile, Td, Th } from '@/components/admin/AdminUI'
import { Button } from '@/components/ui/Button'
import { Card, ErrorState } from '@/components/ui/Feedback'
import { Input, Select } from '@/components/ui/Field'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { axisProps } from '@/lib/chart'
import { cn } from '@/lib/cn'
import { daysAgo, downloadBlob, isoDate } from '@/lib/download'
import { formatCompactMoney, formatMoney, formatNumber, formatPeriod } from '@/lib/format'

const PRESETS = [
  { key: '7d', label: '7 days', days: 7, granularity: 'DAY' },
  { key: '30d', label: '30 days', days: 30, granularity: 'DAY' },
  { key: '90d', label: '90 days', days: 90, granularity: 'WEEK' },
  { key: '12m', label: '12 months', days: 365, granularity: 'MONTH' },
] as const

const REPORTS = [
  ['revenue', 'Revenue'],
  ['products', 'Top products'],
  ['categories', 'Categories'],
  ['customers', 'Customer growth'],
  ['inventory', 'Inventory'],
] as const

export function AnalyticsPage() {
  // Recharts animates regardless of OS settings; honour prefers-reduced-motion explicitly.
  const reduceMotion = useReducedMotion()
  useDocumentTitle('Analytics')
  const today = isoDate(new Date())
  const [preset, setPreset] = useState<string>('30d')
  const [from, setFrom] = useState(isoDate(daysAgo(29)))
  const [to, setTo] = useState(today)
  const [granularity, setGranularity] = useState<Granularity>('DAY')
  const [exporting, setExporting] = useState<string | null>(null)

  const report = useQuery({
    queryKey: ['admin', 'analytics', from, to, granularity],
    queryFn: () => admin.analytics(from, to, granularity),
    placeholderData: keepPreviousData,
  })
  const r = report.data

  const choosePreset = (key: string) => {
    const p = PRESETS.find((x) => x.key === key)
    if (!p) return
    setPreset(key)
    setFrom(isoDate(daysAgo(p.days - 1)))
    setTo(today)
    setGranularity(p.granularity)
  }

  const exportCsv = async (kind: string) => {
    setExporting(kind)
    try {
      const blob = await admin.exportCsv(kind, from, to, granularity)
      downloadBlob(blob, `nexora-${kind}-${from}_to_${to}.csv`)
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setExporting(null)
    }
  }

  const revenue = (r?.revenue ?? []).map((p) => ({ ...p, label: formatPeriod(p.period, r?.granularity) }))
  const growth = (r?.customerGrowth ?? []).map((p) => ({ ...p, label: formatPeriod(p.period, r?.granularity) }))
  const topProducts = (r?.topProducts ?? []).slice(0, 10)
  const categories = [...(r?.categories ?? [])].sort((a, b) => b.revenue - a.revenue)
  const tooltipMoney = (v: number) => formatMoney(v)

  return (
    <div className="space-y-6">
      <AdminPageHeader title="Analytics" description="Revenue counts orders that were paid in the selected range (refunded and cancelled orders excluded)." />

      {/* Filters: one row above the charts */}
      <Card className="flex flex-wrap items-center gap-3">
        <div className="flex rounded-full border border-line p-0.5 text-sm" role="group" aria-label="Date range">
          {PRESETS.map((p) => (
            <button
              key={p.key}
              type="button"
              aria-pressed={preset === p.key}
              onClick={() => choosePreset(p.key)}
              className={cn('rounded-full px-3 py-1.5 transition', preset === p.key ? 'bg-fg text-canvas' : 'text-fg-muted hover:text-fg')}
            >
              {p.label}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-sm text-fg-muted">
          From
          <Input
            type="date"
            value={from}
            max={to}
            onChange={(e) => {
              setPreset('custom')
              setFrom(e.target.value)
            }}
            className="w-auto py-2"
          />
        </label>
        <label className="flex items-center gap-2 text-sm text-fg-muted">
          To
          <Input
            type="date"
            value={to}
            min={from}
            max={today}
            onChange={(e) => {
              setPreset('custom')
              setTo(e.target.value)
            }}
            className="w-auto py-2"
          />
        </label>
        <Select value={granularity} onChange={(e) => setGranularity(e.target.value as Granularity)} className="w-auto py-2" aria-label="Group by">
          <option value="DAY">Daily</option>
          <option value="WEEK">Weekly</option>
          <option value="MONTH">Monthly</option>
        </Select>
        <div className="ml-auto flex items-center gap-2">
          <Select value="" onChange={(e) => e.target.value && void exportCsv(e.target.value)} className="w-auto py-2" aria-label="Export CSV" disabled={exporting !== null}>
            <option value="">{exporting ? 'Exporting…' : 'Export CSV…'}</option>
            {REPORTS.map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </Select>
          <Button size="sm" variant="outline" onClick={() => void exportCsv('revenue')} loading={exporting === 'revenue'} icon={<Download className="h-4 w-4" />}>
            Revenue CSV
          </Button>
        </div>
      </Card>

      {report.isError ? (
        <ErrorState message={errorMessage(report.error)} onRetry={() => void report.refetch()} />
      ) : (
        <div className={cn('space-y-6', report.isPlaceholderData && 'opacity-60 transition-opacity')}>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <StatTile loading={!r} label="Revenue" value={r && formatMoney(r.summary.revenue)} />
            <StatTile loading={!r} label="Orders" value={r && formatNumber(r.summary.orders)} />
            <StatTile loading={!r} label="Average order value" value={r && formatMoney(r.summary.averageOrderValue)} />
            <StatTile loading={!r} label="Units sold" value={r && formatNumber(r.summary.unitsSold)} />
            <StatTile loading={!r} label="New customers" value={r && formatNumber(r.summary.newCustomers)} />
          </div>

          <div className="grid gap-6 xl:grid-cols-2">
            <ChartCard
              title="Revenue"
              subtitle={`${granularityLabel(granularity)} revenue from paid orders`}
              table={
                <DataTable>
                  <thead>
                    <tr>
                      <Th>Period</Th>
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
              <div className="h-64" role="img" aria-label="Area chart of revenue over the selected range">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={revenue} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
                    <XAxis dataKey="label" {...axisProps} minTickGap={20} />
                    <YAxis {...axisProps} axisLine={false} width={56} tickFormatter={(v: number) => formatCompactMoney(v)} />
                    <Tooltip cursor={{ stroke: 'var(--chart-axis)' }} content={({ active, payload, label }) => <ChartTooltip active={active} payload={payload} label={label} format={tooltipMoney} />} />
                    <Area isAnimationActive={!reduceMotion} type="monotone" dataKey="revenue" name="Revenue" stroke="var(--chart-1)" strokeWidth={2} fill="var(--chart-1)" fillOpacity={0.1} activeDot={{ r: 5, strokeWidth: 2, stroke: 'var(--nx-surface)' }} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            {/* Orders get their own chart: never a second y-axis on the revenue chart. */}
            <ChartCard title="Orders" subtitle={`${granularityLabel(granularity)} paid orders`}>
              <div className="h-64" role="img" aria-label="Column chart of paid orders over the selected range">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={revenue} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
                    <XAxis dataKey="label" {...axisProps} minTickGap={20} />
                    <YAxis {...axisProps} axisLine={false} width={40} allowDecimals={false} />
                    <Tooltip cursor={{ fill: 'var(--nx-subtle)' }} content={({ active, payload, label }) => <ChartTooltip active={active} payload={payload} label={label} format={(v) => formatNumber(v)} />} />
                    <Bar isAnimationActive={!reduceMotion} dataKey="orders" name="Orders" fill="var(--chart-1)" maxBarSize={24} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>
          </div>

          <div className="grid gap-6 xl:grid-cols-2">
            <ChartCard
              title="Top products"
              subtitle="By revenue in range"
              table={
                <DataTable>
                  <thead>
                    <tr>
                      <Th>Product</Th>
                      <Th className="text-right">Units</Th>
                      <Th className="text-right">Revenue</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {topProducts.map((p) => (
                      <tr key={p.productId}>
                        <Td>{p.name}</Td>
                        <Td className="text-right tabular-nums">{formatNumber(p.unitsSold)}</Td>
                        <Td className="text-right tabular-nums">{formatMoney(p.revenue)}</Td>
                      </tr>
                    ))}
                  </tbody>
                </DataTable>
              }
            >
              <div style={{ height: Math.max(160, topProducts.length * 34) }} role="img" aria-label="Bar chart of top products by revenue">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={topProducts} layout="vertical" margin={{ top: 0, right: 64, left: 0, bottom: 0 }}>
                    <XAxis type="number" hide />
                    <YAxis type="category" dataKey="name" {...axisProps} axisLine={false} width={176} tick={<CategoryTick maxChars={22} />} />
                    <Tooltip cursor={{ fill: 'var(--nx-subtle)' }} content={({ active, payload, label }) => <ChartTooltip active={active} payload={payload} label={label} format={tooltipMoney} />} />
                    <Bar isAnimationActive={!reduceMotion} dataKey="revenue" name="Revenue" fill="var(--chart-1)" barSize={16} radius={[0, 4, 4, 0]}>
                      <LabelList dataKey="revenue" position="right" formatter={(v: unknown) => formatCompactMoney(Number(v))} className="fill-[var(--nx-fg-muted)] text-xs" />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            <ChartCard
              title="Revenue by category"
              subtitle="Paid orders in range"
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
              <div style={{ height: Math.max(160, categories.length * 34) }} role="img" aria-label="Bar chart of revenue by category">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={categories} layout="vertical" margin={{ top: 0, right: 64, left: 0, bottom: 0 }}>
                    <XAxis type="number" hide />
                    <YAxis type="category" dataKey="category" {...axisProps} axisLine={false} width={140} tick={<CategoryTick />} />
                    <Tooltip cursor={{ fill: 'var(--nx-subtle)' }} content={({ active, payload, label }) => <ChartTooltip active={active} payload={payload} label={label} format={tooltipMoney} />} />
                    <Bar isAnimationActive={!reduceMotion} dataKey="revenue" name="Revenue" fill="var(--chart-1)" barSize={16} radius={[0, 4, 4, 0]}>
                      <LabelList dataKey="revenue" position="right" formatter={(v: unknown) => formatCompactMoney(Number(v))} className="fill-[var(--nx-fg-muted)] text-xs" />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>
          </div>

          <ChartCard
            title="New customers"
            subtitle={`${granularityLabel(granularity)} sign-ups · ${formatNumber(growth.at(-1)?.cumulativeCustomers ?? 0)} customers in total at the end of the range`}
            table={
              <DataTable>
                <thead>
                  <tr>
                    <Th>Period</Th>
                    <Th className="text-right">New</Th>
                    <Th className="text-right">Cumulative</Th>
                  </tr>
                </thead>
                <tbody>
                  {growth.map((g) => (
                    <tr key={g.period}>
                      <Td>{g.label}</Td>
                      <Td className="text-right tabular-nums">{formatNumber(g.newCustomers)}</Td>
                      <Td className="text-right tabular-nums">{formatNumber(g.cumulativeCustomers)}</Td>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
            }
          >
            <div className="h-56" role="img" aria-label="Column chart of new customer sign-ups">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={growth} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
                  <XAxis dataKey="label" {...axisProps} minTickGap={20} />
                  <YAxis {...axisProps} axisLine={false} width={40} allowDecimals={false} />
                  <Tooltip cursor={{ fill: 'var(--nx-subtle)' }} content={({ active, payload, label }) => <ChartTooltip active={active} payload={payload} label={label} format={(v) => formatNumber(v)} />} />
                  <Bar isAnimationActive={!reduceMotion} dataKey="newCustomers" name="New customers" fill="var(--chart-1)" maxBarSize={24} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </ChartCard>

          <Card padded={false}>
            <div className="flex items-center justify-between px-6 pt-6 pb-2">
              <div>
                <h2 className="font-semibold">Inventory performance</h2>
                <p className="text-sm text-fg-muted">Top 15 sellers in range. Sell-through = units sold ÷ (units sold + stock on hand); days of cover at the range's sales rate.</p>
              </div>
              <Button size="sm" variant="outline" onClick={() => void exportCsv('inventory')} loading={exporting === 'inventory'} icon={<Download className="h-4 w-4" />}>
                CSV
              </Button>
            </div>
            <DataTable className="max-h-[28rem] overflow-y-auto px-2">
              <thead>
                <tr>
                  <Th>Product</Th>
                  <Th className="text-right">Stock</Th>
                  <Th className="text-right">Units sold</Th>
                  <Th className="text-right">Sell-through</Th>
                  <Th className="text-right">Days of cover</Th>
                </tr>
              </thead>
              <tbody>
                {(r?.inventory ?? []).map((row) => (
                  <tr key={row.productId}>
                    <Td>{row.name}</Td>
                    <Td className="text-right tabular-nums">{formatNumber(row.stock)}</Td>
                    <Td className="text-right tabular-nums">{formatNumber(row.unitsSold)}</Td>
                    <Td className="text-right tabular-nums">{row.sellThroughRate.toFixed(1)}%</Td>
                    <Td className={cn('text-right tabular-nums', row.daysOfCover !== null && row.daysOfCover < 14 && 'font-semibold text-rose-700 dark:text-rose-400')}>
                      {row.daysOfCover === null ? '—' : Math.round(row.daysOfCover)}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
          </Card>
        </div>
      )}
    </div>
  )
}

function granularityLabel(g: Granularity) {
  return g === 'DAY' ? 'Daily' : g === 'WEEK' ? 'Weekly' : 'Monthly'
}
