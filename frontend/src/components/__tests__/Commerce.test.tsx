import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Pagination, Price, QuantityStepper, Rating } from '../ui/Commerce'

describe('Price', () => {
  it('shows the sale price and the struck-through original', () => {
    render(<Price price={120} finalPrice={90} />)
    expect(screen.getByText('$90.00')).toBeInTheDocument()
    expect(screen.getByText(/was/i).parentElement).toHaveTextContent('Was $120.00')
  })

  it('shows a single price when not discounted', () => {
    render(<Price price={50} finalPrice={50} />)
    expect(screen.getAllByText('$50.00')).toHaveLength(1)
    expect(screen.queryByText(/was/i)).not.toBeInTheDocument()
  })
})

describe('QuantityStepper', () => {
  it('respects min and max', async () => {
    const onChange = vi.fn()
    const { rerender } = render(<QuantityStepper value={1} max={2} onChange={onChange} />)
    expect(screen.getByRole('button', { name: 'Decrease quantity' })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Increase quantity' }))
    expect(onChange).toHaveBeenCalledWith(2)
    rerender(<QuantityStepper value={2} max={2} onChange={onChange} />)
    expect(screen.getByRole('button', { name: 'Increase quantity' })).toBeDisabled()
  })
})

describe('Pagination', () => {
  it('collapses distant pages and marks the current one', async () => {
    const onChange = vi.fn()
    render(<Pagination page={5} totalPages={12} onChange={onChange} />)
    expect(screen.getByRole('button', { name: '6' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getAllByText('…')).toHaveLength(2)
    await userEvent.click(screen.getByRole('button', { name: 'Next page' }))
    expect(onChange).toHaveBeenCalledWith(6)
  })

  it('renders nothing for a single page', () => {
    const { container } = render(<Pagination page={0} totalPages={1} onChange={() => {}} />)
    expect(container).toBeEmptyDOMElement()
  })
})

describe('Rating', () => {
  it('exposes an accessible label', () => {
    render(<Rating value={4.26} count={18} />)
    expect(screen.getByRole('img', { name: 'Rated 4.3 out of 5' })).toBeInTheDocument()
    expect(screen.getByText('(18)')).toBeInTheDocument()
  })
})
