import { AnimatePresence, motion } from 'framer-motion'
import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from 'lucide-react'
import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
import { createPortal } from 'react-dom'
import { useDialogBehaviour } from '@/hooks/useDialog'
import { cn } from '@/lib/cn'
import { imageAt, imageSrcSet } from '@/lib/format'

export interface LightboxImage {
  id: number
  url: string
  alt: string
}

interface ImageLightboxProps {
  open: boolean
  images: LightboxImage[]
  /** Controlled by the gallery, so closing the viewer leaves the gallery on the image last viewed. */
  index: number
  onIndexChange: (index: number) => void
  onClose: () => void
  productName: string
}

const ZOOM = 2.2
const WIDTHS = [960, 1600, 2400] as const

/**
 * Full-screen image viewer. Arrow keys change image, + and − zoom, and while zoomed the image pans with the arrow
 * keys (when the image area has focus), by dragging on touch screens, or with the scroll wheel. Escape closes and
 * focus returns to the control that opened it.
 */
export function ImageLightbox({ open, images, index, onIndexChange, onClose, productName }: ImageLightboxProps) {
  const [zoomed, setZoomed] = useState(false)
  const close = () => {
    setZoomed(false)
    onClose()
  }
  const panel = useDialogBehaviour(open, close)
  const scroller = useRef<HTMLDivElement>(null)
  const focal = useRef({ x: 0.5, y: 0.5 })
  const titleId = useId()
  const hintId = useId()
  const count = images.length
  const current = images[Math.min(index, count - 1)]

  // Keep the point that was zoomed into under the pointer (or centred, for keyboard zoom).
  useLayoutEffect(() => {
    const area = scroller.current
    if (!zoomed || !area) return
    area.scrollLeft = focal.current.x * area.scrollWidth - area.clientWidth / 2
    area.scrollTop = focal.current.y * area.scrollHeight - area.clientHeight / 2
  }, [zoomed, index])

  const go = (next: number) => {
    setZoomed(false)
    onIndexChange((next + count) % count)
  }

  // The pan region stops being focusable when zoomed out, so focus goes back to the dialog instead of being lost.
  const zoomOut = () => {
    if (document.activeElement === scroller.current) panel.current?.focus()
    setZoomed(false)
  }

  const zoomIn = (x = 0.5, y = 0.5, focusArea = false) => {
    focal.current = { x, y }
    setZoomed(true)
    if (focusArea) requestAnimationFrame(() => scroller.current?.focus())
  }

  const onImageClick = (event: MouseEvent<HTMLImageElement>) => {
    if (zoomed) return zoomOut()
    const rect = event.currentTarget.getBoundingClientRect()
    zoomIn((event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height)
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === '+' || event.key === '=') {
      event.preventDefault()
      if (!zoomed) zoomIn(0.5, 0.5, true)
    } else if (event.key === '-' || event.key === '_') {
      event.preventDefault()
      zoomOut()
    } else if (!zoomed && count > 1 && (event.key === 'ArrowRight' || event.key === 'ArrowLeft')) {
      event.preventDefault()
      go(index + (event.key === 'ArrowRight' ? 1 : -1))
    } else if (!zoomed && count > 1 && (event.key === 'Home' || event.key === 'End')) {
      event.preventDefault()
      go(event.key === 'Home' ? 0 : count - 1)
    }
  }

  const control =
    'flex h-11 w-11 items-center justify-center rounded-control text-fg transition hover:bg-subtle disabled:opacity-40'

  return createPortal(
    <AnimatePresence>
      {open && current && (
        <motion.div
          ref={panel}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={hintId}
          tabIndex={-1}
          onKeyDown={onKeyDown}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-[60] flex flex-col bg-canvas focus:outline-none"
        >
          <h2 id={titleId} className="sr-only">
            {productName}: image viewer
          </h2>
          <p id={hintId} className="sr-only">
            {count > 1 ? 'Use the left and right arrow keys to change image. ' : ''}
            Press plus to zoom in and minus to zoom out. While zoomed, the arrow keys move around the image. Press Escape to
            close.
          </p>

          <div className="flex items-center justify-between gap-2 px-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 sm:px-4">
            <p className="px-2 text-sm text-fg-muted tabular-nums" aria-live="polite">
              {count > 1 ? `Image ${index + 1} of ${count}` : productName}
            </p>
            <div className="flex items-center gap-1">
              <button
                type="button"
                className={control}
                onClick={() => (zoomed ? zoomOut() : zoomIn())}
                aria-pressed={zoomed}
                aria-label="Zoom"
                title={zoomed ? 'Zoom out (−)' : 'Zoom in (+)'}
              >
                {zoomed ? <ZoomOut className="h-5 w-5" aria-hidden /> : <ZoomIn className="h-5 w-5" aria-hidden />}
              </button>
              <button type="button" className={control} onClick={close} aria-label="Close image viewer">
                <X className="h-5 w-5" aria-hidden />
              </button>
            </div>
          </div>

          <div className="relative min-h-0 flex-1">
            <div
              ref={scroller}
              tabIndex={zoomed ? 0 : -1}
              role={zoomed ? 'region' : undefined}
              aria-label={zoomed ? 'Zoomed image, use the arrow keys to pan' : undefined}
              className={cn(
                'absolute inset-0 focus-visible:outline-offset-[-4px]',
                zoomed ? 'overflow-auto overscroll-contain' : 'flex items-center justify-center overflow-hidden px-4 pb-4 sm:px-16',
              )}
            >
              <img
                key={current.id}
                src={imageAt(current.url, 1600)}
                srcSet={imageSrcSet(current.url, WIDTHS)}
                sizes={zoomed ? `${Math.round(ZOOM * 100)}vw` : '100vw'}
                alt={current.alt}
                draggable={false}
                onClick={onImageClick}
                style={zoomed ? { width: `${ZOOM * 100}%` } : undefined}
                className={cn(
                  'select-none',
                  zoomed ? 'max-w-none cursor-zoom-out' : 'max-h-full max-w-full cursor-zoom-in rounded-media object-contain',
                )}
              />
            </div>
            {count > 1 && !zoomed && (
              <>
                <button
                  type="button"
                  onClick={() => go(index - 1)}
                  className={cn(control, 'absolute top-1/2 left-2 -translate-y-1/2 bg-surface/90 shadow-raised sm:left-4')}
                  aria-label="Previous image"
                >
                  <ChevronLeft className="h-5 w-5" aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={() => go(index + 1)}
                  className={cn(control, 'absolute top-1/2 right-2 -translate-y-1/2 bg-surface/90 shadow-raised sm:right-4')}
                  aria-label="Next image"
                >
                  <ChevronRight className="h-5 w-5" aria-hidden />
                </button>
              </>
            )}
          </div>

          {count > 1 && (
            <div className="flex justify-center gap-2 overflow-x-auto px-4 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              {images.map((image, i) => (
                <button
                  key={image.id}
                  type="button"
                  onClick={() => go(i)}
                  aria-pressed={i === index}
                  aria-label={`Show image ${i + 1} of ${count}`}
                  className={cn(
                    'h-14 w-14 shrink-0 overflow-hidden rounded-control bg-subtle ring-2 transition',
                    i === index ? 'ring-brand-600' : 'opacity-70 ring-transparent hover:opacity-100',
                  )}
                >
                  <img src={imageAt(image.url, 120)} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
