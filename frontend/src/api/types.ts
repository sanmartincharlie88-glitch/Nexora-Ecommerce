/** Wire types mirroring the Nexora REST API (`/api/v1`). Monetary values are decimal numbers in USD. */

export interface Page<T> {
  content: T[]
  page: number
  size: number
  totalElements: number
  totalPages: number
  first: boolean
  last: boolean
}

export interface Problem {
  type?: string
  title?: string
  status: number
  detail?: string
  code?: string
  errors?: { field: string; message: string }[]
  requestId?: string
}

export type Role = 'CUSTOMER' | 'ADMIN'
export type StockStatus = 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK'
export type ProductStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED'
export type DeliveryMethod = 'STANDARD' | 'EXPRESS'
export type OrderStatus = 'PENDING' | 'PAID' | 'PROCESSING' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED' | 'REFUNDED'
export type PaymentStatus =
  | 'PENDING'
  | 'SUCCEEDED'
  | 'FAILED'
  | 'EXPIRED'
  | 'PARTIALLY_REFUNDED'
  | 'REFUNDED'
  | 'REQUIRES_REVIEW'

export interface User {
  id: number
  email: string
  firstName: string
  lastName: string
  phone: string | null
  emailVerified: boolean
  roles: Role[]
  notificationPreferences: { orderUpdates: boolean; promotions: boolean; securityAlerts: boolean }
  createdAt: string
}

export interface AuthResponse {
  accessToken: string
  tokenType: string
  expiresIn: number
  user: User
}

export interface CategoryRef {
  id: number
  name: string
  slug: string
}

export interface Category extends CategoryRef {
  description: string | null
  imageUrl: string | null
  parentId: number | null
  sortOrder: number
  active: boolean
  productCount: number
}

export interface ProductSummary {
  id: number
  slug: string
  name: string
  shortDescription: string | null
  brand: string | null
  price: number
  discountPrice: number | null
  finalPrice: number
  discountPercent: number | null
  imageUrl: string | null
  category: CategoryRef
  averageRating: number
  reviewCount: number
  stockStatus: StockStatus
  lowStockQuantity: number | null
  featured: boolean
  createdAt: string
}

export interface ProductImage {
  id: number
  url: string
  altText: string | null
  sortOrder: number
}

export interface Spec {
  name: string
  value: string
}

export interface ProductDetail extends Omit<ProductSummary, 'imageUrl' | 'featured' | 'createdAt'> {
  sku: string
  description: string
  images: ProductImage[]
  specifications: Spec[]
  maxPurchasableQuantity: number
  publishedAt: string | null
}

export interface SearchSuggestion {
  id: number
  slug: string
  name: string
  finalPrice: number
  imageUrl: string | null
  categoryName: string
}

export interface Review {
  id: number
  productId: number
  rating: number
  title: string
  body: string
  authorName: string
  verifiedPurchase: boolean
  mine: boolean
  createdAt: string
  updatedAt: string
}

export interface ReviewSummary {
  averageRating: number
  reviewCount: number
  distribution: Record<string, number>
}

export interface Testimonial {
  id: number
  rating: number
  title: string
  body: string
  authorName: string
  verifiedPurchase: boolean
  productName: string
  productSlug: string
  createdAt: string
}

export interface QuoteLine {
  id: number | null
  productId: number
  slug: string | null
  name: string
  imageUrl: string | null
  unitPrice: number
  originalPrice: number | null
  quantity: number
  lineTotal: number
  available: boolean
  maxQuantity: number
  issue: string | null
}

export interface Quote {
  items: QuoteLine[]
  itemCount: number
  subtotal: number
  discount: number
  shipping: number
  total: number
  currency: string
  deliveryMethod: DeliveryMethod
  coupon: { code: string; description: string | null; discountAmount: number } | null
  couponError: string | null
  freeShippingThreshold: number
  amountToFreeShipping: number
  checkoutReady: boolean
}

export interface DeliveryOption {
  method: DeliveryMethod
  label: string
  estimate: string
  price: number
  freeAboveThreshold: boolean
}

export interface Address {
  id: number
  label: string | null
  fullName: string
  line1: string
  line2: string | null
  city: string
  state: string | null
  postalCode: string
  country: string
  phone: string | null
  isDefault: boolean
}

export type AddressInput = Omit<Address, 'id' | 'isDefault'> & { makeDefault?: boolean }

export interface OrderSummary {
  id: number
  orderNumber: string
  status: OrderStatus
  itemCount: number
  grandTotal: number
  currency: string
  previewImage: string | null
  previewName: string | null
  createdAt: string
}

export interface OrderItem {
  productId: number | null
  name: string
  sku: string
  imageUrl: string | null
  unitPrice: number
  quantity: number
  lineTotal: number
}

export interface OrderDetail {
  id: number
  orderNumber: string
  status: OrderStatus
  items: OrderItem[]
  subtotal: number
  discountTotal: number
  shippingTotal: number
  taxTotal: number
  grandTotal: number
  currency: string
  couponCode: string | null
  shippingAddress: Omit<Address, 'id' | 'isDefault' | 'label'>
  deliveryMethod: DeliveryMethod
  customerName: string
  customerEmail: string
  customerPhone: string | null
  carrier: string | null
  trackingNumber: string | null
  customerNote: string | null
  cancellationReason: string | null
  timeline: { status: OrderStatus; note: string | null; at: string }[]
  payments: {
    id: number
    status: PaymentStatus
    amount: number
    amountRefunded: number
    provider: string
    createdAt: string
  }[]
  expiresAt: string | null
  paidAt: string | null
  shippedAt: string | null
  deliveredAt: string | null
  cancelledAt: string | null
  createdAt: string
  canCancel: boolean
  canPay: boolean
  userId: number
  allowedTransitions: OrderStatus[] | null
}

