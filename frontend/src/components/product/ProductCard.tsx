import { AnimatePresence, motion } from 'framer-motion'
import { Check, CircleAlert, LoaderCircle, Plus } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { ProductSummary } from '@/api/types'
import { useAddToCart, type AddState } from '@/hooks/useAddToCart'
import { usePulse } from '@/hooks/usePulse'
import { useWishlist } from '@/hooks/useWishlist'
import { cn } from '@/lib/cn'
import { duration, ease } from '@/lib/motion'
import { Price, Rating } from '../ui/Commerce'
import { Skeleton } from '../ui/Feedback'
import { StateSwap } from '../ui/StateSwap'
import { ProductImage } from './ProductImage'
import { WishlistHeart } from './WishlistHeart'

/** Grid columns and the matching `sizes`, so the browser picks the right rendition at every width. */
const GRID = {
  3: {
    cols: 'lg:grid-cols-3',
    sizes: '(min-width: 1280px) 296px, (min-width: 1024px) 21vw, (min-width: 640px) 30vw, calc(50vw - 22px)',
  },
  4: {
    cols: 'lg:grid-cols-4',
    sizes: '(min-width: 1280px) 286px, (min-width: 1024px) 22vw, (min-width: 640px) 30vw, calc(50vw - 22px)',
  },
} as const

const GRID_BASE = 'grid grid-cols-2 gap-x-3 gap-y-8 sm:grid-cols-3 sm:gap-x-5 lg:gap-x-6 lg:gap-y-10'
const CARD_WIDTHS = [320, 480, 640, 800] as const

interface ProductCardProps {
  product: ProductSummary
  sizes?: string
  /** First row above the fold: load the image eagerly with high priority. */
  priority?: boolean
}

/**
 * Cards have no entrance animation of their own: the photo fades in as it loads, and text is there at once. On a
 * mouse the photo zooms slightly and the quick-add control rises into view while the card is hovered or anything in
 * it has keyboard focus; on touch screens the control is always shown.
 */
