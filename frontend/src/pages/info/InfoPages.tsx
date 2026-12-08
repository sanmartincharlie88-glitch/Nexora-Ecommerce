import { ChevronDown, Leaf, Mail, MessageCircle, Package, Sparkles, Users } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { ButtonLink } from '@/components/ui/Button'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { imageAt } from '@/lib/format'

const DEMO_NOTICE =
  'Nexora is a portfolio demonstration store. No real goods are sold, shipped or charged; payments run in Stripe test mode.'

function InfoShell({ eyebrow, title, intro, children }: { eyebrow: string; title: string; intro?: ReactNode; children: ReactNode }) {
  useDocumentTitle(title)
  return (
    <div className="container-page py-16">
      <header className="mx-auto max-w-3xl text-center">
        <p className="text-sm font-semibold tracking-widest text-brand-600 uppercase">{eyebrow}</p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight text-balance sm:text-5xl">{title}</h1>
        {intro && <p className="mt-4 text-lg text-fg-muted">{intro}</p>}
      </header>
      <div className="mx-auto mt-14 max-w-3xl">{children}</div>
    </div>
  )
}

function Prose({ children }: { children: ReactNode }) {
  return (
    <div className="space-y-6 leading-relaxed text-fg-muted [&_h2]:mt-10 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-fg [&_li]:ml-5 [&_li]:list-disc [&_strong]:text-fg">
      {children}
    </div>
  )
}

function DemoNotice() {
  return <p className="rounded-2xl border border-line bg-subtle p-4 text-sm">{DEMO_NOTICE}</p>
}

export function AboutPage() {
  return (
    <InfoShell eyebrow="About Nexora" title="Commerce, reimagined." intro="We believe buying well should feel as considered as the things you buy.">
      <img
        src={imageAt('https://images.unsplash.com/photo-1497366216548-37526070297c', 1400)}
        alt="A bright, minimal studio workspace"
        className="aspect-[16/8] w-full rounded-3xl object-cover"
      />
      <div className="mt-14 grid gap-6 sm:grid-cols-3">
        {[
          [Sparkles, 'Curated, not endless', 'Every product is chosen for design, durability and value.'],
          [Leaf, 'Made to last', 'We favour repairable products and responsible materials.'],
          [Users, 'Customer first', 'Fair prices, honest reviews and returns without friction.'],
        ].map(([Icon, title, text]) => {
          const I = Icon as typeof Sparkles
          return (
            <div key={title as string} className="rounded-2xl border border-line bg-surface p-6">
              <I className="h-6 w-6 text-brand-600" />
              <h2 className="mt-4 font-semibold">{title as string}</h2>
              <p className="mt-2 text-sm text-fg-muted">{text as string}</p>
            </div>
          )
        })}
      </div>
      <Prose>
        <h2>Our story</h2>
        <p>
          Nexora started with a simple frustration: online shops had become noisy, cluttered and hard to trust. We set out to
          build the opposite — a calm, fast store with a tightly edited catalogue, transparent pricing and a checkout that
          respects your time and your data.
        </p>
        <h2>Built with security in mind</h2>
        <p>
          Your password is hashed, your session lives in a cookie scripts can't read, and card details never touch our
          servers. Read more on our <Link to="/privacy" className="underline">privacy page</Link>.
        </p>
        <DemoNotice />
      </Prose>
      <div className="mt-12 text-center">
        <ButtonLink to="/products" size="lg">
          Explore the collection
        </ButtonLink>
      </div>
    </InfoShell>
  )
}

export function ContactPage() {
  return (
    <InfoShell eyebrow="Support" title="We're here to help" intro="Most questions are answered in our FAQ. For anything else, reach out below.">
      <div className="grid gap-4 sm:grid-cols-3">
        <ContactCard icon={<MessageCircle className="h-5 w-5" />} title="Help centre" text="Answers about orders, shipping and returns." action={<Link to="/faq" className="font-medium underline">Read the FAQ</Link>} />
        <ContactCard icon={<Mail className="h-5 w-5" />} title="E-mail" text="We reply within one business day." action={<span className="font-medium">support@nexora.example</span>} />
        <ContactCard icon={<Package className="h-5 w-5" />} title="Your orders" text="Track, pay or cancel from your account." action={<Link to="/account/orders" className="font-medium underline">View orders</Link>} />
      </div>
      <div className="mt-10">
        <DemoNotice />
      </div>
    </InfoShell>
  )
}

function ContactCard({ icon, title, text, action }: { icon: ReactNode; title: string; text: string; action: ReactNode }) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-6">
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-700 dark:bg-brand-950 dark:text-brand-300">{icon}</span>
      <h2 className="mt-4 font-semibold">{title}</h2>
      <p className="mt-1 text-sm text-fg-muted">{text}</p>
      <p className="mt-4 text-sm">{action}</p>
    </div>
  )
}

const FAQS: [string, string][] = [
  ['How long does delivery take?', 'Standard delivery takes 3–5 business days and is free on orders over $75 (otherwise $5.99). Express delivery takes 1–2 business days for $14.99.'],
  ['When will I be charged?', 'You are charged when you complete payment on the Stripe-hosted checkout page. Unpaid orders reserve stock for 35 minutes and are then cancelled automatically.'],
  ['Can I cancel my order?', 'Yes — unpaid orders and paid orders that have not shipped yet can be cancelled from your account. Paid orders are refunded to the original payment method.'],
  ['How do returns work?', 'You can return unused items within 30 days of delivery. See our returns policy for details.'],
  ['Do you store my card details?', 'No. Payments are processed by Stripe; card numbers never reach Nexora servers.'],
  ['Why do I need to verify my e-mail?', 'Verification protects you and us from fraudulent orders and makes sure order updates reach you.'],
  ['How do discount codes work?', 'Enter the code in your cart or at checkout. Only one code can be used per order, and some codes have a minimum order value.'],
]

