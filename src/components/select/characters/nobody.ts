import {
  BoxGeometry,
  type BufferGeometry,
  CircleGeometry,
  type ColorRepresentation,
  CylinderGeometry,
  DataTexture,
  Group,
  IcosahedronGeometry,
  LatheGeometry,
  type Material,
  Mesh,
  NearestFilter,
  PlaneGeometry,
  RepeatWrapping,
  RingGeometry,
  SphereGeometry,
  SRGBColorSpace,
  Vector2,
  Vector3,
} from 'three'
import { disposeTree, ps1Material } from '../ps1'
import type { CharacterFactory } from '../types'
import {
  buildHumanoid,
  frustum,
  jitter,
  keys,
  merge,
  paint,
  project,
  selectTimer,
  SIDES,
  type Side,
  smooth,
  surfaceZ,
} from './humanoid'

/**
 * Nobody, the secret one ("nobody's home"): not a resident, so never in
 * the ring. He lives on the 404 page, and pressing Select there makes him
 * the visitor's buddy. A classic rainbow circus clown: a baggy one-piece
 * suit, pale yellow with confetti polka dots, half of it rainbow stripes
 * (a striped placket down the front, his right leg and his left sleeve),
 * ruffles at the neck, wrists and ankles, three pom-poms (cyan, purple,
 * green), white gloves and big red shoes. White face paint, a round red
 * nose, a big red smile, blue arches over the eyes and rosy cheeks, under a
 * huge rainbow afro.
 *
 * He rides a skateboard (goofy: his right foot forward, the nose to his
 * right), standing tall with soft knees, and leans forward and back with
 * the board rolling a little under him, carving gently toe to heel. Select
 * him and he kickflips: a crouch, the pop (the tail snaps down), the board
 * flips one full turn under him while he tucks with his arms out and
 * watches it, he catches it, lands with a squash and rolls back to his
 * stance, beaming. Reduced motion holds the stance, still.
 *
 * Patterns are two tiny textures (NearestFilter, like the PS1): a 32px
 * polka-dot tile and an 8px rainbow of stripes.
 */

const SUIT = 0xfbf08f
const DOTS = [0xf2303a, 0x2a5bf0, 0x2cc6f0, 0x9b3be0, 0xff9a2e, 0x63d23c]
/** Stripes, in rainbow order (the stripe texture, one texel each). */
const RAINBOW = [
  0xf2303a, 0xff8c1a, 0xffd91a, 0x4cc93a, 0x23b7f0, 0x2d56e8, 0x8f3ce0,
  0xf04aa8,
] as const
const FACE = 0xfdfaf4
const SKIN = 0xffd3b4
const NOSE = 0xf2263f
const LIPS = 0xe8233d
const MOUTH = 0x7d1030
const TONGUE = 0xff7090
const TEETH = 0xffffff
const INK = 0x24123a
const ARCH = 0x2d6cf0
const CHEEK = 0xff7f9f
const SHOE = 0xe8202e
const GLOVE = 0xffffff
const POMS = [0x2fd3f5, 0x9b3be0, 0x7ad83a] as const
/** The afro, from the top down. */
const AFRO = [0xf2303a, 0xff8c1a, 0xffd91a, 0x4cc93a, 0x2d6cf0, 0x8f3ce0]

const GRIP = 0x3a3347
const WOOD = 0xe8b878
const METAL = 0xc4c8d2
const WHEEL = 0xfff3d6
const WHEEL_2 = 0xff5bb8

/** Metres per polka-dot tile and per rainbow (8 stripes). */
const TILE = 0.27
const STRIPES = 0.3

/** The board: deck top, its thickness, half its length, wheel radius. */
const DECK_TOP = 0.118
const DECK_T = 0.026
const DECK_HALF = 0.42
const WHEEL_R = 0.032
/** The deck's middle: the board turns about this line. */
const BOARD_CY = DECK_TOP - DECK_T / 2
/** Trucks (and wheels) this far either side of the middle. */
const TRUCK_X = 0.23
/** His feet, either side of the middle: over the bolts. */
const STANCE = 0.2
/** The nose is to his right (-x): goofy. Leaning "forward" goes that way. */
const NOSE_X = -1

/** One idle lean, forward and back. (The carve takes twice as long.) */
const LEAN_S = 3.2
const KICKFLIP_S = 1.4

const TAU = Math.PI * 2

