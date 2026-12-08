import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, ArrowRight, CreditCard, Lock, MapPin, Plus, ShoppingBag, Truck } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { errorCode, errorMessage } from '@/api/client'
import { account, cart as cartApi } from '@/api/endpoints'
import type { AddressInput, OrderDetail } from '@/api/types'
import { AddressForm, AddressLines } from '@/components/account/AddressForm'
import { VerifyEmailBanner } from '@/components/account/VerifyEmailBanner'
import { CheckoutSteps } from '@/components/checkout/CheckoutSteps'
import { CouponForm, MiniLines, Totals } from '@/components/checkout/Summary'
import { Button, ButtonLink } from '@/components/ui/Button'
import { Alert, EmptyState, PageSpinner, Skeleton } from '@/components/ui/Feedback'
import { Field, Input, Textarea } from '@/components/ui/Field'
import { useAuth } from '@/hooks/useAuth'
import { useCart } from '@/hooks/useCart'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { cn } from '@/lib/cn'
import { formatDateTime, formatMoney } from '@/lib/format'
import { toAddressFormInput } from '@/lib/address'
import { safeRedirect } from '@/lib/redirect'

type AddressChoice = { kind: 'saved'; id: number } | { kind: 'new'; input: AddressInput; save: boolean }

export function CheckoutPage() {
  useDocumentTitle('Checkout')
  const { user } = useAuth()
  const { quote, isLoading, isUpdating, deliveryMethod, setDeliveryMethod } = useCart()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [step, setStep] = useState(0)
  const [choice, setChoice] = useState<AddressChoice | null>(null)
  const [addingAddress, setAddingAddress] = useState(false)
  const [phone, setPhone] = useState(user?.phone ?? '')
  const [note, setNote] = useState('')
  const [placing, setPlacing] = useState(false)
  const [placed, setPlaced] = useState<{ order: OrderDetail; paymentError: string; unavailable: boolean } | null>(null)

  const addresses = useQuery({ queryKey: ['addresses'], queryFn: account.addresses })
  const methods = useQuery({ queryKey: ['delivery-methods'], queryFn: cartApi.deliveryMethods, staleTime: Infinity })
  const payments = useQuery({ queryKey: ['payments-meta'], queryFn: account.paymentsMeta, staleTime: 300_000 })

  // Default to the saved default address once addresses load (derived, not an effect).
  const savedDefault = addresses.data?.find((a) => a.isDefault) ?? addresses.data?.[0]
  const effectiveChoice: AddressChoice | null =
    choice ?? (savedDefault && !addingAddress ? { kind: 'saved', id: savedDefault.id } : null)
  const chosenAddress =
    effectiveChoice?.kind === 'saved'
      ? addresses.data?.find((a) => a.id === effectiveChoice.id)
      : effectiveChoice?.kind === 'new'
        ? effectiveChoice.input
        : undefined

  if (placed) return <PaymentStep {...placed} />
  if (isLoading) return <PageSpinner />
  if (!quote || quote.items.length === 0) {
    return (
      <div className="container-page py-24">
        <EmptyState
          icon={<ShoppingBag className="h-6 w-6" />}
          title="Your cart is empty"
          description="Add a few things before checking out."
          action={<ButtonLink to="/products">Browse products</ButtonLink>}
        />
      </div>
    )
  }

  const startPayment = async (order: OrderDetail) => {
    try {
      const session = await account.startCheckout(order.id)
      safeRedirect(session.checkoutUrl)
    } catch (error) {
      setPlaced({ order, paymentError: errorMessage(error), unavailable: errorCode(error) === 'PAYMENTS_UNAVAILABLE' })
      setPlacing(false)
    }
  }

  const placeOrder = async () => {
    if (!effectiveChoice) {
      setStep(1)
      return
    }
    setPlacing(true)
    let order: OrderDetail
    try {
      order = await account.createOrder({
        deliveryMethod,
        phone: phone.trim() || null,
        customerNote: note.trim() || null,
        ...(effectiveChoice.kind === 'saved'
          ? { addressId: effectiveChoice.id }
          : { shippingAddress: { ...effectiveChoice.input, makeDefault: false }, saveAddress: effectiveChoice.save }),
      })
    } catch (error) {
      setPlacing(false)
      const code = errorCode(error)
      toast.error(errorMessage(error))
      if (code === 'CART_NOT_READY' || code === 'INSUFFICIENT_STOCK') {
        await queryClient.invalidateQueries({ queryKey: ['cart'] })
        setStep(0)
      } else if (code === 'ADDRESS_REQUIRED') setStep(1)
      return
    }
    void queryClient.invalidateQueries({ queryKey: ['orders'] })
    void queryClient.invalidateQueries({ queryKey: ['addresses'] })
    await startPayment(order)
  }

  const next = () => setStep((s) => Math.min(3, s + 1))
  const back = () => setStep((s) => Math.max(0, s - 1))

  return (
    <div className="container-page py-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold tracking-tight">Checkout</h1>
        <p className="flex items-center gap-1.5 text-sm text-fg-muted">
          <Lock className="h-4 w-4" /> Secure checkout
        </p>
      </div>
      <div className="mt-6">
        <CheckoutSteps current={step} onSelect={setStep} />
      </div>
      <div className="mt-6">
        <VerifyEmailBanner />
      </div>

      <div className="mt-8 grid items-start gap-10 lg:grid-cols-[1fr_24rem]">
        <AnimatePresence mode="wait" initial={false}>
          <motion.section
            key={step}
            initial={{ opacity: 0, x: 12 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -12 }}
            transition={{ duration: 0.2 }}
            className="rounded-3xl border border-line bg-surface p-6 sm:p-8"
          >
            {step === 0 && (
              <StepShell icon={<ShoppingBag className="h-5 w-5" />} title="Review your bag" description="Double-check items and quantities.">
                <MiniLines quote={quote} />
                {!quote.checkoutReady && (
                  <Alert tone="warning" className="mt-6" title="Some items need attention">
                    Update your cart before continuing.{' '}
                    <Link to="/cart" className="font-medium underline">
                      Go to cart
                    </Link>
                  </Alert>
                )}
                <div className="mt-6 border-t border-line pt-6">
                  <CouponForm quote={quote} />
                </div>
                <StepActions>
                  <ButtonLink to="/cart" variant="ghost" icon={<ArrowLeft className="h-4 w-4" />}>
                    Edit cart
                  </ButtonLink>
                  <Button onClick={next} disabled={!quote.checkoutReady}>
                    Continue to address
                  </Button>
                </StepActions>
              </StepShell>
            )}

            {step === 1 && (
              <StepShell icon={<MapPin className="h-5 w-5" />} title="Shipping address" description="Where should we send your order?">
                {addresses.isPending ? (
                  <Skeleton className="h-32" />
                ) : (
                  <>
                    {(addresses.data?.length ?? 0) > 0 && !addingAddress && (
                      <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Saved addresses">
                        {addresses.data!.map((address) => {
                          const selected = effectiveChoice?.kind === 'saved' && effectiveChoice.id === address.id
                          return (
                            <button
                              key={address.id}
                              type="button"
                              role="radio"
                              aria-checked={selected}
                              onClick={() => setChoice({ kind: 'saved', id: address.id })}
                              className={cn(
                                'rounded-2xl border p-4 text-left transition',
                                selected ? 'border-brand-600 ring-4 ring-brand-500/15' : 'border-line hover:border-fg-subtle',
                              )}
                            >
                              <p className="mb-2 text-xs font-semibold tracking-wide text-fg-subtle uppercase">
                                {address.label ?? 'Address'} {address.isDefault && '· Default'}
                              </p>
                              <AddressLines address={address} />
                            </button>
                          )
                        })}
                        {effectiveChoice?.kind === 'new' && (
                          <button
                            type="button"
                            role="radio"
                            aria-checked
                            onClick={() => setAddingAddress(true)}
                            className="rounded-2xl border border-brand-600 p-4 text-left ring-4 ring-brand-500/15"
                          >
                            <p className="mb-2 text-xs font-semibold tracking-wide text-fg-subtle uppercase">New address</p>
                            <AddressLines address={effectiveChoice.input} />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setAddingAddress(true)}
                          className="flex min-h-32 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-line text-sm font-medium text-fg-muted hover:border-fg-subtle hover:text-fg"
                        >
                          <Plus className="h-5 w-5" /> Use a new address
                        </button>
                      </div>
                    )}
                    {(addingAddress || (addresses.data?.length ?? 0) === 0) && (
                      <AddressForm
                        id="checkout-address"
                        showLabel={false}
                        defaultCheckboxLabel="Save this address to my account"
                        defaultValues={toAddressFormInput(
                          effectiveChoice?.kind === 'new' ? { ...effectiveChoice.input, isDefault: effectiveChoice.save } : null,
                          user ? `${user.firstName} ${user.lastName}` : '',
                        )}
                        onSubmit={(input) => {
                          setChoice({ kind: 'new', input, save: Boolean(input.makeDefault) })
                          setAddingAddress(false)
                          next()
                        }}
                      />
                    )}
                  </>
                )}
                <StepActions>
                  <Button variant="ghost" onClick={addingAddress && (addresses.data?.length ?? 0) > 0 ? () => setAddingAddress(false) : back} icon={<ArrowLeft className="h-4 w-4" />}>
                    {addingAddress && (addresses.data?.length ?? 0) > 0 ? 'Saved addresses' : 'Back'}
                  </Button>
                  {addingAddress || (addresses.data?.length ?? 0) === 0 ? (
                    <Button type="submit" form="checkout-address">
                      Continue to delivery
                    </Button>
                  ) : (
                    <Button onClick={next} disabled={!effectiveChoice}>
                      Continue to delivery
                    </Button>
                  )}
                </StepActions>
              </StepShell>
            )}

            {step === 2 && (
              <StepShell icon={<Truck className="h-5 w-5" />} title="Delivery" description="Choose how fast you want it.">
                <div className="grid gap-3" role="radiogroup" aria-label="Delivery method">
                  {(methods.data ?? []).map((option) => {
                    const selected = deliveryMethod === option.method
                    const free = option.freeAboveThreshold && quote.subtotal - quote.discount >= quote.freeShippingThreshold
                    return (
                      <button
                        key={option.method}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => setDeliveryMethod(option.method)}
                        className={cn(
                          'flex items-center justify-between gap-4 rounded-2xl border p-4 text-left transition',
                          selected ? 'border-brand-600 ring-4 ring-brand-500/15' : 'border-line hover:border-fg-subtle',
                        )}
                      >
                        <span>
                          <span className="block font-medium">{option.label}</span>
                          <span className="text-sm text-fg-muted">{option.estimate}</span>
                        </span>
                        <span className="font-semibold tabular-nums">{free || option.price === 0 ? 'Free' : formatMoney(option.price)}</span>
                      </button>
                    )
                  })}
                </div>
                <div className="mt-6 grid gap-4">
                  <Field label="Contact phone" hint="Optional. Only used if the courier needs to reach you.">
                    {(p) => <Input {...p} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={32} autoComplete="tel" />}
                  </Field>
                  <Field label="Order note" hint="Optional. Delivery instructions or a gift message.">
                    {(p) => <Textarea {...p} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={3} />}
                  </Field>
                </div>
                <StepActions>
                  <Button variant="ghost" onClick={back} icon={<ArrowLeft className="h-4 w-4" />}>
                    Back
                  </Button>
                  <Button onClick={next}>Review order</Button>
                </StepActions>
              </StepShell>
            )}

            {step === 3 && (
              <StepShell icon={<CreditCard className="h-5 w-5" />} title="Review & pay" description="Check everything, then continue to secure payment.">
                <div className="grid gap-6 sm:grid-cols-2">
                  <ReviewBlock title="Ship to" onEdit={() => setStep(1)}>
                    {chosenAddress ? <AddressLines address={chosenAddress} /> : <p className="text-sm text-rose-600">Choose an address</p>}
                  </ReviewBlock>
                  <ReviewBlock title="Delivery" onEdit={() => setStep(2)}>
                    <p className="text-sm text-fg-muted">
                      {methods.data?.find((m) => m.method === deliveryMethod)?.label ?? deliveryMethod}
                      <br />
                      {methods.data?.find((m) => m.method === deliveryMethod)?.estimate}
                    </p>
                    {note.trim() && <p className="mt-2 text-sm text-fg-muted italic">“{note.trim()}”</p>}
                  </ReviewBlock>
                </div>
                <div className="mt-6 border-t border-line pt-6">
                  <MiniLines quote={quote} />
                </div>
                {payments.data && !payments.data.enabled && (
                  <Alert tone="info" className="mt-6" title="Online payments are disabled here">
                    Stripe isn't configured in this environment. Your order will be created and the items reserved, but you
                    won't be able to pay until test keys are set.
                  </Alert>
                )}
                {payments.data?.enabled && payments.data.mode === 'test' && (
                  <Alert tone="info" className="mt-6" title="Stripe test mode">
                    Use card 4242 4242 4242 4242 with any future expiry date and any CVC. No real charge is made.
                  </Alert>
                )}
                <StepActions>
                  <Button variant="ghost" onClick={back} icon={<ArrowLeft className="h-4 w-4" />}>
                    Back
                  </Button>
                  <Button
                    size="lg"
                    onClick={() => void placeOrder()}
                    loading={placing}
                    disabled={placing || isUpdating || !quote.checkoutReady || !user?.emailVerified}
                    icon={<Lock className="h-4 w-4" />}
                  >
                    Place order · {formatMoney(quote.total)}
                  </Button>
                </StepActions>
                <p className="mt-4 text-right text-xs text-fg-subtle">
                  By placing your order you agree to our{' '}
                  <Link to="/terms" className="underline">
                    terms
                  </Link>
                  . You'll be redirected to Stripe to pay.
                </p>
              </StepShell>
            )}
          </motion.section>
        </AnimatePresence>

        <aside className="space-y-6 rounded-3xl border border-line bg-surface p-6 shadow-soft lg:sticky lg:top-24" aria-label="Order summary">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Summary</h2>
            <button type="button" className="text-sm text-fg-muted hover:text-fg" onClick={() => navigate('/cart')}>
              Edit
            </button>
          </div>
          <MiniLines quote={quote} />
          <Totals quote={quote} className={cn(isUpdating && 'opacity-60')} />
          <div className="flex items-center gap-2 text-xs text-fg-muted">
            <ArrowRight className="h-3.5 w-3.5" /> Prices are calculated securely on our servers.
          </div>
        </aside>
      </div>
    </div>
  )
}

