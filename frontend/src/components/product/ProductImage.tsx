import { ImageOff } from 'lucide-react'
import { useCallback, useState, type CSSProperties } from 'react'
import { type Backdrop, cachedBackdrop, canInspect, detectBackdrop } from '@/lib/imageBackdrop'
import { cn } from '@/lib/cn'
import { imageAt, imageSrcSet } from '@/lib/format'

export type ImageFit = 'auto' | 'cover' | 'contain'

interface ProductImageProps {
  src: string | null | undefined
  /** Empty for decorative images (for example when a neighbouring link already names the product). */
  alt: string
  /**
   * cover crops lifestyle photography to fill the frame; contain shows an isolated product whole, with padding;
   * auto decides from the photo itself (see lib/imageBackdrop).
   */
  fit?: ImageFit
  /** Rendered width for the fallback `src`. */
  width?: number
  widths?: readonly number[]
  sizes?: string
  /** Above-the-fold images: load eagerly with high fetch priority. */
  priority?: boolean
  /** Padding used when the image is contained. */
  inset?: 'sm' | 'md'
  className?: string
}

/**
 * Fills its positioned parent, which owns the size and aspect ratio, so the layout never moves while the image
 * loads. The parent's background shows until the image has loaded; a broken image becomes a quiet placeholder.
 */
export function ProductImage({
  src,
  alt,
  fit = 'auto',
  width = 600,
  widths,
  sizes,
  priority = false,
  inset = 'md',
  className,
}: ProductImageProps) {
  const inspect = fit === 'auto' && canInspect(src)
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null)
  const [backdrop, setBackdrop] = useState<Backdrop | undefined>(() => (inspect ? cachedBackdrop(src) : undefined))

  const settle = useCallback(
    (image: HTMLImageElement) => {
      if (!src) return
      if (inspect) setBackdrop(detectBackdrop(image, src))
      setLoadedSrc(src)
    },
    [inspect, src],
  )

  // Images served from the memory cache can finish before React attaches onLoad.
  const ref = useCallback(
    (image: HTMLImageElement | null) => {
      if (image?.complete && image.naturalWidth > 0) settle(image)
    },
    [settle],
  )

  if (!src || failedSrc === src) {
    return (
      <div
        className="absolute inset-0 flex items-center justify-center bg-subtle text-fg-subtle"
        {...(alt ? { role: 'img', 'aria-label': alt } : { 'aria-hidden': true })}
      >
        <ImageOff className="h-6 w-6" strokeWidth={1.5} aria-hidden />
      </div>
    )
  }

  const contain = fit === 'contain' || (fit === 'auto' && backdrop?.isolated === true)
  const style: CSSProperties | undefined = backdrop?.isolated ? { backgroundColor: backdrop.color } : undefined
  // The same two elements in both modes, so switching fit after the photo is analysed never reloads it.
  return (
    <div
      className={cn('absolute inset-0', contain && cn('flex items-center justify-center', inset === 'md' ? 'p-[8%]' : 'p-[4%]'))}
      style={style}
    >
      <img
        ref={ref}
        src={imageAt(src, width)}
        srcSet={widths ? imageSrcSet(src, widths) : undefined}
        sizes={widths ? sizes : undefined}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : undefined}
        decoding="async"
        crossOrigin={inspect ? 'anonymous' : undefined}
        onLoad={(event) => settle(event.currentTarget)}
        onError={() => setFailedSrc(src)}
        className={cn(
          'transition-opacity duration-300',
          loadedSrc === src ? 'opacity-100' : 'opacity-0',
          // Contained photos are feathered at the edges so a slight vignette never shows as a seam on the tile.
          contain ? 'feather-edges max-h-full max-w-full object-contain' : 'h-full w-full object-cover',
          className,
        )}
      />
    </div>
  )
}
