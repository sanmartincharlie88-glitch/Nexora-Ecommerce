import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { ImageLightbox, type LightboxImage } from '../product/ImageLightbox'

const images: LightboxImage[] = [
  { id: 1, url: 'https://images.unsplash.com/photo-1', alt: 'Headphones, front' },
  { id: 2, url: 'https://images.unsplash.com/photo-2', alt: 'Headphones, folded' },
  { id: 3, url: 'https://images.unsplash.com/photo-3', alt: 'Headphones, case' },
]

/** A gallery-like host: a trigger that opens the viewer, and the selected index shared with it. */
function Host() {
  const [open, setOpen] = useState(false)
  const [index, setIndex] = useState(0)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Zoom image {index + 1}
      </button>
      <ImageLightbox open={open} images={images} index={index} onIndexChange={setIndex} onClose={() => setOpen(false)} productName="Aria" />
    </>
  )
}

const nextFrame = () => act(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())))

describe('ImageLightbox', () => {
  it('is a labelled modal dialog that moves focus inside', async () => {
    render(<Host />)
    await userEvent.click(screen.getByRole('button', { name: 'Zoom image 1' }))
    const dialog = screen.getByRole('dialog', { name: 'Aria: image viewer' })
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    await nextFrame()
    expect(dialog).toHaveFocus()
    expect(screen.getByRole('img', { name: 'Headphones, front' })).toBeInTheDocument()
  })

  it('changes image with the arrow keys and the buttons, wrapping at the ends', async () => {
    render(<Host />)
    await userEvent.click(screen.getByRole('button', { name: 'Zoom image 1' }))
    await nextFrame()
    await userEvent.keyboard('{ArrowRight}')
    expect(screen.getByText('Image 2 of 3')).toBeInTheDocument()
    await userEvent.keyboard('{ArrowLeft}{ArrowLeft}')
    expect(screen.getByText('Image 3 of 3')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Next image' }))
    expect(screen.getByText('Image 1 of 3')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Show image 2 of 3' }))
    expect(screen.getByRole('button', { name: 'Show image 2 of 3' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('zooms with + and −, and arrow keys pan instead of changing image while zoomed', async () => {
    render(<Host />)
    await userEvent.click(screen.getByRole('button', { name: 'Zoom image 1' }))
    await nextFrame()
    const zoom = screen.getByRole('button', { name: 'Zoom' })
    expect(zoom).toHaveAttribute('aria-pressed', 'false')
    await userEvent.keyboard('+')
    expect(zoom).toHaveAttribute('aria-pressed', 'true')
    await nextFrame()
    expect(screen.getByRole('region', { name: /zoomed image/i })).toHaveFocus()
    await userEvent.keyboard('{ArrowRight}')
    expect(screen.getByText('Image 1 of 3')).toBeInTheDocument()
    await userEvent.keyboard('-')
    expect(zoom).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('dialog')).toHaveFocus()
  })

  it('closes with Escape and returns focus to the trigger, keeping the image last viewed', async () => {
    render(<Host />)
    await userEvent.click(screen.getByRole('button', { name: 'Zoom image 1' }))
    await nextFrame()
    await userEvent.keyboard('{ArrowRight}{Escape}')
    const trigger = screen.getByRole('button', { name: 'Zoom image 2' })
    expect(trigger).toHaveFocus()
  })
})
