import { ArrowRight, Lock, ShoppingBag, Trash } from 'lucide-react'
import { Link } from 'react-router'
import { FreeShippingProgress } from '@/components/layout/CartDrawer'
import { CouponForm, Totals } from '@/components/checkout/Summary'
import { ProductImage } from '@/components/product/ProductImage'
import { Button, ButtonLink } from '@/components/ui/Button'
import { QuantityStepper } from '@/components/ui/Commerce'
import { Alert, EmptyState, Skeleton } from '@/components/ui/Feedback'
import { useAuth } from '@/hooks/useAuth'
import { useCart } from '@/hooks/useCart'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { cn } from '@/lib/cn'
import { formatMoney } from '@/lib/format'

export function CartPage() {
  useDocumentTitle('Your cart')
  const { quote, isLoading, isUpdating, setQuantity, remove } = useCart()
  const { status } = useAuth()

  if (isLoading) {
    return (
      <div className="container-page pt-6 sm:pt-8" aria-busy="true" aria-label="Loading your cart">
        <Skeleton className="h-9 w-44" />
        <div className="mt-6 grid items-start gap-8 lg:mt-8 lg:grid-cols-[1fr_24rem] lg:gap-10">
          <div className="divide-y divide-line border-y border-line">
            {[0, 1].map((i) => (
              <div key={i} className="flex gap-4 py-5 sm:gap-5 sm:py-6">
                <Skeleton className="h-24 w-24 shrink-0 rounded-media sm:h-32 sm:w-32" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-4 w-20" />
                  <Skeleton className="mt-6 h-11 w-36 rounded-control" />
                </div>
              </div>
            ))}
          </div>
          <Skeleton className="h-80 rounded-panel" />
        </div>
      </div>
    )
  }

  if (!quote || quote.items.length === 0) {
    return (
      <div className="container-page py-24">
        <EmptyState
          icon={<ShoppingBag className="h-6 w-6" />}
          title="Your cart is empty"
          description="Looks like you haven't added anything yet."
          action={<ButtonLink to="/products">Start shopping</ButtonLink>}
        />
      </div>
    )
  }

  const hasIssues = quote.items.some((line) => line.issue)

  return (
    <div className="container-page pt-6 sm:pt-8">
      <h1 className="text-title font-semibold text-fg">Your cart</h1>
      <div className="mt-6 grid items-start gap-8 lg:mt-8 lg:grid-cols-[1fr_24rem] lg:gap-10">
        <section aria-label="Cart items">
          {hasIssues && (
            <Alert tone="warning" title="Some items need your attention" className="mb-6">
              Availability changed for one or more items. Adjust the quantities below to continue.
            </Alert>
          )}
          <ul className={cn('divide-y divide-line border-y border-line', isUpdating && 'opacity-70 transition-opacity')}>
            {quote.items.map((line) => (
              <li key={line.id ?? line.productId} className="flex gap-4 py-5 sm:gap-5 sm:py-6">
                <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-media bg-subtle sm:h-32 sm:w-32">
                  <ProductImage src={line.imageUrl} alt="" width={256} inset="sm" />
                </div>
                <div className="flex min-w-0 flex-1 flex-col">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      {line.slug ? (
                        <Link to={`/products/${line.slug}`} className="font-medium hover:underline">
                          {line.name}
                        </Link>
                      ) : (
                        <span className="font-medium">{line.name}</span>
                      )}
                      <p className="mt-1 text-sm text-fg-muted tabular-nums">
                        {formatMoney(line.unitPrice)}
                        {line.originalPrice && line.originalPrice > line.unitPrice && (
                          <span className="ml-2 text-fg-subtle line-through">{formatMoney(line.originalPrice)}</span>
                        )}
                      </p>
                      {line.issue && <p className="mt-1 text-sm font-medium text-rose-700 dark:text-rose-400">{line.issue}</p>}
                    </div>
                    <p className="font-semibold tabular-nums">{formatMoney(line.lineTotal)}</p>
                  </div>
                  <div className="mt-auto flex items-center justify-between pt-4">
                    <QuantityStepper
                      value={line.quantity}
                      max={Math.max(line.maxQuantity, line.quantity)}
                      disabled={!line.available}
                      onChange={(quantity) => void setQuantity(line, quantity)}
                      label={`Quantity of ${line.name}`}
                    />
                    <button
                      type="button"
                      onClick={() => void remove(line)}
                      className="-mr-3 inline-flex h-11 items-center gap-1.5 rounded-control px-3 text-sm text-fg-muted hover:bg-subtle hover:text-rose-700 dark:hover:text-rose-400"
                      aria-label={`Remove ${line.name}`}
                    >
                      <Trash className="h-4 w-4" aria-hidden /> Remove
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <Link to="/products" className="mt-4 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-fg-muted underline-offset-2 hover:text-fg hover:underline">
            Continue shopping
          </Link>
        </section>

        <aside className="space-y-6 rounded-panel border border-line bg-surface p-5 sm:p-6 lg:sticky lg:top-24" aria-label="Order summary">
          <h2 className="text-lg font-semibold">Order summary</h2>
          <FreeShippingProgress remaining={quote.amountToFreeShipping} threshold={quote.freeShippingThreshold} />
          <CouponForm quote={quote} />
          <Totals quote={quote} />
          {quote.checkoutReady ? (
            <ButtonLink to="/checkout" size="lg" className="w-full flex-row-reverse" icon={<ArrowRight className="h-4 w-4" aria-hidden />}>
              {status === 'authenticated' ? 'Checkout' : 'Sign in to checkout'}
            </ButtonLink>
          ) : (
            // A link cannot be disabled for keyboard users, so an unavailable checkout is a disabled button.
            <Button size="lg" className="w-full" disabled>
              {status === 'authenticated' ? 'Checkout' : 'Sign in to checkout'}
            </Button>
          )}
          <p className="flex items-center justify-center gap-1.5 text-xs text-fg-muted">
            <Lock className="h-3.5 w-3.5" aria-hidden /> Payments are processed securely by Stripe.
          </p>
        </aside>
      </div>
    </div>
  )
}
