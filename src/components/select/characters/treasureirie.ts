import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  Group,
  Mesh,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three'
import { disposeTree, ps1Material, ps1Unlit } from '../ps1'
import type { CharacterFactory } from '../types'
import {
  buildHumanoid,
  limb,
  selectTimer,
  shell,
  SIDES,
  stick,
  surfaceZ,
  taperEnd,
} from './humanoid'

/**
 * MC Treasure Irie, MC and singer from Ecuador, flies like a superhero:
 * body level, arms out in a T with a blue mic in his right fist, legs
 * trailing, face up and forward. Yellow trucker cap with a green and red
 * badge over a white cap, long locks, moustache and short beard, olive
 * shirt, dark trousers; a green, gold and red trail streams off his heels.
 *
 * The body is built standing (humanoid.ts) and tipped forward onto its
 * front: in the body's own frame +y points where he flies, +z (his front)
 * points at the ground and -z (his back) at the sky.
 */

const SKIN = 0x8d5735
const SHIRT = 0x837e4a
const SHIRT_DARK = 0x716c3f
const PANTS = 0x2a2931
const SHOES = 0x2b2420
const HAIR = 0x1b1411
const CAP = 0xf6d21c
const WHITE = 0xf3f1ea
const GREEN = 0x1f9e46
const GOLD = 0xffd21a
const RED = 0xe0312b
const MIC = 0x2d6cf2
const MIC_HEAD = 0x1d47b4

/** Navel height in flight. */
const ALT = 1.0
/** Navel height on the standing body: he turns and rolls about it. */
const CENTRE = 0.98
/** Flies diagonally towards the viewer's right, so the mic arm is the near one. */
const HEADING = 0.6
/** Head a little higher than the heels. */
const NOSE_UP = 0.2
/** Banked about his own length (+ lifts his left arm). */
const BANK = -0.45
/** How far the neck and head tip back so he looks where he's going. */
const LOOK_UP = 1.3
const ROLL_TIME = 1.15
const TRAIL_SEGS = 9
const TRAIL_LEN = 1.0
const TRAIL_BAND = 0.055