/** A small RGBA texture, nearest-filtered and tiled. */
function texture(w: number, h: number, pick: (x: number, y: number) => number) {
  const data = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = pick(x, y)
      const i = (y * w + x) * 4
      data[i] = (c >> 16) & 255
      data[i + 1] = (c >> 8) & 255
      data[i + 2] = c & 255
      data[i + 3] = 255
    }
  }
  const t = new DataTexture(data, w, h)
  t.colorSpace = SRGBColorSpace
  t.magFilter = NearestFilter
  t.minFilter = NearestFilter
  t.generateMipmaps = false
  t.wrapS = RepeatWrapping
  t.wrapT = RepeatWrapping
  t.needsUpdate = true
  return t
}

/** Confetti dots on pale yellow: [x, y, radius, colour] in a 32px tile that wraps. */
const DOT_TILE: [number, number, number, number][] = [
  [5, 5, 4.2, DOTS[0]],
  [21, 4, 3.7, DOTS[1]],
  [13, 15, 4.5, DOTS[2]],
  [28, 16, 3.7, DOTS[3]],
  [5, 25, 3.7, DOTS[4]],
  [20, 26, 4.2, DOTS[5]],
]

function dotsTexture() {
  const N = 32
  return texture(N, N, (x, y) => {
    for (const [cx, cy, r, c] of DOT_TILE) {
      // Wrapped distance, so dots near an edge carry on over it.
      const dx = Math.min(Math.abs(x - cx), N - Math.abs(x - cx))
      const dy = Math.min(Math.abs(y - cy), N - Math.abs(y - cy))
      if (dx * dx + dy * dy <= r * r) return c
    }
    return SUIT
  })
}

/** Scales a geometry's UVs: `su` tiles around, `sv` along. */
function tile(geo: BufferGeometry, su: number, sv: number) {
  const uv = geo.attributes.uv
  for (let i = 0; i < uv.count; i++)
    uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv)
  return geo
}

/**
 * A pleated ruffle: an open cone from `rNear` at the pivot to `rFar` at
 * `len` along -y, its wide edge fluted (every other vertex tucked in by
 * `depth` and lifted by `lift` of the length).
 */
function frill(
  rNear: number,
  rFar: number,
  len: number,
  n: number,
  depth = 0.24,
  lift = 0.3,
) {
  const g = new CylinderGeometry(rNear, rFar, len, n * 2, 1, true)
  g.translate(0, -len / 2, 0)
  const p = g.attributes.position
  const step = Math.PI / n
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) > -len / 2) continue
    const k = Math.round(Math.atan2(p.getX(i), p.getZ(i)) / step)
    if (k % 2 !== 0) {
      p.setX(i, p.getX(i) * (1 - depth))
      p.setZ(i, p.getZ(i) * (1 - depth))
      p.setY(i, p.getY(i) + len * lift)
    }
  }
  g.computeVertexNormals()
  return g
}

/**
 * A baggy sleeve or trouser leg, lathed from the pivot outwards: along
 * `side * x` for arms, straight down for legs (side 0). `profile` lists
 * [radius, distance from the pivot] from near to far. UVs run round it
 * (0..1) and along it in metres.
 */
function lathe(side: Side | 0, profile: [number, number][], n: number) {
  const pts = profile.map(([r, d]) => new Vector2(r, -d)).reverse()
  const g = new LatheGeometry(pts, n, Math.PI / n)
  const p = g.attributes.position
  const uv = g.attributes.uv
  for (let i = 0; i < p.count; i++) uv.setY(i, -p.getY(i))
  if (side !== 0) g.rotateZ((side * Math.PI) / 2)
  return g
}

/** A puffy cartoon glove in the wrist's frame: fingers out along `side * x`, thumb up, palm to +z. */
function glove(side: Side) {
  const part = (
    len: number,
    h: number,
    t: number,
    angle: number,
    x: number,
    y: number,
  ) => {
    const b = new BoxGeometry(len, h, t)
    b.translate(len / 2, 0, 0)
    b.rotateZ(angle)
    b.translate(x, y, 0)
    if (side < 0) b.rotateY(Math.PI)
    return b
  }
  return merge([
    part(0.095, 0.1, 0.055, 0, -0.012, 0),
    // Three fat fingers, fanned, and a thumb sticking up.
    part(0.07, 0.032, 0.042, 0.24, 0.074, 0.032),
    part(0.08, 0.032, 0.042, 0, 0.078, 0),
    part(0.066, 0.032, 0.042, -0.24, 0.074, -0.032),
    part(0.062, 0.036, 0.044, 1.1, 0.016, 0.042),
  ])
}

