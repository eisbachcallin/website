import {
  DataTexture,
  Float32BufferAttribute,
  Group,
  Mesh,
  NearestFilter,
  PlaneGeometry,
  SRGBColorSpace,
} from 'three'
import { disposeTree, ps1Unlit } from '../ps1'
import type { CharacterFactory } from '../types'

/**
 * Weiky, techno DJ, whose sets were once likened to an exotic fruit: the
 * dancing banana. A pixel-art sprite printed on a paper cut-out that stands
 * in the 3D world. From the front it's the GIF, crouching into a crescent
 * and throwing its gloved hands up at ten frames a second; turn it and it's
 * a sheet of paper, plain card on the back with the print showing through.
 * Select it and the shades come down, it hops into a spin and dances double
 * time.
 */

// ───────────── The sprite sheet ─────────────

/** One frame, in pixels. */
const FW = 48
const FH = 64
const FRAMES = 8
/** Rows of the sheet: the print, the print in shades, and their backs. */
const ROWS = 4
const SW = FW * FRAMES
const SH = FH * ROWS

const INK = 0x16121a
const YELLOW = 0xffde2e
const HIGHLIGHT = 0xfff5a6
const SHADE = 0xe2a90f
const SHADE_DEEP = 0xb5780a
const STEM = 0x97901f
const TIP = 0x4b2d14
const WHITE = 0xffffff
const GLOVE_SHADE = 0xc8c4d8
const MOUTH = 0xd61f2c
const TONGUE = 0xff7b84
const GLINT = 0xbfe9ff
const PAPER = 0xe4ddcc
const PAPER_EDGE = 0xb3a993

/** A frame being drawn: a colour per pixel (rows top down), -1 where it's see-through. */
type Frame = Int32Array

const blank = (): Frame => new Int32Array(FW * FH).fill(-1)

/** Pixel column and row of a point measured from the bottom centre (y up). */
const col = (x: number) => Math.floor(x + FW / 2)
const row = (y: number) => FH - 1 - Math.floor(y)

function plot(f: Frame, i: number, j: number, c: number) {
  if (i >= 0 && i < FW && j >= 0 && j < FH) f[j * FW + i] = c
}

/**
 * Paints a shape (a colour per pixel, or -1 outside) and gives it a
 * one-pixel ink outline, like a sticker laid over what's already there.
 */
function stamp(f: Frame, paint: (i: number, j: number) => number) {
  const mask = blank()
  for (let j = 0; j < FH; j++)
    for (let i = 0; i < FW; i++) mask[j * FW + i] = paint(i, j)
  for (let j = 0; j < FH; j++) {
    for (let i = 0; i < FW; i++) {
      const k = j * FW + i
      if (mask[k] >= 0) {
        f[k] = mask[k]
        continue
      }
      search: for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          const ii = i + di
          const jj = j + dj
          if (ii < 0 || ii >= FW || jj < 0 || jj >= FH) continue
          if (mask[jj * FW + ii] >= 0) {
            f[k] = INK
            break search
          }
        }
      }
    }
  }
}

/** A one-pixel ink line between two points (measured from the bottom centre). */
function line(f: Frame, x0: number, y0: number, x1: number, y1: number) {
  let i = col(x0)
  let j = row(y0)
  const i1 = col(x1)
  const j1 = row(y1)
  const di = Math.abs(i1 - i)
  const dj = -Math.abs(j1 - j)
  const si = i < i1 ? 1 : -1
  const sj = j < j1 ? 1 : -1
  let err = di + dj
  for (;;) {
    plot(f, i, j, INK)
    if (i === i1 && j === j1) return
    const e2 = 2 * err
    if (e2 >= dj) {
      err += dj
      i += si
    }
    if (e2 <= di) {
      err += di
      j += sj
    }
  }
}

interface Pose {
  /** The bottom of the banana, in pixels above the ground. */
  base: number
  /** Its height, tip to stalk. */
  len: number
  /** How far the stalk leans sideways (left is negative). */
  lean: number
  /** How far the middle bows out sideways: a banana is never straight. */
  bow: number
  /** How far the face turns sideways. */
  face: number
  /** The pupils, in pixels off centre (x, and y down). */
  look: [number, number]
  /** Mouth width. */
  mouth: number
  /** Upper arm and forearm angles from the horizontal (up is positive), left arm then right. */
  arms: [number, number, number, number]
  /** Knees out and feet apart. */
  knees: number
  feet: number
}

