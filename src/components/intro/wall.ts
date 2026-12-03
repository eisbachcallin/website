/**
 * Where the intro's neon goes: the homepage gallery's grid lines and poster
 * outlines (lens-bent, in viewport px), or, on other pages and when the
 * gallery isn't there, a stand-in brick wall centred on the screen.
 */

export type Pt = [number, number]

declare global {
  interface Window {
    /** The homepage gallery, once its WebGL wall exists. */
    __ecGallery?: {
      /** Each visible poster's outline at rest, nearest the centre first. */
      quads?(): { pts: [number, number][]; d: number }[]
      /**
       * The grid's lines (edge to edge), the poster outlines with when each
       * pops in (ms after the gallery is let go), the lens centre and the
       * on-screen cell size there.
       */
      guides?(): {
        lines: { pts: [number, number][]; axis: 'h' | 'v' }[]
        quads: { pts: [number, number][]; d: number; delay: number }[]
        origin: [number, number]
        cell: [number, number]
      }
    }
  }
}

export interface Wall {
  /** Grid lines from one screen edge to the opposite one. */
  lines: { pts: Pt[]; axis: 'h' | 'v' }[]
  /**
   * Poster outlines, nearest the centre first: `d` is the distance from the
   * centre (unlensed px), `delay` when the poster pops in, in ms after 'leave'.
   */
  quads: { pts: Pt[]; d: number; delay: number }[]
  /** Where the centre poster is. */
  origin: Pt
  /** On-screen size of a cell (poster + gap) at the centre. */
  cell: Pt
  /** The real gallery, not the stand-in. */
  real: boolean
}

/** Gap between posters as a share of their width, as on the gallery. */
const GAP = 0.14
/** The gallery's pop-in wave: 80 ms + 70 ms per cell from the centre, up to 8. */
const popDelay = (cells: number) => 80 + 70 * Math.min(cells, 8)

const finite = (p: unknown): p is Pt =>
  Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])

/** The gallery's grid, if it's there and makes sense. */
function galleryWall(): Wall | null {
  try {
    const g = window.__ecGallery?.guides?.()
    if (!g || !finite(g.origin) || !finite(g.cell)) return null
    if (!(g.cell[0] > 0 && g.cell[1] > 0)) return null
    const lines = g.lines.filter(
      (l) =>
        (l.axis === 'h' || l.axis === 'v') &&
        l.pts?.length >= 2 &&
        l.pts.every(finite),
    )
    const quads = g.quads.filter(
      (q) =>
        q.pts?.length >= 3 &&
        q.pts.every(finite) &&
        q.d >= 0 &&
        Number.isFinite(q.delay),
    )
    if (!lines.length || !quads.length) return null
    return { lines, quads, origin: g.origin, cell: g.cell, real: true }
  } catch {
    return null
  }
}

/**
 * The stand-in: a staggered wall of DIN-shaped posters centred on the
 * screen, about 2.3 across on a phone and 7 on a desktop, with straight
 * lines along every poster edge.
 */
function brickWall(width: number, height: number): Wall {
  const across = Math.min(
    Math.max(2.3 + ((width - 390) * (7 - 2.3)) / (1440 - 390), 2.3),
    9,
  )
  const cw = width / across
  const pw = cw / (1 + GAP)
  const ph = pw * Math.SQRT2
  const ch = ph + pw * GAP
  const ox = width / 2
  const oy = height / 2
  const rows = Math.ceil((oy + ph / 2) / ch)
  const cols = Math.ceil((ox + pw / 2) / cw) + 1

  const quads: Wall['quads'] = []
  const lines: Wall['lines'] = []
  for (let r = -rows; r <= rows; r++) {
    const y = oy + r * ch
    for (const ey of [y - ph / 2, y + ph / 2]) {
      if (ey >= 0 && ey <= height) {
        lines.push({
          axis: 'h',
          pts: [
            [0, ey],
            [width, ey],
          ],
        })
      }
    }
    for (let c = -cols; c <= cols; c++) {
      const x = ox + (c + (r & 1) / 2) * cw
      const [l, t, rt, b] = [x - pw / 2, y - ph / 2, x + pw / 2, y + ph / 2]
      if (rt < 0 || l > width || b < 0 || t > height) continue
      quads.push({
        pts: [
          [l, t],
          [rt, t],
          [rt, b],
          [l, b],
        ],
        d: Math.hypot(x - ox, y - oy),
        delay: popDelay(Math.hypot((x - ox) / cw, (y - oy) / ch)),
      })
    }
  }
  // Two families of verticals: the even rows' poster edges and the odd rows'.
  for (let c = -cols; c <= cols; c++) {
    for (const shift of [0, 0.5]) {
      const x = ox + (c + shift) * cw
      for (const ex of [x - pw / 2, x + pw / 2]) {
        if (ex >= 0 && ex <= width) {
          lines.push({
            axis: 'v',
            pts: [
              [ex, 0],
              [ex, height],
            ],
          })
        }
      }
    }
  }
  quads.sort((a, b) => a.d - b.d)
  return { lines, quads, origin: [ox, oy], cell: [cw, ch], real: false }
}

/** The gallery's grid if it's ready, otherwise the stand-in. */
export function readWall(width: number, height: number): Wall {
  return galleryWall() ?? brickWall(width, height)
}

/** A small stable hash in [0, 1), for glitches that don't flicker randomly. */
export function hash(a: number, b: number): number {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
