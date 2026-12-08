const moneyFormatters = new Map<string, Intl.NumberFormat>()

export function formatMoney(value: number | null | undefined, currency = 'USD'): string {
  const code = currency.toUpperCase()
  let formatter = moneyFormatters.get(code)
  if (!formatter) {
    formatter = new Intl.NumberFormat('en-US', { style: 'currency', currency: code })
    moneyFormatters.set(code, formatter)
  }
  return formatter.format(value ?? 0)
}

export function formatCompactMoney(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value)
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('en-US').format(value)
}

export function formatPercent(value: number, digits = 1): string {
  return `${value > 0 ? '+' : ''}${value.toFixed(digits)}%`
}

const dateFormatter = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
const dateTimeFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
})

export function formatDate(iso: string | null | undefined): string {
  return iso ? dateFormatter.format(new Date(iso)) : '—'
}

export function formatDateTime(iso: string | null | undefined): string {
  return iso ? dateTimeFormatter.format(new Date(iso)) : '—'
}

const relative = new Intl.RelativeTimeFormat('en-US', { numeric: 'auto' })
const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 31_536_000],
  ['month', 2_592_000],
  ['week', 604_800],
  ['day', 86_400],
  ['hour', 3_600],
  ['minute', 60],
]

export function formatRelative(iso: string, now: number = Date.now()): string {
  const seconds = Math.round((new Date(iso).getTime() - now) / 1000)
  for (const [unit, size] of UNITS) {
    if (Math.abs(seconds) >= size) return relative.format(Math.round(seconds / size), unit)
  }
  return 'just now'
}

export function titleCase(value: string): string {
  return value
    .toLowerCase()
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

export function initials(first?: string | null, last?: string | null): string {
  return `${first?.[0] ?? ''}${last?.[0] ?? ''}`.toUpperCase() || '?'
}

/** Resizes Unsplash images to the rendered width (keeps other URLs untouched). */
export function imageAt(url: string | null | undefined, width: number): string | undefined {
  if (!url) return undefined
  if (url.startsWith('https://images.unsplash.com/')) {
    const base = url.split('?')[0]
    return `${base}?auto=format&fit=crop&w=${width}&q=75`
  }
  return url
}

/** A `srcset` of resized Unsplash renditions; undefined for other hosts, which serve a single size. */
export function imageSrcSet(url: string | null | undefined, widths: readonly number[]): string | undefined {
  if (!url?.startsWith('https://images.unsplash.com/')) return undefined
  return widths.map((width) => `${imageAt(url, width)} ${width}w`).join(', ')
}

const monthLabel = new Intl.DateTimeFormat('en-US', { month: 'short', year: '2-digit' })
const dayLabel = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' })

/** Formats an analytics bucket key (always yyyy-MM-dd; months use the 1st) as a short axis label. */
export function formatPeriod(period: string, granularity: 'DAY' | 'WEEK' | 'MONTH' = 'DAY'): string {
  const [y, m, d] = period.split('-').map(Number)
  if (!y || !m) return period
  const date = new Date(y, m - 1, d || 1)
  return granularity === 'MONTH' ? monthLabel.format(date) : dayLabel.format(date)
}
