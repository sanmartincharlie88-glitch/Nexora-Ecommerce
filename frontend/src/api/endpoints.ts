import { api } from './client'
import type {
  Address,
  AddressInput,
  AdminOrderSummary,
  AdminProduct,
  AdminUserDetail,
  AdminUserSummary,
  AnalyticsReport,
  AuditLog,
  AuthResponse,
  Category,
  Coupon,
  CouponInput,
  CreateOrderInput,
  Dashboard,
  DeliveryMethod,
  DeliveryOption,
  Granularity,
  InventoryRow,
  InventoryTransaction,
  InventoryTransactionType,
  NotificationItem,
  OrderDetail,
  OrderStatus,
  OrderSummary,
  Page,
  PaymentsMeta,
  ProductDetail,
  ProductInput,
  ProductStatus,
  ProductSummary,
  Quote,
  Review,
  ReviewSummary,
  Role,
  SearchSuggestion,
  SecurityOverview,
  Testimonial,
  User,
} from './types'

type Params = Record<string, string | number | boolean | null | undefined>

/** Drops empty values so URLs stay clean and cacheable. */
function clean(params: Params): Params {
  return Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ''))
}

const data = <T>(promise: Promise<{ data: T }>) => promise.then((response) => response.data)

export interface ProductQuery {
  q?: string
  category?: string
  minPrice?: number
  maxPrice?: number
  minRating?: number
  inStock?: boolean
  onSale?: boolean
  featured?: boolean
  sort?: string
  page?: number
  size?: number
}

export const catalog = {
  categories: () => data(api.get<Category[]>('/categories')),
  products: (query: ProductQuery) => data(api.get<Page<ProductSummary>>('/products', { params: clean({ ...query }) })),
  suggestions: (q: string) => data(api.get<SearchSuggestion[]>('/products/search', { params: { q } })),
  product: (idOrSlug: string | number) => data(api.get<ProductDetail>(`/products/${idOrSlug}`)),
  related: (idOrSlug: string | number) => data(api.get<ProductSummary[]>(`/products/${idOrSlug}/related`)),
  reviews: (productId: number, sort?: string, page = 0) =>
    data(api.get<Page<Review>>(`/products/${productId}/reviews`, { params: clean({ sort, page, size: 5 }) })),
  reviewSummary: (productId: number) => data(api.get<ReviewSummary>(`/products/${productId}/reviews/summary`)),
  createReview: (productId: number, body: { rating: number; title: string; body: string }) =>
    data(api.post<Review>(`/products/${productId}/reviews`, body)),
  updateReview: (id: number, body: { rating: number; title: string; body: string }) =>
    data(api.put<Review>(`/reviews/${id}`, body)),
  deleteReview: (id: number) => api.delete(`/reviews/${id}`),
  featuredReviews: () => data(api.get<Testimonial[]>('/reviews/featured')),
  subscribe: (email: string) => api.post('/newsletter/subscribe', { email }),
}

export interface QuoteInput {
  items: { productId: number; quantity: number }[]
  couponCode?: string | null
  deliveryMethod?: DeliveryMethod
}

export const cart = {
  get: (deliveryMethod?: DeliveryMethod) => data(api.get<Quote>('/cart', { params: clean({ deliveryMethod }) })),
  add: (productId: number, quantity: number) => data(api.post<Quote>('/cart/items', { productId, quantity })),
  update: (itemId: number, quantity: number) => data(api.put<Quote>(`/cart/items/${itemId}`, { quantity })),
  remove: (itemId: number) => data(api.delete<Quote>(`/cart/items/${itemId}`)),
  clear: () => data(api.delete<Quote>('/cart')),
  applyCoupon: (code: string) => data(api.post<Quote>('/cart/coupon', { code })),
  removeCoupon: () => data(api.delete<Quote>('/cart/coupon')),
  merge: (items: { productId: number; quantity: number }[]) => data(api.post<Quote>('/cart/merge', { items })),
  quote: (input: QuoteInput) => data(api.post<Quote>('/cart/quote', input)),
  deliveryMethods: () => data(api.get<DeliveryOption[]>('/meta/delivery-methods')),
}

export const auth = {
  login: (email: string, password: string) => data(api.post<AuthResponse>('/auth/login', { email, password })),
  register: (body: { email: string; password: string; firstName: string; lastName: string }) =>
    data(api.post<AuthResponse>('/auth/register', body)),
  logout: () => api.post('/auth/logout', null, { skipAuthRefresh: true }),
  forgotPassword: (email: string) => api.post('/auth/forgot-password', { email }),
  resetPassword: (token: string, newPassword: string) => api.post('/auth/reset-password', { token, newPassword }),
  verifyEmail: (token: string) => api.post('/auth/verify-email', { token }),
  resendVerification: () => api.post('/auth/resend-verification'),
}

