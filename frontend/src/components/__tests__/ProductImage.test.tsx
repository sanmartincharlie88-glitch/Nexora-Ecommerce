import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ProductImage } from '../product/ProductImage'

describe('ProductImage', () => {
  it('requests a responsive Unsplash rendition and fades in once loaded', () => {
    render(<ProductImage src="https://images.unsplash.com/photo-1?x=1" alt="Aria headphones" fit="cover" widths={[400, 800]} sizes="50vw" />)
    const img = screen.getByRole('img', { name: 'Aria headphones' })
    expect(img.getAttribute('srcset')).toContain('w=400')
    expect(img).toHaveAttribute('loading', 'lazy')
    expect(img).toHaveClass('opacity-0')
    fireEvent.load(img)
    expect(img).toHaveClass('opacity-100')
  })

  it('loads above-the-fold images eagerly with high priority', () => {
    render(<ProductImage src="https://images.unsplash.com/photo-1" alt="Hero" fit="cover" priority />)
    const img = screen.getByRole('img', { name: 'Hero' })
    expect(img).toHaveAttribute('loading', 'eager')
    expect(img).toHaveAttribute('fetchpriority', 'high')
  })

  it('only asks for CORS where pixels may be read', () => {
    const { rerender } = render(<ProductImage src="https://images.unsplash.com/photo-1" alt="a" />)
    expect(screen.getByRole('img')).toHaveAttribute('crossorigin', 'anonymous')
    rerender(<ProductImage src="https://cdn.example.com/p.jpg" alt="a" />)
    expect(screen.getByRole('img')).not.toHaveAttribute('crossorigin')
  })

  it('replaces a broken image with a labelled placeholder', () => {
    render(<ProductImage src="https://images.unsplash.com/photo-broken" alt="Insulated bottle" />)
    fireEvent.error(screen.getByRole('img', { name: 'Insulated bottle' }))
    const placeholder = screen.getByRole('img', { name: 'Insulated bottle' })
    expect(placeholder.tagName).toBe('DIV')
  })
})
