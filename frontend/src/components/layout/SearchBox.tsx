import { useQuery } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import { useId, useState, type FormEvent, type KeyboardEvent } from 'react'
import { useNavigate } from 'react-router'
import { catalog } from '@/api/endpoints'
import { useDebounce } from '@/hooks/useDebounce'
import { cn } from '@/lib/cn'
import { formatMoney } from '@/lib/format'
import { ProductImage } from '../product/ProductImage'

/** Accessible combobox with debounced server-side suggestions. */
export function SearchBox({ className, onNavigate }: { className?: string; onNavigate?: () => void }) {
  const navigate = useNavigate()
  const listId = useId()
  const [value, setValue] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const term = useDebounce(value.trim(), 200)
  const { data: suggestions = [] } = useQuery({
    queryKey: ['suggestions', term],
    queryFn: () => catalog.suggestions(term),
    enabled: term.length >= 2,
    staleTime: 60_000,
  })
  const visible = open && term.length >= 2 && suggestions.length > 0

  const go = (path: string) => {
    setOpen(false)
    setActive(-1)
    onNavigate?.()
    navigate(path)
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (visible && active >= 0) return go(`/products/${suggestions[active].slug}`)
    const q = value.trim()
    go(q ? `/products?q=${encodeURIComponent(q)}` : '/products')
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (!visible) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActive((i) => (i + 1) % suggestions.length)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActive((i) => (i <= 0 ? suggestions.length - 1 : i - 1))
    } else if (event.key === 'Escape') {
      setOpen(false)
    }
  }

  return (
    <form role="search" onSubmit={submit} className={cn('relative', className)}>
      <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-fg-subtle" aria-hidden />
      <input
        type="search"
        value={value}
        onChange={(e) => {
          setValue(e.target.value)
          setOpen(true)
          setActive(-1)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => window.setTimeout(() => setOpen(false), 150)}
        onKeyDown={onKeyDown}
        placeholder="Search products"
        aria-label="Search products"
        role="combobox"
        aria-expanded={visible}
        aria-controls={visible ? listId : undefined}
        aria-autocomplete="list"
        aria-activedescendant={visible && active >= 0 ? `${listId}-${active}` : undefined}
        maxLength={100}
        className="h-11 w-full rounded-control border border-line bg-subtle pr-4 pl-10 text-base text-fg placeholder:text-fg-subtle focus:border-brand-500 focus:bg-surface focus:ring-4 focus:ring-brand-500/15 focus:outline-none md:h-10 md:text-sm"
      />
      {visible && (
        <ul
          id={listId}
          role="listbox"
          className="absolute top-full right-0 left-0 z-50 mt-2 overflow-hidden rounded-panel border border-line bg-surface p-1.5 shadow-raised"
        >
          {suggestions.map((s, i) => (
            <li
              key={s.id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault()
                go(`/products/${s.slug}`)
              }}
              onMouseEnter={() => setActive(i)}
              className={cn('flex min-h-11 cursor-pointer items-center gap-3 rounded-control p-2', i === active && 'bg-subtle')}
            >
              <span className="relative h-10 w-10 shrink-0 overflow-hidden rounded-md bg-subtle">
                <ProductImage src={s.imageUrl} alt="" width={96} inset="sm" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-fg">{s.name}</p>
                <p className="text-xs text-fg-muted">{s.categoryName}</p>
              </div>
              <span className="text-sm font-medium tabular-nums">{formatMoney(s.finalPrice)}</span>
            </li>
          ))}
        </ul>
      )}
    </form>
  )
}
