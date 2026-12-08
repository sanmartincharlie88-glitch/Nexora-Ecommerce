/**
 * Cart for signed-out shoppers, persisted in localStorage. It stores only product ids and quantities:
 * prices are always quoted by the server. Merged into the account cart on sign-in.
 */
export interface GuestLine {
  productId: number
  quantity: number
}

export interface GuestCartState {
  items: GuestLine[]
  couponCode: string | null
}

const KEY = 'nexora-guest-cart'
const MAX_LINES = 50
const MAX_QTY = 20
const EMPTY: GuestCartState = { items: [], couponCode: null }

function read(): GuestCartState {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return EMPTY
    const parsed = JSON.parse(raw) as Partial<GuestCartState>
    const items = Array.isArray(parsed.items)
      ? parsed.items
          .filter((l) => Number.isInteger(l?.productId) && Number.isInteger(l?.quantity) && l.quantity > 0)
          .slice(0, MAX_LINES)
          .map((l) => ({ productId: l.productId, quantity: Math.min(l.quantity, MAX_QTY) }))
      : []
    const couponCode = typeof parsed.couponCode === 'string' ? parsed.couponCode.slice(0, 40) : null
    return { items, couponCode }
  } catch {
    return EMPTY
  }
}

let state: GuestCartState = typeof localStorage === 'undefined' ? EMPTY : read()
const listeners = new Set<() => void>()

function commit(next: GuestCartState) {
  state = next
  try {
    if (next.items.length === 0 && !next.couponCode) localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    /* storage full or unavailable: keep the in-memory cart */
  }
  listeners.forEach((listener) => listener())
}

export const guestCart = {
  subscribe(listener: () => void) {
    listeners.add(listener)
    const onStorage = (event: StorageEvent) => {
      if (event.key === KEY) {
        state = read()
        listener()
      }
    }
    window.addEventListener('storage', onStorage)
    return () => {
      listeners.delete(listener)
      window.removeEventListener('storage', onStorage)
    }
  },
  getSnapshot: () => state,
  add(productId: number, quantity: number) {
    const existing = state.items.find((l) => l.productId === productId)
    const items = existing
      ? state.items.map((l) =>
          l.productId === productId ? { ...l, quantity: Math.min(l.quantity + quantity, MAX_QTY) } : l,
        )
      : [...state.items, { productId, quantity: Math.min(quantity, MAX_QTY) }].slice(-MAX_LINES)
    commit({ ...state, items })
  },
  setQuantity(productId: number, quantity: number) {
    if (quantity <= 0) return guestCart.remove(productId)
    commit({
      ...state,
      items: state.items.map((l) => (l.productId === productId ? { ...l, quantity: Math.min(quantity, MAX_QTY) } : l)),
    })
  },
  remove(productId: number) {
    commit({ ...state, items: state.items.filter((l) => l.productId !== productId) })
  },
  setCoupon(couponCode: string | null) {
    commit({ ...state, couponCode })
  },
  clear() {
    commit(EMPTY)
  },
}
