import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProductSummary } from '@/api/types'
import { renderAt } from '@/test/render'
import { ProductCard } from '../product/ProductCard'

const add = vi.fn()
const toggle = vi.fn()
vi.mock('@/hooks/useCart', () => ({ useCart: () => ({ add }) }))
vi.mock('@/hooks/useWishlist', () => ({ useWishlist: () => ({ isSaved: (id: number) => id === 2, toggle }) }))

const product = (overrides: Partial<ProductSummary> = {}): ProductSummary => ({
  id: 1,
  slug: 'aria-headphones',
  name: 'Aria Headphones',
  shortDescription: null,
  brand: 'Sora Audio',
  price: 200,
  discountPrice: 150,
  finalPrice: 150,
  discountPercent: 25,
  imageUrl: 'https://images.unsplash.com/photo-1',
  category: { id: 1, name: 'Audio', slug: 'audio' },
  averageRating: 4.5,
  reviewCount: 12,
  stockStatus: 'IN_STOCK',
  lowStockQuantity: null,
  featured: true,
  createdAt: '2026-01-01T00:00:00Z',
  ...overrides,
})

describe('ProductCard', () => {
  beforeEach(() => {
    add.mockReset()
    toggle.mockReset()
  })

  it('links to the product and shows discount and price', async () => {
    renderAt(<ProductCard product={product()} />)
    expect(await screen.findByRole('link', { name: 'Aria Headphones' })).toHaveAttribute('href', '/products/aria-headphones')
    expect(screen.getByText('−25%')).toBeInTheDocument()
    expect(screen.getByText('$150.00')).toBeInTheDocument()
  })

  it('adds to cart and toggles the wishlist', async () => {
    renderAt(<ProductCard product={product()} />)
    await userEvent.click(await screen.findByRole('button', { name: 'Add Aria Headphones to cart' }))
    expect(add).toHaveBeenCalledWith(1, 1, 'Aria Headphones')
    await userEvent.click(screen.getByRole('button', { name: 'Save Aria Headphones to wishlist' }))
    expect(toggle).toHaveBeenCalledWith(1)
  })

  it('hides add-to-cart when sold out and reflects saved state', async () => {
    renderAt(<ProductCard product={product({ id: 2, stockStatus: 'OUT_OF_STOCK', discountPercent: null })} />)
    expect(await screen.findByText('Sold out')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /add .* to cart/i })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /remove aria headphones from wishlist/i })).toHaveAttribute('aria-pressed', 'true')
  })

  it('confirms a successful quick add and keeps focus on the button', async () => {
    add.mockResolvedValue(true)
    renderAt(<ProductCard product={product()} />)
    const button = await screen.findByRole('button', { name: 'Add Aria Headphones to cart' })
    await userEvent.click(button)
    expect(await screen.findByRole('button', { name: 'Added Aria Headphones to cart' })).toHaveFocus()
  })

  it('adds once when clicked twice in quick succession', async () => {
    add.mockResolvedValue(true)
    renderAt(<ProductCard product={product()} />)
    await userEvent.dblClick(await screen.findByRole('button', { name: 'Add Aria Headphones to cart' }))
    await screen.findByRole('button', { name: 'Added Aria Headphones to cart' })
    expect(add).toHaveBeenCalledTimes(1)
  })

  describe('when adding fails', () => {
    afterEach(() => {
      vi.useRealTimers()
    })

    it('offers a retry, then settles back to idle', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true })
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      add.mockResolvedValue(false)
      renderAt(<ProductCard product={product()} />)
      await user.click(await screen.findByRole('button', { name: 'Add Aria Headphones to cart' }))

      const retry = await screen.findByRole('button', { name: "Couldn't add Aria Headphones to cart. Try again" })
      expect(retry).toHaveFocus()
      await user.click(retry)
      expect(add).toHaveBeenCalledTimes(2)

      await act(() => vi.advanceTimersByTimeAsync(3000))
      expect(screen.getByRole('button', { name: 'Add Aria Headphones to cart' })).toBeInTheDocument()
    })
  })

  it('shows a placeholder when the product has no photo', async () => {
    const { container } = renderAt(<ProductCard product={product({ imageUrl: null })} />)
    await screen.findByRole('link', { name: 'Aria Headphones' })
    expect(container.querySelector('img')).toBeNull()
    expect(container.querySelector('svg.lucide-image-off')).not.toBeNull()
  })

  it('warns when stock is low', async () => {
    renderAt(<ProductCard product={product({ stockStatus: 'LOW_STOCK', lowStockQuantity: 3 })} />)
    expect(await screen.findByText('Only 3 left')).toBeInTheDocument()
  })
})
