import type { Transition } from 'framer-motion'

/**
 * Nexora's motion language: quick, subtle and consistent. Framer Motion uses these values directly; CSS
 * transitions use the matching `ease-out` / `ease-in` tokens in styles/index.css and Tailwind `duration-*` classes
 * with the millisecond values noted below, so the two never drift apart.
 *
 * Reduced motion: <MotionConfig reducedMotion="user"> (App.tsx) turns transform and layout animations into
 * immediate changes while opacity still fades, and the CSS block in index.css does the same for transitions.
 */
export const ease = {
  /** Fast start, soft landing. Entrances, reveals, feedback. CSS: ease-out. */
  out: [0.22, 1, 0.36, 1],
  /** Leaving the screen. CSS: ease-in. */
  in: [0.4, 0, 1, 1],
  /** Moving between two resting positions (results reordering). */
  inOut: [0.65, 0, 0.35, 1],
} as const

/** Seconds. */
export const duration = {
  /** Wishlist heart fill and pulse. CSS duration-200. */
  toggle: 0.2,
  /** Add-to-cart label changes and the cart badge pulse. */
  feedback: 0.22,
  /** Navigation underline and selected-category pill. CSS duration-200. */
  indicator: 0.2,
  /** Catalogue results fading and moving after a filter or sort change. */
  results: 0.22,
  /** Product-card image zoom and quick-add reveal. CSS duration-300 / duration-200. */
  reveal: 0.25,
  /** Mobile purchase bar. CSS duration-250 in, duration-200 out. */
  bar: 0.25,
  /** Free-shipping progress. CSS duration-350. */
  progress: 0.35,
  /** Homepage hero elements. */
  entrance: 0.45,
  /** Order-confirmation checkmark. */
  draw: 0.5,
} as const

/** Gap between elements of a staggered entrance. */
export const stagger = 0.07

/** How long a confirmation ("Added") or an error ("Try again") stays on a control, in milliseconds. */
export const feedbackHoldMs = { success: 1800, error: 2600 } as const

export const feedbackTransition: Transition = { duration: duration.feedback, ease: ease.out }