export function FaqPage() {
  return (
    <InfoShell eyebrow="FAQ" title="Frequently asked questions">
      <div className="divide-y divide-line rounded-3xl border border-line bg-surface">
        {FAQS.map(([question, answer]) => (
          <details key={question} className="group px-6 py-5">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium [&::-webkit-details-marker]:hidden">
              {question}
              <ChevronDown className="h-4 w-4 shrink-0 text-fg-muted transition group-open:rotate-180" />
            </summary>
            <p className="mt-3 text-sm leading-relaxed text-fg-muted">{answer}</p>
          </details>
        ))}
      </div>
      <p className="mt-8 text-center text-sm text-fg-muted">
        Still stuck?{' '}
        <Link to="/contact" className="font-medium text-fg underline">
          Contact us
        </Link>
      </p>
    </InfoShell>
  )
}

export function ShippingPage() {
  return (
    <InfoShell eyebrow="Shipping" title="Shipping information">
      <div className="overflow-hidden rounded-3xl border border-line">
        <table className="w-full text-left text-sm">
          <thead className="bg-subtle">
            <tr>
              <th className="px-5 py-3 font-semibold">Method</th>
              <th className="px-5 py-3 font-semibold">Delivery time</th>
              <th className="px-5 py-3 font-semibold">Cost</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            <tr>
              <td className="px-5 py-4">Standard</td>
              <td className="px-5 py-4">3–5 business days</td>
              <td className="px-5 py-4">$5.99 · free over $75</td>
            </tr>
            <tr>
              <td className="px-5 py-4">Express</td>
              <td className="px-5 py-4">1–2 business days</td>
              <td className="px-5 py-4">$14.99</td>
            </tr>
          </tbody>
        </table>
      </div>
      <Prose>
        <h2>Order processing</h2>
        <p>Orders paid before 2pm on a business day are usually dispatched the same day. You'll receive an e-mail with tracking details when your order ships.</p>
        <h2>Where we ship</h2>
        <p>Shipping costs are calculated on our servers at checkout; the amount shown on the payment page is exactly what you pay.</p>
        <DemoNotice />
      </Prose>
    </InfoShell>
  )
}

export function ReturnsPage() {
  return (
    <InfoShell eyebrow="Returns" title="30-day returns">
      <Prose>
        <p>
          Not quite right? Return unused items in their original packaging within <strong>30 days of delivery</strong> for a
          full refund to your original payment method.
        </p>
        <h2>How to return</h2>
        <ul>
          <li>Contact support with your order number.</li>
          <li>We'll e-mail a prepaid return label.</li>
          <li>Refunds are issued within 5 business days of the return arriving.</li>
        </ul>
        <h2>Exceptions</h2>
        <p>For hygiene reasons, opened beauty and personal-care products can only be returned if faulty.</p>
        <DemoNotice />
      </Prose>
    </InfoShell>
  )
}

export function PrivacyPage() {
  return (
    <InfoShell eyebrow="Legal" title="Privacy policy" intro="A plain-language summary of what we collect and why.">
      <Prose>
        <DemoNotice />
        <h2>What we collect</h2>
        <ul>
          <li>Account details: name, e-mail, optional phone number and saved addresses.</li>
          <li>Order history and reviews you write.</li>
          <li>Security logs (sign-in attempts, IP address and browser) used to protect accounts.</li>
        </ul>
        <h2>What we don't collect</h2>
        <p>
          <strong>Card details.</strong> Payments are processed by Stripe; card numbers never reach our servers.
        </p>
        <h2>Cookies</h2>
        <p>
          We use one strictly necessary, HttpOnly cookie to keep you signed in, and local storage to remember your theme and
          a guest cart. We don't use advertising trackers.
        </p>
        <h2>Your choices</h2>
        <p>You can update your details and e-mail preferences at any time from your account.</p>
      </Prose>
    </InfoShell>
  )
}

export function TermsPage() {
  return (
    <InfoShell eyebrow="Legal" title="Terms of service">
      <Prose>
        <DemoNotice />
        <h2>Orders</h2>
        <p>An order is accepted when payment succeeds. Prices are set by Nexora and calculated server-side at checkout.</p>
        <h2>Accounts</h2>
        <p>Keep your password confidential. We may suspend accounts that are used fraudulently or abusively.</p>
        <h2>Reviews</h2>
        <p>Reviews must be honest and relate to the product. We remove reviews that contain abuse or personal information.</p>
        <h2>Liability</h2>
        <p>This is a demonstration service provided as-is without warranties.</p>
      </Prose>
    </InfoShell>
  )
}

export function NotFoundPage() {
  useDocumentTitle('Page not found')
  return (
    <div className="container-page flex flex-col items-center py-28 text-center">
      <p className="text-sm font-semibold text-brand-600">404</p>
      <h1 className="mt-2 text-4xl font-semibold tracking-tight">Page not found</h1>
      <p className="mt-3 max-w-md text-fg-muted">The page you're looking for doesn't exist or has moved.</p>
      <div className="mt-8 flex gap-3">
        <ButtonLink to="/">Go home</ButtonLink>
        <ButtonLink to="/products" variant="outline">
          Browse products
        </ButtonLink>
      </div>
    </div>
  )
}