const treasureirie: CharacterFactory = ({ reducedMotion }) => {
  const h = buildHumanoid({
    colors: {
      skin: SKIN,
      torso: SHIRT,
      pants: PANTS,
      foot: SHOES,
    },
    height: 1.74,
    legLength: 0.88,
    headHeight: 0.28,
    headWidth: 0.215,
    headDepth: 0.25,
    chestWidth: 0.44,
    waistWidth: 0.34,
    hipWidth: 0.35,
    torsoDepth: 0.23,
    armRadius: [0.055, 0.045, 0.036],
    legRadius: [0.1, 0.082, 0.066],
    legGap: 0.2,
  })
  const { dims: d, mat } = h
  const root = new Group()
  // `flight` turns him to his heading and tips him forward onto his front
  // (YXZ: heading first, then the pitch); `roll` turns him about his own
  // length (the bank, and the barrel roll).
  const flight = new Group()
  flight.name = 'flight'
  flight.rotation.order = 'YXZ'
  const roll = new Group()
  roll.name = 'roll'
  h.root.position.y = -CENTRE
  roll.add(h.root)
  flight.add(roll)
  root.add(flight)

  // An open collar and short sleeves.
  const collar = new Mesh(
    new CylinderGeometry(0.072, 0.095, 0.06, 8, 1, true),
    ps1Material({ color: SHIRT, doubleSided: true }),
  )
  collar.scale.z = 0.9
  collar.position.y = 0.012
  h.neck.add(collar)
  for (const side of SIDES) {
    const sleeve = new Mesh(limb(side, 0.07, 0.064, 0.19, 6), mat(SHIRT))
    h.arm(side).shoulder.add(sleeve)
  }

  // An untucked hem in flaps that stream back and flutter in the wind.
  const flaps: { pivot: Group; up: number; down: number }[] = []
  const n = 6
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + Math.PI / n
    const flap = new Group()
    flap.position.set(
      Math.sin(a) * d.waistWidth * 0.54,
      d.waistY + 0.01,
      Math.cos(a) * d.torsoDepth * 0.54,
    )
    flap.rotation.order = 'YXZ'
    flap.rotation.y = a
    const g = new BoxGeometry(0.19, 0.2, 0.014)
    g.translate(0, -0.1, 0)
    flap.add(new Mesh(g, mat(i % 2 ? SHIRT : SHIRT_DARK)))
    h.pelvis.add(flap)
    // His back faces the sky (the wind lifts those flaps), his front the
    // ground (those droop).
    flaps.push({
      pivot: flap,
      up: Math.max(0, -Math.cos(a)),
      down: Math.max(0, Math.cos(a)),
    })
  }

  // The mic, in a fist at the end of his right arm, pointing at the sky.
  const right = h.arm(-1)
  right.hand.geometry.dispose()
  const fist = new BoxGeometry(0.1, 0.09, 0.1)
  fist.translate(-0.05, 0, 0.005)
  right.hand.geometry = fist
  const mic = new Group()
  mic.position.set(-0.055, 0, 0)
  mic.rotation.set(-1.2, 0, 0.2)
  right.wrist.add(mic)
  const handle = new Mesh(new CylinderGeometry(0.029, 0.02, 0.25, 6), mat(MIC))
  handle.position.y = 0.04
  const ring = new Mesh(
    new CylinderGeometry(0.038, 0.03, 0.035, 6),
    mat(MIC_HEAD),
  )
  ring.position.y = 0.18
  const grille = new Mesh(new SphereGeometry(0.058, 6, 4), mat(MIC_HEAD))
  grille.position.y = 0.23
  mic.add(handle, ring, grille)

  // Head: brown skin, moustache and short beard, eyes under the cap.
  const head = h.headMesh
  const hh = d.headHeight
  const centre = new Vector3(0, hh / 2, 0.01)
  const beard = new Mesh(
    shell(head.geometry, (c) => c.y < hh * 0.23 && c.z > 0.03, 1.05, centre),
    mat(HAIR),
  )
  h.head.add(beard)
  const front = (y: number) => surfaceZ(head, 0, y, d.headDepth / 2)
  const eyeY = hh * 0.5
  for (const side of SIDES) {
    const eye = new Mesh(new BoxGeometry(0.036, 0.02, 0.01), mat(0xeee4d6))
    eye.position.set(side * 0.045, eyeY, front(eyeY) - 0.014)
    eye.rotation.y = side * 0.3
    const pupil = new Mesh(new BoxGeometry(0.016, 0.02, 0.01), mat(0x120c0a))
    pupil.position.set(-side * 0.004, 0.002, 0.003)
    eye.add(pupil)
    h.head.add(eye)
  }
  const noseGeo = new BoxGeometry(0.032, 0.05, 0.036)
  taperEnd(noseGeo, 'y', 1, 0.6, 0.5)
  const nose = new Mesh(noseGeo, mat(0x744227))
  nose.position.set(0, eyeY - 0.036, front(eyeY - 0.036) - 0.004)
  h.head.add(nose)
  const tache = new Mesh(new BoxGeometry(0.085, 0.02, 0.03), mat(HAIR))
  tache.position.set(0, hh * 0.29, front(hh * 0.29) + 0.004)
  h.head.add(tache)
  for (const side of SIDES) {
    const ear = new Mesh(new BoxGeometry(0.03, 0.06, 0.045), mat(SKIN))
    ear.position.set(side * d.headWidth * 0.5, hh * 0.5, 0)
    h.head.add(ear)
  }

  // Long locks from under the cap. Each one is aimed every frame: back
  // along his body (the wind), spread out a little, fluttering.
  const locks: { pivot: Group; out: Vector3; seed: number }[] = []
  const lockAngles = [-2.0, -2.42, -2.82, Math.PI, 2.82, 2.42, 2.0]
  lockAngles.forEach((a, i) => {
    const pivot = new Group()
    pivot.position.set(
      Math.sin(a) * d.headWidth * 0.48,
      hh * 0.62,
      Math.cos(a) * d.headDepth * 0.46,
    )
    const len = 0.36 + ((i * 37) % 5) * 0.03
    const g = new BoxGeometry(0.048, len, 0.036)
    g.translate(0, -len / 2, 0)
    taperEnd(g, 'y', -1, 0.6, 0.7)
    pivot.add(new Mesh(g, mat(HAIR)))
    h.head.add(pivot)
    locks.push({
      pivot,
      out: new Vector3(Math.sin(a), 0, Math.cos(a)),
      seed: i,
    })
  })

  // Yellow trucker cap with a green and red badge, over a white cap whose
  // brim pokes out underneath.
  const cap = new Group()
  cap.position.set(0, hh * 0.7, 0)
  h.head.add(cap)
  const crownGeo = new SphereGeometry(1, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2)
  crownGeo.scale(d.headWidth * 0.56, hh * 0.46, d.headDepth * 0.56)
  const crown = new Mesh(crownGeo, mat(CAP))
  cap.add(crown)
  const halfDisc = (r: number, depth: number) => {
    const g = new CylinderGeometry(
      1,
      1,
      0.014,
      8,
      1,
      false,
      -Math.PI / 2,
      Math.PI,
    )
    g.scale(r, 1, depth)
    return g
  }
  const brim = new Mesh(halfDisc(0.125, 0.15), mat(CAP))
  brim.position.set(0, 0.0, d.headDepth * 0.42)
  brim.rotation.x = 0.2
  cap.add(brim)
  const band = new Mesh(
    new CylinderGeometry(1, 1, 0.035, 8, 1, true),
    mat(WHITE),
  )
  band.scale.set(d.headWidth * 0.555, 1, d.headDepth * 0.555)
  band.position.y = -0.01
  cap.add(band)
  const whiteBrim = new Mesh(halfDisc(0.095, 0.115), mat(WHITE))
  whiteBrim.position.set(0, -0.01, 0)
  whiteBrim.rotation.set(0.1, 0.8, 0)
  whiteBrim.translateZ(d.headDepth * 0.42)
  cap.add(whiteBrim)
  const badge = new Mesh(new CircleGeometry(0.042, 6), mat(GREEN))
  stick(crown, badge, new Vector3(0, hh * 0.2, 1), new Vector3(0, 0, -1), 0.004)
  const star = new Mesh(new CircleGeometry(0.022, 4), mat(RED))
  star.position.z = 0.003
  badge.add(star)

  // A green, gold and red trail off his heels: three stacked ribbons that
  // wave, fade out and (while he rolls) twist into a spiral behind him.
  const trail = new Group()
  trail.userData.noSilhouette = true
  trail.position.set(0, -CENTRE - 0.02, -0.02)
  roll.add(trail)
  const ribbons = [GREEN, GOLD, RED].map((hex, k) => {
    const verts = (TRAIL_SEGS + 1) * 2
    const pos = new BufferAttribute(new Float32Array(verts * 3), 3)
    const col = new Float32Array(verts * 4)
    const c = new Color(hex)
    for (let i = 0; i <= TRAIL_SEGS; i++) {
      const fade = 0.9 * (1 - i / TRAIL_SEGS)
      for (let j = 0; j < 2; j++)
        col.set([c.r, c.g, c.b, fade], (i * 2 + j) * 4)
    }
    const index: number[] = []
    for (let i = 0; i < TRAIL_SEGS; i++) {
      const a = i * 2
      index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
    }
    const g = new BufferGeometry()
    g.setIndex(index)
    g.setAttribute('position', pos)
    g.setAttribute('color', new BufferAttribute(col, 4))
    const m = ps1Unlit({
      vertexColors: true,
      transparent: true,
      doubleSided: true,
    })
    m.depthWrite = false
    const mesh = new Mesh(g, m)
    mesh.frustumCulled = false
    trail.add(mesh)
    // Stacked across his back-to-front axis: green on top (the sky side).
    return { pos, offset: (k - 1) * TRAIL_BAND }
  })

  const timer = selectTimer(ROLL_TIME)
  const ease = (p: number) =>
    p <= 0
      ? 0
      : p >= 1
        ? 1
        : p < 0.5
          ? 4 * p * p * p
          : 1 - Math.pow(-2 * p + 2, 3) / 2
  /** The barrel roll's angle at clock time `t`, for the trail's spiral. */
  let rollFrom = -Infinity
  const rollAt = (t: number) => ease((t - rollFrom) / ROLL_TIME) * Math.PI * 2
  const legs = SIDES.map((s) => [s, h.leg(s)] as const)
  const arms = SIDES.map((s) => [s, h.arm(s)] as const)
  const left = h.arm(1)
  const dir = new Vector3()
  const toFeet = new Vector3()
  const down = new Vector3()
  const yAxis = new Vector3(0, -1, 0)
  const headQ = new Quaternion()
  let last = 0

  const pose = (t: number, w: number, rush: number) => {
    // A superhero arch: chest up, legs up, toes pointed, one knee bent.
    h.spine.rotation.x = -0.1
    h.chest.rotation.x = -0.08
    const kick = Math.sin(t * 2.2) * w
    for (const [s, l] of legs) {
      l.hip.rotation.x = 0.12 + s * kick * 0.06
      l.hip.rotation.z = s * 0.07
      l.knee.rotation.x = (s > 0 ? 0.42 : 0.06) - s * kick * 0.05
      l.ankle.rotation.x = 1.2 + Math.sin(t * 2.2 + s) * 0.06 * w
    }
    // Arms out like wings: a touch swept back and up, flexing as he glides.
    const flex = Math.sin(t * 1.3 - 0.6) * w
    for (const [s, a] of arms) {
      a.shoulder.rotation.z = -s * (0.1 + 0.03 * flex)
      a.shoulder.rotation.y = s * (0.12 + 0.04 * flex)
    }
    left.wrist.rotation.x = -0.9
    right.wrist.rotation.x = 0.1
    // Head back so he looks where he's going, glancing about.
    h.neck.rotation.x = -LOOK_UP * 0.45
    h.head.rotation.x = -LOOK_UP * 0.55 + Math.sin(t * 0.9) * 0.05 * w
    h.head.rotation.z = Math.sin(t * 0.45) * 0.1 * w
    // The hem streams back along his body: the top flaps flutter up in the
    // wind, the bottom ones sag a little.
    flaps.forEach(({ pivot, up, down: sag }, i) => {
      const f = w
        ? Math.sin(t * 9 + i * 1.9) * 0.6 + Math.sin(t * 13.7 + i) * 0.4
        : 0.5
      pivot.rotation.x = -(
        0.04 +
        sag * 0.1 +
        up * (0.07 + 0.1 * f) +
        0.03 * f +
        rush * 0.3
      )
    })
    // Locks: back along the body (the wind), spread out, sagging a little
    // towards the ground; worked out in the head's own frame.
    headQ
      .copy(h.pelvis.quaternion)
      .multiply(h.spine.quaternion)
      .multiply(h.chest.quaternion)
      .multiply(h.neck.quaternion)
      .multiply(h.head.quaternion)
      .invert()
    toFeet.set(0, -1, 0).applyQuaternion(headQ)
    down.set(0, 0, 1).applyQuaternion(headQ)
    for (const { pivot, out, seed } of locks) {
      const flutter = w
        ? Math.sin(t * 7.5 + seed * 1.3) * 0.12 +
          Math.sin(t * 3.1 + seed) * 0.08
        : 0
      dir
        .copy(toFeet)
        .addScaledVector(out, 0.22 + rush * 0.12 + flutter)
        .addScaledVector(down, 0.2 + flutter * 0.5)
        .normalize()
      pivot.quaternion.setFromUnitVectors(yAxis, dir)
    }
  }

  const wave = (t: number, w: number) => {
    const twistNow = rollAt(t)
    for (const [k, r] of ribbons.entries()) {
      const p = r.pos
      for (let i = 0; i <= TRAIL_SEGS; i++) {
        const s = i / TRAIL_SEGS
        const y = -s * TRAIL_LEN
        // Travelling waves, growing towards the tail.
        const wz = Math.sin(s * 6 - t * 7 + k * 0.3) * 0.05 * s * w
        const wx = Math.sin(s * 4.5 - t * 5.2) * 0.06 * s * w
        // Twist: each section still holds the roll it had a moment ago.
        const a = rollAt(t - s * 0.35) - twistNow
        const ca = Math.cos(a)
        const sa = Math.sin(a)
        const spread = 1 + s * 0.6
        for (let j = 0; j < 2; j++) {
          // Across the band (his back-to-front axis), then rotated by the twist.
          const z =
            (r.offset + (j - 0.5) * TRAIL_BAND * (1 - 0.35 * s)) * spread
          p.setXYZ(i * 2 + j, wx - z * sa, y, wz + z * ca)
        }
      }
      p.needsUpdate = true
    }
  }

  return {
    root,
    update(t) {
      last = t
      h.reset()
      const p = timer.tick(t)
      flight.position.set(0, ALT, 0)
      flight.rotation.set(Math.PI / 2 - NOSE_UP, HEADING, 0)
      roll.rotation.set(0, BANK, 0)
      if (reducedMotion) {
        pose(0, 0, 0)
        wave(0, 0)
        return
      }
      // Gliding: a gentle bob, banking a little into each lazy turn.
      const sway = Math.sin(t * 0.7)
      flight.position.y += Math.sin(t * 1.3) * 0.05
      flight.rotation.y += Math.sin(t * 0.7 - 0.9) * 0.06
      flight.rotation.x += Math.sin(t * 1.3 + 1) * 0.03
      roll.rotation.y += sway * 0.1
      let rush = 0
      if (p >= 0) {
        // A barrel roll about his length, with a little lift.
        roll.rotation.y += rollAt(t)
        rush = Math.sin(p * Math.PI)
        flight.position.y += rush * 0.12
        trail.scale.y = 1 + rush * 0.4
      } else trail.scale.y = 1
      pose(t, 1, rush)
      wave(t, 1)
    },
    select() {
      timer.start()
      rollFrom = last
    },
    dispose: () => disposeTree(root),
  }
}

export default treasureirie
