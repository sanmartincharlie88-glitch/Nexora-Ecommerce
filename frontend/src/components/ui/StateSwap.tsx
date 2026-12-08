import { AnimatePresence, motion } from 'framer-motion'
import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { feedbackTransition } from '@/lib/motion'

interface StateSwapProps<K extends string> {
  active: K
  items: Record<K, ReactNode>
  className?: string
  /** Layout of each item's contents (icon + text). */
  itemClassName?: string
}

/**
 * Shows one of several labels in the same box. Every label is also laid out invisibly underneath, so the box is
 * always as large as the largest one and a control never changes size when its state changes. The new label rises
 * in as the old one rises out; a change mid-way retargets the animation instead of queueing it. With reduced motion
 * only the cross-fade remains.
 *
 * Text items are keyed by their text, so two states that share a label (the same word with a different icon beside
 * it) do not animate between themselves.
 *
 * The labels are presentational: give the control itself an accessible name for each state.
 */
export function StateSwap<K extends string>({ active, items, className, itemClassName = 'gap-2' }: StateSwapProps<K>) {
  const item = cn('flex items-center justify-center whitespace-nowrap', itemClassName)
  const current = items[active]
  return (
    <span className={cn('relative inline-grid', className)} aria-hidden>
      {(Object.keys(items) as K[]).map((key) => (
        <span key={key} className={cn(item, 'invisible col-start-1 row-start-1')}>
          {items[key]}
        </span>
      ))}
      <AnimatePresence initial={false}>
        <motion.span
          key={typeof current === 'string' ? current : active}
          className={cn(item, 'absolute inset-0')}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={feedbackTransition}
        >
          {current}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}