export function ProductCard({ product, sizes = GRID[4].sizes, priority = false }: ProductCardProps) {
  const { isSaved, toggle } = useWishlist()
  const { state, add } = useAddToCart()
  const [heart, pulseHeart] = usePulse<HTMLSpanElement>(duration.toggle)
  const saved = isSaved(product.id)
  const soldOut = product.stockStatus === 'OUT_OF_STOCK'
  const href = `/products/${product.slug}`

  const toggleSaved = () => {
    // Grow when saving, dip when removing; nothing when the shopper is sent to sign in instead.
    if (toggle(product.id)) pulseHeart(saved ? 0.8 : 1.25)
  }

  return (
    <article className="group relative flex h-full flex-col">
      <div className="relative aspect-[4/5] overflow-hidden rounded-media bg-subtle">
        <Link to={href} tabIndex={-1} aria-hidden className={cn('absolute inset-0 block', soldOut && 'opacity-60 grayscale')}>
          <ProductImage
            src={product.imageUrl}
            alt=""
            width={480}
            widths={CARD_WIDTHS}
            sizes={sizes}
            priority={priority}
            className="transition-[opacity,scale] duration-300 ease-out group-hover:scale-[1.03]"
          />
        </Link>

        <div className="pointer-events-none absolute top-2.5 left-2.5 flex flex-col items-start gap-1.5">
          {product.discountPercent ? (
            <span className="rounded-md bg-rose-700 px-2 py-0.5 text-xs font-semibold text-white tabular-nums">
              −{product.discountPercent}%
            </span>
          ) : null}
          {soldOut && <span className="rounded-md bg-neutral-900/85 px-2 py-0.5 text-xs font-semibold text-white">Sold out</span>}
          {product.stockStatus === 'LOW_STOCK' && product.lowStockQuantity ? (
            <span className="rounded-md bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">
              Only {product.lowStockQuantity} left
            </span>
          ) : null}
        </div>

        <button
          type="button"
          onClick={toggleSaved}
          aria-pressed={saved}
          aria-label={saved ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
          className="group/heart absolute top-1 right-1 flex h-11 w-11 items-center justify-center rounded-control"
        >
          <span
            className={cn(
              'flex h-9 w-9 items-center justify-center rounded-control bg-white/95 shadow-soft ring-1 ring-black/5',
              'transition-[color,scale] duration-200 ease-out group-hover/heart:scale-105',
              saved ? 'text-brand-600' : 'text-neutral-800 group-hover/heart:text-brand-600',
            )}
          >
            <WishlistHeart ref={heart} saved={saved} className="h-4 w-4" />
          </span>
        </button>

        {!soldOut && <QuickAdd state={state} name={product.name} onAdd={() => void add(product.id, 1, product.name)} />}
      </div>

      <div className="mt-3 flex flex-1 flex-col">
        <p className="truncate text-eyebrow font-medium text-fg-subtle uppercase">{product.brand ?? product.category.name}</p>
        <h3 className="mt-1 line-clamp-2 text-sm leading-snug font-medium text-fg">
          <Link to={href} className="underline-offset-2 hover:underline">
            {product.name}
          </Link>
        </h3>
        {product.reviewCount > 0 && (
          <Rating value={product.averageRating} count={product.reviewCount} showValue className="mt-1.5" />
        )}
        <Price price={product.price} finalPrice={product.finalPrice} className="mt-auto pt-2" size="sm" />
      </div>
    </article>
  )
}

const QUICK_ICONS: Record<AddState, ReactNode> = {
  idle: <Plus className="h-4 w-4" />,
  adding: <LoaderCircle className="h-4 w-4 animate-spin" />,
  added: <Check className="h-4 w-4" />,
  failed: <CircleAlert className="h-4 w-4" />,
}
// The spinner shows progress, so the word stays "Add" while adding; the column is only as wide as "Added".
const QUICK_LABELS: Record<AddState, string> = { idle: 'Add', adding: 'Add', added: 'Added', failed: 'Retry' }

/**
 * A real button in the tab order. On a mouse it is revealed with the card, already showing "Add"; on touch screens
 * it is always visible as a compact "+" and opens up to show progress, "Added" or "Retry" after a tap. Between those
 * states it never changes size (see StateSwap), and while adding it uses aria-disabled so focus stays put.
 */
function QuickAdd({ state, name, onAdd }: { state: AddState; name: string; onAdd: () => void }) {
  const label = {
    idle: `Add ${name} to cart`,
    adding: `Adding ${name} to cart`,
    added: `Added ${name} to cart`,
    failed: `Couldn't add ${name} to cart. Try again`,
  }[state]
  const idle = state === 'idle'
  return (
    <button
      type="button"
      onClick={() => (idle || state === 'failed') && onAdd()}
      aria-label={label}
      aria-disabled={state === 'adding' || undefined}
      aria-busy={state === 'adding' || undefined}
      className={cn(
        'absolute right-2 bottom-2 flex h-11 min-w-11 items-center justify-center rounded-control px-3 text-sm font-medium shadow-raised ring-1 ring-black/5',
        'transition-[opacity,translate,background-color,color] duration-200 ease-out',
        idle &&
          'pointer-fine:translate-y-1.5 pointer-fine:opacity-0 pointer-fine:group-focus-within:translate-y-0 pointer-fine:group-focus-within:opacity-100 pointer-fine:group-hover:translate-y-0 pointer-fine:group-hover:opacity-100',
        idle && 'bg-white text-neutral-900 hover:bg-brand-600 hover:text-white',
        (state === 'adding' || state === 'added') && 'bg-brand-600 text-white',
        state === 'adding' && 'cursor-progress',
        state === 'failed' && 'bg-white text-rose-700 hover:bg-rose-50',
      )}
    >
      <StateSwap active={state} items={QUICK_ICONS} />
      {/* The text column opens from zero width with a grid transition, so the button grows smoothly on touch. */}
      <span
        className={cn(
          'grid transition-[grid-template-columns,margin] duration-200 ease-out pointer-fine:ml-1.5 pointer-fine:grid-cols-[1fr]',
          idle ? 'grid-cols-[0fr]' : 'ml-1.5 grid-cols-[1fr]',
        )}
      >
        <span className="overflow-hidden">
          <StateSwap active={state} items={QUICK_LABELS} />
        </span>
      </span>
    </button>
  )
}

interface GridProps {
  products: ProductSummary[]
  columns?: 3 | 4
  /** How many leading cards are above the fold. */
  priorityCount?: number
  /**
   * For results that change in place (filters, sorting, removing from a wishlist): cards that stay glide to their
   * new place, new ones fade in and removed ones fade out. Nothing animates on the first render.
   */
  animateChanges?: boolean
  className?: string
}

const resultTransition = {
  duration: duration.results,
  ease: ease.out,
  layout: { duration: duration.results, ease: ease.inOut },
}

export function ProductGrid({ products, columns = 4, priorityCount = 0, animateChanges = false, className }: GridProps) {
  const preset = GRID[columns]
  const card = (product: ProductSummary, index: number) => (
    <ProductCard product={product} sizes={preset.sizes} priority={index < priorityCount} />
  )
  if (!animateChanges) {
    return (
      <div className={cn(GRID_BASE, preset.cols, className)}>
        {products.map((product, index) => (
          <div key={product.id} className="min-w-0">
            {card(product, index)}
          </div>
        ))}
      </div>
    )
  }
  return (
    // popLayout lifts leaving cards out of the grid at once, so the remaining ones can move while they fade.
    <div className={cn(GRID_BASE, preset.cols, 'relative', className)}>
      <AnimatePresence initial={false} mode="popLayout">
        {products.map((product, index) => (
          <motion.div
            key={product.id}
            layout="position"
            className="min-w-0"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.15, ease: ease.in } }}
            transition={resultTransition}
          >
            {card(product, index)}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}

/** Mirrors ProductCard: 4:5 image, brand, two-line name, rating, price. */
export function ProductGridSkeleton({ count = 8, columns = 4, className }: { count?: number; columns?: 3 | 4; className?: string }) {
  return (
    <div className={cn(GRID_BASE, GRID[columns].cols, className)} aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <div key={i}>
          <Skeleton className="aspect-[4/5] rounded-media" />
          <Skeleton className="mt-3 h-3 w-16" />
          <Skeleton className="mt-2 h-3.5 w-full" />
          <Skeleton className="mt-1.5 h-3.5 w-2/3" />
          <Skeleton className="mt-3 h-4 w-14" />
        </div>
      ))}
    </div>
  )
}
