/**
 * The intro's second act: the logo breaks up into neon poster outlines that
 * zoom out of it and land on the homepage gallery's posters (or, on other
 * pages and before the gallery is ready, on a stand-in brick wall). A plain
 * 2D canvas, so it works without WebGL too.
 */

import { FLY_MS, FLY_STAGGER_MS, NEON } from './logo'

type Quad = { pts: [number, number][]; d: number }

declare global {
  interface Window {
    /**
     * The homepage gallery, once its WebGL wall exists: each visible poster's
     * outline in viewport px (lens-bent, at rest), nearest the centre first.
     */
    __ecGallery?: { quads(): { pts: [number, number][]; d: number }[] }
  }
}

export interface IntroGrid {
  /**
   * Sizes the canvas and reads where the posters are. The outlines zoom out
   * from (x, y), starting as a small copy of the wall about `radius` px big.
   */
  form(
    width: number,
    height: number,
    x: number,
    y: number,
    radius: number,
  ): void
  /**
   * Draws the outlines `t` ms after they set off. `alpha` gets each outline's
   * place in the wave (0 nearest the centre, 1 farthest) and returns its
   * opacity, for fading them out in turn.
   */
  render(t: number, alpha: (wave: number) => number): void
  dispose(): void
}

/** Gap between posters as a share of their width, as on the gallery. */
const GAP = 0.14
/** easeOutBack strength: about 4 % overshoot, a settle rather than a bounce. */
const OVERSHOOT = 1.05
/** An outline fades in over this share of its flight. */
const APPEAR = 0.15
const LINE_WIDTH = 2

const clamp01 = (v: number) => Math.min(Math.max(v, 0), 1)
const easeOutBack = (t: number) => {
  const u = t - 1
  return 1 + (OVERSHOOT + 1) * u * u * u + OVERSHOOT * u * u
}

/** The gallery's posters, if it's there and answering. */
function galleryQuads(): Quad[] | null {
  try {
    const quads = window.__ecGallery?.quads()
    const ok = quads?.filter(
      (q) =>
        q?.pts?.length >= 3 &&
        q.pts.every((p) => Number.isFinite(p[0]) && Number.isFinite(p[1])),
    )
    return ok?.length ? ok : null
  } catch {
    return null
  }
}

/**
 * A stand-in for the gallery: a staggered wall of DIN-shaped posters centred
 * on the screen, about 2.3 across on a phone and 7 on a desktop.
 */
function brickQuads(width: number, height: number): Quad[] {
  const across = Math.min(
    Math.max(2.3 + ((width - 390) * (7 - 2.3)) / (1440 - 390), 2.3),
    9,
  )
  const cw = width / across
  const pw = cw / (1 + GAP)
  const ph = pw * Math.SQRT2
  const ch = ph + pw * GAP
  const rows = Math.ceil((height / 2 + ph / 2) / ch)
  const cols = Math.ceil((width / 2 + pw / 2) / cw) + 1
  const quads: Quad[] = []
  for (let r = -rows; r <= rows; r++) {
    for (let c = -cols; c <= cols; c++) {
      const x = width / 2 + (c + (r & 1) / 2) * cw
      const y = height / 2 + r * ch
      const [l, t, rt, b] = [x - pw / 2, y - ph / 2, x + pw / 2, y + ph / 2]
      if (rt < 0 || l > width || b < 0 || t > height) continue
      quads.push({
        pts: [
          [l, t],
          [rt, t],
          [rt, b],
          [l, b],
        ],
        d: Math.hypot(x - width / 2, y - height / 2),
      })
    }
  }
  return quads.sort((a, b) => a.d - b.d)
}

interface Outline {
  pts: [number, number][]
  /** Place in the wave: 0 nearest the centre, 1 farthest. */
  wave: number
}

/** Returns null when the 2D canvas isn't there either. */
export function createIntroGrid(canvas: HTMLCanvasElement): IntroGrid | null {
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  let outlines: Outline[] = []
  let ox = 0
  let oy = 0
  /** Size of the wall when the outlines set off, as a share of its resting size. */
  let from = 0.25
  let dpr = 1

  return {
    form(width, height, x, y, radius) {
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      ox = x
      oy = y

      const quads = galleryQuads() ?? brickQuads(width, height)
      const farD = Math.max(...quads.map((q) => q.d), 1e-6)
      let reach = 1
      outlines = quads.map((q) => {
        for (const [px, py] of q.pts) {
          reach = Math.max(reach, Math.hypot(px - x, py - y))
        }
        return { pts: q.pts, wave: clamp01(q.d / farD) }
      })
      outlines.sort((a, b) => a.wave - b.wave)
      // Small enough that the whole wall starts inside the logo.
      from = Math.min(Math.max(radius / reach, 0.12), 0.5)
    },

    render(t, alpha) {
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.lineWidth = LINE_WIDTH
      ctx.lineJoin = 'round'
      ctx.strokeStyle = NEON
      for (const o of outlines) {
        const p = clamp01((t - o.wave * FLY_STAGGER_MS) / FLY_MS)
        if (p <= 0) break // sorted by wave: the rest haven't set off yet
        const a = clamp01(p / APPEAR) * alpha(o.wave)
        if (a <= 0.002) continue
        // Each outline zooms about the logo's centre, so in flight it's
        // still in its place in the wall, just smaller.
        const k = from + (1 - from) * easeOutBack(p)
        ctx.globalAlpha = a
        ctx.beginPath()
        for (let i = 0; i < o.pts.length; i++) {
          const px = ox + (o.pts[i][0] - ox) * k
          const py = oy + (o.pts[i][1] - oy) * k
          if (i) ctx.lineTo(px, py)
          else ctx.moveTo(px, py)
        }
        ctx.closePath()
        ctx.stroke()
      }
      ctx.globalAlpha = 1
    },

    dispose() {
      outlines = []
      canvas.width = 0
      canvas.height = 0
    },
  }
}
