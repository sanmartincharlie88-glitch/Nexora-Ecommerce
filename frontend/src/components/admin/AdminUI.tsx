import { Search, Table2, TrendingDown, TrendingUp } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode, type TdHTMLAttributes, type ThHTMLAttributes } from 'react'
import { cn } from '@/lib/cn'
import { Card } from '../ui/Feedback'
import { Input } from '../ui/Field'

export function AdminPageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1 text-sm text-fg-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

/** Stat tile: label · value · optional signed delta vs a named period. */
export function StatTile({
  label,
  value,
  delta,
  deltaLabel,
  hint,
  icon,
  loading,
}: {
  label: string
  value: ReactNode
  delta?: number | null
  deltaLabel?: string
  hint?: ReactNode
  icon?: ReactNode
  loading?: boolean
}) {
  const up = (delta ?? 0) >= 0
  return (
    <Card className="flex flex-col gap-1">
      <div className="flex items-center justify-between text-sm text-fg-muted">
        <span>{label}</span>
        {icon && <span className="text-fg-subtle">{icon}</span>}
      </div>
      {loading ? (
        <span className="skeleton mt-1 h-8 w-24" />
      ) : (
        <span className="text-2xl font-semibold tracking-tight">{value}</span>
      )}
      {delta !== undefined && delta !== null && !loading && (
        <span className={cn('flex items-center gap-1 text-xs font-medium', up ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400')}>
          {up ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}
          {up ? '+' : ''}
          {delta.toFixed(1)}% <span className="font-normal text-fg-muted">{deltaLabel}</span>
        </span>
      )}
      {hint && !loading && <span className="text-xs text-fg-muted">{hint}</span>}
    </Card>
  )
}

/** Scrolls horizontally on narrow screens; `compact` tables (in side cards) never force a minimum width. */
export function DataTable({ children, className, compact = false }: { children: ReactNode; className?: string; compact?: boolean }) {
  return (
    <div className={cn('overflow-x-auto', className)}>
      <table className={cn('w-full text-left text-sm', !compact && 'min-w-[40rem]')}>{children}</table>
    </div>
  )
}

export function Th({ className, ...props }: ThHTMLAttributes<HTMLTableCellElement>) {
  return <th scope="col" className={cn('border-b border-line px-4 py-3 text-xs font-semibold tracking-wide text-fg-muted uppercase', className)} {...props} />
}

export function Td({ className, ...props }: TdHTMLAttributes<HTMLTableCellElement>) {
  return <td className={cn('border-b border-line px-4 py-3 align-middle', className)} {...props} />
}

export function TableSkeleton({ rows = 6, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="space-y-3 p-4" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className="grid gap-4" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          {Array.from({ length: cols }, (_, c) => (
            <span key={c} className="skeleton h-5" />
          ))}
        </div>
      ))}
    </div>
  )
}

/** Search box that reports its value 300 ms after the user stops typing. */
export function SearchField({ value, onChange, placeholder }: { value: string; onChange: (value: string) => void; placeholder: string }) {
  const [text, setText] = useState(value)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  return (
    <label className="relative block w-full sm:w-72">
      <span className="sr-only">{placeholder}</span>
      <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-fg-subtle" />
      <Input
        type="search"
        value={text}
        onChange={(e) => {
          const next = e.target.value
          setText(next)
          window.clearTimeout(timer.current)
          timer.current = window.setTimeout(() => onChange(next.trim()), 300)
        }}
        placeholder={placeholder}
        className="py-2 pl-9"
      />
    </label>
  )
}

export function Toolbar({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">{children}</div>
}

/** Chart container with a title and an accessible table view of the same data. */
export function ChartCard({
  title,
  subtitle,
  legend,
  table,
  children,
  className,
}: {
  title: string
  subtitle?: string
  legend?: ReactNode
  table?: ReactNode
  children: ReactNode
  className?: string
}) {
  const [showTable, setShowTable] = useState(false)
  return (
    <Card className={cn('flex flex-col', className)}>
      <div className="mb-4 flex items-start justify-between gap-4">
        <div>
          <h2 className="font-semibold">{title}</h2>
          {subtitle && <p className="text-sm text-fg-muted">{subtitle}</p>}
        </div>
        {table && (
          <button
            type="button"
            onClick={() => setShowTable((v) => !v)}
            aria-pressed={showTable}
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium text-fg-muted hover:bg-subtle hover:text-fg"
          >
            <Table2 className="h-3.5 w-3.5" /> {showTable ? 'Show chart' : 'Show table'}
          </button>
        )}
      </div>
      {legend && !showTable && <div className="mb-3 flex flex-wrap gap-4 text-xs text-fg-muted">{legend}</div>}
      {showTable ? <div className="max-h-80 overflow-auto">{table}</div> : children}
    </Card>
  )
}

export function LegendKey({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="h-2.5 w-2.5 rounded-full" style={{ background: color }} aria-hidden />
      {label}
    </span>
  )
}

interface TooltipEntry {
  name?: string | number
  value?: unknown
  color?: string
  dataKey?: unknown
}

/**
 * Category-axis tick that stays on one line: long names are shortened with an ellipsis
 * (the full name is kept as a hover title) instead of wrapping or running off the chart.
 */
export function CategoryTick({
  x = 0,
  y = 0,
  payload,
  maxChars = 22,
}: {
  x?: number
  y?: number
  payload?: { value?: string | number }
  maxChars?: number
}) {
  const full = String(payload?.value ?? '')
  const short = full.length > maxChars ? `${full.slice(0, maxChars - 1).trimEnd()}…` : full
  return (
    <text x={x} y={y} dy={4} textAnchor="end" fill="var(--nx-fg-muted)" fontSize={12}>
      <title>{full}</title>
      {short}
    </text>
  )
}

/** Recharts tooltip body in the app's text tokens (series identity rides the colored key, never the text). */
export function ChartTooltip({
  active,
  payload,
  label,
  format,
  labelFormat,
}: {
  active?: boolean
  payload?: ReadonlyArray<TooltipEntry>
  label?: unknown
  format: (value: number, name: string) => string
  labelFormat?: (label: string) => string
}) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-xl border border-line bg-surface px-3 py-2 text-xs shadow-lift">
      <p className="mb-1 font-medium text-fg">{labelFormat ? labelFormat(String(label)) : String(label)}</p>
      {payload.map((entry) => (
        <p key={String(entry.dataKey ?? entry.name)} className="flex items-center gap-2 text-fg-muted">
          <span className="h-2 w-2 rounded-full" style={{ background: entry.color }} aria-hidden />
          {String(entry.name)}
          <span className="ml-auto pl-3 font-medium text-fg tabular-nums">{format(Number(entry.value), String(entry.name))}</span>
        </p>
      ))}
    </div>
  )
}
