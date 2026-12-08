import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Check, PackageSearch, SlidersHorizontal, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { catalog, type ProductQuery } from '@/api/endpoints'
import type { Category } from '@/api/types'
import { ProductGrid, ProductGridSkeleton } from '@/components/product/ProductCard'
import { Button } from '@/components/ui/Button'
import { Pagination } from '@/components/ui/Commerce'
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback'
import { Input, Select } from '@/components/ui/Field'
import { Sheet } from '@/components/ui/Overlay'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useIndicator } from '@/hooks/useIndicator'
import { cn } from '@/lib/cn'

const SORTS = [
  ['newest', 'Newest'],
  ['popular', 'Best selling'],
  ['rating', 'Top rated'],
  ['price_asc', 'Price: low to high'],
  ['price_desc', 'Price: high to low'],
  ['name', 'Name: A–Z'],
] as const

const PAGE_SIZE = 12

function readQuery(params: URLSearchParams): ProductQuery {
  const num = (key: string) => {
    const value = params.get(key)
    if (value === null || value === '') return undefined
    const parsed = Number(value)
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined
  }
  return {
    q: params.get('q') ?? undefined,
    category: params.get('category') ?? undefined,
    minPrice: num('minPrice'),
    maxPrice: num('maxPrice'),
    minRating: num('minRating'),
    inStock: params.get('inStock') === 'true' || undefined,
    onSale: params.get('onSale') === 'true' || undefined,
    sort: params.get('sort') ?? undefined,
    page: num('page'),
    size: PAGE_SIZE,
  }
}

