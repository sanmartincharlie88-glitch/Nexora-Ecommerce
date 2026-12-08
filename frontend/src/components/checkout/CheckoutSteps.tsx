import { Check } from 'lucide-react'
import { cn } from '@/lib/cn'

const CHECKOUT_STEPS = ['Cart', 'Address', 'Delivery', 'Review', 'Payment', 'Confirmation'] as const

export function CheckoutSteps({ current, onSelect }: { current: number; onSelect?: (index: number) => void }) {
  return (
    <nav aria-label="Checkout progress">
      <ol className="flex items-center gap-1 overflow-x-auto pb-1 text-xs font-medium sm:gap-2 sm:text-sm">
        {CHECKOUT_STEPS.map((label, index) => {
          const done = index < current
          const active = index === current
          const clickable = done && onSelect && index < 4
          return (
            <li key={label} className="flex shrink-0 items-center gap-1 sm:gap-2">
              <button
                type="button"
                disabled={!clickable}
                onClick={() => clickable && onSelect(index)}
                aria-current={active ? 'step' : undefined}
                className={cn(
                  'flex items-center gap-2 rounded-full py-1 pr-3 pl-1 transition',
                  active && 'bg-subtle text-fg',
                  done && 'text-fg',
                  !done && !active && 'text-fg-subtle',
                  clickable && 'hover:bg-subtle',
                )}
              >
                <span
                  className={cn(
                    'flex h-6 w-6 items-center justify-center rounded-full text-xs',
                    done ? 'bg-brand-600 text-white' : active ? 'bg-fg text-canvas' : 'border border-line',
                  )}
                >
                  {done ? <Check className="h-3.5 w-3.5" /> : index + 1}
                </span>
                {label}
              </button>
              {index < CHECKOUT_STEPS.length - 1 && <span className="h-px w-3 bg-line sm:w-6" aria-hidden />}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
