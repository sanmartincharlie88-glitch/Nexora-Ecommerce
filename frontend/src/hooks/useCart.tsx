import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import { toast } from 'sonner'
import { errorMessage } from '@/api/client'
import { cart as cartApi } from '@/api/endpoints'
import type { DeliveryMethod, Quote, QuoteLine } from '@/api/types'
import { guestCart } from '@/lib/guestCart'
import { useAuth } from './useAuth'

interface CartContextValue {
  quote: Quote | undefined
  isLoading: boolean
  isUpdating: boolean
  count: number
  deliveryMethod: DeliveryMethod
  setDeliveryMethod: (method: DeliveryMethod) => void
  /** Resolves true once the item is in the cart; failures are reported with a toast and resolve false. */
  add: (productId: number, quantity?: number, name?: string) => Promise<boolean>
  setQuantity: (line: QuoteLine, quantity: number) => Promise<void>
  remove: (line: QuoteLine) => Promise<void>
  applyCoupon: (code: string) => Promise<Quote>
  removeCoupon: () => Promise<void>
  drawerOpen: boolean
  /** Name of the item whose addition opened the drawer, shown there as the confirmation. */
  lastAdded: string | null
  /** Successful additions so far; the header pulses the cart badge when it changes. */
  addedCount: number
  openDrawer: () => void
  closeDrawer: () => void
}

const CartContext = createContext<CartContextValue | null>(null)

export function CartProvider({ children }: { children: ReactNode }) {
  const { status } = useAuth()
  const queryClient = useQueryClient()
  const signedIn = status === 'authenticated'
  const guest = useSyncExternalStore(guestCart.subscribe, guestCart.getSnapshot, guestCart.getSnapshot)
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>('STANDARD')
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [lastAdded, setLastAdded] = useState<string | null>(null)
  const [addedCount, setAddedCount] = useState(0)

  const serverKey = ['cart', 'server', deliveryMethod] as const
  const server = useQuery({
    queryKey: serverKey,
    queryFn: () => cartApi.get(deliveryMethod),
    enabled: signedIn,
    placeholderData: keepPreviousData,
  })
  const guestQuote = useQuery({
    queryKey: ['guest-quote', guest.items, guest.couponCode, deliveryMethod],
    queryFn: () => cartApi.quote({ items: guest.items, couponCode: guest.couponCode, deliveryMethod }),
    enabled: status === 'anonymous' && guest.items.length > 0,
    placeholderData: keepPreviousData,
  })

  // On sign-in, fold the guest cart into the account cart exactly once.
  const merging = useRef(false)
  useEffect(() => {
    if (!signedIn || merging.current) return
    const snapshot = guestCart.getSnapshot()
    if (snapshot.items.length === 0) return
    merging.current = true
    cartApi
      .merge(snapshot.items)
      .then(async (quote) => {
        guestCart.clear()
        queryClient.setQueryData(['cart', 'server', 'STANDARD'], quote)
        if (snapshot.couponCode) await cartApi.applyCoupon(snapshot.couponCode).catch(() => undefined)
        await queryClient.invalidateQueries({ queryKey: ['cart'] })
      })
      .catch((error) => toast.error(errorMessage(error, 'We could not restore your saved cart.')))
      .finally(() => {
        merging.current = false
      })
  }, [signedIn, queryClient])

  const accept = useCallback(
    (quote: Quote) => {
      queryClient.setQueryData(['cart', 'server', quote.deliveryMethod], quote)
      // Mutations are priced with the default method; re-price any other method that is on screen.
      void queryClient.invalidateQueries({
        queryKey: ['cart', 'server'],
        predicate: (query) => query.queryKey[2] !== quote.deliveryMethod,
      })
    },
    [queryClient],
  )

  const mutation = useMutation({
    mutationFn: (action: () => Promise<Quote>) => action(),
    onSuccess: accept,
  })

  const add = useCallback(
    async (productId: number, quantity = 1, name?: string) => {
      try {
        if (signedIn) await mutation.mutateAsync(() => cartApi.add(productId, quantity))
        else guestCart.add(productId, quantity)
        // The drawer confirms the addition itself; a toast on top of it would cover its checkout buttons.
        setLastAdded(name ?? 'Item')
        setAddedCount((n) => n + 1)
        setDrawerOpen(true)
        return true
      } catch (error) {
        toast.error(errorMessage(error))
        return false
      }
    },
    [signedIn, mutation],
  )

  const setQuantity = useCallback(
    async (line: QuoteLine, quantity: number) => {
      try {
        if (signedIn && line.id != null) {
          const id = line.id
          await mutation.mutateAsync(() => cartApi.update(id, quantity))
        } else guestCart.setQuantity(line.productId, quantity)
      } catch (error) {
        toast.error(errorMessage(error))
      }
    },
    [signedIn, mutation],
  )

  const remove = useCallback(
    async (line: QuoteLine) => {
      try {
        if (signedIn && line.id != null) {
          const id = line.id
          await mutation.mutateAsync(() => cartApi.remove(id))
        } else guestCart.remove(line.productId)
      } catch (error) {
        toast.error(errorMessage(error))
      }
    },
    [signedIn, mutation],
  )

  const applyCoupon = useCallback(
    async (code: string) => {
      if (signedIn) return mutation.mutateAsync(() => cartApi.applyCoupon(code))
      const quote = await cartApi.quote({ items: guestCart.getSnapshot().items, couponCode: code, deliveryMethod })
      if (quote.couponError) throw new Error(quote.couponError)
      guestCart.setCoupon(code)
      return quote
    },
    [signedIn, mutation, deliveryMethod],
  )

  const removeCoupon = useCallback(async () => {
    if (signedIn) await mutation.mutateAsync(() => cartApi.removeCoupon())
    else guestCart.setCoupon(null)
  }, [signedIn, mutation])

  const quote = signedIn ? server.data : guest.items.length > 0 ? guestQuote.data : undefined
  const count = signedIn
    ? (server.data?.items.reduce((sum, l) => sum + l.quantity, 0) ?? 0)
    : guest.items.reduce((sum, l) => sum + l.quantity, 0)

  const value = useMemo<CartContextValue>(
    () => ({
      quote,
      isLoading: status === 'loading' || (signedIn ? server.isPending : guest.items.length > 0 && guestQuote.isPending),
      isUpdating: mutation.isPending || server.isFetching || guestQuote.isFetching,
      count,
      deliveryMethod,
      setDeliveryMethod,
      add,
      setQuantity,
      remove,
      applyCoupon,
      removeCoupon,
      drawerOpen,
      lastAdded,
      addedCount,
      openDrawer: () => {
        setLastAdded(null)
        setDrawerOpen(true)
      },
      closeDrawer: () => setDrawerOpen(false),
    }),
    [
      quote,
      status,
      signedIn,
      server.isPending,
      server.isFetching,
      guest.items.length,
      guestQuote.isPending,
      guestQuote.isFetching,
      mutation.isPending,
      count,
      deliveryMethod,
      add,
      setQuantity,
      remove,
      applyCoupon,
      removeCoupon,
      drawerOpen,
      lastAdded,
      addedCount,
    ],
  )

  return <CartContext value={value}>{children}</CartContext>
}

export function useCart() {
  const context = useContext(CartContext)
  if (!context) throw new Error('useCart must be used inside <CartProvider>')
  return context
}
