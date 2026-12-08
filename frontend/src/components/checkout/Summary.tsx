import { Tag, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { errorMessage } from '@/api/client'
import type { Quote } from '@/api/types'
import { useCart } from '@/hooks/useCart'
import { cn } from '@/lib/cn'
import { formatMoney, imageAt } from '@/lib/format'
import { Button } from '../ui/Button'
import { Input } from '../ui/Field'

export function Totals({ quote, className }: { quote: Quote; className?: string }) {
  return (
    <dl className={cn('space-y-3 text-sm', className)}>
      <Row label={`Subtotal (${quote.itemCount} ${quote.itemCount === 1 ? 'item' : 'items'})`} value={formatMoney(quote.subtotal)} />
      {quote.discount > 0 && (
        <Row
          label={quote.coupon ? `Discount (${quote.coupon.code})` : 'Discount'}
          value={`−${formatMoney(quote.discount)}`}
          className="text-emerald-700 dark:text-emerald-400"
        />
      )}
      <Row
        label={`Shipping (${quote.deliveryMethod === 'EXPRESS' ? 'express' : 'standard'})`}
        value={quote.shipping === 0 ? 'Free' : formatMoney(quote.shipping)}
      />
      <Row label="Estimated tax" value={formatMoney(0)} className="text-fg-muted" />
      <div className="flex items-center justify-between border-t border-line pt-3 text-base font-semibold">
        <dt>Total</dt>
        <dd className="tabular-nums">{formatMoney(quote.total, quote.currency)}</dd>
      </div>
    </dl>
  )
}

function Row({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className={cn('flex items-center justify-between gap-4', className)}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  )
}

export function CouponForm({ quote }: { quote: Quote }) {
  const { applyCoupon, removeCoupon } = useCart()
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  if (quote.coupon) {
    return (
      <div className="flex items-center justify-between rounded-xl bg-emerald-50 px-3 py-2.5 text-sm text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
        <span className="flex items-center gap-2">
          <Tag className="h-4 w-4" />
          <span>
            <span className="font-semibold">{quote.coupon.code}</span> applied
            {quote.coupon.description && <span className="block text-xs opacity-80">{quote.coupon.description}</span>}
          </span>
        </span>
        <button type="button" onClick={() => void removeCoupon()} className="rounded-full p-1 hover:bg-emerald-100 dark:hover:bg-emerald-900" aria-label="Remove coupon">
          <X className="h-4 w-4" />
        </button>
      </div>
    )
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!code.trim()) return
    setPending(true)
    setError(null)
    try {
      await applyCoupon(code.trim().toUpperCase())
      setCode('')
    } catch (e) {
      setError(errorMessage(e, 'That code is not valid.'))
    } finally {
      setPending(false)
    }
  }

  return (
    <form onSubmit={(e) => void submit(e)} noValidate>
      <label htmlFor="coupon" className="text-sm font-medium">
        Discount code
      </label>
      <div className="mt-1.5 flex gap-2">
        <Input
          id="coupon"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="e.g. WELCOME10"
          autoComplete="off"
          className="uppercase placeholder:normal-case"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'coupon-error' : undefined}
        />
        <Button type="submit" variant="outline" loading={pending}>
          Apply
        </Button>
      </div>
      {error && (
        <p id="coupon-error" role="alert" className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">
          {error}
        </p>
      )}
      {quote.couponError && !error && <p className="mt-1.5 text-xs text-amber-700">{quote.couponError}</p>}
    </form>
  )
}

export function MiniLines({ quote }: { quote: Quote }) {
  return (
    <ul className="space-y-4">
      {quote.items.map((line) => (
        <li key={line.id ?? line.productId} className="flex items-center gap-3">
          <div className="relative">
            <img src={imageAt(line.imageUrl, 120)} alt="" className="h-14 w-14 rounded-xl bg-subtle object-cover" />
            <span className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-fg px-1 text-[0.65rem] font-semibold text-canvas">
              {line.quantity}
            </span>
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{line.name}</p>
            {line.issue && <p className="text-xs text-rose-600">{line.issue}</p>}
          </div>
          <span className="text-sm tabular-nums">{formatMoney(line.lineTotal)}</span>
        </li>
      ))}
    </ul>
  )
}
