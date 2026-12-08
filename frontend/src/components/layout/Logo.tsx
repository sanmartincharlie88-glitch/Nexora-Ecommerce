import { useId } from 'react'
import { Link } from 'react-router'
import { cn } from '@/lib/cn'

/** The Nexora "N" mark. The navy ribbon follows `currentColor`, so it turns light in dark mode. */
export function LogoMark({ className }: { className?: string }) {
  // Unique per instance: the mark renders in the header and footer at once.
  const id = useId()
  const upper = `${id}-upper`
  const lower = `${id}-lower`
  return (
    <svg viewBox="0 0 64 64" className={cn('text-[#0c1445] dark:text-fg', className)} aria-hidden>
      <defs>
        <linearGradient id={upper} gradientUnits="userSpaceOnUse" x1="61.79" y1="3.63" x2="50.41" y2="31.96">
          <stop offset="0" stopColor="#9a6bfb" />
          <stop offset="1" stopColor="#4f20c8" />
        </linearGradient>
        <linearGradient id={lower} gradientUnits="userSpaceOnUse" x1="2.21" y1="60.37" x2="13.59" y2="32.04">
          <stop offset="0" stopColor="#9a6bfb" />
          <stop offset="1" stopColor="#4f20c8" />
        </linearGradient>
      </defs>
      <path
        fill={`url(#${upper})`}
        d="M41.89 25.31Q41.21 24.79 41.21 23.93L41.21 19.82Q41.21 16.39 44.13 14.58L58.39 5.74Q61.79 3.63 61.79 7.63L61.79 23.37Q61.79 24.23 61.08 24.71L50.77 31.72Q50.41 31.96 50.08 31.7Z"
      />
      <path
        fill={`url(#${lower})`}
        d="M22.11 38.69Q22.79 39.21 22.79 40.07L22.79 44.18Q22.79 47.61 19.87 49.42L5.61 58.26Q2.21 60.37 2.21 56.37L2.21 40.63Q2.21 39.77 2.92 39.29L13.23 32.28Q13.59 32.04 13.92 32.3Z"
      />
      <path
        fill="currentColor"
        d="M2.21 21.57Q2.21 18.43 4.81 16.66L13.14 11Q16.21 8.91 19.14 11.19L47.93 33.65L61.79 24.23L61.79 42.43Q61.79 45.57 59.19 47.34L50.86 53Q47.79 55.09 44.86 52.81L16.07 30.35L2.21 39.77Z"
      />
    </svg>
  )
}

export function Logo({ className, to = '/' }: { className?: string; to?: string }) {
  return (
    <Link to={to} className={cn('group inline-flex items-center gap-2.5', className)} aria-label="Nexora home">
      <LogoMark className="h-8 w-8 shrink-0 transition group-hover:rotate-[-4deg]" />
      <span className="text-lg font-semibold tracking-tight text-fg">Nexora</span>
    </Link>
  )
}
