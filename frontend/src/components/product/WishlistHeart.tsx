import { Heart } from 'lucide-react'
import type { Ref } from 'react'
import { cn } from '@/lib/cn'

/**
 * The wishlist heart. Its fill and colour fade with CSS (fill animates between transparent and the current colour,
 * which `none` cannot); the pulse on save or removal is played by the caller through `ref` (see usePulse), so it
 * only accompanies a change the shopper made, never data arriving.
 */
export function WishlistHeart({ saved, className, ref }: { saved: boolean; className?: string; ref?: Ref<HTMLSpanElement> }) {
  return (
    <span ref={ref} className="inline-flex">
      <Heart
        className={cn('transition-[fill,color] duration-200 ease-out', saved ? 'fill-current' : 'fill-transparent', className)}
        aria-hidden
      />
    </span>
  )
}
