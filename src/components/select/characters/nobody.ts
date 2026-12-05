import {
  BoxGeometry,
  type BufferGeometry,
  CircleGeometry,
  type ColorRepresentation,
  ConeGeometry,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  LatheGeometry,
  type Material,
  Mesh,
  PlaneGeometry,
  RingGeometry,
  SphereGeometry,
  Vector2,
  Vector3,
} from 'three'
import { disposeTree, ps1Material } from '../ps1'
import type { CharacterFactory } from '../types'
import {
  buildHumanoid,
  clamp01,
  frustum,
  jitter,
  keys,
  merge,
  paint,
  project,
  selectTimer,
  SIDES,
  shell,
  type Side,
  smooth,
  surfaceZ,
} from './humanoid'

/**
 * Nobody, the secret one ("nobody's home"): not a resident, so never in
 * the ring. He lives on the 404 page, and pressing Select there makes him
 * the visitor's buddy. A happy-go-lucky party clown, nothing like
 * Dubz.you's orange auguste: a baggy harlequin suit split teal and pink
 * (the arms and legs swapped), a round tummy with three lime pom-poms, a
 * big white-and-lime frilled collar and frills at the wrists and ankles.
 * A warm peach face with big shiny eyes, raised brows, rosy cheeks, a round
 * red nose and a wide open grin, its corners turned right up; violet curls
 * under a striped party hat with a pom-pom. Big white cartoon gloves and
 * long purple clown shoes.
 *
 * His idle is a skip on the spot: a little hop on every beat, the knees
 * taking turns, the arms swinging, and every couple of bars a wave, one
 * hand and then the other, his head bobbing along (and a happy blink, so
 * he never stares). Select him and he's delighted: a tuck jump with a full
 * spin and jazz hands, his hat popping a burst of confetti, then a "ta-da!"
 * with his eyes squeezed shut. Reduced motion holds a still wave, the
 * other hand on his hip.
 */

const TEAL = 0x1dc6b4
const PINK = 0xff5ba6
const LIME = 0xa9e83a
const WHITE = 0xfffcf6
const SKIN = 0xffd3b4
const CHEEK = 0xff7f9f
const NOSE = 0xf2263f
const LIPS = 0xe8233d
const MOUTH = 0x7d1030
const TONGUE = 0xff7090
const INK = 0x281640
const BROW = 0x55299a
const HAIR = 0xa268ff
const HAIR_2 = 0x8549ee
const SHOE = 0x6b3fe0
const GLOVE = 0xffffff
const POM = 0xffffff
/** The hat's gores, round and round. */
const GORES = [PINK, WHITE, TEAL, LIME] as const
const CONFETTI = [PINK, TEAL, LIME, 0xffffff, 0xa268ff] as const

/** A skip on the spot: one hop per beat. */
const BPM = 120
/** Arms hang this far out from the body (radians), open and relaxed. */
const OPEN = 0.42

/**
 * A pleated frill: an open cone from `rNear` at the pivot to `rFar` at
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
 * [radius, distance from the pivot] from near to far.
 */
