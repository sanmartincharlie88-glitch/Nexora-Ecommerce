import { useQuery } from '@tanstack/react-query'
import { motion, type MotionProps } from 'framer-motion'
import { ArrowRight, BadgeCheck, RotateCcw, ShieldCheck, Truck } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { catalog } from '@/api/endpoints'
import { ProductGrid, ProductGridSkeleton } from '@/components/product/ProductCard'
import { ProductImage } from '@/components/product/ProductImage'
import { ButtonLink } from '@/components/ui/Button'
import { Rating } from '@/components/ui/Commerce'
import { Skeleton } from '@/components/ui/Feedback'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { duration, ease, stagger } from '@/lib/motion'

const HERO = 'https://images.unsplash.com/photo-1586023492125-27b2c045efd7'
const EDITORIAL = 'https://images.unsplash.com/photo-1556909114-f6e7ad7d3136'

/** The one place the homepage states the store's promises (shipping used to be repeated three times). */
const PROMISES = [
  { icon: Truck, title: 'Free shipping', detail: 'on orders over $75' },
  { icon: RotateCcw, title: '30-day returns', detail: 'on unused items' },
  { icon: ShieldCheck, title: 'Secure checkout', detail: 'powered by Stripe' },
  { icon: BadgeCheck, title: 'Verified reviews', detail: 'from real customers' },
] as const

/** The hero entrance plays on the first visit to the homepage in a page load, not every time it is revisited. */
let heroEntrancePlayed = false

/**
 * Hero entrance, in reading order: headline (with its eyebrow), supporting text, primary action, then the photograph,
 * 70 ms apart. Text rises 12 px while it fades in; the photograph settles from a slight zoom. Everything is in the
 * page and readable by assistive technology throughout; with reduced motion only the fades remain.
 */
function heroEntrance(play: boolean, step: number, photo = false): MotionProps {
  if (!play) return {}
  return {
    initial: photo ? { opacity: 0, scale: 1.04 } : { opacity: 0, y: 12 },
    animate: photo ? { opacity: 1, scale: 1 } : { opacity: 1, y: 0 },
    transition: { duration: photo ? duration.entrance + 0.1 : duration.entrance, ease: ease.out, delay: step * stagger },
  }
}

