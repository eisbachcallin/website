/**
 * Where the intro's outlines go, and what its wipe follows: the homepage
 * gallery's posters (lens-bent, in viewport px) and when each pops in. Other
 * pages have none.
 */

export type Pt = [number, number]

declare global {
  interface Window {
    /** The homepage gallery, once its WebGL wall exists. */
    __ecGallery?: {
      /** Each visible poster's outline at rest, nearest the centre first. */
      quads?(): { pts: [number, number][]; d: number }[]
      /**
       * The poster outlines with when each pops in (ms after the gallery is
       * let go), the lens centre and the on-screen cell size there.
       */
      guides?(): {
        quads: { pts: [number, number][]; d: number; delay: number }[]
        origin: [number, number]
        cell: [number, number]
      }
    }
  }
}

export interface Wall {
  /**
   * Poster outlines, nearest the centre first: `d` is the distance from the
   * centre (unlensed px), `delay` when the poster pops in, in ms after 'leave'.
   */
  quads: { pts: Pt[]; d: number; delay: number }[]
  /** Where the centre poster is. */
  origin: Pt
  /** On-screen size of a cell (poster + gap) at the centre. */
  cell: Pt
}

const finite = (p: unknown): p is Pt =>
  Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])

/**
 * The gallery's posters, or null when it isn't there (any other page) or
 * doesn't make sense.
 */
export function readWall(): Wall | null {
  try {
    const g = window.__ecGallery?.guides?.()
    if (!g || !finite(g.origin) || !finite(g.cell)) return null
    if (!(g.cell[0] > 0 && g.cell[1] > 0)) return null
    const quads = g.quads.filter(
      (q) =>
        q.pts?.length >= 3 &&
        q.pts.every(finite) &&
        q.d >= 0 &&
        Number.isFinite(q.delay),
    )
    if (!quads.length) return null
    return { quads, origin: g.origin, cell: g.cell }
  } catch {
    return null
  }
}

/** A small stable hash in [0, 1), for glitches that don't flicker randomly. */
export function hash(a: number, b: number): number {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