function lathe(side: Side | 0, profile: [number, number][], n: number) {
  const pts = profile.map(([r, d]) => new Vector2(r, -d)).reverse()
  const g = new LatheGeometry(pts, n, Math.PI / n)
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

const nobody: CharacterFactory = ({ reducedMotion }) => {
  const h = buildHumanoid({
    colors: {
      skin: SKIN,
      torso: TEAL,
      pants: TEAL,
      foot: SHOE,
      hand: GLOVE,
      forearm: TEAL,
    },
    height: 1.72,
    legLength: 0.8,
    // A big round head: cartoon proportions, and a face that reads small.
    headHeight: 0.33,
    headWidth: 0.27,
    headDepth: 0.28,
    neckLength: 0.05,
    neckRadius: 0.05,
    chestRatio: 0.55,
    chestWidth: 0.42,
    waistWidth: 0.44,
    hipWidth: 0.44,
    torsoDepth: 0.3,
    torsoSeam: true,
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
  root.add(h.root)
  h.track(h.root)
  // Sleeves, trousers and frills are open: their insides show.
  const cloth = ps1Material({ vertexColors: true, doubleSided: true })
  const flat = (c: ColorRepresentation) => (geo: BufferGeometry) =>
    paint(geo, () => c)
  /** Harlequin: his left (+x) half teal, his right half pink. */
  const halves = (geo: BufferGeometry) =>
    paint(geo, (c) => (c.x >= 0 ? TEAL : PINK))
  /** The arms and legs swap: the left ones pink, the right ones teal. */
  const limbColor = (s: Side) => (s > 0 ? PINK : TEAL)

  // The suit: chest and hips split down the middle, and a round tummy.
  const ch = d.chestHeight
  const bh = d.bellyHeight
  // (Open-ended: the collar and tummy hide the caps.)
  h.chestMesh.geometry.dispose()
  h.chestMesh.geometry = halves(
    frustum(
      d.chestWidth,
      d.waistWidth * 1.02,
      d.torsoDepth * 0.94,
      d.torsoDepth,
      ch,
      8,
      true,
      true,
    ),
  )
  h.chestMesh.material = h.vmat()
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
  const tummy = new LatheGeometry(
    (
      [
        [0.226, -bh / 2 - 0.012],
        [0.264, -bh * 0.04],
        [0.222, bh / 2 + 0.012],
      ] as const
    ).map(([r, y]) => new Vector2(r, y)),
    8,
  )
  tummy.scale(1, 1, 0.68)
  h.belly.geometry = halves(tummy)
  h.belly.material = h.vmat()
  h.hips.geometry.dispose()
  h.hips.geometry = halves(
    frustum(
      d.waistWidth * 1.02,
      d.hipWidth,
      d.torsoDepth * 1.0,
      d.torsoDepth * 0.94,
      d.waistY + d.crotch,
      8,
      true,
      true,
    ),
  )
  h.hips.material = cloth

  // Baggy sleeves and trousers, gathered into white frills at the wrists
  // and ankles.
  for (const s of SIDES) {
    const a = h.arm(s)
    const ul = d.upperArmLength
    const fl = d.forearmLength
    a.upper.geometry.dispose()
    a.upper.geometry = flat(limbColor(s))(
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
    a.upper.material = cloth
    a.fore.geometry.dispose()
    a.fore.geometry = flat(limbColor(s))(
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
    a.fore.material = cloth
    const cuff = new Mesh(flat(WHITE)(frill(0.05, 0.09, 0.055, 5)), cloth)
    cuff.geometry.rotateZ((s * Math.PI) / 2)
    cuff.position.x = s * (fl - 0.025)
    a.elbow.add(cuff)
    a.hand.geometry.dispose()
    a.hand.geometry = glove(s)

    const l = h.leg(s)
    const tl = d.thighLength
    const sl = d.shinLength
    l.thigh.geometry.dispose()
    l.thigh.geometry = flat(limbColor(s))(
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
    l.thigh.material = cloth
    l.shin.geometry.dispose()
    l.shin.geometry = flat(limbColor(s))(
      lathe(
        0,
        [
          [0.142, -0.05],
          [0.152, sl * 0.5],
          [0.072, sl - 0.02],
        ],
        6,
      ),
    )
    l.shin.material = cloth
    const frilly = new Mesh(flat(WHITE)(frill(0.074, 0.13, 0.065, 6)), cloth)
    frilly.position.y = -sl + 0.035
    l.knee.add(frilly)

    // Long, round-toed clown shoes.
    const shoe = new SphereGeometry(1, 7, 3, 0, Math.PI * 2, 0, Math.PI / 2)
    shoe.scale(0.105, 0.115, 0.17)
    const p = shoe.attributes.position
    for (let i = 0; i < p.count; i++) {
      const z = p.getZ(i)
      // A bulbous toe.
      if (z > 0.02) {
        p.setX(i, p.getX(i) * 1.22)
        p.setY(i, p.getY(i) * 1.12)
        p.setZ(i, z * 1.45)
      }
    }
    shoe.computeVertexNormals()
    shoe.translate(s * 0.014, -d.ankleHeight, 0.07)
    l.foot.geometry.dispose()
    l.foot.geometry = shoe
  }

  // Three big lime pom-poms down the seam.
  for (const [target, y, seed] of [
    [h.chestMesh, ch * 0.12, 1],
    [h.belly, bh * 0.3, 2],
    [h.belly, -bh * 0.22, 3],
  ] as const) {
    const pom = new Mesh(
      jitter(new IcosahedronGeometry(0.046, 0), 0.007, seed),
      mat(LIME),
    )
    pom.position.set(0, y, surfaceZ(target, 0, y, 0.15) + 0.022)
    target.add(pom)
  }

  // A big frilled collar over the shoulders, its scallops white and lime.
  const collar = new Mesh(
    paint(frill(0.075, 0.27, 0.1, 8, 0.16, 0.12), (c) =>
      Math.floor((Math.atan2(c.x, c.z) + Math.PI / 8) / (Math.PI / 4)) % 2
        ? LIME
        : WHITE,
    ),
    cloth,
  )
  collar.position.y = 0.045
  collar.scale.z = 0.8
  h.neck.add(collar)
  h.track(collar)

  // Violet curls: a mop over the back of his head, a bunch over each ear.
  const head = h.headMesh
  const hh = d.headHeight
  const curls = new Group()
  h.head.add(curls)
  h.track(curls)
  const mop = new Mesh(
    paint(
      jitter(
        shell(
          head.geometry,
          (c) => c.z < -0.02 && c.y > hh * 0.3,
          1.08,
          new Vector3(0, hh / 2, 0.01),
        ),
        0.012,
        8,
      ),
      (_c, _n, f) => (f % 3 ? HAIR : HAIR_2),
    ),
    h.vmat(),
  )
  curls.add(mop)
  for (const [x, y, z, r, seed] of [
    [0.128, 0.5, -0.02, 0.056, 1],
    [-0.128, 0.5, -0.02, 0.056, 2],
    [0.112, 0.7, -0.06, 0.052, 3],
    [-0.112, 0.7, -0.06, 0.052, 4],
  ] as const) {
    const curl = new Mesh(
      paint(
        jitter(new IcosahedronGeometry(r, 0), r * 0.16, seed),
        (_c, _n, f) => ((f * 7 + seed) % 4 ? HAIR : HAIR_2),
      ),
      h.vmat(),
    )
    curl.position.set(x, hh * y, z)
    curls.add(curl)
  }

  // A striped party hat, worn at a jaunty angle, with a big pom-pom.
  const hat = new Group()
  hat.position.set(0.012, hh * 0.8, -0.012)
  hat.rotation.set(-0.12, 0, -0.2)
  h.head.add(hat)
  h.track(hat)
  const cone = new Mesh(
    paint(new ConeGeometry(0.118, 0.27, 8, 1, true), (c) => {
      const k = Math.floor((Math.atan2(c.x, c.z) + Math.PI) / (Math.PI / 4))
      return GORES[k % GORES.length]
    }),
    cloth,
  )
  cone.position.y = 0.135
  const hatPom = new Mesh(
    jitter(new IcosahedronGeometry(0.042, 0), 0.008, 9),
    mat(POM),
  )
  hatPom.position.y = 0.275
  hat.add(cone, hatPom)

  // The face: decals wrapped onto the head, a round red nose. (The
  // whites glow a little, so his eyes and teeth stay bright in the shade,
  // and his face is lit warm: the purple bounce light would muddy his
  // chin and grin.)
  const bright = ps1Material({ color: WHITE, emissive: 0x404040 })
  head.material = ps1Material({ color: SKIN, emissive: 0x5c3626 })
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
    const m = new Mesh(geo, c === WHITE ? bright : mat(c))
    parent.add(m)
    return m
  }
  // A big laughing "D" of a grin (the grinning emoji's): a white row of
  // top teeth, a pink tongue, red lips with the corners turned right up.
  // Drawn big, so it still reads as a smile a few pixels across.
  const MY = hh * 0.3
  const MR = 0.05
  const MX = 1.4
  const MH = 1.18
  const mouth = new CircleGeometry(MR, 10, Math.PI, Math.PI)
  mouth.scale(MX, MH, 1)
  decal(mouth, 0, MY, MOUTH, 0.01)
  const teeth = new CircleGeometry(MR, 10, Math.PI, Math.PI)
  teeth.scale(MX * 0.9, 0.36, 1)
  decal(teeth, 0, MY - 0.002, WHITE, 0.012)
  const tongue = new CircleGeometry(MR * 0.5, 6, 0, Math.PI)
  tongue.scale(MX, 0.8, 1)
  decal(tongue, 0, MY - MR * MH + 0.004, TONGUE, 0.012)
  const lips = new RingGeometry(
    MR,
    MR + 0.015,
    12,
    1,
    Math.PI - 0.62,
    Math.PI + 1.24,
  )
  lips.scale(MX, MH, 1)
  decal(lips, 0, MY, LIPS, 0.014)
  // Rosy cheeks, up where a smile pushes them (clear of the lips).
  for (const s of SIDES) {
    const cheek = new CircleGeometry(0.026, 8)
    cheek.scale(1.1, 0.85, 1)
    decal(cheek, s * 0.1, hh * 0.47, CHEEK, 0.01)
  }
  // Big shiny eyes (or squeezed shut, happily), and brows raised high.
  const open = new Group()
  const shut = new Group()
  h.head.add(open, shut)
  shut.visible = false
  for (const s of SIDES) {
    const ex = s * 0.056
    const ey = hh * 0.6
    const white = new CircleGeometry(0.039, 8)
    white.scale(0.8, 1.08, 1)
    decal(white, ex, ey, WHITE, 0.009, open)
    // Pupils up a touch and to his right: looking at you (he's turned a
    // little), bright and open. (Looking down reads shifty.)
    const px = ex - 0.005
    const py = ey + 0.003
    const pupil = new CircleGeometry(0.02, 7)
    decal(pupil, px, py, INK, 0.013, open)
    const shine = new CircleGeometry(0.008, 4)
    decal(shine, px + 0.007, py + 0.008, WHITE, 0.017, open)
    const happy = new RingGeometry(
      0.02,
      0.031,
      6,
      1,
      Math.PI * 0.1,
      Math.PI * 0.8,
    )
    decal(happy, ex, ey - 0.016, INK, 0.011, shut)
    const brow = new RingGeometry(
      0.034,
      0.044,
      4,
      1,
      Math.PI * 0.3,
      Math.PI * 0.4,
    )
    decal(brow, s * 0.058, hh * 0.67, BROW, 0.01)
  }
  const nose = new Mesh(new SphereGeometry(0.038, 6, 3), mat(NOSE))
  nose.position.set(0, hh * 0.42, surfaceZ(head, 0, hh * 0.42, 0.15) + 0.024)
  h.head.add(nose)

  // Confetti for the select's pop: hidden until his hat goes off.
  const confettiMats: Material[] = CONFETTI.map((c) =>
    ps1Material({ color: c, doubleSided: true }),
  )
  const confetti = Array.from({ length: 10 }, (_, i) => {
    const m = new Mesh(
      new PlaneGeometry(0.085, 0.05),
      confettiMats[i % confettiMats.length],
    )
    m.visible = false
    m.userData.noSilhouette = true
    root.add(m)
    // A fixed spray: spread round, out and a little up, each with its own tumble.
    const a = (i / 10) * Math.PI * 2 + Math.sin(i * 12.9898) * 0.3
    const out = 0.62 + 0.38 * Math.abs(Math.sin(i * 78.233))
    return {
      m,
      vx: Math.sin(a) * out,
      vz: Math.cos(a) * out * 0.7,
      vy: 0.35 + 0.55 * Math.abs(Math.sin(i * 39.425)),
      spin: 6 + 8 * Math.abs(Math.sin(i * 3.1)),
    }
  })

  const timer = selectTimer(1.4)
  const legs = SIDES.map((s) => [s, h.leg(s)] as const)
  const arms = SIDES.map((s) => [s, h.arm(s)] as const)
  const reach = d.thighLength + d.shinLength

  const crouch = (a: number) => {
    for (const [, l] of legs) {
      l.hip.rotation.x -= a
      l.knee.rotation.x += 2 * a
      l.ankle.rotation.x -= a
    }
    h.pelvis.position.y -= reach * (1 - Math.cos(a))
  }

  /** Arms hanging loose and a little open, elbows soft. */
  const rest = () => {
    for (const [s, a] of arms) {
      a.shoulder.rotation.z = -s * (Math.PI / 2 - OPEN)
      a.elbow.rotation.y = -s * 0.32
    }
  }

  /** That arm up in a wave (a share `k` of the way), the hand wagging by `wag`. */
  const wave = (s: Side, k: number, wag: number) => {
    const a = h.arm(s)
    a.shoulder.rotation.z += s * k * (Math.PI / 2 - OPEN + 0.42)
    a.elbow.rotation.y += s * 0.32 * k
    a.elbow.rotation.z += s * k * (1.3 + 0.38 * wag)
    a.wrist.rotation.z += s * k * 0.25 * wag
  }

  /** The still pose: a wave with his right hand, his left on his hip, toe up. */
  const still = () => {
    rest()
    wave(-1, 1, 0.3)
    const left = h.arm(1)
    left.shoulder.rotation.z = -0.78
    left.shoulder.rotation.x = 0.12
    left.elbow.rotation.y = 0
    left.elbow.rotation.z = -1.55
    const toe = h.leg(1)
    toe.hip.rotation.x = -0.12
    toe.knee.rotation.x = 0.3
    toe.ankle.rotation.x = -0.45
    h.pelvis.position.x = -0.015
    h.spine.rotation.z = 0.04
    h.head.rotation.z = 0.14
    h.head.rotation.x = -0.04
    hat.rotation.z += 0.06
  }

  return {
    root,
    update(t) {
      h.reset()
      const p = timer.tick(t)
      for (const c of confetti) c.m.visible = false
      open.visible = true
      shut.visible = false
      if (reducedMotion) {
        still()
        return
      }
      rest()

      // The select move's envelope: the skip fades out under it.
      const env =
        p < 0
          ? 0
          : keys(p, [
              [0, 0],
              [0.06, 1],
              [0.9, 1],
              [1, 0],
            ])
      const idle = 1 - env

      // ── The skip ──
      const beat = (t * BPM) / 60
      const ph = beat * Math.PI * 2
      /** Left knee up (+) or right knee up (-), one hop per beat. */
      const w = Math.sin(Math.PI * beat)
      const air = Math.abs(w)
      /** 1 just as he lands on the beat. */
      const land = (1 - air) ** 3
      h.root.position.y += 0.05 * air * air * idle
      crouch((0.04 + 0.1 * land) * idle)
      h.pelvis.position.x -= 0.025 * w * idle
      for (const [s, l] of legs) {
        // (The feet stay put while the hips sway over them.)
        l.hip.rotation.z += (0.025 * w * idle) / d.legLength
        const up = Math.max(0, s * w) * idle
        l.hip.rotation.x -= 0.7 * up
        l.knee.rotation.x += 1.15 * up
        l.ankle.rotation.x += 0.3 * up
      }
      h.spine.rotation.z += 0.05 * w * idle
      h.chest.rotation.y += 0.08 * w * idle
      // Every couple of bars a wave: his left hand, then his right.
      const ws = Math.sin((Math.PI * beat) / 4)
      for (const [s, a] of arms) {
        const k = smooth((s * ws - 0.2) / 0.55) * idle
        // The other arm swings with the skip.
        a.shoulder.rotation.x += s * w * 0.55 * (1 - k) * idle
        a.shoulder.rotation.z += s * 0.08 * land * (1 - k) * idle
        wave(s, k, Math.sin(ph))
      }
      h.head.rotation.x += (0.1 * land - 0.04) * idle
      h.head.rotation.z += (-0.1 * w - 0.12 * ws) * idle
      h.head.rotation.y += 0.12 * ws * idle
      hat.rotation.z += 0.14 * Math.sin(ph / 2 - 1.2) * idle
      hat.rotation.x += 0.08 * land * idle
      curls.scale.y = 1 + 0.08 * land * idle
      collar.scale.y = 1 + 0.12 * land * idle
      // A happy blink now and then, so he never stares.
      const bar = beat % 8
      if (
        idle > 0.5 &&
        ((bar > 3.55 && bar < 3.85) || (bar > 7.6 && bar < 7.9))
      ) {
        open.visible = false
        shut.visible = true
      }
      if (p < 0) return

      // ── Selected: a tuck jump with a full spin and jazz hands, his hat
      // pops a burst of confetti, then "ta-da!" ──
      crouch(
        keys(p, [
          [0, 0],
          [0.1, 0.32],
          [0.18, 0],
          [0.58, 0],
          [0.66, 0.34],
          [0.78, 0.06],
          [0.92, 0],
        ]),
      )
      const u = (p - 0.16) / 0.44
      const jump = u > 0 && u < 1 ? u : 0
      h.root.position.y += jump ? 0.17 * 4 * jump * (1 - jump) : 0
      h.root.rotation.y = smooth((p - 0.17) / 0.42) * Math.PI * 2
      const tuck = jump ? Math.sin(jump * Math.PI) : 0
      for (const [, l] of legs) {
        l.hip.rotation.x -= 0.75 * tuck
        l.knee.rotation.x += 1.35 * tuck
        l.ankle.rotation.x += 0.35 * tuck
      }
      const squash = keys(p, [
        [0.56, 0],
        [0.64, 1],
        [0.74, -0.35],
        [0.86, 0],
      ])
      h.root.scale.set(1 + squash * 0.06, 1 - squash * 0.08, 1 + squash * 0.06)
      // Arms flung up and out: jazz hands in the air, then "ta-da!".
      const up = keys(p, [
        [0.04, 0],
        [0.2, 1],
        [0.88, 1],
        [0.98, 0],
      ])
      const back = keys(p, [
        [0.02, 0],
        [0.1, 1],
        [0.18, 0],
      ])
      const jazz =
        Math.sin(p * 60) *
        keys(p, [
          [0.15, 0],
          [0.22, 1],
          [0.55, 1],
          [0.62, 0],
          [0.7, 0.6],
        ])
      for (const [s, a] of arms) {
        a.shoulder.rotation.z += s * up * (Math.PI / 2 - OPEN + 0.7)
        a.shoulder.rotation.x += 0.5 * back
        a.elbow.rotation.y += s * 0.32 * up
        a.elbow.rotation.z += s * up * 0.15
        a.wrist.rotation.z += s * (0.35 * up + 0.3 * jazz)
      }
      // Ta-da: a heel kicked up behind, a lean, eyes squeezed shut.
      const tada = keys(p, [
        [0.64, 0],
        [0.74, 1],
        [0.9, 1],
        [0.98, 0],
      ])
      const kick = h.leg(-1)
      kick.hip.rotation.x += 0.3 * tada
      kick.knee.rotation.x += 1.1 * tada
      kick.ankle.rotation.x += 0.4 * tada
      h.pelvis.position.x += 0.03 * tada
      h.spine.rotation.z -= 0.08 * tada
      h.head.rotation.z -= 0.16 * tada
      h.head.rotation.x -= 0.08 * up
      if (p > 0.16 && p < 0.92) {
        open.visible = false
        shut.visible = true
      }
      // The hat hops off his head and spins, and out comes the confetti.
      const pop = keys(p, [
        [0.2, 0],
        [0.3, 1],
        [0.46, 0],
      ])
      hat.position.y += 0.07 * pop
      hat.rotation.y += keys(p, [
        [0.22, 0],
        [0.5, Math.PI * 2],
      ])
      hatPom.scale.setScalar(1 + 0.6 * pop)
      const tau = (p - 0.28) * 1.4
      if (tau > 0) {
        const fade = 1 - smooth((p - 0.82) / 0.16)
        for (const [i, c] of confetti.entries()) {
          c.m.visible = fade > 0.02
          c.m.position.set(
            0.03 + c.vx * tau,
            1.98 + c.vy * tau - 2.2 * tau * tau,
            c.vz * tau,
          )
          c.m.rotation.set(c.spin * tau, c.spin * 0.7 * tau + i, i * 0.9)
          c.m.scale.setScalar(clamp01(tau * 8) * fade)
        }
      }
    },
    select() {
      if (!reducedMotion) timer.start()
    },
    dispose: () => disposeTree(root),
  }
}

export default nobody
