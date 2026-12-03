/**
 * Pure math for the poster gallery: the fisheye lens, the wrap-around
 * (torus) grid, snapping and rubber-banding. No DOM, no WebGL — unit tested.
 *
 * Coordinate spaces (all in CSS pixels, y points down):
 * - world: an unbounded plane the posters live on.
 * - view:  (world − camera) × zoom, i.e. relative to the lens centre, before the lens.
 * - screen offset: view after the lens, relative to the lens centre.
 */

export const mod = (a: number, n: number) => ((a % n) + n) % n

export const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v))

/* ───────────────────────────── Lens ───────────────────────────── */

export interface Lens {
  /** Magnification at the centre. 1 = no lens. */
  s: number
  /** Half-extents the lens is normalised to (px). */
  lx: number
  ly: number
  /** 0 = round bubble (both axes), 1 = horizontal-only bulge (row mode). */
  mode: number
}

/** Normalised lens radius of a view-space point. */
export function lensRadius(x: number, y: number, lens: Lens): number {
  const qx = x / lens.lx
  const qy = (y / lens.ly) * (1 - lens.mode)
  return Math.sqrt(qx * qx + qy * qy)
}

/**
 * Scale factor k(r) = s / sqrt(1 + (s² − 1) r²).
 * k(0) = s (magnified centre), k(1) = 1 (lens edge stays put), and the image of
 * the infinite plane is bounded, like a real fisheye: f(r) = r·k(r) → s/√(s²−1).
 */
export function lensScale(r: number, s: number): number {
  return s / Math.sqrt(1 + (s * s - 1) * r * r)
}

/** View → screen offset. Points move radially; the direction is preserved. */
export function lensForward(
  x: number,
  y: number,
  lens: Lens,
): [number, number] {
  const k = lensScale(lensRadius(x, y, lens), lens.s)
  return [x * k, y * k]
}

/**
 * Screen offset → view. Exact closed form: with r₀ = |q(screen)| = f(r),
 * view = screen / sqrt(s² − (s² − 1) r₀²). Returns null beyond the horizon
 * (points on screen that show "infinitely far" content).
 */
export function lensInverse(
  x: number,
  y: number,
  lens: Lens,
): [number, number] | null {
  const r0 = lensRadius(x, y, lens)
  const s2 = lens.s * lens.s
  const d = s2 - (s2 - 1) * r0 * r0
  if (d <= 1e-4) return null
  const t = 1 / Math.sqrt(d)
  return [x * t, y * t]
}

/** Largest normalised screen radius that still maps to a finite point. */
export function lensHorizon(s: number): number {
  return s <= 1 ? Infinity : s / Math.sqrt(s * s - 1)
}

/* ─────────────────────── Wrap-around grid ─────────────────────── */

/**
 * A staggered ("brick") lattice that wraps like a torus.
 * Cell (c, r) sits at (c·cw + r·shear, r·ch) and shows item (c + stride·r) mod n.
 * Shifting by (n, 0) or (−stride, +1) lands on the same item, so walking far
 * enough in any direction brings you back — with no seams, for any n.
 */
export interface Lattice {
  n: number
  stride: number
  cw: number
  ch: number
  shear: number
}

export function cellCenter(
  c: number,
  r: number,
  lat: Lattice,
): [number, number] {
  return [c * lat.cw + r * lat.shear, r * lat.ch]
}

export function cellItem(c: number, r: number, lat: Lattice): number {
  return mod(c + lat.stride * r, lat.n)
}

/** The cell whose centre is nearest to a world point. */
export function nearestCell(
  x: number,
  y: number,
  lat: Lattice,
): [number, number] {
  const r0 = Math.round(y / lat.ch)
  let best: [number, number] = [0, r0]
  let bestD = Infinity
  for (let r = r0 - 1; r <= r0 + 1; r++) {
    const c = Math.round((x - r * lat.shear) / lat.cw)
    const [cx, cy] = cellCenter(c, r, lat)
    const d = (cx - x) ** 2 + (cy - y) ** 2
    if (d < bestD) {
      bestD = d
      best = [c, r]
    }
  }
  return best
}

/** The copy of `item` nearest to a world point. */
export function nearestCopy(
  item: number,
  x: number,
  y: number,
  lat: Lattice,
): [number, number] {
  const r0 = Math.round(y / lat.ch)
  // Every row holds one copy per n columns, so the nearest copy is never
  // further than ~n/2 cells away; search enough rows to cover that.
  const span = Math.ceil(((lat.n / 2) * lat.cw) / lat.ch) + 1
  let best: [number, number] = [item, 0]
  let bestD = Infinity
  for (let r = r0 - span; r <= r0 + span; r++) {
    const base = mod(item - lat.stride * r, lat.n) // c ≡ item − stride·r (mod n)
    const ideal = (x - r * lat.shear) / lat.cw
    const m = Math.round((ideal - base) / lat.n)
    for (let dm = -1; dm <= 1; dm++) {
      const c = base + (m + dm) * lat.n
      const [cx, cy] = cellCenter(c, r, lat)
      const d = (cx - x) ** 2 + (cy - y) ** 2
      if (d < bestD) {
        bestD = d
        best = [c, r]
      }
    }
  }
  return best
}

