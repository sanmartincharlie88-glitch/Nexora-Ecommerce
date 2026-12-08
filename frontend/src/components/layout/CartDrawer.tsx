import { AnimatePresence, motion } from 'framer-motion'
import { Check, CircleCheck, ShoppingBag, Trash } from 'lucide-react'
import { Link } from 'react-router'
import { useCart } from '@/hooks/useCart'
import { cn } from '@/lib/cn'
import { formatMoney } from '@/lib/format'
import { duration, ease } from '@/lib/motion'
import { ProductImage } from '../product/ProductImage'
import { ButtonLink } from '../ui/Button'
import { QuantityStepper } from '../ui/Commerce'
import { EmptyState } from '../ui/Feedback'
import { Sheet } from '../ui/Overlay'

export function CartDrawer() {
  const { quote, drawerOpen, lastAdded, closeDrawer, setQuantity, remove, count } = useCart()
  const items = quote?.items ?? []
  return (
    <Sheet
      open={drawerOpen}
      onClose={closeDrawer}
      title={`Your cart (${count})`}
      description={
        lastAdded && (
          <p className="flex items-center gap-2 text-sm text-fg">
            <CircleCheck className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
            <span className="min-w-0 truncate">
              <span className="font-medium">{lastAdded}</span> added to your cart
            </span>
          </p>
        )
      }
      footer={
        items.length > 0 &&
        quote && (
          <div className="space-y-4">
            <FreeShippingProgress remaining={quote.amountToFreeShipping} threshold={quote.freeShippingThreshold} />
            <div className="flex items-center justify-between text-base font-semibold">
              <span>Subtotal</span>
              <span className="tabular-nums">{formatMoney(quote.subtotal - quote.discount)}</span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <ButtonLink to="/cart" variant="outline" onClick={closeDrawer}>
                View cart
              </ButtonLink>
              <ButtonLink to="/checkout" onClick={closeDrawer}>
                Checkout
              </ButtonLink>
            </div>
          </div>
        )
      }
    >
      {items.length === 0 ? (
        <EmptyState
          icon={<ShoppingBag className="h-6 w-6" />}
          title="Your cart is empty"
          description="Discover something you'll love."
          action={
            <ButtonLink to="/products" onClick={closeDrawer}>
              Start shopping
            </ButtonLink>
          }
        />
      ) : (
        <ul className="divide-y divide-line">
          {items.map((line) => (
            <li key={line.id ?? line.productId} className="flex gap-4 py-4 first:pt-0">
              <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-control bg-subtle">
                <ProductImage src={line.imageUrl} alt="" width={160} inset="sm" />
              </div>
              <div className="flex min-w-0 flex-1 flex-col">
                <div className="flex justify-between gap-2">
                  {line.slug ? (
                    <Link to={`/products/${line.slug}`} onClick={closeDrawer} className="truncate text-sm font-medium hover:underline">
                      {line.name}
                    </Link>
                  ) : (
                    <span className="truncate text-sm font-medium">{line.name}</span>
                  )}
                  <span className="text-sm font-medium tabular-nums">{formatMoney(line.lineTotal)}</span>
                </div>
                {line.issue && <p className="mt-0.5 text-xs font-medium text-rose-700 dark:text-rose-400">{line.issue}</p>}
                <div className="mt-auto flex items-center justify-between pt-2">
                  <QuantityStepper
                    size="sm"
                    value={line.quantity}
                    max={Math.max(line.maxQuantity, line.quantity)}
                    onChange={(q) => void setQuantity(line, q)}
                    label={`Quantity of ${line.name}`}
                  />
                  <button
                    type="button"
                    onClick={() => void remove(line)}
                    className="-mr-2 flex h-11 w-11 items-center justify-center rounded-control text-fg-muted hover:bg-subtle hover:text-rose-700 dark:hover:text-rose-400"
                    aria-label={`Remove ${line.name}`}
                  >
                    <Trash className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  )
}

/**
 * Progress towards free standard shipping, from the server's own figures (amount still to spend and threshold), so
 * it always agrees with the totals. The bar eases to each new total. Crossing the threshold fills it, turns it green
 * and swaps the message for a confirmation whose tick pops in once; on first render nothing animates. The message is
 * a polite live region, so changes are announced, and the bar reports money rather than a bare percentage.
 */
export function FreeShippingProgress({ remaining, threshold }: { remaining: number; threshold: number }) {
  const reached = remaining <= 0
  const spent = Math.max(0, threshold - Math.max(0, remaining))
  const progress = threshold > 0 ? Math.min(100, (spent / threshold) * 100) : 100
  const message = { duration: duration.progress, ease: ease.out }
  return (
    <div>
      <div className="relative mb-2 text-sm" role="status">
        <AnimatePresence initial={false} mode="popLayout">
          {reached ? (
            <motion.p
              key="reached"
              className="flex items-center gap-2 font-medium text-emerald-700 dark:text-emerald-400"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, transition: { duration: 0.15 } }}
              transition={{ ...message, delay: 0.15 }}
            >
              <motion.span
                className="inline-flex"
                initial={{ scale: 0.4 }}
                animate={{ scale: [0.4, 1.15, 1] }}
                transition={{ ...message, delay: 0.15, times: [0, 0.6, 1] }}
              >
                <Check className="h-4 w-4" aria-hidden />
              </motion.span>
              You've unlocked free standard shipping.
            </motion.p>
          ) : (
            <motion.p
              key="progress"
              className="text-fg-muted"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, transition: { duration: 0.15 } }}
              transition={message}
            >
              Add <span className="font-semibold text-fg">{formatMoney(remaining)}</span> for free standard shipping.
            </motion.p>
          )}
        </AnimatePresence>
      </div>
      <div
        className="h-1.5 overflow-hidden rounded-full bg-subtle"
        role="progressbar"
        aria-label="Progress towards free shipping"
        aria-valuemin={0}
        aria-valuemax={threshold}
        aria-valuenow={Math.min(spent, threshold)}
        aria-valuetext={reached ? 'Free standard shipping unlocked' : `${formatMoney(spent)} of ${formatMoney(threshold)}`}
      >
        <div
          className={cn('h-full rounded-full transition-[width,background-color] duration-350 ease-out', reached ? 'bg-emerald-600' : 'bg-brand-600')}
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  )
}
