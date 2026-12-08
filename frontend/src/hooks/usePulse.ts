import { useReducedMotion } from 'framer-motion'
import { useCallback, useRef } from 'react'
import { duration as durations, ease } from '@/lib/motion'

/**
 * A one-off scale pulse on an element, for feedback that should not change layout (a badge, an icon). It uses the
 * browser's Web Animations API rather than a Framer Motion component: the element is not otherwise animated, and
 * this keeps Framer's imperative animation engine out of the bundle. Calling it again mid-pulse restarts from the
 * current scale, so rapid repeats never stack. Skipped with reduced motion: the state change it accompanies (a new
 * count, a filled heart) is already visible.
 */
export function usePulse<T extends HTMLElement = HTMLElement>(duration: number = durations.feedback) {
  const ref = useRef<T>(null)
  const running = useRef<Animation | null>(null)
  const reduceMotion = useReducedMotion()

  const pulse = useCallback(
    (peak: number, delay = 0) => {
      const element = ref.current
      if (reduceMotion || !element || typeof element.animate !== 'function') return
      const from = getComputedStyle(element).transform
      const easing = `cubic-bezier(${ease.out.join(', ')})` // per segment: out to the peak, then settle back
      running.current?.cancel()
      running.current = element.animate(
        [
          { transform: from === 'none' ? 'scale(1)' : from, easing },
          { transform: `scale(${peak})`, offset: 0.4, easing },
          { transform: 'scale(1)' },
        ],
        { duration: duration * 1000, delay: delay * 1000 },
      )
    },
    [duration, reduceMotion],
  )

  return [ref, pulse] as const
}
