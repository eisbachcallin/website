/**
 * Pure math for the poster gallery: the ball the wall is wrapped round, the
 * wrap-around (torus) grid, snapping and rubber-banding. No DOM, no WebGL —
 * unit tested.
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

/**
 * The wall is wrapped round a ball and seen straight on (an orthographic
 * globe). A view point at distance d from the lens centre lands at the angle
 * θ = d / R round the ball and shows at the screen offset ρ = s·R·sin θ, in
 * the same direction. So the centre is magnified by s, things foreshorten
 * towards the rim (θ = π/2, a circle of radius s·R on screen) — along the
 * way to it (cos θ) and, less, across it (sin θ / θ) — and whatever lies
 * further out is round the back, out of sight. R is a fixed number of
 * posters, so the curvature is the same on every screen, and the grid and
 * the date row are wrapped round the same ball.
 */
export interface Lens {
  /** Magnification at the centre. 1 = no lens (with a huge R). */
  s: number
  /** Radius of the ball, in view px. */
  R: number
}

/** The angle round the ball where the rim is: past it, nothing shows. */
export const HORIZON = Math.PI / 2

/**
 * Towards the rim posters sink into the paper and thin out; by this share of
 * the way round to the rim (θ / HORIZON) they are gone. The renderer fades
 * with it, the engine culls and stops hit testing with it.
 */
export const RIM_FADE_START = 0.8
export const RIM_FADE_END = 0.985

/** sin(t) / t, without the 0/0 at the centre. */
export function sinc(t: number): number {
  return Math.abs(t) < 1e-4 ? 1 - (t * t) / 6 : Math.sin(t) / t
}

/** Angle (radians) round the ball of a view point relative to the lens centre. */
export function lensAngle(x: number, y: number, lens: Lens): number {
  return Math.hypot(x, y) / lens.R
}

/**
 * View → screen offset. Points past the rim stay on it (as in the vertex
 * shader), so nothing folds back or stretches across the screen.
 */
export function lensForward(
  x: number,
  y: number,
  lens: Lens,
): [number, number] {
  const th = lensAngle(x, y, lens)
  const k = lens.s * (th > HORIZON ? 1 / th : sinc(th)) // s·sin(min(θ, π/2)) / θ
  return [x * k, y * k]
}

/**
 * The larger of the two local magnifications at a view point (across the
 * way to the rim; along it, cos θ, is smaller): what a texture there needs.
 * s at the centre.
 */
export function lensScale(x: number, y: number, lens: Lens): number {
  return lens.s * sinc(Math.min(lensAngle(x, y, lens), HORIZON))
}

/**
 * How far out a screen offset is: 0 at the centre, 1 on the rim, more
 * outside the ball. (Inside it, sin θ.)
 */
export function rimDistance(x: number, y: number, lens: Lens): number {
  return Math.hypot(x, y) / (lens.s * lens.R)
}

/** Screen offset → view, given its rimDistance q ≤ 1 (θ = asin q). */
function unproject(
  x: number,
  y: number,
  q: number,
  lens: Lens,
): [number, number] {
  const k = lens.s * sinc(Math.asin(Math.min(1, q)))
  return [x / k, y / k]
}

/**
 * Screen offset → view: the exact inverse of lensForward. Null on or past the
 * rim (nothing of the wall shows there).
 */
export function lensInverse(
  x: number,
  y: number,
  lens: Lens,
): [number, number] | null {
  const q = rimDistance(x, y, lens)
  if (q >= 1) return null
  return unproject(x, y, q, lens)
}

/** As lensInverse, but a point past the rim is first pulled in onto it. */
export function lensInverseClamped(
  x: number,
  y: number,
  lens: Lens,
): [number, number] {
  const q = rimDistance(x, y, lens)
  if (q < 1) return unproject(x, y, q, lens)
  return unproject(x / q, y / q, 1, lens)
}

/**
 * For dragging: the exact inverse up to `limit` of the way to the rim, then
 * straight on along the ray from the centre at the rate it had there. A
 * finger near or past the rim then moves the wall at a sane speed instead of
 * flinging it round the back of the ball.
 */
