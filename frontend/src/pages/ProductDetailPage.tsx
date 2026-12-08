import { useQuery } from '@tanstack/react-query'
import { Check, ChevronRight, CircleAlert, LoaderCircle, RotateCcw, ShieldCheck, ShoppingBag, Truck, ZoomIn } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { Link, useParams } from 'react-router'
import { problemOf } from '@/api/client'
import { catalog } from '@/api/endpoints'
import type { ProductDetail } from '@/api/types'
import { ImageLightbox, type LightboxImage } from '@/components/product/ImageLightbox'
import { ProductGrid } from '@/components/product/ProductCard'
import { ProductImage } from '@/components/product/ProductImage'
import { ProductReviews } from '@/components/product/Reviews'
import { WishlistHeart } from '@/components/product/WishlistHeart'
import { Button, ButtonLink } from '@/components/ui/Button'
import { Price, QuantityStepper, Rating } from '@/components/ui/Commerce'
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback'
import { StateSwap } from '@/components/ui/StateSwap'
import { Availability } from '@/components/ui/StatusBadge'
import { useAddToCart, type AddState } from '@/hooks/useAddToCart'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { usePulse } from '@/hooks/usePulse'
import { useWishlist } from '@/hooks/useWishlist'
import { cn } from '@/lib/cn'
import { duration } from '@/lib/motion'

export function ProductDetailPage() {
  const { slug = '' } = useParams()
  const product = useQuery({ queryKey: ['product', slug], queryFn: () => catalog.product(slug) })
  useDocumentTitle(product.data?.name)

  if (product.isPending) return <DetailSkeleton />
  if (product.isError) {
    if (problemOf(product.error)?.status === 404) {
      return (
        <div className="container-page py-24">
          <EmptyState
            title="We couldn't find that product"
            description="It may have been removed or the link is out of date."
            action={<ButtonLink to="/products">Browse products</ButtonLink>}
          />
        </div>
      )
    }
    return (
      <div className="container-page py-24">
        <ErrorState onRetry={() => void product.refetch()} />
      </div>
    )
  }
  // Keyed so local state (selected image, quantity) resets when navigating between products.
  return <ProductView key={product.data.id} product={product.data} />
}

const BENEFITS = [
  { icon: Truck, text: 'Free standard shipping on orders over $75' },
  { icon: RotateCcw, text: '30-day returns on unused items' },
  { icon: ShieldCheck, text: 'Secure checkout with Stripe' },
] as const