/**
 * Pick the stride that spreads repeats of the same poster as far apart as
 * possible (maximises the shortest lattice period). Depends only on n and the
 * cell shape, so the arrangement is the same on every screen size.
 */
export function chooseStride(
  n: number,
  cellAspect: number,
  shearFrac = 0.5,
): number {
  if (n <= 2) return 1
  let bestStride = 1
  let bestLen = -1
  for (let stride = 1; stride < n; stride++) {
    const len = shortestPeriod(n, stride, cellAspect, shearFrac)
    if (len > bestLen + 1e-9) {
      bestLen = len
      bestStride = stride
    }
  }
  return bestStride
}

/** Length (in cell widths) of the shortest non-zero period of the lattice. */
export function shortestPeriod(
  n: number,
  stride: number,
  cellAspect: number,
  shearFrac = 0.5,
): number {
  let min = n // the (n, 0) period
  for (let b = 1; b <= n; b++) {
    const dx = b * (shearFrac - stride)
    const dy = b * cellAspect
    if (dy >= min) break
    const a = Math.round(-dx / n)
    for (let da = -1; da <= 1; da++) {
      const x = dx + (a + da) * n
      min = Math.min(min, Math.sqrt(x * x + dy * dy))
    }
  }
  return min
}

/* ──────────────────────── Motion helpers ──────────────────────── */

/** iOS-style rubber band: resistance grows the further you pull. */
export function rubberBand(
  overshoot: number,
  dimension: number,
  c = 0.55,
): number {
  const sign = Math.sign(overshoot)
  const o = Math.abs(overshoot)
  return sign * (1 - 1 / ((o * c) / dimension + 1)) * dimension
}

/** Apply a rubber band outside [min, max]. */
export function rubberClamp(
  v: number,
  min: number,
  max: number,
  dimension: number,
) {
  if (v < min) return min + rubberBand(v - min, dimension)
  if (v > max) return max + rubberBand(v - max, dimension)
  return v
}

/** Inverse of rubberClamp, for picking a drag back up while overscrolled. */
export function rubberUnclamp(
  v: number,
  min: number,
  max: number,
  dimension: number,
) {
  const inv = (d: number) => {
    const sign = Math.sign(d)
    const a = Math.min(Math.abs(d), dimension * 0.999)
    return sign * ((dimension / (1 - a / dimension) - dimension) / 0.55)
  }
  if (v < min) return min + inv(v - min)
  if (v > max) return max + inv(v - max)
  return v
}

/** Tracks recent pointer samples and estimates release velocity (units/s). */
export class VelocityTracker {
  private samples: { t: number; x: number; y: number }[] = []

  reset() {
    this.samples.length = 0
  }

  add(t: number, x: number, y: number) {
    this.samples.push({ t, x, y })
    while (this.samples.length > 1 && t - this.samples[0].t > 120)
      this.samples.shift()
  }

  /** Velocity over the last ~100ms; zero if the pointer paused before release. */
  velocity(now: number, maxSpeed = 6000): [number, number] {
    const s = this.samples
    if (s.length < 2) return [0, 0]
    const last = s[s.length - 1]
    if (now - last.t > 80) return [0, 0]
    let first = s[0]
    for (const p of s) {
      if (last.t - p.t <= 100) {
        first = p
        break
      }
    }
    const dt = (last.t - first.t) / 1000
    if (dt <= 0) return [0, 0]
    let vx = (last.x - first.x) / dt
    let vy = (last.y - first.y) / dt
    const speed = Math.hypot(vx, vy)
    if (speed > maxSpeed) {
      vx *= maxSpeed / speed
      vy *= maxSpeed / speed
    }
    return [vx, vy]
  }
}

/* ─────────────────────────── Randomness ────────────────────────── */

/** Small seeded PRNG so a visitor keeps the same shuffle within a session. */
export function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function shuffle<T>(arr: readonly T[], rand: () => number): T[] {
  const out = arr.slice()
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/**
 * Grid order (slot → item): the featured item at slot 0 (the centre cell),
 * pinned items at their requested slots, everything else shuffled around them.
 * A pinned slot that is taken (or out of range) falls back to the next free one.
 */
export function galleryOrder(
  n: number,
  featured: number,
  seed: number,
  pinned: ReadonlyMap<number, number> = new Map(),
): number[] {
  const order: number[] = new Array(n).fill(-1)
  order[0] = featured
  for (const [item, want] of pinned) {
    if (item === featured || item < 0 || item >= n) continue
    let slot = mod(Math.round(want), n)
    while (order[slot] !== -1) slot = mod(slot + 1, n)
    order[slot] = item
  }
  const placed = new Set(order)
  const rest: number[] = []
  for (let i = 0; i < n; i++) if (!placed.has(i)) rest.push(i)
  const shuffled = shuffle(rest, mulberry32(seed))
  let k = 0
  for (let slot = 0; slot < n; slot++)
    if (order[slot] === -1) order[slot] = shuffled[k++]
  return order
}
