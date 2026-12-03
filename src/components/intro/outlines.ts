/**
 * The intro's second act, on a plain 2D canvas (so it works without WebGL):
 * the poster outlines flash in all at once with a short glitch (two hard
 * flickers, an RGB split that closes up, a few slipped sideways) and then
 * hold solid, right where the gallery's posters will pop in. Once the page
 * has shown, they glitch out.
 */

import { FLASH_MS, NEON } from './logo'
import { hash, type Pt, type Wall } from './wall'

export interface Outlines {
  /** Sizes the canvas and takes the wall's poster outlines. */
  setWall(wall: Wall, width: number, height: number): void
  /**
   * Draws `t` ms after the flash starts. `out` (0…1) is how far they've
   * glitched out; `clock` is any running time in ms, to step the glitch.
   */
  render(t: number, out: number, clock: number): void
  dispose(): void
}

const LINE_WIDTH = 2
/** The glitch re-rolls this often. */
const STEP_MS = 30
/** The flash's hard flickers: dark for these stretches (shares of FLASH_MS). */
const DARK: [number, number][] = [
  [0.2, 0.32],
  [0.52, 0.62],
]
/** The RGB split at the start of the flash, px. */
const SPLIT = 6
const MAGENTA = 'rgba(255, 43, 214, 0.9)'
const CYAN = 'rgba(0, 229, 255, 0.9)'

/** Returns null when the 2D canvas isn't there. */
export function createOutlines(canvas: HTMLCanvasElement): Outlines | null {
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  let outlines: Pt[][] = []
  let dpr = 1

  const trace = (pts: Pt[], dx: number) => {
    ctx.beginPath()
    pts.forEach(([x, y], j) =>
      j ? ctx.lineTo(x + dx, y) : ctx.moveTo(x + dx, y),
    )
    ctx.closePath()
    ctx.stroke()
  }

  return {
    setWall(wall, width, height) {
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      outlines = wall.quads.map((q) => q.pts)
    },

    render(t, out, clock) {
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      const p = t / FLASH_MS
      const flashing = p < 1 && out <= 0
      if (t < 0 || out >= 1) return
      if (flashing && DARK.some(([a, b]) => p >= a && p < b)) return
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.lineWidth = LINE_WIDTH
      ctx.lineJoin = 'round'
      ctx.globalAlpha = 1 - 0.4 * out
      const step = Math.floor(clock / STEP_MS)
      const split = flashing ? SPLIT * (1 - p) : 0

      outlines.forEach((pts, i) => {
        let dx = 0
        if (out > 0) {
          // Going: each flickers off more and more often as `out` grows,
          // and some slip sideways on the way.
          if (hash(i, step) < out) return
          if (hash(i, step + 5000) < 0.3) {
            dx = (hash(i, step + 9000) * 2 - 1) * (6 + 18 * out)
          }
        } else if (flashing && hash(i, step) < 0.35) {
          // Arriving: a few slip sideways for a moment.
          dx = (hash(i, step + 500) < 0.5 ? -1 : 1) * (10 + 16 * (1 - p))
        }
        if (split > 0.5) {
          ctx.strokeStyle = MAGENTA
          trace(pts, dx + split)
          ctx.strokeStyle = CYAN
          trace(pts, dx - split)
        }
        ctx.strokeStyle = NEON
        trace(pts, dx)
      })
      ctx.globalAlpha = 1
    },

    dispose() {
      outlines = []
      canvas.width = 0
      canvas.height = 0
    },
  }
}