export const account = {
  me: () => data(api.get<User>('/users/me')),
  updateProfile: (body: { firstName: string; lastName: string; phone?: string | null }) =>
    data(api.put<User>('/users/me', body)),
  /** Rotates the session: other devices are signed out, this one receives a fresh token. */
  changePassword: (currentPassword: string, newPassword: string) =>
    data(api.put<AuthResponse>('/users/me/password', { currentPassword, newPassword })),
  updatePreferences: (body: { orderUpdates?: boolean; promotions?: boolean; securityAlerts?: boolean }) =>
    data(api.put<User>('/users/me/notification-preferences', body)),
  addresses: () => data(api.get<Address[]>('/users/me/addresses')),
  createAddress: (body: AddressInput) => data(api.post<Address>('/users/me/addresses', body)),
  updateAddress: (id: number, body: AddressInput) => data(api.put<Address>(`/users/me/addresses/${id}`, body)),
  makeDefaultAddress: (id: number) => data(api.patch<Address>(`/users/me/addresses/${id}/default`)),
  deleteAddress: (id: number) => api.delete(`/users/me/addresses/${id}`),
  orders: (page = 0) => data(api.get<Page<OrderSummary>>('/orders', { params: { page, size: 10 } })),
  order: (id: number | string) => data(api.get<OrderDetail>(`/orders/${id}`)),
  orderByNumber: (orderNumber: string) => data(api.get<OrderDetail>(`/orders/number/${orderNumber}`)),
  createOrder: (body: CreateOrderInput) => data(api.post<OrderDetail>('/orders', body)),
  cancelOrder: (id: number, reason?: string) => data(api.post<OrderDetail>(`/orders/${id}/cancel`, { reason })),
  startCheckout: (orderId: number) =>
    data(api.post<{ paymentId: number; sessionId: string; checkoutUrl: string }>('/payments/checkout', { orderId })),
  paymentsMeta: () => data(api.get<PaymentsMeta>('/meta/payments')),
  wishlist: () => data(api.get<{ items: ProductSummary[] }>('/wishlist')),
  wishlistIds: () => data(api.get<number[]>('/wishlist/ids')),
  addToWishlist: (productId: number) => api.post('/wishlist/items', { productId }),
  removeFromWishlist: (productId: number) => api.delete(`/wishlist/items/${productId}`),
  notifications: (page = 0) => data(api.get<Page<NotificationItem>>('/notifications', { params: { page, size: 20 } })),
  unreadCount: () => data(api.get<{ count: number }>('/notifications/unread-count')),
  markRead: (id: number) => api.patch(`/notifications/${id}/read`),
  markAllRead: () => api.post('/notifications/read-all'),
}

export interface AdminListQuery {
  q?: string
  userId?: number
  status?: string
  category?: string
  role?: Role
  enabled?: boolean
  sort?: string
  page?: number
  size?: number
  from?: string
  to?: string
}

