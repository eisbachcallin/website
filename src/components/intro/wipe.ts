/**
 * The intro's third act: the purple, painted here so it can be carved,
 * breaks open from the centre poster outward in horizontal slices whose
 * edges jitter, with a magenta/cyan fringe and a neon scan line at the
 * front and a short burst of slice displacement on what's left. On the
 * homepage the front follows the gallery's pop-in wave, so each poster
 * shows as it passes; elsewhere it simply runs out from the screen's centre.
 */

import { NEON } from './logo'
import { hash, type Wall } from './wall'

export interface Wipe {
  /**
   * Sizes the canvas and works out when the front reaches each spot: from
   * the gallery's posters, or (null) straight out from the centre.
   */
  setWall(wall: Wall | null, width: number, height: number): void
  /** Draws `t` ms into the wipe; true once the screen is clear. */
  render(t: number): boolean
  dispose(): void
}

/**
 * The front reaches a poster's centre this long after it starts popping in:
 * it grows from its centre, so it's already there to be seen.
 */
const LAG_MS = 50
/** How far (ms of the front's travel) a slice's edge strays from it. */
const JAG_MS = 16
/** The slice-displacement burst: how long, and how far (share of a cell). */
const BURST_MS = 240
const SHIFT = 0.035
/** The glitch re-rolls this often. */
const STEP_MS = 80
/** Without the gallery: the front reaches the far corners in this long. */
const PLAIN_MS = 380
/** ...and how big a "cell" is then, as a share of the screen's short side. */
const PLAIN_CELL = 0.3
/** The arrival times are worked out every this many px along a slice. */
const SAMPLE_PX = 8
/** The purple, exactly as the CSS paints it (a circle to the far corners). */
const STOPS: [number, string][] = [
  [0, '#8a2be2'],
  [0.4, '#5d16a6'],
  [1, '#2b0656'],
]
const MAGENTA = 'rgba(255, 43, 214, 0.75)'
const CYAN = 'rgba(0, 229, 255, 0.7)'
const GLOW = 'rgba(57, 255, 20, 0.28)'

interface Band {
  y0: number
  y1: number
  /** When the front arrives at each sample along the slice (ms). */
  arrive: Float32Array
}

/**
 * When the front arrives at a point: 0 at the centre poster (it's showing
 * already), each other poster's pop-in time plus LAG_MS at its centre, and
 * in between a smooth blend of those (inverse-distance weighted, measured
 * in cells so it's the shape of the wave, lens and all).
 */
function arrivals(wall: Wall) {
  const [ox, oy] = wall.origin
  const [cw, ch] = wall.cell
  // Flat (u, v, ms) triples: this runs for every sample of every slice.
  const flat: number[] = [0, 0, 0]
  for (const q of wall.quads) {
    let mx = 0
    let my = 0
    for (const [x, y] of q.pts) {
      mx += x
      my += y
    }
    const u = (mx / q.pts.length - ox) / cw
    const v = (my / q.pts.length - oy) / ch
    if (Math.hypot(u, v) > 0.3) flat.push(u, v, q.delay + LAG_MS)
  }
  const pts = Float64Array.from(flat)
  const n = pts.length
  return (x: number, y: number) => {
    const u = (x - ox) / cw
    const v = (y - oy) / ch
    let sum = 0
    let weight = 0
    for (let i = 0; i < n; i += 3) {
      const du = u - pts[i]
      const dv = v - pts[i + 1]
      const d2 = du * du + dv * dv
      if (d2 < 1e-8) return pts[i + 2]
      const k = 1 / (d2 * Math.sqrt(d2))
      sum += pts[i + 2] * k
      weight += k
    }
    return sum / weight
  }
}

/**
 * Without the gallery: straight out from the screen's centre, quick at first
 * and easing off towards the corners.
 */
function radial(width: number, height: number) {
  const cx = width / 2
  const cy = height / 2
  const far = Math.hypot(cx, cy)
  return (x: number, y: number) =>
    PLAIN_MS * (Math.hypot(x - cx, y - cy) / far) ** 1.3
}

/** Where along a slice the front has got to, from the left (dir 1) or right (-1). */
function edge(xs: number[], arrive: Float32Array, at: number, dir: 1 | -1) {
  const n = xs.length
  const first = dir > 0 ? 0 : n - 1
  for (let i = first; i >= 0 && i < n; i += dir) {
    if (arrive[i] >= at) continue
    if (i === first) return null // open right to the screen's edge
    const j = i - dir
    const f = (arrive[j] - at) / (arrive[j] - arrive[i])
    return xs[j] + (xs[i] - xs[j]) * f
  }
  return undefined // not open anywhere on this slice yet
}

