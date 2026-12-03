import {
  BoxGeometry,
  type BufferGeometry,
  CircleGeometry,
  Color,
  type ColorRepresentation,
  ConeGeometry,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  LatheGeometry,
  Mesh,
  PlaneGeometry,
  RingGeometry,
  SphereGeometry,
  Vector2,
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
  surfaceZ,
} from './humanoid'

/**
 * Dubz.you aka Turdbaby, bass-music DJ, as a classic circus clown: a baggy
 * orange-yellow jumpsuit with long sleeves and trousers gathered at the
 * ankles, dark red braces and belt, three red pom-pom buttons and a small
 * ruff. White face paint with blue diamond eyes, a red nose and a red grin;
 * a bald crown with a little red top knot and two big round red puffs of
 * hair. Bare open hands, dark shoes with orange toe caps. T-posing, arms a
 * little raised and palms out.
 */

const SUIT = 0xffa52c
const BRACES = 0x8a1c1f
const RED = 0xe3262b
const HAIR = 0xe02a24
const HAIR_2 = 0xc81d1f
const FACE = 0xfbf6ee
const SKIN = 0xfcd2ae
const BLUE = 0x2f72ff
const BLACK = 0x18161c
const MOUTH = 0x6a0c14
const SHOE = 0x2b2930
const TOE = 0xff8a1a
const RUFF = 0xfdf7ef
const RUFF_2 = 0xff9a82

/** Arms lifted this far above level (radians). */
const RAISE = 0.1
/** Hands bent up at the wrist, palms to the front. */
const WRIST_UP = 0.42
const WRIST_TILT = 0.05

/** A pleated ring (ruff) around y: pleats alternate in and out. */
function pleats(r: number, h: number, n: number, depth: number) {
  const g = new CylinderGeometry(r, r * 0.88, h, n * 2, 1, true)
  const p = g.attributes.position
  const step = Math.PI / n
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const z = p.getZ(i)
    if (Math.hypot(x, z) < 1e-4) continue
    const k = Math.round(Math.atan2(x, z) / step)
    if (k % 2 !== 0) {
      p.setX(i, x * (1 - depth))
      p.setZ(i, z * (1 - depth))
      p.setY(i, p.getY(i) + h * 0.2)
    }
  }
  return g
}

/**
 * A baggy sleeve or trouser leg, lathed from the pivot outwards: along
 * `side * x` for arms, straight down for legs (side 0). `profile` lists
 * [radius, distance from the pivot] from near to far.
 */
function baggy(side: Side | 0, profile: [number, number][], n: number) {
  const pts = profile.map(([r, d]) => new Vector2(r, -d)).reverse()
  const g = new LatheGeometry(pts, n, Math.PI / n)
  if (side !== 0) g.rotateZ((side * Math.PI) / 2)
  return g
}

/** A bare open hand in the wrist's frame: fingers out along `side * x`, thumb up, palm to +z. */
function openHand(side: Side) {
  const part = (
    len: number,
    h: number,
    t: number,
    angle: number,
    x: number,
    y: number,
    z = 0,
  ) => {
    const b = new BoxGeometry(len, h, t)
    b.translate(len / 2, 0, 0)
    b.rotateZ(angle)
    b.translate(x, y, z)
    if (side < 0) b.rotateY(Math.PI)
    return b
  }
  const k = 1.3
  return merge([
    part(0.085 * k, 0.078 * k, 0.026, 0, -0.012, 0),
    // Three cartoon fingers, fanned, and a thumb sticking up.
    part(0.068 * k, 0.022 * k, 0.021, 0.2, 0.07 * k, 0.025 * k),
    part(0.074 * k, 0.022 * k, 0.021, 0.0, 0.072 * k, 0),
    part(0.062 * k, 0.022 * k, 0.021, -0.2, 0.07 * k, -0.025 * k),
    part(0.056 * k, 0.024 * k, 0.022, 1.05, 0.012 * k, 0.03 * k, 0.004),
  ])
}