/** The bounce, facing left; the second half is its mirror image. */
const BOUNCE: Pose[] = [
  // Down low, curled into a crescent, hands at the hips.
  {
    base: 11,
    len: 38,
    lean: -4,
    bow: 6,
    face: -3,
    look: [-1, 1],
    mouth: 6,
    arms: [-50, 10, -40, 30],
    knees: 2.5,
    feet: 6,
  },
  // Coming up.
  {
    base: 14,
    len: 41,
    lean: -2,
    bow: 3.5,
    face: -1.5,
    look: [-1, 0],
    mouth: 7,
    arms: [0, 50, -10, 40],
    knees: 2.5,
    feet: 5,
  },
  // Up tall, hands in the air.
  {
    base: 17,
    len: 43,
    lean: 0,
    bow: 1.5,
    face: 0,
    look: [0, 0],
    mouth: 9,
    arms: [35, 55, 35, 55],
    knees: 0.5,
    feet: 4,
  },
  // Raising the roof on the way down.
  {
    base: 15,
    len: 42,
    lean: 1,
    bow: -0.5,
    face: 0.5,
    look: [1, 0],
    mouth: 8,
    arms: [10, 80, 10, 80],
    knees: 1.5,
    feet: 5,
  },
]

const mirror = (p: Pose): Pose => ({
  ...p,
  lean: -p.lean,
  bow: -p.bow,
  face: -p.face,
  look: [-p.look[0], p.look[1]],
  arms: [p.arms[2], p.arms[3], p.arms[0], p.arms[1]],
})

const POSES: Pose[] = [...BOUNCE, ...BOUNCE.map(mirror)]
// The second time up, the hands go higher.
POSES[6] = { ...POSES[6], arms: [55, 80, 50, 85], mouth: 10, look: [0, -1] }
/** How crouched each frame is (0 up tall, 1 down low): the paper flexes with it. */
const CROUCH = POSES.map((p) => (17 - p.base) / 6)

/** Half the banana's width along its length (0 at the tip, 1 at the stalk). */
function halfWidth(s: number) {
  const body =
    5.6 *
    Math.pow(Math.sin(Math.PI * Math.min(1, s / 0.84)), 0.6) *
    (1 - 0.3 * s)
  return Math.max(body, s > 0.7 ? 1.25 : 0, s < 0.06 ? 1.2 : 0)
}

const SPINE = 48

/** The banana's spine: a curve from the tip up to the stalk, sampled. */
function spine(p: Pose) {
  // Shifted against the bow so the body's mass stays over the feet.
  const bx = -p.bow * 0.6
  const by = p.base
  const tx = p.lean - p.bow * 0.6
  const ty = p.base + p.len
  const cx = (bx + tx) / 2 + p.bow * 2
  const cy = (by + ty) / 2
  const pts: { x: number; y: number; tx: number; ty: number; w: number }[] = []
  for (let k = 0; k <= SPINE; k++) {
    const s = k / SPINE
    const a = (1 - s) * (1 - s)
    const b = 2 * (1 - s) * s
    const c = s * s
    let dx = 2 * (1 - s) * (cx - bx) + 2 * s * (tx - cx)
    let dy = 2 * (1 - s) * (cy - by) + 2 * s * (ty - cy)
    const l = Math.hypot(dx, dy)
    dx /= l
    dy /= l
    pts.push({
      x: a * bx + b * cx + c * tx,
      y: a * by + b * cy + c * ty,
      tx: dx,
      ty: dy,
      w: halfWidth(s),
    })
  }
  return pts
}

function banana(f: Frame, sp: ReturnType<typeof spine>) {
  stamp(f, (i, j) => {
    const x = i - FW / 2 + 0.5
    const y = FH - j - 0.5
    let inside = false
    let best = Infinity
    let bk = 0
    for (let k = 0; k <= SPINE; k++) {
      const q = sp[k]
      const d2 = (x - q.x) ** 2 + (y - q.y) ** 2
      if (d2 < q.w * q.w) inside = true
      if (d2 < best) {
        best = d2
        bk = k
      }
    }
    if (!inside) return -1
    const s = bk / SPINE
    const q = sp[bk]
    // Across the banana: -1 its left edge, +1 its right (the shady side).
    const n = (q.ty * (x - q.x) - q.tx * (y - q.y)) / Math.max(q.w, 1)
    if (s < 0.045 || s > 0.93) return TIP
    if (s > 0.8) return STEM
    if (n > 0.7) return SHADE_DEEP
    if (n > 0.28) return SHADE
    if (n < -0.25 && n > -0.65 && s > 0.14 && s < 0.7) return HIGHLIGHT
    return YELLOW
  })
}

