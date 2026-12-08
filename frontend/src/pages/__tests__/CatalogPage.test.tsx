import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Category, Page, ProductSummary } from '@/api/types'
import { renderRoutes } from '@/test/render'
import { CatalogPage } from '../CatalogPage'

const products = vi.fn()
vi.mock('@/api/endpoints', () => ({
  catalog: {
    products: (q: unknown) => products(q),
    categories: async (): Promise<Category[]> => [
      { id: 1, name: 'Audio', slug: 'audio', description: 'Headphones and speakers', imageUrl: null, parentId: null, sortOrder: 0, active: true, productCount: 6 },
    ],
  },
}))
vi.mock('@/hooks/useCart', () => ({ useCart: () => ({ add: vi.fn() }) }))
vi.mock('@/hooks/useWishlist', () => ({ useWishlist: () => ({ isSaved: () => false, toggle: vi.fn() }) }))

const item = (id: number, name: string): ProductSummary => ({
  id,
  slug: `p-${id}`,
  name,
  shortDescription: null,
  brand: 'Kova',
  price: 10,
  discountPrice: null,
  finalPrice: 10,
  discountPercent: null,
  imageUrl: null,
  category: { id: 1, name: 'Audio', slug: 'audio' },
  averageRating: 0,
  reviewCount: 0,
  stockStatus: 'IN_STOCK',
  lowStockQuantity: null,
  featured: false,
  createdAt: '2026-01-01T00:00:00Z',
})

const page = (content: ProductSummary[], totalPages = 1): Page<ProductSummary> => ({
  content,
  page: 0,
  size: 12,
  totalElements: content.length,
  totalPages,
  first: true,
  last: totalPages === 1,
})

describe('CatalogPage', () => {
  beforeEach(() => products.mockReset())

  it('reads filters from the URL and passes them to the API', async () => {
    products.mockResolvedValue(page([item(1, 'Lumen Speaker')]))
    renderRoutes([{ path: '/products', element: <CatalogPage /> }], ['/products?category=audio&onSale=true&minPrice=20&sort=price_asc&page=2'])
    expect(await screen.findByRole('link', { name: 'Lumen Speaker' })).toBeInTheDocument()
    expect(products).toHaveBeenLastCalledWith(
      expect.objectContaining({ category: 'audio', onSale: true, minPrice: 20, sort: 'price_asc', page: 2, size: 12 }),
    )
    expect(await screen.findByRole('heading', { level: 1, name: 'Audio' })).toBeInTheDocument()
  })

  it('updates the URL when a filter changes and resets the page', async () => {
    products.mockResolvedValue(page([item(1, 'Lumen Speaker')]))
    const { router } = renderRoutes([{ path: '/products', element: <CatalogPage /> }], ['/products?page=3'])
    await screen.findByRole('link', { name: 'Lumen Speaker' })
    const filters = screen.getByRole('complementary', { name: 'Filters' })
    await userEvent.click(within(filters).getByLabelText('In stock only'))
    expect(router.state.location.search).toBe('?inStock=true')
  })

  it('shows an empty state with a reset action', async () => {
    products.mockResolvedValue(page([]))
    const { router } = renderRoutes([{ path: '/products', element: <CatalogPage /> }], ['/products?q=zzz'])
    expect(await screen.findByText('No products match your filters')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(router.state.location.search).toBe('')
  })
})
