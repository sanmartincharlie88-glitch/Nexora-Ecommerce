import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { FreeShippingProgress } from '../layout/CartDrawer'

describe('FreeShippingProgress', () => {
  it('reports what is left to spend, in money, from the server figures', () => {
    render(<FreeShippingProgress remaining={41} threshold={75} />)
    expect(screen.getByRole('status')).toHaveTextContent('Add $41.00 for free standard shipping.')
    const bar = screen.getByRole('progressbar', { name: 'Progress towards free shipping' })
    expect(bar).toHaveAttribute('aria-valuenow', '34')
    expect(bar).toHaveAttribute('aria-valuemax', '75')
    expect(bar).toHaveAttribute('aria-valuetext', '$34.00 of $75.00')
  })

  it('confirms in its live region once the threshold is reached', async () => {
    const { rerender } = render(<FreeShippingProgress remaining={12.5} threshold={75} />)
    rerender(<FreeShippingProgress remaining={0} threshold={75} />)
    expect(await screen.findByText("You've unlocked free standard shipping.")).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent("You've unlocked free standard shipping.")
    const bar = screen.getByRole('progressbar')
    expect(bar).toHaveAttribute('aria-valuenow', '75')
    expect(bar).toHaveAttribute('aria-valuetext', 'Free standard shipping unlocked')
  })
})
