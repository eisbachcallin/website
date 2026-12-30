'use client'

import { Dither } from '@/components/gallery/dither'
import clsx from 'clsx'
import { useEffect, useRef, useState } from 'react'

/**
 * The flyer wall's backdrop (slow noise as sparse dither dots in the ink
 * colour) for any page: fixed behind everything, fades in once it draws,
 * follows the theme, holds still while motion is paused or reduced, and is
 * absent without WebGL 2. `instant` skips the fade-in, for arriving from the
 * wall, whose backdrop was just there.
 */
export default function DitherBackdrop({
  instant = false,
}: {
  instant?: boolean
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [shown, setShown] = useState(instant)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const dither = Dither.create({ canvas })
    if (!dither) return
    // The same dots as the wall's, per theme (ditherTone in dither.ts).
    dither.matchTheme()
    dither.start()
    // Fade in from the first drawn frame on.
    const raf = requestAnimationFrame(() => setShown(true))

    const root = document.documentElement
    let theme = root.dataset.theme
    const observer = new MutationObserver(() => {
      if (root.dataset.theme === theme) return
      theme = root.dataset.theme
      dither.matchTheme()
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
      className='pointer-events-none fixed inset-0 -z-10 overflow-hidden'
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