/** A point on the banana's edge, `side` -1 left or +1 right, at `s` along it. */
function edge(sp: ReturnType<typeof spine>, s: number, side: number) {
  const q = sp[Math.round(s * SPINE)]
  const r = q.w - 0.5
  return { x: q.x + side * q.ty * r, y: q.y - side * q.tx * r }
}

/** A white cartoon glove at the end of a forearm pointing along `dir`. */
function glove(f: Frame, wx: number, wy: number, side: number, dir: number) {
  const cx = wx + side * Math.cos(dir) * 2
  const cy = wy + Math.sin(dir) * 2
  // The thumb sticks up from the hand, towards the body.
  const thx = cx - side * 1.6
  const thy = cy + 2
  stamp(f, (i, j) => {
    const x = i - FW / 2 + 0.5
    const y = FH - j - 0.5
    const palm = (x - cx) ** 2 + (y - cy) ** 2 < 2.4 * 2.4
    const thumb = (x - thx) ** 2 + (y - thy) ** 2 < 1.1 * 1.1
    if (!palm && !thumb) return -1
    return palm && side * (x - cx) - (y - cy) > 1.4 ? GLOVE_SHADE : WHITE
  })
}

function arm(
  f: Frame,
  sp: ReturnType<typeof spine>,
  side: number,
  upper: number,
  fore: number,
) {
  const s = edge(sp, 0.47, side)
  const a = (upper * Math.PI) / 180
  const b = (fore * Math.PI) / 180
  const ex = s.x + side * Math.cos(a) * 8
  const ey = s.y + Math.sin(a) * 8
  const wx = ex + side * Math.cos(b) * 7
  const wy = ey + Math.sin(b) * 7
  line(f, s.x, s.y, ex, ey)
  line(f, ex, ey, wx, wy)
  glove(f, wx, wy, side, b)
}

function leg(f: Frame, p: Pose, side: number) {
  // Hips under the body's tip, feet planted either side of the centre.
  const tip = -p.bow * 0.6
  const hx = tip + side * 2
  const hy = p.base + 1
  const ax = tip * 0.4 + side * p.feet
  const ay = 4
  const kx = (hx + ax) / 2 + side * p.knees
  const ky = (hy + ay) / 2
  line(f, hx, hy, kx, ky)
  line(f, kx, ky, ax, ay)
  // A chunky white sneaker, toe out, its sole on the bottom row.
  const sx = ax + side * 1.5
  stamp(f, (i, j) => {
    const x = i - FW / 2 + 0.5
    const y = FH - j - 0.5
    if (y < 1 || y > 4) return -1
    const u = (x - sx) / 3.4
    const v = (y - 2.5) / 1.6
    if (u * u + v * v > 1.15) return -1
    return y < 2 ? GLOVE_SHADE : WHITE
  })
}

/** The big googly eyes: two rounded whites with a shared ink rim. */
function eyes(f: Frame, ci: number, rj: number, look: [number, number]) {
  stamp(f, (i, j) => {
    const dj = j - rj
    if (dj < 0 || dj > 4) return -1
    for (const c0 of [ci - 4, ci + 1]) {
      const di = i - c0
      if (di < 0 || di > 3) continue
      if ((di === 0 || di === 3) && (dj === 0 || dj === 4)) return -1
      const pi = di - 1 - look[0]
      const pj = dj - 1 - look[1]
      return pi >= 0 && pi < 2 && pj >= 0 && pj < 2 ? INK : WHITE
    }
    return -1
  })
}

/** The shades, a pixel at a time: `#` ink, `o` a glint. */
const SHADES = [
  '###############',
  '.#o####.#o####.',
  '.##o###.##o###.',
  '..####...####..',
]

/** Pixel shades: a straight brow bar over two dark lenses, catching the light. */
function shades(f: Frame, ci: number, rj: number) {
  SHADES.forEach((pixels, dj) => {
    for (let di = 0; di < pixels.length; di++) {
      const c = pixels[di]
      if (c !== '.') plot(f, ci - 7 + di, rj + dj, c === 'o' ? GLINT : INK)
    }
  })
}