function ProductView({ product }: { product: ProductDetail }) {
  const { isSaved, toggle } = useWishlist()
  const { state, add } = useAddToCart()
  const [heart, pulseHeart] = usePulse<HTMLSpanElement>(duration.toggle)
  const [imageIndex, setImageIndex] = useState(0)
  const [zoomOpen, setZoomOpen] = useState(false)
  const [quantity, setQuantity] = useState(1)
  const purchase = useRef<HTMLDivElement>(null)
  const barVisible = usePurchaseBar(purchase)
  const related = useQuery({ queryKey: ['related', product.id], queryFn: () => catalog.related(product.id), staleTime: 300_000 })

  const images: LightboxImage[] = product.images
    .filter((image) => image.url)
    .map((image) => ({ id: image.id, url: image.url, alt: image.altText ?? product.name }))
  const current = images[Math.min(imageIndex, images.length - 1)]
  const soldOut = product.stockStatus === 'OUT_OF_STOCK' || product.maxPurchasableQuantity === 0
  const saved = isSaved(product.id)
  const addToCart = () => void add(product.id, quantity, product.name)
  const toggleSaved = () => {
    if (toggle(product.id)) pulseHeart(saved ? 0.8 : 1.25)
  }

  return (
    <div className="container-page pt-3 sm:pt-5">
      <nav aria-label="Breadcrumb" className="mb-3 text-sm text-fg-muted sm:mb-5">
        <ol className="flex min-w-0 items-center gap-1">
          <li className="shrink-0">
            <Link to="/products" className="inline-flex min-h-8 items-center hover:text-fg">
              Shop
            </Link>
          </li>
          <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden />
          <li className="shrink-0">
            <Link to={`/products?category=${product.category.slug}`} className="inline-flex min-h-8 items-center hover:text-fg">
              {product.category.name}
            </Link>
          </li>
          <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden />
          <li aria-current="page" className="min-w-0 truncate text-fg">
            {product.name}
          </li>
        </ol>
      </nav>

      <div className="grid gap-8 lg:grid-cols-2 lg:gap-14 xl:gap-16">
        {/* Gallery: fixed square frame, so nothing moves while images load. */}
        <div className="flex flex-col gap-3 sm:flex-row-reverse sm:gap-4 lg:sticky lg:top-24 lg:self-start">
          <div className="relative aspect-square min-w-0 flex-1 overflow-hidden rounded-media bg-subtle">
            {current ? (
              <button
                type="button"
                onClick={() => setZoomOpen(true)}
                aria-haspopup="dialog"
                aria-label={`Zoom image ${imageIndex + 1} of ${images.length}: ${current.alt}`}
                className="group absolute inset-0 block h-full w-full cursor-zoom-in focus-visible:outline-offset-[-3px]"
              >
                <ProductImage
                  key={current.id}
                  src={current.url}
                  alt=""
                  priority
                  width={960}
                  widths={[480, 720, 960, 1200, 1600]}
                  sizes="(min-width: 1280px) 520px, (min-width: 1024px) 40vw, (min-width: 640px) calc(100vw - 9rem), 100vw"
                />
                <span
                  className="absolute right-3 bottom-3 flex h-9 items-center gap-1.5 rounded-control bg-surface/95 px-3 text-xs font-medium text-fg shadow-raised ring-1 ring-black/5 transition group-hover:bg-surface"
                  aria-hidden
                >
                  <ZoomIn className="h-4 w-4" />
                  Zoom
                </span>
              </button>
            ) : (
              <ProductImage src={null} alt={product.name} />
            )}
            {product.discountPercent ? (
              <span className="pointer-events-none absolute top-3 left-3 rounded-md bg-rose-700 px-2.5 py-1 text-sm font-semibold text-white">
                Save {product.discountPercent}%
              </span>
            ) : null}
          </div>
          {images.length > 1 && (
            <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto p-1 sm:mx-0 sm:flex-col sm:overflow-visible sm:p-0" role="group" aria-label="Product images">
              {images.map((image, index) => (
                <button
                  key={image.id}
                  type="button"
                  aria-pressed={index === imageIndex}
                  aria-label={`Show image ${index + 1} of ${images.length}`}
                  onClick={() => setImageIndex(index)}
                  className={cn(
                    'relative h-16 w-16 shrink-0 overflow-hidden rounded-control bg-subtle ring-2 transition sm:h-20 sm:w-20',
                    index === imageIndex ? 'ring-fg' : 'ring-transparent hover:ring-line',
                  )}
                >
                  <ProductImage src={image.url} alt="" width={160} inset="sm" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Purchase panel: identity, then price and availability, then the purchase controls and what backs them. */}
        <div className="min-w-0 lg:py-2">
          {product.brand && <p className="text-eyebrow font-semibold text-fg-muted uppercase">{product.brand}</p>}
          <h1 className="mt-2 text-title font-semibold text-fg">{product.name}</h1>
          {product.shortDescription && <p className="mt-2 text-base text-fg-muted sm:text-lg">{product.shortDescription}</p>}
          <div className="mt-3">
            {product.reviewCount > 0 ? (
              <a href="#reviews" className="inline-flex min-h-8 items-center gap-2 text-sm underline-offset-2 hover:underline">
                <Rating value={product.averageRating} size="md" />
                <span className="text-fg-muted">
                  {product.averageRating.toFixed(1)} · {product.reviewCount} {product.reviewCount === 1 ? 'review' : 'reviews'}
                </span>
              </a>
            ) : (
              <span className="text-sm text-fg-muted">No reviews yet</span>
            )}
          </div>

          <div className="mt-6 border-t border-line pt-6">
            <Price price={product.price} finalPrice={product.finalPrice} size="lg" showSavings />
            <Availability status={product.stockStatus} quantity={product.lowStockQuantity} className="mt-3" />
          </div>

          <div ref={purchase} className="mt-6 space-y-3">
            {!soldOut && (
              <div className="flex items-center gap-3">
                <span className="text-sm font-medium text-fg" aria-hidden>
                  Quantity
                </span>
                <QuantityStepper value={quantity} onChange={setQuantity} max={product.maxPurchasableQuantity} label="Quantity" />
              </div>
            )}
            <div className="flex gap-3">
              <AddToCartButton state={state} soldOut={soldOut} onAdd={addToCart} className="h-12 flex-1 text-base" />
              <Button
                size="lg"
                variant="outline"
                className={cn('w-12 shrink-0 px-0 duration-200', saved && 'border-selected-line bg-selected text-selected-fg hover:bg-selected')}
                onClick={toggleSaved}
                aria-pressed={saved}
                aria-label={saved ? 'Remove from wishlist' : 'Save to wishlist'}
              >
                <WishlistHeart ref={heart} saved={saved} className="h-5 w-5" />
              </Button>
            </div>
          </div>

          <ul className="mt-6 space-y-2.5 text-sm text-fg-muted">
            {BENEFITS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3">
                <Icon className="h-4 w-4 shrink-0 text-fg" aria-hidden />
                {text}
              </li>
            ))}
          </ul>

          <div className="mt-8 border-t border-line pt-8">
            <h2 className="text-lg font-semibold text-fg">About this product</h2>
            <p className="mt-3 leading-relaxed whitespace-pre-line text-fg-muted">{product.description}</p>
          </div>

          {product.specifications.length > 0 && (
            <div className="mt-8">
              <h2 className="text-lg font-semibold text-fg">Specifications</h2>
              <dl className="mt-3 divide-y divide-line border-y border-line text-sm">
                {product.specifications.map((spec) => (
                  <div key={spec.name} className="grid grid-cols-[minmax(0,9rem)_1fr] gap-4 py-3 sm:grid-cols-[minmax(0,11rem)_1fr]">
                    <dt className="text-fg-muted">{spec.name}</dt>
                    <dd className="font-medium text-fg">{spec.value}</dd>
                  </div>
                ))}
                <div className="grid grid-cols-[minmax(0,9rem)_1fr] gap-4 py-3 sm:grid-cols-[minmax(0,11rem)_1fr]">
                  <dt className="text-fg-muted">SKU</dt>
                  <dd className="font-mono text-xs leading-5 text-fg">{product.sku}</dd>
                </div>
              </dl>
            </div>
          )}

          <p className="mt-5 flex items-start gap-2 text-xs text-fg-muted">
            <Check className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden /> Prices include all discounts. Taxes, if any, are shown at
            checkout.
          </p>
        </div>
      </div>

      <div id="reviews" className="mt-section scroll-mt-20 border-t border-line pt-section">
        <ProductReviews productId={product.id} productName={product.name} />
      </div>

      {(related.data?.length ?? 0) > 0 && (
        <section className="mt-section border-t border-line pt-section">
          <h2 className="text-heading font-semibold text-fg">You may also like</h2>
          <ProductGrid products={related.data!.slice(0, 4)} className="mt-6" />
        </section>
      )}

      <ImageLightbox
        open={zoomOpen}
        images={images}
        index={imageIndex}
        onIndexChange={setImageIndex}
        onClose={() => setZoomOpen(false)}
        productName={product.name}
      />

      <MobilePurchaseBar product={product} visible={barVisible}>
        <AddToCartButton state={state} soldOut={soldOut} onAdd={addToCart} className="h-11 shrink-0 px-5" productName={product.name} />
      </MobilePurchaseBar>
    </div>
  )
}

const CART_LABELS: Record<AddState, ReactNode> = {
  idle: (
    <>
      <ShoppingBag className="h-4 w-4" /> Add to cart
    </>
  ),
  adding: (
    <>
      <LoaderCircle className="h-4 w-4 animate-spin" /> Adding…
    </>
  ),
  added: (
    <>
      <Check className="h-4 w-4" /> Added
    </>
  ),
  failed: (
    <>
      <CircleAlert className="h-4 w-4" /> Try again
    </>
  ),
}
const CART_NAMES: Record<AddState, string> = {
  idle: 'Add to cart',
  adding: 'Adding to cart',
  added: 'Added to cart',
  failed: "Couldn't add to cart. Try again",
}

/**
 * The purchase action. Its label changes in place without changing the button's size (see StateSwap): progress
 * while adding, a tick and "Added" on success, "Try again" after a failure (the toast says why). While adding it
 * stays focusable (aria-disabled, not disabled) so keyboard focus is not lost.
 */
function AddToCartButton({
  state,
  soldOut,
  onAdd,
  className,
  productName,
}: {
  state: AddState
  soldOut: boolean
  onAdd: () => void
  className?: string
  /** Added to the accessible name where the product is not otherwise named (the mobile purchase bar). */
  productName?: string
}) {
  if (soldOut) {
    // Neutral rather than a faded purchase colour: it reads as a state, not as a broken button.
    return (
      <Button variant="outline" disabled className={cn(className, 'bg-subtle text-fg-muted disabled:opacity-100')}>
        Sold out
      </Button>
    )
  }
  return (
    <Button
      className={cn(className, 'aria-disabled:cursor-progress aria-disabled:opacity-100')}
      onClick={() => (state === 'idle' || state === 'failed') && onAdd()}
      aria-disabled={state === 'adding' || undefined}
      aria-busy={state === 'adding' || undefined}
      aria-label={productName ? `${CART_NAMES[state]}: ${productName}` : CART_NAMES[state]}
    >
      <StateSwap active={state} items={CART_LABELS} />
    </Button>
  )
}

/** True once the original purchase controls have scrolled up out of view (below the sticky header). */
function usePurchaseBar(target: RefObject<HTMLElement | null>) {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const element = target.current
    if (!element || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      ([entry]) => setVisible(!entry.isIntersecting && entry.boundingClientRect.top < 0),
      { rootMargin: '-56px 0px 0px 0px' },
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [target])

  // Lets the page reserve room for the bar and lifts toasts above it (see styles/index.css).
  useEffect(() => {
    document.documentElement.dataset.purchaseBar = visible ? 'visible' : 'hidden'
  }, [visible])
  useEffect(() => () => void delete document.documentElement.dataset.purchaseBar, [])

  return visible
}

function MobilePurchaseBar({ product, visible, children }: { product: ProductDetail; visible: boolean; children: ReactNode }) {
  return (
    // Slides and fades in (250 ms, easing out) and leaves a little faster (200 ms, easing in). It sits below the
    // header, drawers and dialogs (z-30), the page reserves room for it, and toasts move above it (index.css).
    <div
      className={cn(
        'fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 backdrop-blur-xl transition-[translate,opacity] lg:hidden',
        visible ? 'translate-y-0 opacity-100 duration-250 ease-out' : 'pointer-events-none translate-y-full opacity-0 duration-200 ease-in',
      )}
      inert={!visible}
      aria-hidden={!visible || undefined}
    >
      <div className="container-page flex items-center gap-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-fg">{product.name}</p>
          <Price price={product.price} finalPrice={product.finalPrice} size="sm" />
        </div>
        {children}
      </div>
    </div>
  )
}

/** Mirrors the loaded layout: breadcrumb, square gallery, then identity, price, controls and benefits. */
function DetailSkeleton() {
  return (
    // At least a screen tall, so the footer never flashes into view before the product arrives.
    <div className="container-page min-h-dvh pt-3 sm:pt-5" aria-busy="true" aria-label="Loading product">
      <Skeleton className="mb-3 h-5 w-56 sm:mb-5" />
      <div className="grid gap-8 lg:grid-cols-2 lg:gap-14 xl:gap-16">
        <Skeleton className="aspect-square rounded-media" />
        <div className="lg:py-2">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="mt-3 h-9 w-3/4" />
          <Skeleton className="mt-3 h-5 w-2/3" />
          <Skeleton className="mt-4 h-4 w-40" />
          <div className="mt-6 border-t border-line pt-6">
            <Skeleton className="h-9 w-32" />
            <Skeleton className="mt-3 h-4 w-24" />
          </div>
          <Skeleton className="mt-6 h-11 w-44 rounded-control" />
          <div className="mt-3 flex gap-3">
            <Skeleton className="h-12 flex-1 rounded-control" />
            <Skeleton className="h-12 w-12 rounded-control" />
          </div>
          <div className="mt-6 space-y-3">
            <Skeleton className="h-4 w-72 max-w-full" />
            <Skeleton className="h-4 w-56" />
            <Skeleton className="h-4 w-48" />
          </div>
        </div>
      </div>
    </div>
  )
}