/** Returns null when the 2D canvas isn't there. */
export function createWipe(canvas: HTMLCanvasElement): Wipe | null {
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  let dpr = 1
  let w = 0
  let cw = 1
  let purple: CanvasGradient | null = null
  let xs: number[] = []
  let bands: Band[] = []
  /** When the last spot is reached. */
  let last = 0

  return {
    setWall(wall, width, height) {
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      // Everything is laid out on whole device pixels (and to the backing
      // store's real edge), so neighbouring slices meet without hairline
      // seams at fractional pixel ratios.
      const rows = canvas.height
      w = canvas.width / dpr
      cw = wall ? wall.cell[0] : Math.min(width, height) * PLAIN_CELL
      purple = ctx.createRadialGradient(
        width / 2,
        height / 2,
        0,
        width / 2,
        height / 2,
        Math.hypot(width / 2, height / 2),
      )
      for (const [at, color] of STOPS) purple.addColorStop(at, color)

      const arrive = wall ? arrivals(wall) : radial(width, height)
      xs = []
      for (let x = 0; x < w; x += SAMPLE_PX) xs.push(x)
      xs.push(w)
      bands = []
      last = 0
      // Horizontal slices, 6–26 CSS px tall, counted in device rows.
      for (let y = 0, i = 0; y < rows; i++) {
        const tall = Math.max(
          1,
          Math.round((6 + Math.round(hash(i, 77) * 20)) * dpr),
        )
        const y1 = Math.min(rows, y + tall)
        const mid = (y + y1) / 2 / dpr
        const row = new Float32Array(xs.length)
        for (let k = 0; k < xs.length; k++) {
          row[k] = arrive(xs[k], mid)
          if (row[k] > last) last = row[k]
        }
        bands.push({ y0: y / dpr, y1: y1 / dpr, arrive: row })
        y = y1
      }
    },

    render(t) {
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      if (t - JAG_MS >= last || !purple) return true
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

      const step = Math.floor(t / STEP_MS)
      const burst = t < BURST_MS ? Math.sin((Math.PI * t) / BURST_MS) : 0
      bands.forEach(({ y0, y1, arrive }, b) => {
        const bh = y1 - y0
        // Each slice's edge strays from the front: partly for good, partly
        // re-rolled every step.
        const at =
          t +
          JAG_MS *
            (0.7 * (hash(b, 1) * 2 - 1) + 0.3 * (hash(b, step + 2) * 2 - 1))
        const l = edge(xs, arrive, at, 1)
        const open = l !== undefined
        const r = open ? edge(xs, arrive, at, -1) : undefined
        // During the burst, some slices slide sideways (hole and all).
        const shift =
          burst > 0 && hash(b, step + 3) < 0.15
            ? (hash(b, step + 4) * 2 - 1) * SHIFT * cw * burst
            : 0
        const left = open ? (l ?? -Infinity) + shift : w
        const right = open ? (r ?? Infinity) + shift : w

        ctx.save()
        ctx.translate(shift, 0)
        ctx.fillStyle = purple!
        if (left > 0) ctx.fillRect(-shift, y0, Math.min(left, w), bh)
        if (right < w) ctx.fillRect(right - shift, y0, w - right, bh)
        ctx.restore()
        if (shift) {
          // A slipped slice catches a little colour.
          ctx.fillStyle =
            b % 2 ? 'rgba(255, 43, 214, 0.06)' : 'rgba(0, 229, 255, 0.05)'
          if (left > 0) ctx.fillRect(0, y0, Math.min(left, w), bh)
          if (right < w) ctx.fillRect(right, y0, w - right, bh)
        }
        if (!open) return

        // The front: cyan on the purple's side, magenta on the page's side,
        // and a neon scan line between them.
        for (const [x, inward] of [
          [left, 1],
          [right, -1],
        ] as const) {
          if (!(x > -4 && x < w + 4)) continue
          ctx.fillStyle = CYAN
          ctx.fillRect(inward > 0 ? x - 3 : x, y0, 3, bh)
          ctx.fillStyle = MAGENTA
          ctx.fillRect(inward > 0 ? x : x - 4, y0, 4, bh)
          ctx.fillStyle = GLOW
          ctx.fillRect(x - 4, y0, 8, bh)
          ctx.fillStyle = NEON
          ctx.fillRect(x - 1, y0, 2, bh)
        }
      })
      return false
    },

    dispose() {
      bands = []
      purple = null
      canvas.width = 0
      canvas.height = 0
    },
  }
}