/** The open grin: a red D with a tongue, outlined. */
function mouth(f: Frame, mi: number, mj: number, width: number) {
  const depth = width > 7 ? 4 : 3
  const half = width / 2
  stamp(f, (i, j) => {
    const dj = j - mj
    if (dj < 0 || dj >= depth) return -1
    const u = i + 0.5 - mi
    const hw = half * Math.sqrt(1 - ((dj + 0.5) / (depth + 0.3)) ** 2)
    if (Math.abs(u) > hw) return -1
    return dj === depth - 1 && Math.abs(u) < half * 0.5 ? TONGUE : MOUTH
  })
}

function drawFrame(p: Pose, cool: boolean): Frame {
  const f = blank()
  const sp = spine(p)
  leg(f, p, -1)
  leg(f, p, 1)
  banana(f, sp)
  const eye = sp[Math.round(0.68 * SPINE)]
  const ci = col(eye.x + p.face)
  const rj = row(eye.y + 2)
  const mo = sp[Math.round(0.52 * SPINE)]
  mouth(f, Math.round(mo.x + p.face * 1.2 + FW / 2), row(mo.y + 1), p.mouth)
  if (cool) shades(f, ci, rj)
  else eyes(f, ci, rj, p.look)
  arm(f, sp, -1, p.arms[0], p.arms[1])
  arm(f, sp, 1, p.arms[2], p.arms[3])
  return f
}

/** The back of a frame: plain card in the same shape, the ink faintly showing through. */
function backOf(front: Frame): Frame {
  const f = blank()
  const pr = (PAPER >> 16) & 255
  const pg = (PAPER >> 8) & 255
  const pb = PAPER & 255
  for (let j = 0; j < FH; j++) {
    for (let i = 0; i < FW; i++) {
      const c = front[j * FW + i]
      if (c < 0) continue
      let rim = false
      for (const [di, dj] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const ii = i + di
        const jj = j + dj
        if (ii < 0 || ii >= FW || jj < 0 || jj >= FH || front[jj * FW + ii] < 0)
          rim = true
      }
      if (rim) {
        f[j * FW + i] = PAPER_EDGE
        continue
      }
      const lum =
        (0.3 * ((c >> 16) & 255) + 0.59 * ((c >> 8) & 255) + 0.11 * (c & 255)) /
        255
      const ink = (1 - lum) * 34
      f[j * FW + i] =
        (Math.round(pr - ink) << 16) |
        (Math.round(pg - ink) << 8) |
        Math.round(pb - ink * 0.9)
    }
  }
  return f
}

/** The whole sheet as RGBA, bottom row first (as WebGL reads it). */
function drawSheet() {
  const data = new Uint8Array(SW * SH * 4)
  const put = (f: Frame, column: number, r: number) => {
    for (let j = 0; j < FH; j++) {
      const y = SH - 1 - (r * FH + j)
      for (let i = 0; i < FW; i++) {
        const c = f[j * FW + i]
        if (c < 0) continue
        const k = (y * SW + column * FW + i) * 4
        data[k] = (c >> 16) & 255
        data[k + 1] = (c >> 8) & 255
        data[k + 2] = c & 255
        data[k + 3] = 255
      }
    }
  }
  POSES.forEach((p, n) => {
    const plain = drawFrame(p, false)
    const cool = drawFrame(p, true)
    put(plain, n, 0)
    put(cool, n, 1)
    put(backOf(plain), n, 2)
    put(backOf(cool), n, 3)
  })
  return data
}

// ───────────── The paper cut-out ─────────────

/** The card's height in metres: the sheet's pixels are about 2.6 cm. */
const CARD_H = 1.66
const CARD_W = (CARD_H * FW) / FH
const SEG_X = 8
const SEG_Y = 4
const FPS = 10
const PARTY_FPS = 16
const SELECT_S = 1.2
/** Still frame for reduced motion: up tall, hands in the air. */
const STILL = 2

const TAU = Math.PI * 2
const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const easeInOut = (v: number) => v * v * (3 - 2 * v)