export function CatalogPage() {
  const [params, setParams] = useSearchParams()
  const query = readQuery(params)
  const [filtersOpen, setFiltersOpen] = useState(false)

  const categories = useQuery({ queryKey: ['categories'], queryFn: catalog.categories, staleTime: 300_000 })
  const products = useQuery({
    queryKey: ['products', query],
    queryFn: () => catalog.products(query),
    placeholderData: keepPreviousData,
  })

  const activeCategory = categories.data?.find((c) => c.slug === query.category)
  const heading = query.q ? `Results for “${query.q}”` : (activeCategory?.name ?? 'All products')
  useDocumentTitle(heading)

  /** Updates URL params; any filter change resets pagination. */
  const update = (changes: Record<string, string | number | boolean | undefined | null>, keepPage = false) => {
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        for (const [key, value] of Object.entries(changes)) {
          if (value === undefined || value === null || value === '' || value === false) next.delete(key)
          else next.set(key, String(value))
        }
        if (!keepPage) next.delete('page')
        return next
      },
      { preventScrollReset: keepPage ? false : true },
    )
  }

  const chips: { label: string; clear: Record<string, undefined> }[] = []
  if (query.q) chips.push({ label: `“${query.q}”`, clear: { q: undefined } })
  if (activeCategory) chips.push({ label: activeCategory.name, clear: { category: undefined } })
  if (query.minPrice !== undefined || query.maxPrice !== undefined)
    chips.push({
      label: `$${query.minPrice ?? 0} – ${query.maxPrice !== undefined ? `$${query.maxPrice}` : 'any'}`,
      clear: { minPrice: undefined, maxPrice: undefined },
    })
  if (query.minRating) chips.push({ label: `${query.minRating}★ & up`, clear: { minRating: undefined } })
  if (query.inStock) chips.push({ label: 'In stock', clear: { inStock: undefined } })
  if (query.onSale) chips.push({ label: 'On sale', clear: { onSale: undefined } })

  const filters = <Filters query={query} categories={categories.data ?? []} loading={categories.isPending} onChange={update} />
  const total = products.data?.totalElements

  return (
    // Scroll anchoring is off here: when the heading area above the results changes height, the results glide to
    // their new place (ProductGrid animateChanges) instead of the browser and the animation both correcting for it.
    <div className="container-page pt-4 [overflow-anchor:none] sm:pt-6 lg:pt-8">
      <header>
        <h1 className="text-title font-semibold text-fg">{heading}</h1>
        {query.category && categories.isPending ? (
          // Holds the description's line while categories load, so the toolbar and grid don't jump down.
          <Skeleton className="mt-2 h-4 w-72 max-w-full sm:h-5" />
        ) : (
          activeCategory?.description && <p className="mt-1.5 max-w-2xl text-sm text-fg-muted sm:text-base">{activeCategory.description}</p>
        )}
      </header>

      {/* One toolbar: Filters and Sort side by side on small screens; count and active filters below them. */}
      <div className="mt-4 flex flex-wrap items-center gap-2 lg:mt-6">
        <Button
          variant="outline"
          className="order-1 flex-1 sm:flex-none lg:hidden"
          onClick={() => setFiltersOpen(true)}
          icon={<SlidersHorizontal className="h-4 w-4" aria-hidden />}
          aria-label={chips.length > 0 ? `Filters, ${chips.length} active` : 'Filters'}
        >
          Filters
          {chips.length > 0 && (
            <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-600 px-1.5 text-xs font-semibold text-white tabular-nums" aria-hidden>
              {chips.length}
            </span>
          )}
        </Button>
        <label className="order-2 flex flex-1 items-center gap-2 text-sm sm:flex-none lg:order-3 lg:ml-auto">
          <span className="sr-only whitespace-nowrap text-fg-muted sm:not-sr-only">Sort by</span>
          <Select
            value={query.sort ?? 'newest'}
            onChange={(e) => update({ sort: e.target.value === 'newest' ? undefined : e.target.value })}
            className="w-full sm:w-auto"
          >
            {SORTS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </label>
        <div className="order-3 flex w-full flex-wrap items-center gap-2 pt-1 sm:w-auto sm:pt-0 sm:pl-2 lg:order-2 lg:pl-0">
          <div className="mr-1 min-w-20 text-sm text-fg-muted tabular-nums" aria-live="polite">
            {total !== undefined ? `${total} ${total === 1 ? 'product' : 'products'}` : <Skeleton className="h-4 w-20" />}
          </div>
          {chips.map((chip) => (
            <button
              key={chip.label}
              type="button"
              onClick={() => update(chip.clear)}
              className="touch-target relative inline-flex h-8 items-center gap-1.5 rounded-control bg-selected px-2.5 text-xs font-medium text-selected-fg ring-1 ring-selected-line/40 ring-inset hover:ring-selected-line"
              aria-label={`Remove filter ${chip.label}`}
            >
              {chip.label}
              <X className="h-3.5 w-3.5" aria-hidden />
            </button>
          ))}
          {chips.length > 1 && (
            <button
              type="button"
              onClick={() => setParams({})}
              className="touch-target relative inline-flex h-8 items-center px-1.5 text-xs font-medium text-fg-muted underline underline-offset-2 hover:text-fg"
            >
              Clear all
            </button>
          )}
        </div>
      </div>

      <div className="mt-4 grid gap-10 sm:mt-6 lg:grid-cols-[15rem_1fr]">
        <aside
          className="no-scrollbar -mx-1 hidden px-1 lg:sticky lg:top-20 lg:block lg:max-h-[calc(100dvh-6rem)] lg:self-start lg:overflow-y-auto lg:pb-6"
          aria-label="Filters"
        >
          {filters}
        </aside>
        {/* Previous results stay usable while new ones load; they only dim if the wait is noticeable. */}
        <section
          aria-label="Products"
          aria-busy={products.isFetching || undefined}
          className={cn('min-w-0 transition-opacity duration-200', products.isPlaceholderData ? 'opacity-60 delay-150' : 'delay-0')}
        >
          {products.isPending ? (
            <ProductGridSkeleton count={9} columns={3} />
          ) : products.isError ? (
            <ErrorState onRetry={() => void products.refetch()} />
          ) : products.data.content.length === 0 ? (
            <EmptyState
              icon={<PackageSearch className="h-6 w-6" />}
              title="No products match your filters"
              description="Try a different search or remove a filter."
              action={
                <Button variant="outline" onClick={() => setParams({})}>
                  Clear filters
                </Button>
              }
            />
          ) : (
            <>
              <ProductGrid products={products.data.content} columns={3} priorityCount={4} animateChanges />
              <Pagination
                className="mt-10 sm:mt-12"
                page={products.data.page}
                totalPages={products.data.totalPages}
                onChange={(page) => update({ page: page || undefined }, true)}
              />
            </>
          )}
        </section>
      </div>

      <Sheet
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title="Filters"
        side="left"
        footer={
          <div className="flex gap-3">
            {chips.length > 0 && (
              <Button variant="outline" onClick={() => setParams({})}>
                Clear all
              </Button>
            )}
            <Button variant="secondary" className="flex-1" onClick={() => setFiltersOpen(false)}>
              {total !== undefined ? `Show ${total} ${total === 1 ? 'result' : 'results'}` : 'Show results'}
            </Button>
          </div>
        }
      >
        {filters}
      </Sheet>
    </div>
  )
}