export interface CreateOrderInput {
  addressId?: number | null
  shippingAddress?: AddressInput | null
  deliveryMethod: DeliveryMethod
  phone?: string | null
  customerNote?: string | null
  saveAddress?: boolean
}

export interface NotificationItem {
  id: number
  type: string
  title: string
  message: string
  link: string | null
  read: boolean
  createdAt: string
}

export interface PaymentsMeta {
  provider: string
  mode: string
  enabled: boolean
}

// ------------------------------------------------------------------ admin

export interface AdminProduct {
  id: number
  sku: string
  slug: string
  name: string
  shortDescription: string | null
  description: string
  brand: string | null
  price: number
  discountPrice: number | null
  finalPrice: number
  category: CategoryRef
  status: ProductStatus
  featured: boolean
  averageRating: number
  reviewCount: number
  soldCount: number
  stockQuantity: number
  lowStockThreshold: number
  stockStatus: StockStatus
  images: ProductImage[]
  specifications: Spec[]
  createdAt: string
  updatedAt: string
  publishedAt: string | null
}

export interface ProductInput {
  name: string
  sku: string
  slug?: string | null
  shortDescription?: string | null
  description: string
  brand?: string | null
  price: number
  discountPrice?: number | null
  categoryId: number
  status: ProductStatus
  featured: boolean
  specifications: Spec[]
  imageUrls?: string[]
  initialStock?: number | null
  lowStockThreshold?: number | null
}

export interface InventoryRow {
  productId: number
  productName: string
  sku: string
  productStatus: ProductStatus
  quantity: number
  lowStockThreshold: number
  stockStatus: StockStatus
  soldCount: number
  updatedAt: string
}

export type InventoryTransactionType = 'INITIAL' | 'RESTOCK' | 'SALE' | 'RELEASE' | 'RETURN' | 'ADJUSTMENT' | 'DAMAGE'

export interface InventoryTransaction {
  id: number
  productId: number
  type: InventoryTransactionType
  quantityChange: number
  quantityAfter: number
  referenceType: string | null
  referenceId: string | null
  note: string | null
  performedBy: number | null
  createdAt: string
}

export interface AdminOrderSummary {
  id: number
  orderNumber: string
  status: OrderStatus
  userId: number
  customerName: string
  customerEmail: string
  itemCount: number
  grandTotal: number
  currency: string
  createdAt: string
  paidAt: string | null
}

export interface AdminUserSummary {
  id: number
  email: string
  firstName: string
  lastName: string
  roles: Role[]
  enabled: boolean
  emailVerified: boolean
  locked: boolean
  createdAt: string
  lastLoginAt: string | null
  orderCount: number
  totalSpent: number
}

export interface AdminUserDetail {
  summary: AdminUserSummary
  phone: string | null
  addresses: Address[]
}

export type DiscountType = 'PERCENTAGE' | 'FIXED_AMOUNT'

export interface Coupon {
  id: number
  code: string
  description: string | null
  discountType: DiscountType
  discountValue: number
  minOrderAmount: number | null
  maxDiscountAmount: number | null
  startsAt: string | null
  expiresAt: string | null
  usageLimit: number | null
  timesUsed: number
  active: boolean
  createdAt: string
}

export type CouponInput = Omit<Coupon, 'id' | 'timesUsed' | 'createdAt'>

export interface RevenuePoint {
  period: string
  revenue: number
  orders: number
  averageOrderValue: number
}

export interface ProductPerformance {
  productId: number
  name: string
  unitsSold: number
  revenue: number
}

export interface CategorySales {
  category: string
  unitsSold: number
  revenue: number
}

export interface RecentTransaction {
  paymentId: number
  orderId: number
  orderNumber: string
  customerName: string
  amount: number
  currency: string
  status: PaymentStatus
  createdAt: string
}

export interface Dashboard {
  totalRevenue: number
  totalOrders: number
  totalCustomers: number
  totalProducts: number
  averageOrderValue: number
  pendingOrders: number
  awaitingFulfilment: number
  completedOrders: number
  lowStockProducts: number
  outOfStockProducts: number
  revenueLast30Days: number
  revenueChangePercent: number | null
  ordersByStatus: Record<string, number>
  monthlyRevenue: RevenuePoint[]
  salesByCategory: CategorySales[]
  bestSellers: ProductPerformance[]
  recentTransactions: RecentTransaction[]
  lowStockItems: InventoryRow[]
}

export type Granularity = 'DAY' | 'WEEK' | 'MONTH'

export interface AnalyticsReport {
  from: string
  to: string
  granularity: Granularity
  summary: { revenue: number; orders: number; averageOrderValue: number; unitsSold: number; newCustomers: number }
  revenue: RevenuePoint[]
  customerGrowth: { period: string; newCustomers: number; cumulativeCustomers: number }[]
  topProducts: ProductPerformance[]
  categories: CategorySales[]
  inventory: {
    productId: number
    name: string
    stock: number
    unitsSold: number
    sellThroughRate: number
    daysOfCover: number | null
  }[]
}

export interface AuditLog {
  id: number
  category: string
  action: string
  outcome: 'SUCCESS' | 'FAILURE' | 'BLOCKED'
  actorUserId: number | null
  actorEmail: string | null
  targetType: string | null
  targetId: string | null
  ipAddress: string | null
  userAgent: string | null
  details: string | null
  createdAt: string
}

export interface SecurityOverview {
  windowDays: number
  failedLogins: number
  successfulLogins: number
  adminActions: number
  accountStatusChanges: number
  suspiciousEvents: number
  dailyLogins: { date: string; successes: number; failures: number }[]
  topFailedLoginIps: { ip: string; attempts: number }[]
  recentSuspiciousEvents: AuditLog[]
}
