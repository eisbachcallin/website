'use client'

import { Dither } from '@/components/gallery/dither'
import clsx from 'clsx'
import { useEffect, useRef, useState } from 'react'

/** The ink token (RGB channels) as 0..1 floats for WebGL. */
function readInk(): [number, number, number] {
  const [r = 0, g = 0, b = 0] = getComputedStyle(document.documentElement)
    .getPropertyValue('--c-ink')
    .trim()
    .split(/\s+/)
    .map(Number)
  return [r / 255, g / 255, b / 255]
}

/** Light ink on dark paper reads louder, so it's a touch weaker at night. */
const strength = () =>
  document.documentElement.dataset.theme === 'dark' ? 0.045 : 0.06

/**
 * The flyer wall's quiet backdrop (slow smoky noise as sparse dither dots in
 * the ink colour) for any page: fixed behind everything, fades in once it
 * draws, follows light/dark, holds still for reduced motion. Without WebGL 2
 * it simply isn't there. `instant`: no fade-in, for arriving straight from
 * the wall, whose backdrop was just there.
 */
export default function DitherBackdrop({
  className,
  instant = false,
}: {
  className?: string
  instant?: boolean
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [shown, setShown] = useState(instant)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const dither = Dither.create({
      canvas,
      reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
    })
    if (!dither) return
    dither.setColors(readInk(), strength())
    dither.start()
    // Fade in from the first drawn frame on.
    const raf = requestAnimationFrame(() => setShown(true))

    const root = document.documentElement
    let theme = root.dataset.theme
    const observer = new MutationObserver(() => {
      if (root.dataset.theme === theme) return
      theme = root.dataset.theme
      dither.setColors(readInk(), strength())
    })
    observer.observe(root, {
      attributes: true,
      attributeFilter: ['data-theme', 'class'],
    })

    return () => {
      cancelAnimationFrame(raf)
      observer.disconnect()
      dither.destroy()
      // Leaving for real (not a Strict Mode re-run): give the GPU context
      // back instead of waiting for garbage collection.
      if (!canvas.isConnected) {
        const gl = canvas.getContext('webgl2')
        canvas.width = canvas.height = 1
        gl?.getExtension('WEBGL_lose_context')?.loseContext()
      }
    }
  }, [])

  return (
    <div
      aria-hidden
      className={clsx(
        'pointer-events-none fixed inset-0 -z-10 overflow-hidden',
        className,
      )}
    >
      <canvas
        ref={canvasRef}
        className={clsx(
          'absolute left-0 top-0 [image-rendering:pixelated]',
          !instant &&
            'transition-opacity duration-1000 motion-reduce:duration-300',
          shown ? 'opacity-100' : 'opacity-0',
        )}
      />
    </div>
  )
}
