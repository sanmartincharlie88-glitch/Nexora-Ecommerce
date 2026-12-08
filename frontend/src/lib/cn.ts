import { clsx, type ClassValue } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

/** Teaches tailwind-merge the design tokens from styles/index.css, so `text-title` is a size and not a colour. */
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: ['display', 'title', 'heading', 'eyebrow'],
      radius: ['control', 'media', 'panel', 'promo'],
      shadow: ['soft', 'raised', 'lift'],
      spacing: ['section'],
    },
  },
})

/** Joins class names; when two Tailwind utilities conflict (w-full vs w-auto), the later one wins. */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