export function lensInverseSoft(
  x: number,
  y: number,
  lens: Lens,
  limit = 0.9,
): [number, number] {
  const q = rimDistance(x, y, lens)
  if (q <= limit) return unproject(x, y, q, lens)
  // View distance R·asin(q), continued along its tangent at q = limit.
  const d =
    lens.R * (Math.asin(limit) + (q - limit) / Math.sqrt(1 - limit * limit))
  const r = Math.hypot(x, y)
  return [(x / r) * d, (y / r) * d]
}

/**
 * The part of the view plane a screen rectangle shows (offsets from the lens
 * centre), as a bounding box: the rectangle's outline, with whatever of it
 * lies past the rim pulled in onto the rim, mapped back through the lens.
 */
export function lensBounds(
  lens: Lens,
  left: number,
  top: number,
  right: number,
  bottom: number,
  steps = 16,
): { x0: number; x1: number; y0: number; y1: number } {
  let x0 = Infinity
  let x1 = -Infinity
  let y0 = Infinity
  let y1 = -Infinity
  const add = (sx: number, sy: number) => {
    const [vx, vy] = lensInverseClamped(sx, sy, lens)
    if (vx < x0) x0 = vx
    if (vx > x1) x1 = vx
    if (vy < y0) y0 = vy
    if (vy > y1) y1 = vy
  }
  if (left <= 0 && right >= 0 && top <= 0 && bottom >= 0) add(0, 0)
  for (let i = 0; i < steps; i++) {
    const f = i / steps
    add(left + (right - left) * f, top)
    add(right, top + (bottom - top) * f)
    add(right - (right - left) * f, bottom)
    add(left, bottom - (bottom - top) * f)
  }
  return { x0, x1, y0, y1 }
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

/* ───────────────────────────── Sound ──────────────────────────── */

/**
 * A sound that comes from a poster (the About tile's music): how loud it
 * sounds, 0–1, at `cells` from the middle of the wall. All of it right in
 * the middle, then a gentle, smooth falloff,
 *   floor + (1 − floor) · (1 − d / range)^shape,
 * that meets `floor` at `range` cells, without a step, and stays there
 * however far out. Not a number or Infinity (the poster isn't on the wall
 * at all): 0.
 *
 * This is perceived loudness, not signal: see loudnessToGain.
 */
export function proximityLoudness(
  cells: number,
  floor: number,
  range: number,
  shape: number,
): number {
  if (!Number.isFinite(cells)) return 0
  const k = range > 0 ? Math.max(0, 1 - Math.max(0, cells) / range) : 0
  return floor + (1 - floor) * k ** shape
}

/**
 * Half as loud is 10 dB less (the sone scale), so a sound that should
 * sound `loudness` (0–1) as loud needs this much signal (linear amplitude,
 * what a gain node takes): loudness^1.66. 0.5 → 0.32 (−10 dB), 0.1 → 0.022
 * (−33 dB).
 */
export function loudnessToGain(loudness: number): number {
  if (!(loudness > 0)) return 0
  return Math.min(1, loudness) ** SONE_EXPONENT
}

/** log(10^−0.5) / log(0.5): −10 dB per halving of loudness. */
const SONE_EXPONENT = Math.log2(10) / 2

/**
 * How far the nearest copy of the poster in grid slot `slot` is from a
 * world point (the camera, say), in cells: across in cell widths, down in
 * rows (the centre poster's neighbours are 1 and 1.12 away). Works off
 * screen too, and allocates nothing: fine to call every frame.
 */
export function copyDistance(
  slot: number,
  x: number,
  y: number,
  lat: Lattice,
): number {
  const r0 = Math.round(y / lat.ch)
  // Every row holds a copy every n cells, so the nearest one is never more
  // than n/2 rows (cells) away.
  const span = Math.ceil(lat.n / 2) + 1
  let best = Infinity
  for (let r = r0 - span; r <= r0 + span; r++) {
    const dy = r - y / lat.ch
    if (dy * dy >= best) continue
    const base = mod(slot - lat.stride * r, lat.n) // c ≡ slot − stride·r (mod n)
    const ideal = (x - r * lat.shear) / lat.cw
    const m = Math.round((ideal - base) / lat.n)
    for (let dm = -1; dm <= 1; dm++) {
      const dx = base + (m + dm) * lat.n - ideal
      const d = dx * dx + dy * dy
      if (d < best) best = d
    }
  }
  return Math.sqrt(best)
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