export const admin = {
  dashboard: () => data(api.get<Dashboard>('/admin/dashboard')),
  analytics: (from?: string, to?: string, granularity?: Granularity) =>
    data(api.get<AnalyticsReport>('/admin/analytics', { params: clean({ from, to, granularity }) })),
  exportCsv: (report: string, from?: string, to?: string, granularity?: Granularity) =>
    data(
      api.get<Blob>('/admin/analytics/export', {
        params: clean({ report, from, to, granularity }),
        responseType: 'blob',
      }),
    ),

  products: (query: AdminListQuery) =>
    data(api.get<Page<AdminProduct>>('/admin/products', { params: clean({ ...query }) })),
  product: (id: number) => data(api.get<AdminProduct>(`/admin/products/${id}`)),
  createProduct: (body: ProductInput) => data(api.post<AdminProduct>('/products', body)),
  updateProduct: (id: number, body: ProductInput) => data(api.put<AdminProduct>(`/products/${id}`, body)),
  setProductStatus: (id: number, status: ProductStatus) =>
    data(api.patch<AdminProduct>(`/admin/products/${id}/status`, { status })),
  deleteProduct: (id: number, permanent = false) => api.delete(`/products/${id}`, { params: { permanent } }),
  uploadImage: (id: number, file: File, altText?: string) => {
    const form = new FormData()
    form.append('file', file)
    return data(
      api.post<AdminProduct>(`/admin/products/${id}/images`, form, { params: clean({ altText }) }),
    )
  },
  addImageUrl: (id: number, url: string, altText?: string) =>
    data(api.post<AdminProduct>(`/admin/products/${id}/images/url`, { url, altText })),
  reorderImages: (id: number, imageIds: number[]) =>
    data(api.put<AdminProduct>(`/admin/products/${id}/images/order`, { imageIds })),
  deleteImage: (id: number, imageId: number) =>
    data(api.delete<AdminProduct>(`/admin/products/${id}/images/${imageId}`)),

  createCategory: (body: Partial<Category>) => data(api.post<Category>('/categories', body)),
  updateCategory: (id: number, body: Partial<Category>) => data(api.put<Category>(`/categories/${id}`, body)),
  deleteCategory: (id: number) => api.delete(`/categories/${id}`),

  inventory: (query: AdminListQuery) =>
    data(api.get<Page<InventoryRow>>('/admin/inventory', { params: clean({ ...query }) })),
  inventorySummary: () => data(api.get<{ outOfStock: number; lowStock: number }>('/admin/inventory/summary')),
  adjustStock: (productId: number, type: InventoryTransactionType, quantity: number, note?: string) =>
    data(api.post<{ quantity: number }>(`/admin/inventory/${productId}/adjustments`, { type, quantity, note })),
  setThreshold: (productId: number, lowStockThreshold: number) =>
    data(api.patch(`/admin/inventory/${productId}/threshold`, { lowStockThreshold })),
  inventoryHistory: (productId: number, page = 0) =>
    data(
      api.get<Page<InventoryTransaction>>(`/admin/inventory/${productId}/transactions`, {
        params: { page, size: 10 },
      }),
    ),

  orders: (query: AdminListQuery) =>
    data(api.get<Page<AdminOrderSummary>>('/admin/orders', { params: clean({ ...query }) })),
  order: (id: number) => data(api.get<OrderDetail>(`/admin/orders/${id}`)),
  updateOrderStatus: (
    id: number,
    body: { status: OrderStatus; note?: string; carrier?: string; trackingNumber?: string },
  ) => data(api.patch<OrderDetail>(`/admin/orders/${id}/status`, body)),
  updateShipping: (id: number, carrier: string, trackingNumber: string) =>
    data(api.patch<OrderDetail>(`/admin/orders/${id}/shipping`, { carrier, trackingNumber })),
  refundOrder: (id: number, body: { amount?: number | null; reason?: string; restock: boolean }) =>
    data(api.post<OrderDetail>(`/admin/orders/${id}/refund`, body)),
  /** Pending orders are cancelled; paid ones are fully refunded and restocked. */
  cancelOrder: (id: number, reason?: string) => data(api.post<OrderDetail>(`/admin/orders/${id}/cancel`, { reason })),

  users: (query: AdminListQuery) =>
    data(api.get<Page<AdminUserSummary>>('/admin/users', { params: clean({ ...query }) })),
  user: (id: number) => data(api.get<AdminUserDetail>(`/admin/users/${id}`)),
  setUserStatus: (id: number, enabled: boolean, reason?: string) =>
    data(api.patch<AdminUserSummary>(`/admin/users/${id}/status`, { enabled, reason })),
  unlockUser: (id: number) => data(api.post<AdminUserSummary>(`/admin/users/${id}/unlock`)),
  setUserRoles: (id: number, roles: Role[]) => data(api.put<AdminUserSummary>(`/admin/users/${id}/roles`, { roles })),

  coupons: (page = 0) => data(api.get<Page<Coupon>>('/admin/coupons', { params: { page, size: 50 } })),
  createCoupon: (body: CouponInput) => data(api.post<Coupon>('/admin/coupons', body)),
  updateCoupon: (id: number, body: CouponInput) => data(api.put<Coupon>(`/admin/coupons/${id}`, body)),
  deleteCoupon: (id: number) => api.delete(`/admin/coupons/${id}`),

  auditLogs: (query: { category?: string; action?: string; outcome?: string; actor?: string; page?: number }) =>
    data(api.get<Page<AuditLog>>('/admin/audit-logs', { params: clean({ ...query, size: 20 }) })),
  securityOverview: (days: number) =>
    data(api.get<SecurityOverview>('/admin/security/overview', { params: { days } })),
}
