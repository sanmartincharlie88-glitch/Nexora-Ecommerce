import { useMutation } from '@tanstack/react-query'
import { ArrowRight } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { errorMessage } from '@/api/client'
import { catalog } from '@/api/endpoints'
import { Logo } from './Logo'

const columns = [
  {
    title: 'Shop',
    links: [
      ['All products', '/products'],
      ['New arrivals', '/products?sort=newest'],
      ['Best sellers', '/products?sort=popular'],
      ['On sale', '/products?onSale=true'],
    ],
  },
  {
    title: 'Help',
    links: [
      ['FAQ', '/faq'],
      ['Shipping', '/shipping'],
      ['Returns', '/returns'],
      ['Contact us', '/contact'],
    ],
  },
  {
    title: 'Company',
    links: [
      ['About Nexora', '/about'],
      ['Privacy policy', '/privacy'],
      ['Terms of service', '/terms'],
    ],
  },
] as const

export function SiteFooter() {
  const [email, setEmail] = useState('')
  const subscribe = useMutation({
    mutationFn: () => catalog.subscribe(email),
    onSuccess: () => {
      toast.success('Thanks for subscribing!')
      setEmail('')
    },
    onError: (error) => toast.error(errorMessage(error)),
  })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    subscribe.mutate()
  }
  return (
    <footer className="mt-section border-t border-line bg-surface">
      <div className="container-page grid gap-10 py-12 sm:py-14 lg:grid-cols-[1.4fr_2fr] lg:gap-12">
        <div>
          <Logo />
          <p className="mt-4 max-w-sm text-sm text-fg-muted">
            Commerce, reimagined. Thoughtfully designed essentials for work, home and everything in between.
          </p>
          <form onSubmit={submit} className="mt-6 flex max-w-sm gap-2">
            <label htmlFor="newsletter" className="sr-only">
              E-mail address
            </label>
            <input
              id="newsletter"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="h-11 min-w-0 flex-1 rounded-control border border-line bg-canvas px-4 text-base text-fg placeholder:text-fg-subtle focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 focus:outline-none sm:text-sm"
            />
            <button
              type="submit"
              disabled={subscribe.isPending}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-control bg-fg text-canvas hover:bg-fg/85 disabled:opacity-60"
              aria-label="Subscribe to the newsletter"
            >
              <ArrowRight className="h-4 w-4" aria-hidden />
            </button>
          </form>
          <p className="mt-2 text-xs text-fg-muted">New arrivals and members-only offers. Unsubscribe anytime.</p>
        </div>
        <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
          {columns.map((column) => (
            <div key={column.title}>
              <h3 className="text-sm font-semibold text-fg">{column.title}</h3>
              <ul className="mt-2 lg:mt-3 lg:space-y-1">
                {column.links.map(([label, to]) => (
                  <li key={to}>
                    <Link to={to} className="inline-flex min-h-11 items-center text-sm text-fg-muted transition hover:text-fg lg:min-h-8">
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
      <div className="border-t border-line">
        <div className="container-page flex flex-col gap-2 py-6 text-xs text-fg-muted sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} Nexora. A portfolio demonstration store: no real orders are fulfilled.</p>
          <p>Payments are processed by Stripe in test mode. Card details never touch our servers.</p>
        </div>
      </div>
    </footer>
  )
}