const weiky: CharacterFactory = ({ reducedMotion }) => {
  const root = new Group()

  const sheet = new DataTexture(drawSheet(), SW, SH)
  sheet.colorSpace = SRGBColorSpace
  sheet.magFilter = NearestFilter
  sheet.minFilter = NearestFilter
  sheet.generateMipmaps = false
  sheet.repeat.set(1 / FRAMES, 1 / ROWS)
  sheet.needsUpdate = true

  // The card, standing on its bottom edge. The front prints the top rows of
  // the sheet; the back is the same card with its winding turned round and
  // its UVs moved down two rows, so the one texture offset drives both.
  const front = new PlaneGeometry(CARD_W, CARD_H, SEG_X, SEG_Y)
  front.translate(0, CARD_H / 2, 0)
  const back = front.clone()
  const index = back.index!
  for (let k = 0; k < index.count; k += 3) {
    const b = index.getX(k + 1)
    index.setX(k + 1, index.getX(k + 2))
    index.setX(k + 2, b)
  }
  const backUv = back.attributes.uv
  for (let k = 0; k < backUv.count; k++) backUv.setY(k, backUv.getY(k) - 2)
  const backNormal = back.attributes.normal
  for (let k = 0; k < backNormal.count; k++) backNormal.setZ(k, -1)
  const faces = [front, back]
  const count = front.attributes.position.count
  for (const g of faces) {
    g.setAttribute(
      'color',
      new Float32BufferAttribute(new Float32Array(count * 3).fill(1), 3),
    )
  }

  // One material for both faces: an unlit print, cut out by its alpha.
  const material = ps1Unlit({ map: sheet, vertexColors: true })
  material.alphaTest = 0.5

  const card = new Group()
  root.add(card)
  for (const g of faces) {
    const mesh = new Mesh(g, material)
    // Keep the banana's shape when drawn as a silhouette.
    mesh.userData.silhouetteCutout = true
    card.add(mesh)
  }

  const baseX = Float32Array.from(
    { length: count },
    (_, k) => front.attributes.position.getX(k) / (CARD_W / 2),
  )
  const baseY = Float32Array.from(
    { length: count },
    (_, k) => front.attributes.position.getY(k) / CARD_H,
  )

  /** Bows the paper: the sides curl back, the top flops a little. */
  const bend = (curl: number, flop: number) => {
    for (const g of faces) {
      const pos = g.attributes.position
      const color = g.attributes.color
      for (let k = 0; k < count; k++) {
        const u = baseX[k]
        const v = baseY[k]
        pos.setZ(k, -curl * u * u - flop * v * v)
        // Darker where the paper turns away.
        const shade = 1 - Math.min(0.3, Math.abs(curl * u) * 2.2)
        color.setXYZ(k, shade, shade, shade)
      }
      pos.needsUpdate = true
      color.needsUpdate = true
    }
  }

  const show = (frame: number, cool: boolean) => {
    sheet.offset.set(frame / FRAMES, cool ? 0.5 : 0.75)
  }

  let selected = -Infinity
  let pending = false

  show(STILL, false)
  bend(0.07, 0)
  // Room in the culling bounds for the curl and the hop.
  for (const g of faces) {
    g.computeBoundingSphere()
    g.boundingSphere!.radius += 0.3
  }

  return {
    root,
    update(t) {
      if (pending) {
        selected = t
        pending = false
      }
      const p = (t - selected) / SELECT_S
      const party = p >= 0 && p < 1

      if (reducedMotion) {
        // One still frame; selecting only puts the shades on.
        show(STILL, party)
        return
      }

      // Ten frames a second like the GIF; double time in shades when selected.
      const frame =
        (party
          ? Math.floor(selected * FPS) + Math.floor((t - selected) * PARTY_FPS)
          : Math.floor(t * FPS)) % FRAMES
      show(frame, party)
      // Selected: a hop into a full turn, landing before the double time ends.
      const hop = party ? Math.sin(clamp01(p / 0.5) * Math.PI) : 0
      const spin = party ? easeInOut(clamp01(p / 0.62)) * TAU : 0
      card.position.y = hop * 0.22
      // The paper sways a touch on its bottom edge and flexes with the dance.
      card.rotation.y = Math.sin(t * 0.9) * 0.1 + spin
      card.rotation.x = Math.sin(t * 2.1) * 0.03 * (1 - hop)
      bend(0.05 + 0.04 * CROUCH[frame] + 0.12 * hop, 0.03 * Math.sin(t * 1.7))
    },
    select() {
      // Starts on the next update, at its time.
      pending = true
    },
    dispose: () => disposeTree(root),
  }
}

export default weiky