function Filters({
  query,
  categories,
  loading,
  onChange,
}: {
  query: ProductQuery
  categories: Category[]
  loading: boolean
  onChange: (changes: Record<string, string | number | boolean | undefined>) => void
}) {
  const roots = categories.filter((c) => c.parentId === null)
  const childrenOf = (id: number) => categories.filter((c) => c.parentId === id)
  // Each copy of the filters (sidebar, mobile sheet) has its own pill, so the two never compete.
  const { container, indicator } = useIndicator<HTMLDivElement, HTMLSpanElement>(`${query.category ?? ''}|${loading}|${categories.length}`)
  return (
    <div className="space-y-7">
      <FilterGroup title="Category">
        {loading ? (
          <div className="space-y-0.5" aria-hidden>
            {Array.from({ length: 16 }, (_, i) => (
              <div key={i} className="flex h-11 items-center px-2.5 lg:h-9">
                <Skeleton className="h-3.5" style={{ width: `${55 + ((i * 23) % 35)}%` }} />
              </div>
            ))}
          </div>
        ) : (
          <div ref={container} className="relative">
            {/* The selected-category background, sliding between entries (see useIndicator). */}
            <span
              ref={indicator}
              aria-hidden
              className="pointer-events-none absolute top-0 left-0 rounded-control bg-selected opacity-0 transition-[translate,width,height,opacity] duration-200 ease-out data-[shown=true]:opacity-100"
            />
            <ul className="relative space-y-0.5 text-sm">
              <li>
                <CategoryButton active={!query.category} onClick={() => onChange({ category: undefined })}>
                  All products
                </CategoryButton>
              </li>
              {roots.map((root) => (
                <li key={root.id}>
                  <CategoryButton active={query.category === root.slug} onClick={() => onChange({ category: root.slug })} count={root.productCount}>
                    {root.name}
                  </CategoryButton>
                  {childrenOf(root.id).length > 0 && (
                    <ul className="mt-0.5 ml-3 space-y-0.5 border-l border-line pl-2">
                      {childrenOf(root.id).map((child) => (
                        <li key={child.id}>
                          <CategoryButton active={query.category === child.slug} onClick={() => onChange({ category: child.slug })} count={child.productCount}>
                            {child.name}
                          </CategoryButton>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </FilterGroup>

      <FilterGroup title="Price">
        <PriceRange key={`${query.minPrice}-${query.maxPrice}`} min={query.minPrice} max={query.maxPrice} onApply={(minPrice, maxPrice) => onChange({ minPrice, maxPrice })} />
      </FilterGroup>

      <FilterGroup title="Rating">
        <div className="flex flex-wrap gap-2">
          {[4, 3].map((rating) => {
            const selected = query.minRating === rating
            return (
              <button
                key={rating}
                type="button"
                aria-pressed={selected}
                onClick={() => onChange({ minRating: selected ? undefined : rating })}
                className={cn(
                  'inline-flex min-h-11 items-center gap-1.5 rounded-control border px-3 text-sm transition lg:min-h-9',
                  selected ? 'border-selected-line bg-selected font-medium text-selected-fg' : 'border-line text-fg hover:border-fg-subtle',
                )}
              >
                {selected && <Check className="h-3.5 w-3.5" aria-hidden />}
                {rating}★ & up
              </button>
            )
          })}
        </div>
      </FilterGroup>

      <FilterGroup title="Availability">
        <div className="space-y-0.5">
          <FilterToggle label="In stock only" checked={!!query.inStock} onChange={(checked) => onChange({ inStock: checked || undefined })} />
          <FilterToggle label="On sale" checked={!!query.onSale} onChange={(checked) => onChange({ onSale: checked || undefined })} />
        </div>
      </FilterGroup>
    </div>
  )
}

function FilterGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset>
      <legend className="mb-2.5 text-sm font-semibold text-fg">{title}</legend>
      {children}
    </fieldset>
  )
}

/** The whole row is the label, so the touch target is the full width and at least 44 px tall. */
function FilterToggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="-mx-2 flex min-h-11 cursor-pointer items-center gap-3 rounded-control px-2 text-sm text-fg hover:bg-subtle lg:min-h-9">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4.5 w-4.5 shrink-0 cursor-pointer accent-brand-600"
      />
      {label}
    </label>
  )
}

/** The sliding pill behind the list provides the selected background; the entry itself carries the colour. */
function CategoryButton({ active, onClick, count, children }: { active: boolean; onClick: () => void; count?: number; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'true' : undefined}
      className={cn(
        'flex min-h-11 w-full items-center justify-between gap-2 rounded-control px-2.5 text-left transition-colors duration-200 lg:min-h-9',
        active ? 'font-semibold text-selected-fg' : 'text-fg-muted hover:bg-subtle hover:text-fg active:bg-subtle',
      )}
    >
      {children}
      {count !== undefined && <span className={cn('text-xs tabular-nums', active ? 'text-selected-fg' : 'text-fg-subtle')}>{count}</span>}
    </button>
  )
}

function PriceRange({ min, max, onApply }: { min?: number; max?: number; onApply: (min?: number, max?: number) => void }) {
  const [low, setLow] = useState(min?.toString() ?? '')
  const [high, setHigh] = useState(max?.toString() ?? '')
  const toNumber = (value: string) => (value.trim() === '' ? undefined : Math.max(0, Number(value)))
  return (
    <form
      className="flex items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        const a = toNumber(low)
        const b = toNumber(high)
        if (a !== undefined && b !== undefined && a > b) onApply(b, a)
        else onApply(a, b)
      }}
    >
      <label className="min-w-0 flex-1 text-xs text-fg-muted">
        Min
        <Input type="number" inputMode="decimal" min={0} value={low} onChange={(e) => setLow(e.target.value)} placeholder="$0" className="mt-1" />
      </label>
      <label className="min-w-0 flex-1 text-xs text-fg-muted">
        Max
        <Input type="number" inputMode="decimal" min={0} value={high} onChange={(e) => setHigh(e.target.value)} placeholder="Any" className="mt-1" />
      </label>
      <Button type="submit" variant="outline" className="px-3.5">
        Apply
      </Button>
    </form>
  )
}