/** The skateboard, centred on the deck's middle line, running along x. */
function skateboard(vmat: Material, metal: Material) {
  const board = new Group()
  // Deck: flat in the middle, the kicktails tipped up, the tips narrowed.
  const deckGeo = new BoxGeometry(DECK_HALF * 2, DECK_T, 0.21, 6, 1, 1)
  const p = deckGeo.attributes.position
  for (let i = 0; i < p.count; i++) {
    if (Math.abs(p.getX(i)) > DECK_HALF - 0.01) {
      p.setY(i, p.getY(i) + 0.07)
      p.setZ(i, p.getZ(i) * 0.7)
    }
  }
  deckGeo.computeVertexNormals()
  // Dark grip on top; underneath (the kickflip shows it off) and along the
  // edges a rainbow; maple at the tips.
  const deck = new Mesh(
    paint(deckGeo, (c, n) =>
      n.y > 0.5
        ? GRIP
        : Math.abs(n.x) > 0.5
          ? WOOD
          : RAINBOW[Math.min(5, Math.floor((c.x / (DECK_HALF * 2) + 0.5) * 6))],
    ),
    vmat,
  )
  board.add(deck)

  // Trucks: baseplate, hanger, axle (both in one mesh).
  const bottom = -DECK_T / 2
  const axleY = WHEEL_R - BOARD_CY
  const truckParts: BufferGeometry[] = []
  for (const x of [-TRUCK_X, TRUCK_X]) {
    const plate = new BoxGeometry(0.075, 0.012, 0.056)
    plate.translate(x, bottom - 0.006, 0)
    const hanger = new BoxGeometry(0.034, axleY - bottom + 0.012, 0.15)
    // (From just above the axle up to the baseplate.)
    hanger.translate(x, (axleY + bottom) / 2 - 0.002, 0)
    const axle = new CylinderGeometry(0.0055, 0.0055, 0.2, 5, 1, true)
    axle.rotateX(Math.PI / 2)
    axle.translate(x, axleY, 0)
    truckParts.push(plate, hanger, axle)
  }
  board.add(new Mesh(merge(truckParts), metal))

  // Wheels, a pair per axle, so each pair spins about its axle.
  const wheels = [-TRUCK_X, TRUCK_X].map((x) => {
    const pair = merge(
      [-1, 1].map((s) => {
        const w = new CylinderGeometry(WHEEL_R, WHEEL_R, 0.034, 6, 1)
        w.rotateX(Math.PI / 2)
        w.translate(0, 0, s * 0.088)
        return paint(w, (c, n) =>
          // Two-tone treads, so the rolling shows.
          Math.abs(n.z) > 0.5
            ? WHEEL_2
            : Math.floor((Math.atan2(c.y, c.x) + TAU) / (TAU / 6)) % 2
              ? WHEEL
              : WHEEL_2,
        )
      }),
    )
    const m = new Mesh(pair, vmat)
    m.position.set(x, axleY, 0)
    board.add(m)
    return m
  })
  return { board, wheels }
}