function StepShell({ icon, title, description, children }: { icon: ReactNode; title: string; description: string; children: ReactNode }) {
  return (
    <div>
      <div className="mb-6 flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-700 dark:bg-brand-950 dark:text-brand-300">{icon}</span>
        <div>
          <h2 className="text-lg font-semibold">{title}</h2>
          <p className="text-sm text-fg-muted">{description}</p>
        </div>
      </div>
      {children}
    </div>
  )
}

function StepActions({ children }: { children: ReactNode }) {
  return <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-6">{children}</div>
}

function ReviewBlock({ title, onEdit, children }: { title: string; onEdit: () => void; children: ReactNode }) {
  return (
    <div className="rounded-2xl bg-subtle p-4">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold">{title}</h3>
        <button type="button" onClick={onEdit} className="text-xs font-medium text-brand-700 hover:underline dark:text-brand-300">
          Change
        </button>
      </div>
      {children}
    </div>
  )
}

function PaymentStep({ order, paymentError, unavailable }: { order: OrderDetail; paymentError: string; unavailable: boolean }) {
  const [retrying, setRetrying] = useState(false)
  const retry = async () => {
    setRetrying(true)
    try {
      const session = await account.startCheckout(order.id)
      safeRedirect(session.checkoutUrl)
    } catch (error) {
      toast.error(errorMessage(error))
      setRetrying(false)
    }
  }
  return (
    <div className="container-page py-10">
      <CheckoutSteps current={4} />
      <div className="mx-auto mt-12 max-w-xl rounded-3xl border border-line bg-surface p-8 text-center shadow-soft">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300">
          <CreditCard className="h-6 w-6" />
        </span>
        <h1 className="mt-4 text-2xl font-semibold tracking-tight">Order {order.orderNumber} is reserved</h1>
        <p className="mt-2 text-fg-muted">
          {unavailable
            ? "Online payment isn't configured in this environment, so we couldn't open Stripe Checkout."
            : `We couldn't start the payment: ${paymentError}`}
        </p>
        {order.expiresAt && (
          <p className="mt-2 text-sm text-fg-muted">Your items are held until {formatDateTime(order.expiresAt)}.</p>
        )}
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <ButtonLink to={`/account/orders/${order.id}`} variant="outline">
            View order
          </ButtonLink>
          {!unavailable && (
            <Button onClick={() => void retry()} loading={retrying}>
              Try payment again
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