export function HomePage() {
  useDocumentTitle()
  const [playEntrance] = useState(() => !heroEntrancePlayed)
  useEffect(() => {
    heroEntrancePlayed = true
  }, [])
  const featured = useQuery({
    queryKey: ['products', { featured: true, size: 8 }],
    queryFn: () => catalog.products({ featured: true, size: 8, sort: 'popular' }),
  })
  const newest = useQuery({
    queryKey: ['products', { sort: 'newest', size: 4 }],
    queryFn: () => catalog.products({ sort: 'newest', size: 4 }),
  })
  const categories = useQuery({ queryKey: ['categories'], queryFn: catalog.categories, staleTime: 300_000 })
  const testimonials = useQuery({ queryKey: ['testimonials'], queryFn: catalog.featuredReviews, staleTime: 300_000 })
  const topCategories = (categories.data ?? []).filter((c) => c.parentId === null).slice(0, 6)

  return (
    <>
      {/* Hero: one photograph, one headline, one primary action. Kept short so products follow quickly. */}
      <section className="container-page pt-4 md:pt-6">
        <div className="grid overflow-hidden rounded-promo bg-subtle lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
          <div className="relative aspect-[2/1] overflow-hidden lg:order-2 lg:aspect-auto lg:min-h-[27rem]">
            <motion.div className="absolute inset-0" {...heroEntrance(playEntrance, 3, true)}>
              <ProductImage
                src={HERO}
                alt="A bright living room with a yellow accent chair, a brass floor lamp and framed print"
                fit="cover"
                priority
                width={1280}
                widths={[640, 960, 1280, 1600]}
                sizes="(min-width: 1280px) 700px, (min-width: 1024px) 55vw, 100vw"
              />
            </motion.div>
          </div>
          <div className="flex flex-col justify-center px-5 py-6 sm:px-10 sm:py-10 lg:order-1 lg:px-12 lg:py-12 xl:px-14">
            <motion.div {...heroEntrance(playEntrance, 0)}>
              <p className="flex items-center gap-2 text-eyebrow font-semibold text-fg-muted uppercase">
                <span className="h-1.5 w-1.5 rounded-full bg-brand-600" aria-hidden />
                New season arrivals
              </p>
              <h1 className="mt-3 text-display font-semibold text-fg">Commerce, reimagined.</h1>
            </motion.div>
            {/* Supporting copy is left out on small phones, where the headline and action carry the hero. */}
            <motion.p className="mt-4 hidden max-w-md text-lg text-fg-muted sm:block" {...heroEntrance(playEntrance, 1)}>
              Considered design for every corner of your life: audio, furniture, kitchenware and wellness essentials,
              curated by people who care about the details.
            </motion.p>
            <motion.div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 sm:mt-7 sm:gap-x-6" {...heroEntrance(playEntrance, 2)}>
              <ButtonLink
                to="/products"
                size="lg"
                variant="secondary"
                icon={<ArrowRight className="h-4 w-4" aria-hidden />}
                className="h-11 flex-row-reverse px-5 text-sm sm:h-12 sm:px-6 sm:text-base"
              >
                Shop the collection
              </ButtonLink>
              <Link
                to="/products?onSale=true"
                className="inline-flex min-h-11 items-center text-sm font-semibold text-fg underline decoration-line decoration-2 underline-offset-4 hover:decoration-fg"
              >
                View offers
              </Link>
            </motion.div>
          </div>
        </div>
      </section>

      <section aria-label="Shopping with Nexora" className="container-page">
        <ul className="grid grid-cols-2 gap-x-4 gap-y-3 py-4 sm:py-6 lg:grid-cols-4">
          {PROMISES.map(({ icon: Icon, title, detail }) => (
            <li key={title} className="flex items-start gap-2.5 text-sm">
              <Icon className="mt-0.5 h-4.5 w-4.5 shrink-0 text-fg-muted" aria-hidden />
              <p className="leading-snug">
                <span className="font-semibold text-fg">{title}</span>{' '}
                <span className="block text-xs text-fg-muted sm:inline sm:text-sm">{detail}</span>
              </p>
            </li>
          ))}
        </ul>
      </section>

      <Section title="Customer favourites" link="/products?sort=popular" linkLabel="Best sellers" first>
        {featured.isPending ? <ProductGridSkeleton /> : <ProductGrid products={featured.data?.content ?? []} />}
      </Section>

      <Section title="Shop by category" link="/products" linkLabel="All products">
        <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3">
          {categories.isPending
            ? Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="aspect-[4/3] rounded-panel" />)
            : topCategories.map((category) => (
                <Link
                  key={category.id}
                  to={`/products?category=${category.slug}`}
                  className="group relative aspect-[4/3] overflow-hidden rounded-panel bg-subtle"
                >
                  <ProductImage
                    src={category.imageUrl}
                    alt=""
                    fit="cover"
                    width={700}
                    widths={[360, 540, 720]}
                    sizes="(min-width: 1280px) 400px, (min-width: 768px) 31vw, 46vw"
                    className="transition-[opacity,scale] duration-300 ease-out group-hover:scale-[1.03]"
                  />
                  <span className="absolute bottom-2.5 left-2.5 flex max-w-[calc(100%-1.25rem)] items-center gap-2 rounded-control bg-surface/95 px-3 py-2 shadow-soft sm:bottom-3 sm:left-3">
                    <span className="truncate text-sm font-semibold text-fg">{category.name}</span>
                    <span className="hidden text-xs text-fg-muted tabular-nums sm:inline">{category.productCount}</span>
                    <ArrowRight className="hidden h-3.5 w-3.5 shrink-0 text-fg-muted transition group-hover:translate-x-0.5 sm:block" aria-hidden />
                  </span>
                </Link>
              ))}
        </div>
      </Section>

      {/* Editorial: solid panel and a photograph side by side instead of text over a dimmed image. */}
      <section className="container-page pt-section">
        <div className="grid overflow-hidden rounded-promo bg-neutral-900 text-white md:grid-cols-2 dark:bg-subtle">
          <div className="relative aspect-[16/9] md:order-2 md:aspect-auto md:min-h-[22rem]">
            <ProductImage
              src={EDITORIAL}
              alt="Handmade ceramic tableware on a kitchen counter"
              fit="cover"
              width={1000}
              widths={[640, 960, 1280]}
              sizes="(min-width: 1280px) 640px, (min-width: 768px) 50vw, 100vw"
            />
          </div>
          <div className="flex flex-col justify-center px-6 py-8 sm:px-10 sm:py-12 lg:px-14">
            <p className="text-eyebrow font-semibold text-white/75 uppercase">The kitchen edit</p>
            <h2 className="mt-3 text-heading font-semibold text-white">Everyday rituals, beautifully made.</h2>
            <p className="mt-3 max-w-md text-white/80">
              Handmade ceramics and tableware from small studios. Use code <span className="font-semibold text-white">WELCOME10</span> for
              10% off your first order.
            </p>
            <ButtonLink to="/products?category=kitchen-dining" variant="inverse" size="lg" className="mt-7 self-start">
              Explore kitchen & dining
            </ButtonLink>
          </div>
        </div>
      </section>

      <Section title="Just landed" link="/products?sort=newest" linkLabel="New arrivals">
        {newest.isPending ? <ProductGridSkeleton count={4} /> : <ProductGrid products={newest.data?.content ?? []} />}
      </Section>

      {(testimonials.data?.length ?? 0) > 0 && (
        <Section title="Loved by our customers">
          <div className="grid gap-x-8 gap-y-8 md:grid-cols-3">
            {testimonials.data!.slice(0, 3).map((t) => (
              <figure key={t.id} className="flex flex-col border-t border-line pt-6">
                <Rating value={t.rating} />
                <blockquote className="mt-4 flex-1">
                  <p className="font-semibold text-fg">{t.title}</p>
                  <p className="mt-2 text-sm leading-relaxed text-fg-muted">“{t.body}”</p>
                </blockquote>
                <figcaption className="mt-5 flex items-center justify-between gap-4 text-sm">
                  <span className="font-medium text-fg">{t.authorName}</span>
                  <Link to={`/products/${t.productSlug}`} className="truncate text-fg-muted underline-offset-2 hover:text-fg hover:underline">
                    {t.productName}
                  </Link>
                </figcaption>
              </figure>
            ))}
          </div>
        </Section>
      )}
    </>
  )
}

function Section({
  title,
  link,
  linkLabel,
  first = false,
  children,
}: {
  title: string
  link?: string
  linkLabel?: string
  /** The first section after the hero sits closer to it. */
  first?: boolean
  children: ReactNode
}) {
  return (
    <section className={first ? 'container-page pt-6 sm:pt-8' : 'container-page pt-section'}>
      <div className="mb-5 flex items-end justify-between gap-4 sm:mb-7">
        <h2 className="text-heading font-semibold text-fg">{title}</h2>
        {link && (
          <Link
            to={link}
            className="group -mb-2.5 inline-flex min-h-11 shrink-0 items-center gap-1 text-sm font-medium whitespace-nowrap text-fg-muted hover:text-fg"
          >
            {linkLabel}
            <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" aria-hidden />
          </Link>
        )}
      </div>
      {children}
    </section>
  )
}