const nobody: CharacterFactory = ({ reducedMotion }) => {
  const h = buildHumanoid({
    colors: {
      skin: SKIN,
      head: FACE,
      torso: SUIT,
      pants: SUIT,
      foot: SHOE,
      hand: GLOVE,
      forearm: SUIT,
    },
    height: 1.72,
    legLength: 0.8,
    // A big round head: cartoon proportions, so the face reads small.
    headHeight: 0.32,
    headWidth: 0.28,
    headDepth: 0.28,
    neckLength: 0.05,
    neckRadius: 0.05,
    chestRatio: 0.58,
    chestWidth: 0.43,
    waistWidth: 0.42,
    hipWidth: 0.43,
    torsoDepth: 0.28,
    upperArmLength: 0.27,
    forearmLength: 0.24,
    handLength: 0.15,
    armRadius: [0.075, 0.07, 0.045],
    legRadius: [0.12, 0.11, 0.07],
    legGap: 0.2,
    footLength: 0.3,
    footWidth: 0.12,
    ankleHeight: 0.09,
  })
  const { dims: d, mat } = h
  const root = new Group()
  /** Rolls along the board's length: board and rider together. */
  const ride = new Group()
  /** The rider, standing on the deck (and jumping off it). */
  const rider = new Group()
  rider.position.y = DECK_TOP
  rider.add(h.root)
  root.add(ride)
  ride.add(rider)

  // The suit's two patterns. (Open sleeves and ruffles: insides show.)
  const dotsTex = dotsTexture()
  const stripesTex = texture(RAINBOW.length, 1, (x) => RAINBOW[x])
  const dots = ps1Material({ map: dotsTex, doubleSided: true })
  const stripes = ps1Material({ map: stripesTex, doubleSided: true })
  /**
   * Dots on something `around` metres round, whose V runs 0..1 over
   * `along` metres (1: V is in metres already, as on a `lathe`).
   */
  const dotted = (geo: BufferGeometry, around: number, along: number) =>
    tile(geo, Math.max(1, Math.round(around / TILE)), along / TILE)
  /** Stripes running along it, round something `around` metres round. */
  const striped = (geo: BufferGeometry, around: number) =>
    tile(geo, Math.max(1, Math.round(around / STRIPES)), 1)

  // ── The suit: chest, a baggy middle and the hips, all polka dots ──
  const ch = d.chestHeight
  const bh = d.bellyHeight
  const ring = (w: number, dd: number) => (Math.PI * (w + dd)) / 2
  h.chestMesh.geometry.dispose()
  h.chestMesh.geometry = dotted(
    frustum(
      d.chestWidth,
      d.waistWidth * 1.04,
      d.torsoDepth * 0.92,
      d.torsoDepth,
      ch,
      8,
      false,
      true,
    ),
    ring(d.chestWidth, d.torsoDepth),
    ch,
  )
  h.chestMesh.material = dots
  h.neckMesh.geometry.dispose()
  h.neckMesh.geometry = new CylinderGeometry(
    d.neckRadius,
    d.neckRadius * 1.1,
    d.neckLength + 0.06,
    6,
    1,
    true,
  ).translate(0, d.neckLength / 2 - 0.01, 0)
  h.belly.geometry.dispose()
  const middle = new LatheGeometry(
    (
      [
        [0.222, -bh / 2 - 0.012],
        [0.236, -bh * 0.04],
        [0.222, bh / 2 + 0.012],
      ] as const
    ).map(([r, y]) => new Vector2(r, y)),
    8,
    Math.PI / 8,
  )
  middle.scale(1, 1, 0.66)
  h.belly.geometry = dotted(middle, 1.25, bh)
  h.belly.material = dots
  h.hips.geometry.dispose()
  h.hips.geometry = dotted(
    frustum(
      d.waistWidth * 1.04,
      d.hipWidth,
      d.torsoDepth * 1.0,
      d.torsoDepth * 0.94,
      d.waistY + d.crotch,
      8,
      false,
      true,
    ),
    ring(d.hipWidth, d.torsoDepth),
    d.waistY + d.crotch,
  )
  h.hips.material = dots

  // The striped placket down the front, wrapped onto each piece.
  const PLACKET = 0.12
  for (const [target, height] of [
    [h.chestMesh, ch],
    [h.belly, bh + 0.02],
    [h.hips, d.waistY + d.crotch],
  ] as const) {
    const strip = tile(
      new PlaneGeometry(PLACKET, height, 2, 1),
      PLACKET / STRIPES,
      1,
    )
    project(strip, target, 0.006)
    target.add(new Mesh(strip, stripes))
  }

  // Baggy sleeves and trouser legs: his left sleeve and right leg striped,
  // the others dotted; gathered into ruffles of the other pattern.
  for (const s of SIDES) {
    const a = h.arm(s)
    const ul = d.upperArmLength
    const fl = d.forearmLength
    const armStriped = s > 0
    const sleeve = (geo: BufferGeometry) =>
      armStriped ? striped(geo, 0.55) : dotted(geo, 0.55, 1)
    a.upper.geometry.dispose()
    a.upper.geometry = sleeve(
      lathe(
        s,
        [
          [0.082, -0.03],
          [0.09, ul * 0.5],
          [0.086, ul + 0.02],
        ],
        6,
      ),
    )
    a.upper.material = armStriped ? stripes : dots
    a.fore.geometry.dispose()
    a.fore.geometry = sleeve(
      lathe(
        s,
        [
          [0.084, -0.02],
          [0.094, fl * 0.5],
          [0.05, fl],
        ],
        6,
      ),
    )
    a.fore.material = armStriped ? stripes : dots
    const cuffGeo = frill(0.05, 0.095, 0.06, 5)
    const cuff = new Mesh(
      armStriped ? dotted(cuffGeo, 0.5, 0.06) : striped(cuffGeo, 0.5),
      armStriped ? dots : stripes,
    )
    cuff.geometry.rotateZ((s * Math.PI) / 2)
    cuff.position.x = s * (fl - 0.025)
    a.elbow.add(cuff)
    a.hand.geometry.dispose()
    a.hand.geometry = glove(s)

    const l = h.leg(s)
    const tl = d.thighLength
    const sl = d.shinLength
    const legStriped = s < 0
    const trouser = (geo: BufferGeometry) =>
      legStriped ? striped(geo, 0.9) : dotted(geo, 0.9, 1)
    l.thigh.geometry.dispose()
    l.thigh.geometry = trouser(
      lathe(
        0,
        [
          [0.13, -0.04],
          [0.146, tl * 0.55],
          [0.142, tl + 0.05],
        ],
        6,
      ),
    )
    l.thigh.material = legStriped ? stripes : dots
    l.shin.geometry.dispose()
    l.shin.geometry = trouser(
      lathe(
        0,
        [
          [0.142, -0.05],
          [0.152, sl * 0.5],
          [0.074, sl - 0.02],
        ],
        6,
      ),
    )
    l.shin.material = legStriped ? stripes : dots
    const ankleGeo = frill(0.076, 0.135, 0.07, 6)
    const ruffle = new Mesh(
      legStriped ? dotted(ankleGeo, 0.8, 0.07) : striped(ankleGeo, 0.8),
      legStriped ? dots : stripes,
    )
    ruffle.position.y = -sl + 0.04
    l.knee.add(ruffle)

    // Big round-toed red clown shoes.
    const shoe = new SphereGeometry(1, 8, 3, 0, TAU, 0, Math.PI / 2)
    shoe.scale(0.088, 0.115, 0.17)
    const sp = shoe.attributes.position
    for (let i = 0; i < sp.count; i++) {
      const z = sp.getZ(i)
      // A bulbous toe.
      if (z > 0.02) {
        sp.setX(i, sp.getX(i) * 1.22)
        sp.setY(i, sp.getY(i) * 1.14)
        sp.setZ(i, z * 1.42)
      }
    }
    shoe.computeVertexNormals()
    shoe.translate(0, -d.ankleHeight, 0.05)
    l.foot.geometry.dispose()
    l.foot.geometry = shoe
  }

  // Three pom-poms down the placket: cyan, purple, green.
  for (const [target, y, i] of [
    [h.chestMesh, ch * 0.16, 0],
    [h.belly, bh * 0.32, 1],
    [h.belly, -bh * 0.26, 2],
  ] as const) {
    const pom = new Mesh(
      jitter(new IcosahedronGeometry(0.04, 0), 0.006, i + 1),
      mat(POMS[i]),
    )
    pom.position.set(0, y, surfaceZ(target, 0, y, 0.15) + 0.026)
    target.add(pom)
  }

  // A two-layer ruffled collar: rainbow stripes under polka dots.
  const collar = new Group()
  collar.position.y = 0.04
  collar.scale.z = 0.82
  h.neck.add(collar)
  h.track(collar)
  const outer = new Mesh(
    striped(frill(0.08, 0.3, 0.085, 9, 0.18, 0.14), 1.6),
    stripes,
  )
  const inner = new Mesh(
    dotted(frill(0.075, 0.21, 0.07, 7, 0.2, 0.18), 1.1, 0.08),
    dots,
  )
  inner.position.y = 0.022
  collar.add(outer, inner)

  // ── The head: white face paint under a huge rainbow afro ──
  const head = h.headMesh
  const hh = d.headHeight
  // (Lit warm and a little glowing, so the white stays white on purple.)
  head.material = ps1Material({ color: FACE, emissive: 0x3c3836 })
  const wig = new Group()
  h.head.add(wig)
  h.track(wig)
  const afroGeo = new IcosahedronGeometry(1, 1)
  afroGeo.scale(0.27, 0.205, 0.24)
  {
    // Flattened in front, so the face pokes out of it.
    const ap = afroGeo.attributes.position
    for (let i = 0; i < ap.count; i++) {
      const z = ap.getZ(i)
      if (z > 0.02) ap.setZ(i, 0.02 + (z - 0.02) * 0.32)
    }
  }
  jitter(afroGeo, 0.024, 5)
  const afroY = hh * 0.74
  afroGeo.translate(0, afroY, -0.04)
  const afro = new Mesh(
    paint(afroGeo, (c) => {
      // The rainbow from the top down: red on top, purple underneath.
      const a = Math.atan2(Math.hypot(c.x, c.z + 0.04), c.y - afroY)
      const k = Math.floor(a / (Math.PI / 6.4))
      return AFRO[Math.max(0, Math.min(AFRO.length - 1, k))]
    }),
    h.vmat(),
  )
  wig.add(afro)
  // A fringe of red and orange puffs along the hairline.
  for (const [x, y, z, r, c, seed] of [
    [-0.072, 0.9, 0.07, 0.048, AFRO[1], 1],
    [0, 0.96, 0.085, 0.052, AFRO[0], 2],
    [0.072, 0.9, 0.07, 0.048, AFRO[1], 3],
  ] as const) {
    const puff = new Mesh(
      jitter(new IcosahedronGeometry(r, 0), r * 0.18, seed),
      mat(c),
    )
    puff.position.set(x, hh * y, z)
    wig.add(puff)
  }

  // The face: decals wrapped onto the head, a round red nose. (The whites
  // glow a little, so eyes and teeth stay bright in the shade.)
  const bright = ps1Material({ color: TEETH, emissive: 0x404040 })
  const decal = (
    geo: BufferGeometry,
    x: number,
    y: number,
    c: ColorRepresentation,
    lift: number,
    parent: Group = h.head,
  ) => {
    geo.translate(x, y, 0)
    project(geo, head, lift)
    const m = new Mesh(geo, c === TEETH ? bright : mat(c))
    parent.add(m)
    return m
  }
  // A big laughing grin, painted wide in red: a white row of teeth, a pink
  // tongue, thick red lips with the corners turned right up.
  const MY = hh * 0.3
  const MR = 0.05
  const MX = 1.42
  const MH = 1.15
  const mouth = new CircleGeometry(MR, 10, Math.PI, Math.PI)
  mouth.scale(MX, MH, 1)
  decal(mouth, 0, MY, MOUTH, 0.01)
  const teeth = new CircleGeometry(MR, 10, Math.PI, Math.PI)
  teeth.scale(MX * 0.9, 0.36, 1)
  decal(teeth, 0, MY - 0.002, TEETH, 0.012)
  const tongue = new CircleGeometry(MR * 0.5, 6, 0, Math.PI)
  tongue.scale(MX, 0.8, 1)
  decal(tongue, 0, MY - MR * MH + 0.004, TONGUE, 0.012)
  const lips = new RingGeometry(
    MR,
    MR + 0.02,
    12,
    1,
    Math.PI - 0.66,
    Math.PI + 1.32,
  )
  lips.scale(MX, MH, 1)
  decal(lips, 0, MY, LIPS, 0.014)
  // Rosy cheeks where the smile pushes them up.
  for (const s of SIDES) {
    const cheek = new CircleGeometry(0.024, 8)
    cheek.scale(1.1, 0.85, 1)
    decal(cheek, s * 0.098, hh * 0.45, CHEEK, 0.01)
  }
  // Big dark eyes with a shine (or squeezed shut, happily), blue arches
  // painted high over them.
  const open = new Group()
  const shut = new Group()
  h.head.add(open, shut)
  shut.visible = false
  for (const s of SIDES) {
    const ex = s * 0.054
    const ey = hh * 0.6
    const pupil = new CircleGeometry(0.021, 8)
    pupil.scale(0.82, 1.18, 1)
    decal(pupil, ex, ey, INK, 0.011, open)
    const shine = new CircleGeometry(0.0075, 4)
    decal(shine, ex + 0.006, ey + 0.01, TEETH, 0.015, open)
    const happy = new RingGeometry(
      0.016,
      0.026,
      4,
      1,
      Math.PI * 0.1,
      Math.PI * 0.8,
    )
    decal(happy, ex, ey - 0.012, INK, 0.011, shut)
    const arch = new RingGeometry(
      0.032,
      0.041,
      4,
      1,
      Math.PI * 0.18,
      Math.PI * 0.64,
    )
    decal(arch, ex, ey + 0.004, ARCH, 0.01)
  }
  const nose = new Mesh(new SphereGeometry(0.045, 6, 4), mat(NOSE))
  nose.position.set(0, hh * 0.42, surfaceZ(head, 0, hh * 0.42, 0.15) + 0.028)
  h.head.add(nose)

  // ── The skateboard ──
  const { board, wheels } = skateboard(h.vmat(), mat(METAL))
  board.position.y = BOARD_CY
  // Pitch (the pop) after the flip about its own length.
  board.rotation.order = 'ZYX'
  ride.add(board)

  // Room above his afro for the kickflip: framing counts it (the buddy's
  // stage leaves headroom for `noSilhouette` parts), it's never drawn.
  const unseen = ps1Material()
  unseen.visible = false
  const room = new Mesh(new PlaneGeometry(0.02, 0.02), unseen)
  room.userData.noSilhouette = true
  room.position.set(0, 2.36, 0)
  root.add(room)

  const timer = selectTimer(KICKFLIP_S)
  const legs = SIDES.map((s) => [s, h.leg(s)] as const)
  const arms = SIDES.map((s) => [s, h.arm(s)] as const)
  const legLen = d.thighLength + d.shinLength
  /** Hips to the feet sideways: legs splayed so the feet sit over the bolts. */
  const SPREAD = Math.atan2(STANCE - d.legGap / 2, legLen)
  const tmp = new Vector3()

  /** Knees bent by `a` (hips back, ankles flat). */
  const bend = (a: number) => {
    for (const [, l] of legs) {
      l.hip.rotation.x -= a
      l.knee.rotation.x += 2 * a
      l.ankle.rotation.x -= a
    }
  }

  /** Feet apart over the bolts, soles flat on the deck. */
  const stance = (shift: number) => {
    for (const [s, l] of legs) {
      // (The hips shift `shift` sideways; the feet stay put.)
      const z = s * SPREAD - shift / legLen
      l.hip.rotation.z += z
      l.ankle.rotation.z -= z
    }
    h.pelvis.position.x += shift
  }

  /** Lowers or raises the hips so the lower sole is on the deck. */
  const plant = () => {
    h.root.updateWorldMatrix(true, true)
    let low = Infinity
    for (const [, l] of legs) {
      l.ankle.getWorldPosition(tmp)
      rider.worldToLocal(tmp)
      low = Math.min(low, tmp.y)
    }
    h.pelvis.position.y += d.ankleHeight - low
  }

  /** Arms out a little for balance, elbows soft and forward. */
  const balance = () => {
    for (const [s, a] of arms) {
      a.shoulder.rotation.z = -s * (Math.PI / 2 - 0.5)
      a.shoulder.rotation.x = 0.12
      a.elbow.rotation.y = -s * 0.45
      a.wrist.rotation.z = s * 0.1
    }
    h.spine.rotation.x = 0.05
    // Looking where he's going (and so, turned a little, at you).
    h.head.rotation.y = NOSE_X * 0.2
    h.head.rotation.x = -0.04
  }

  return {
    root,
    update(t) {
      h.reset()
      const p = timer.tick(t)
      open.visible = true
      shut.visible = false
      board.position.set(0, BOARD_CY, 0)
      board.rotation.set(0, 0, 0)
      rider.position.set(0, DECK_TOP, 0)
      rider.rotation.set(0, 0, 0)
      ride.position.set(0, 0, 0)
      h.root.scale.set(1, 1, 1)
      balance()
      if (reducedMotion) {
        stance(0)
        bend(0.12)
        plant()
        return
      }

      // The kickflip's envelope: the idle lean fades out under it.
      const env =
        p < 0
          ? 0
          : keys(p, [
              [0, 0],
              [0.08, 1],
              [0.86, 1],
              [1, 0],
            ])
      const idle = 1 - env

      // ── Idle: leaning forward and back, the board rolling under him ──
      const lean = Math.sin((TAU * t) / LEAN_S) * idle
      const carve = Math.sin((TAU * t) / (LEAN_S * 2)) * idle
      // Knees give a little at either end of the lean.
      const pump = 0.5 - 0.5 * Math.cos((2 * TAU * t) / LEAN_S)
      let roll = NOSE_X * 0.035 * lean
      stance(NOSE_X * 0.028 * lean)
      let knees = 0.11 + 0.04 * pump * idle
      h.spine.rotation.z += -NOSE_X * 0.07 * lean
      h.chest.rotation.z += -NOSE_X * 0.03 * lean
      h.head.rotation.z += NOSE_X * 0.06 * lean
      for (const [s, a] of arms) {
        // The arm on the side he leans to rises, the other drops.
        const up = 0.14 * lean * (s === NOSE_X ? 1 : -0.6)
        a.shoulder.rotation.z += s * up
        a.elbow.rotation.y -= s * 0.1 * pump * idle
      }
      board.rotation.x = 0.035 * carve
      rider.rotation.x = 0.035 * carve
      // A blink now and then, so he never stares.
      if (idle > 0.5 && t % 4.3 > 4.14) {
        open.visible = false
        shut.visible = true
      }

      let air = 0
      let tuck = 0
      let gap = 0
      let flip = 0
      let pitch = 0
      if (p >= 0) {
        // ── Selected: the kickflip ──
        // Crouch, pop and extend; tuck in the air; absorb the landing.
        knees += keys(p, [
          [0, 0],
          [0.13, 0.42],
          [0.2, -0.08],
          [0.26, 0],
          [0.6, 0],
          [0.66, 0.06],
          [0.73, 0.4],
          [0.86, 0.1],
          [1, 0],
        ])
        const u = (p - 0.2) / 0.46
        air = u > 0 && u < 1 ? 0.38 * 4 * u * (1 - u) : 0
        tuck = u > 0 && u < 1 ? Math.sin(Math.PI * u) ** 0.8 : 0
        // The tail snaps down: the nose comes up, then levels out.
        pitch = keys(p, [
          [0.13, 0],
          [0.2, 0.42],
          [0.3, 0.12],
          [0.38, 0],
        ])
        // One full turn about its length, under his feet.
        flip = smooth((p - 0.27) / 0.33)
        gap = keys(p, [
          [0.24, 0],
          [0.32, 0.12],
          [0.52, 0.12],
          [0.62, 0],
        ])
        // He rolls forward a touch, and back to his spot.
        roll +=
          NOSE_X *
          keys(p, [
            [0.1, 0],
            [0.7, 0.12],
            [1, 0],
          ])
        // Arms swing back for the pop, then out wide in the air.
        const wide = keys(p, [
          [0.12, 0],
          [0.24, 1],
          [0.66, 1],
          [0.86, 0.15],
          [1, 0],
        ])
        const back = keys(p, [
          [0.02, 0],
          [0.13, 1],
          [0.22, 0],
        ])
        for (const [s, a] of arms) {
          a.shoulder.rotation.z += s * wide * (Math.PI / 2 - 0.5 + 0.15)
          a.shoulder.rotation.x += 0.55 * back - 0.12 * wide
          a.elbow.rotation.y += s * 0.3 * wide
          a.wrist.rotation.z += s * 0.25 * wide
        }
        // He watches the board flip, then looks up beaming.
        h.head.rotation.x += 0.32 * tuck
        h.spine.rotation.x += 0.12 * tuck + 0.1 * back
        const squash = keys(p, [
          [0.64, 0],
          [0.7, 1],
          [0.8, -0.3],
          [0.9, 0],
        ])
        h.root.scale.set(
          1 + squash * 0.05,
          1 - squash * 0.08,
          1 + squash * 0.05,
        )
        if (p > 0.68 && p < 0.94) {
          open.visible = false
          shut.visible = true
        }
      }

      bend(knees)
      plant()
      // Legs pulled up in the air (after planting: the feet leave the deck).
      for (const [, l] of legs) {
        l.hip.rotation.x -= 0.62 * tuck
        l.knee.rotation.x += 1.3 * tuck
        l.ankle.rotation.x -= 0.62 * tuck
      }
      rider.position.y += air
      ride.position.x = roll

      // The board: under his feet (a gap while it turns), the tail on the
      // ground during the pop.
      board.rotation.z = NOSE_X * pitch
      board.rotation.x += -TAU * flip
      let sole = Infinity
      h.root.updateWorldMatrix(true, true)
      for (const [, l] of legs) {
        l.ankle.getWorldPosition(tmp)
        ride.worldToLocal(tmp)
        sole = Math.min(sole, tmp.y - d.ankleHeight)
      }
      board.position.y = Math.max(
        BOARD_CY + DECK_HALF * Math.sin(pitch),
        sole - DECK_T / 2 - gap,
      )
      // Wheels roll with the board (and spin on in the air).
      const spin =
        -roll / WHEEL_R -
        (p >= 0
          ? keys(p, [
              [0.2, 0],
              [0.7, TAU * 3],
            ])
          : 0)
      for (const w of wheels) w.rotation.z = spin
    },
    select() {
      if (!reducedMotion) timer.start()
    },
    dispose: () => disposeTree(root),
  }
}

export default nobody
