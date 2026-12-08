import { ChevronLeft, ChevronRight, Minus, Plus, Star } from 'lucide-react'
import { cn } from '@/lib/cn'
import { formatMoney } from '@/lib/format'

export function Rating({
  value,
  count,
  size = 'sm',
  showValue = false,
  className,
}: {
  value: number
  count?: number
  size?: 'sm' | 'md'
  /** Prints the average as text, so the stars are never the only way to read it. */
  showValue?: boolean
  className?: string
}) {
  const rounded = Math.round(value * 2) / 2
  const icon = size === 'sm' ? 'h-3.5 w-3.5' : 'h-4.5 w-4.5'
  return (
    <div className={cn('flex items-center gap-1.5', className)}>
      <div className="flex" role="img" aria-label={`Rated ${value.toFixed(1)} out of 5`}>
        {[1, 2, 3, 4, 5].map((star) => (
          <span key={star} className="relative">
            <Star className={cn(icon, 'text-line')} fill="currentColor" strokeWidth={0} aria-hidden />
            {rounded >= star - 0.5 && (
              <span className="absolute inset-0 overflow-hidden" style={{ width: rounded >= star ? '100%' : '50%' }}>
                <Star className={cn(icon, 'text-amber-400')} fill="currentColor" strokeWidth={0} aria-hidden />
              </span>
            )}
          </span>
        ))}
      </div>
      {showValue && (
        <span className="text-xs font-medium text-fg tabular-nums" aria-hidden>
          {value.toFixed(1)}
        </span>
      )}
      {count !== undefined && <span className="text-xs text-fg-muted">({count})</span>}
    </div>
  )
}

export function Price({
  price,
  finalPrice,
  className,
  size = 'md',
  showSavings = false,
}: {
  price: number
  finalPrice: number
  className?: string
  size?: 'sm' | 'md' | 'lg'
  /** Adds a "You save" line under large prices. */
  showSavings?: boolean
}) {
  const onSale = finalPrice < price
  return (
    <div className={className}>
      <div className="flex flex-wrap items-baseline gap-x-2">
        <span
          className={cn(
            'font-semibold tabular-nums',
            onSale ? 'text-sale' : 'text-fg',
            size === 'sm' && 'text-sm',
            size === 'md' && 'text-base',
            size === 'lg' && 'text-3xl tracking-tight',
          )}
        >
          {onSale && <span className="sr-only">Now </span>}
          {formatMoney(finalPrice)}
        </span>
        {onSale && (
          <span className={cn('tabular-nums text-fg-subtle line-through', size === 'lg' ? 'text-lg' : 'text-sm')}>
            <span className="sr-only">Was </span>
            {formatMoney(price)}
          </span>
        )}
      </div>
      {onSale && showSavings && (
        <p className="mt-1 text-sm font-medium text-sale">
          You save {formatMoney(price - finalPrice)} ({Math.round(((price - finalPrice) / price) * 100)}%)
        </p>
      )}
    </div>
  )
}

export function QuantityStepper({
  value,
  onChange,
  min = 1,
  max,
  disabled,
  label = 'Quantity',
  size = 'md',
}: {
  value: number
  onChange: (value: number) => void
  min?: number
  max: number
  disabled?: boolean
  label?: string
  size?: 'sm' | 'md'
}) {
  const button = cn(
    'flex items-center justify-center rounded-control text-fg-muted transition hover:bg-subtle hover:text-fg disabled:pointer-events-none disabled:opacity-40',
    size === 'sm' ? 'h-10 w-10' : 'h-11 w-11',
  )
  return (
    <div className="inline-flex items-center rounded-control border border-line bg-surface" role="group" aria-label={label}>
      <button type="button" className={button} onClick={() => onChange(value - 1)} disabled={disabled || value <= min} aria-label="Decrease quantity">
        <Minus className="h-3.5 w-3.5" />
      </button>
      <span className={cn('min-w-8 text-center text-sm font-medium tabular-nums', size === 'sm' && 'min-w-6')} aria-live="polite">
        {value}
      </span>
      <button type="button" className={button} onClick={() => onChange(value + 1)} disabled={disabled || value >= max} aria-label="Increase quantity">
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  )
}

export function Pagination({
  page,
  totalPages,
  onChange,
  className,
}: {
  page: number
  totalPages: number
  onChange: (page: number) => void
  className?: string
}) {
  if (totalPages <= 1) return null
  const pages: (number | '…')[] = []
  for (let i = 0; i < totalPages; i++) {
    if (i === 0 || i === totalPages - 1 || Math.abs(i - page) <= 1) pages.push(i)
    else if (pages[pages.length - 1] !== '…') pages.push('…')
  }
  const cell = 'flex h-11 min-w-11 items-center justify-center rounded-control px-3 text-sm tabular-nums transition'
  return (
    <nav className={cn('flex items-center justify-center gap-1', className)} aria-label="Pagination">
      <button type="button" className={cn(cell, 'hover:bg-subtle disabled:opacity-40')} onClick={() => onChange(page - 1)} disabled={page === 0} aria-label="Previous page">
        <ChevronLeft className="h-4 w-4" />
      </button>
      {pages.map((p, i) =>
        p === '…' ? (
          <span key={`gap-${i}`} className="px-1 text-fg-subtle" aria-hidden>
            …
          </span>
        ) : (
          <button
            key={p}
            type="button"
            onClick={() => onChange(p)}
            aria-current={p === page ? 'page' : undefined}
            className={cn(cell, p === page ? 'bg-selected font-semibold text-selected-fg ring-1 ring-selected-line ring-inset' : 'hover:bg-subtle')}
          >
            {p + 1}
          </button>
        ),
      )}
      <button type="button" className={cn(cell, 'hover:bg-subtle disabled:opacity-40')} onClick={() => onChange(page + 1)} disabled={page >= totalPages - 1} aria-label="Next page">
        <ChevronRight className="h-4 w-4" />
      </button>
    </nav>
  )
}
