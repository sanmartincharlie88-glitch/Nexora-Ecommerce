import { useLayoutEffect, useRef } from 'react'

/**
 * Slides one indicator element (an underline or a pill) onto whichever item inside a container is current, meaning
 * it carries `aria-current`, so the indicator always agrees with what assistive technology is told.
 *
 * Positions are measured relative to the container, so scrolling the page or a panel, and transforms on ancestors
 * (a sheet sliding in), never throw it off. The movement itself is a CSS transition on the indicator, which the
 * reduced-motion rules in index.css turn into an immediate change. When nothing was selected before, the indicator
 * appears in place with a fade instead of sliding in from its last position.
 *
 * @param currentKey changes whenever the current item may have changed (or the items themselves were replaced).
 */
export function useIndicator<C extends HTMLElement = HTMLElement, I extends HTMLElement = HTMLElement>(currentKey: string) {
  const container = useRef<C>(null)
  const indicator = useRef<I>(null)

  useLayoutEffect(() => {
    const root = container.current
    const mark = indicator.current
    if (!root || !mark) return

    const place = () => {
      const item = root.querySelector<HTMLElement>('[aria-current]')
      const box = item?.getBoundingClientRect()
      // Hidden items (display: none at this breakpoint) measure zero: hide the indicator rather than misplace it.
      if (!box || box.width === 0) {
        mark.dataset.shown = 'false'
        return
      }
      const origin = root.getBoundingClientRect()
      const appearing = mark.dataset.shown !== 'true'
      if (appearing) mark.style.transitionProperty = 'opacity'
      mark.style.translate = `${box.left - origin.left}px ${box.top - origin.top}px`
      mark.style.width = `${box.width}px`
      mark.style.height = `${box.height}px`
      if (appearing) {
        void mark.offsetWidth // commit the jump before transitions come back
        mark.style.transitionProperty = ''
      }
      mark.dataset.shown = 'true'
    }

    place()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(place)
    observer.observe(root)
    return () => observer.disconnect()
  }, [currentKey])

  return { container, indicator }
}
