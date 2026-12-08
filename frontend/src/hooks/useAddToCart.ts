import { useCallback, useEffect, useRef, useState } from 'react'
import { feedbackHoldMs } from '@/lib/motion'
import { useCart } from './useCart'

/** idle → adding → added (success) or failed (the cart has already explained why in a toast) → idle. */
export type AddState = 'idle' | 'adding' | 'added' | 'failed'

/**
 * Add-to-cart with per-control feedback: a loading state while the request runs, then a short confirmation or
 * error. Repeated presses are ignored while a request is running and while "Added" shows, so a double click adds
 * once; after a failure the control is live again straight away, so it doubles as "Try again".
 */
export function useAddToCart() {
  const { add } = useCart()
  const [state, setState] = useState<AddState>('idle')
  const busy = useRef(false)
  const timer = useRef<number | undefined>(undefined)
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      window.clearTimeout(timer.current)
    }
  }, [])

  const run = useCallback(
    async (productId: number, quantity: number, name?: string) => {
      if (busy.current) return
      busy.current = true
      window.clearTimeout(timer.current)
      setState('adding')
      const ok = await add(productId, quantity, name)
      if (!mounted.current) return
      setState(ok ? 'added' : 'failed')
      // A failed add can be retried at once; a successful one is held off until the confirmation has shown.
      if (!ok) busy.current = false
      timer.current = window.setTimeout(
        () => {
          busy.current = false
          if (mounted.current) setState('idle')
        },
        ok ? feedbackHoldMs.success : feedbackHoldMs.error,
      )
    },
    [add],
  )

  return { state, add: run }
}