const turdbaby: CharacterFactory = ({ reducedMotion }) => {
  const h = buildHumanoid({
    colors: {
      skin: FACE,
      torso: SUIT,
      pants: SUIT,
      foot: SHOE,
      hand: SKIN,
      forearm: SUIT,
    },
    height: 1.78,
    legLength: 0.86,
    headHeight: 0.27,
    headWidth: 0.222,
    headDepth: 0.245,
    neckLength: 0.075,
    neckRadius: 0.05,
    chestRatio: 0.6,
    chestWidth: 0.44,
    waistWidth: 0.39,
    hipWidth: 0.42,
    torsoDepth: 0.25,
    upperArmLength: 0.28,
    forearmLength: 0.25,
    handLength: 0.16,
    armRadius: [0.078, 0.072, 0.045],
    legRadius: [0.115, 0.105, 0.07],
    legGap: 0.21,
    ankleHeight: 0.1,
  })
  const { dims: d, mat } = h
  const root = new Group()
  root.add(h.root)
  h.track(h.root)

  // Open-ended hips and neck: their caps are always hidden.
  h.hips.geometry.dispose()
  h.hips.geometry = frustum(
    d.waistWidth,
    d.hipWidth,
    d.torsoDepth * 0.96,
    d.torsoDepth * 0.92,
    d.waistY + d.crotch,
    8,
    false,
    true,
  )
  h.neckMesh.geometry.dispose()
  h.neckMesh.geometry = new CylinderGeometry(
    d.neckRadius,
    d.neckRadius * 1.1,
    d.neckLength + 0.06,
    6,
    1,
    true,
  ).translate(0, d.neckLength / 2 - 0.01, 0)

  // Long, loose sleeves gathered at the wrist, and baggy trouser legs
  // gathered at the ankle over the shoes.
  for (const s of SIDES) {
    const a = h.arm(s)
    const ul = d.upperArmLength
    const fl = d.forearmLength
    a.upper.geometry.dispose()
    a.upper.geometry = baggy(
      s,
      [
        [0.078, -0.03],
        [0.076, ul * 0.5],
        [0.072, ul + 0.02],
      ],
      6,
    )
    a.fore.geometry.dispose()
    a.fore.geometry = baggy(
      s,
      [
        [0.072, -0.02],
        [0.08, fl * 0.45],
        [0.076, fl * 0.86],
        [0.045, fl + 0.008],
      ],
      6,
    )
    a.hand.geometry.dispose()
    a.hand.geometry = openHand(s)

    const l = h.leg(s)
    const tl = d.thighLength
    const sl = d.shinLength
    l.thigh.geometry.dispose()
    l.thigh.geometry = baggy(
      0,
      [
        [0.118, -0.04],
        [0.118, tl * 0.5],
        [0.108, tl + 0.06],
      ],
      7,
    )
    l.shin.geometry.dispose()
    l.shin.geometry = baggy(
      0,
      [
        [0.11, -0.06],
        [0.118, sl * 0.55],
        [0.09, sl * 0.9],
        [0.06, sl + 0.005],
        [0.078, sl + 0.04],
      ],
      7,
    )
  }

  // The belt, and braces from it up over the shoulders and down the back.
  const belt = new Mesh(
    frustum(
      d.waistWidth * 1.1,
      d.waistWidth * 1.08,
      d.torsoDepth * 1.1,
      d.torsoDepth * 1.08,
      0.065,
      8,
      false,
      true,
    ),
    mat(BRACES),
  )
  belt.position.y = 0.005
  h.spine.add(belt)
  const ch = d.chestHeight
  const bh = d.bellyHeight
  const strapW = 0.046
  const strapX = 0.112
  const strap = (target: Mesh, y0: number, y1: number, back: boolean) => {
    for (const s of SIDES) {
      const g = new PlaneGeometry(strapW, y1 - y0)
      if (back) g.rotateY(Math.PI)
      g.translate(s * strapX, (y0 + y1) / 2, 0)
      project(g, target, 0.008, back)
      target.add(new Mesh(g, mat(BRACES)))
    }
  }
  for (const back of [false, true]) {
    strap(h.chestMesh, -ch / 2, ch / 2, back)
    strap(h.belly, -bh / 2 + 0.03, bh / 2 + 0.01, back)
  }
  for (const s of SIDES) {
    const over = new Mesh(
      new BoxGeometry(strapW, 0.014, d.torsoDepth * 0.8),
      mat(BRACES),
    )
    over.position.set(s * strapX, ch + 0.004, 0)
    h.chest.add(over)
  }

  // Three red pom-pom buttons down the front.
  for (const [target, y, seed] of [
    [h.chestMesh, ch * 0.24, 1],
    [h.chestMesh, -ch * 0.1, 2],
    [h.belly, bh * 0.02, 3],
  ] as const) {
    const pom = new Mesh(
      jitter(new IcosahedronGeometry(0.036, 0), 0.006, seed),
      mat(RED),
    )
    pom.position.set(0, y, surfaceZ(target, 0, y, 0.13) + 0.018)
    target.add(pom)
  }

  // A small ruff at the neck.
  const ruff = new Mesh(
    paint(pleats(0.15, 0.07, 8, 0.28), (c) =>
      Math.floor((Math.atan2(c.x, c.z) + Math.PI) / (Math.PI / 8)) % 2
        ? RUFF
        : RUFF_2,
    ),
    ps1Material({ vertexColors: true, doubleSided: true }),
  )
  ruff.scale.z = 0.85
  ruff.position.y = 0.035
  h.neck.add(ruff)

  // Dark shoes with round orange toe caps.
  for (const s of SIDES) {
    const l = h.leg(s)
    const shoe = new SphereGeometry(1, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2)
    shoe.scale(0.11, 0.13, 0.21)
    shoe.translate(s * 0.012, -d.ankleHeight, 0.07)
    l.foot.geometry.dispose()
    l.foot.geometry = paint(shoe, (c) => (c.z > 0.2 ? TOE : SHOE))
    l.foot.material = h.vmat()
  }

  // Face paint: white face, blue diamonds over the eyes, red nose, red grin.
  const head = h.headMesh
  const hh = d.headHeight
  const decal = (
    geo: BufferGeometry,
    x: number,
    y: number,
    c: ColorRepresentation,
    lift: number,
  ) => {
    geo.translate(x, y, 0)
    project(geo, head, lift)
    h.head.add(new Mesh(geo, mat(c)))
  }
  for (const s of SIDES) {
    const diamond = new CircleGeometry(0.036, 4)
    diamond.scale(1.05, 1.6, 1)
    decal(diamond, s * 0.054, hh * 0.62, BLUE, 0.007)
    const eye = new CircleGeometry(0.011, 5)
    eye.scale(0.8, 1.4, 1)
    decal(eye, s * 0.052, hh * 0.6, BLACK, 0.012)
  }
  const grin = new RingGeometry(
    0.048,
    0.082,
    8,
    1,
    Math.PI * 1.06,
    Math.PI * 0.88,
  )
  grin.scale(1.15, 1, 1)
  decal(grin, 0, hh * 0.33, RED, 0.008)
  const inner = new CircleGeometry(0.05, 6, Math.PI * 1.06, Math.PI * 0.88)
  inner.scale(1.15, 0.75, 1)
  decal(inner, 0, hh * 0.33, MOUTH, 0.006)
  const noseMat = ps1Material({ color: RED })
  const nose = new Mesh(new SphereGeometry(0.04, 6, 3), noseMat)
  nose.position.set(0, hh * 0.46, surfaceZ(head, 0, hh * 0.46, 0.12) + 0.022)
  h.head.add(nose)

  // Bald on top with a little red top knot; two big round puffs of hair.
  const fuzz = (geo: BufferGeometry, r: number, seed: number) =>
    paint(jitter(geo, r * 0.1, seed), (_c, _n, f) =>
      (f * 7 + seed) % 5 ? HAIR : HAIR_2,
    )
  const puffs = new Map<Side, Group>()
  for (const s of SIDES) {
    const puff = new Group()
    puff.position.set(s * (d.headWidth * 0.5 + 0.04), hh * 0.56, -0.03)
    h.head.add(puff)
    h.track(puff)
    puffs.set(s, puff)
    const ball = new Mesh(
      fuzz(new SphereGeometry(0.1, 7, 5), 0.1, s > 0 ? 2 : 7),
      h.vmat(),
    )
    ball.scale.set(0.85, 1.12, 0.95)
    puff.add(ball)
  }
  const knot = new Group()
  knot.position.set(0, hh - 0.01, -0.005)
  h.head.add(knot)
  h.track(knot)
  const bun = new Mesh(
    fuzz(new IcosahedronGeometry(0.045, 0), 0.045, 4),
    h.vmat(),
  )
  bun.position.y = 0.035
  const tip = new Mesh(new ConeGeometry(0.028, 0.06, 5), mat(HAIR))
  tip.position.y = 0.085
  tip.rotation.z = -0.25
  knot.add(bun, tip)

  const timer = selectTimer(1.15)
  const glow = new Color()
  let flash = -Infinity
  let now = 0
  const legs = SIDES.map((s) => [s, h.leg(s)] as const)
  const arms = SIDES.map((s) => [s, h.arm(s)] as const)
  const flashNose = (on: boolean) =>
    noseMat.emissive.copy(on ? glow.setHex(0xff2a2a) : glow.setHex(0x000000))

  /** The T-pose: arms out and a little raised, hands up, palms out. */
  const pose = () => {
    for (const [s, a] of arms) {
      a.shoulder.rotation.z = s * RAISE
      a.elbow.rotation.z = s * 0.06
      a.wrist.rotation.z = s * WRIST_UP
      a.wrist.rotation.x = WRIST_TILT
    }
    for (const [s, l] of legs) {
      l.hip.rotation.z = s * 0.06
      l.ankle.rotation.z = -s * 0.035
      l.ankle.rotation.y = s * 0.18
    }
  }

  const crouch = (a: number) => {
    for (const [, l] of legs) {
      l.hip.rotation.x -= a
      l.knee.rotation.x += 2 * a
      l.ankle.rotation.x -= a
    }
    h.pelvis.position.y -= (d.thighLength + d.shinLength) * (1 - Math.cos(a))
  }

  return {
    root,
    update(t) {
      now = t
      h.reset()
      pose()
      const p = timer.tick(t)
      if (reducedMotion) {
        const f = (t - flash) / 1
        flashNose(f >= 0 && f < 1 && Math.floor(f * 8) % 2 === 0)
        return
      }
      // Breathing, a lazy sway, arms that float and a head that can't keep still.
      const br = Math.sin(t * 1.6)
      h.belly.scale.set(1 + br * 0.02, 1, 1 + br * 0.03)
      h.chestMesh.scale.set(1 + br * 0.012, 1, 1 + br * 0.018)
      h.chest.position.y += br * 0.004
      const sway = Math.sin(t * 1.1)
      h.spine.rotation.z = sway * 0.03
      h.head.rotation.z = -sway * 0.02 + Math.sin(t * 0.7) * 0.05
      h.head.rotation.y = Math.sin(t * 0.45) * 0.1
      for (const [s, a] of arms) {
        a.shoulder.rotation.z += -sway * 0.03 + s * Math.sin(t * 1.6 + 1) * 0.02
        a.wrist.rotation.z += s * Math.sin(t * 1.6 + 0.4) * 0.06
      }
      for (const [s, puff] of puffs) {
        puff.rotation.z = s * Math.sin(t * 3.2 + s) * 0.05
        puff.scale.setScalar(1 + Math.sin(t * 1.6 + s) * 0.015)
      }
      knot.rotation.z = Math.sin(t * 2.1) * 0.08
      noseMat.emissive.setRGB(0.08 + 0.06 * Math.sin(t * 2.2), 0, 0)

      if (p >= 0) {
        // Crouch, a goofy star jump with flapping arms, a squashy landing.
        crouch(
          keys(p, [
            [0, 0],
            [0.16, 0.5],
            [0.26, 0],
            [0.62, 0],
            [0.72, 0.42],
            [0.9, 0],
          ]),
        )
        const u = (p - 0.24) / 0.4
        const air = u > 0 && u < 1 ? u : 0
        // A low (0.28 m) jump keeps the top knot clear of the title above.
        h.root.position.y = air ? 0.28 * 4 * air * (1 - air) : 0
        const spread = air ? Math.sin(air * Math.PI) : 0
        for (const [s, l] of legs) {
          l.hip.rotation.z += s * 0.45 * spread
          l.knee.rotation.x += 0.5 * spread
        }
        for (const [s, a] of arms) {
          a.shoulder.rotation.z +=
            s * spread * 0.5 * Math.sin(air * Math.PI * 4)
          a.elbow.rotation.z +=
            s * spread * 0.3 * Math.sin(air * Math.PI * 4 - 1)
          a.wrist.rotation.z += s * spread * 0.3
        }
        const squash = keys(p, [
          [0.6, 0],
          [0.7, 1],
          [0.85, -0.4],
          [1, 0],
        ])
        h.root.scale.set(
          1 + squash * 0.06,
          1 - squash * 0.08,
          1 + squash * 0.06,
        )
        h.head.rotation.z += spread * 0.25 * Math.sin(air * Math.PI * 3)
        for (const [s, puff] of puffs) {
          puff.scale.setScalar(1 + 0.28 * spread + 0.15 * Math.max(0, squash))
          puff.rotation.z += s * 0.3 * spread
        }
        // The top knot springs up and twirls.
        knot.scale.setScalar(
          1 +
            keys(p, [
              [0.25, 0],
              [0.45, 0.6],
              [0.75, -0.15],
              [0.9, 0],
            ]),
        )
        knot.rotation.y = keys(p, [
          [0.3, 0],
          [0.8, Math.PI * 2],
        ])
        flashNose(Math.floor(p * 14) % 2 === 0)
      }
    },
    select() {
      timer.start()
      flash = now
    },
    dispose: () => disposeTree(root),
  }
}

export default turdbaby
