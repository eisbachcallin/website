import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  IcosahedronGeometry,
  LatheGeometry,
  Mesh,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
  type Material,
  type Object3D,
} from 'three'
import { disposeTree, ps1Material } from '../ps1'
import type { CharacterFactory } from '../types'

/**
 * 6099x, the designer behind every flyer: Dat Boi. A tall, slender, all
 * green frog sitting bolt upright on a tall unicycle, one arm pointing the
 * way, the other hand on his hip, long legs folded up to the pedals. He
 * rocks back and forth to keep his balance, the wheel rolling under him.
 *
 * Built riding along +z (his left is +x), then turned towards the
 * viewer's left, like the meme's three-quarter view. About 1.4 m tall.
 */

const TAU = Math.PI * 2
const HEADING = (-52 * Math.PI) / 180
const SELECT_S = 1.15

const GREEN = 0x36b82a
const GREEN_DARK = 0x248a1d
const MOUTH = 0x0c2a09
const EYE = 0x0c0d0c
const COPPER = 0xc8682a
const TYRE = 0x18181d
const SPOKE = 0x34343a
const METAL = 0x8d9199
const SADDLE = 0x1b1b21

/** Outer radius of the tyre: the axle sits this high. */
const WHEEL_R = 0.265
const TYRE_T = 0.022
const SPOKES = 20
const CRANK = 0.1
const PEDAL_X = 0.105
/** Fork crown and saddle top, above the axle (frame space). */
const CROWN_Y = 0.32
const SEAT_Y = 0.515
/** Frog hip joints in frame space (the frame pivots about the axle). */
const HIP = { x: 0.07, y: SEAT_Y + 0.05, z: -0.005 }
const THIGH = 0.355
const SHIN = 0.37
/** Shoulders, in torso space; arm segment lengths. */
const SHOULDER_Y = 0.35
const UPPER = 0.19
const FORE = 0.18
/** Crank angles at rest: his right pedal forward and up (knee high), the left back and down. */
const CRANK_PHASE = [-2.25, -2.25 + Math.PI]
const SIDES = [1, -1] as const // left, right

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const smoothstep = (a: number, b: number, x: number) => {
  const u = clamp01((x - a) / (b - a))
  return u * u * (3 - 2 * u)
}
const easeInOut = (u: number) =>
  u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2

/** A tapered limb of length 1 hanging down (-y) from its pivot; `bone` stretches it. */
function limb(rTop: number, rBottom: number, sides = 5) {
  return new CylinderGeometry(rTop, rBottom, 1, sides, 1, true).translate(
    0,
    -0.5,
    0,
  )
}

/** A faceted ellipsoid (a coarse UV sphere). */
function blob(rx: number, ry: number, rz: number, w = 7, h = 5) {
  return new SphereGeometry(1, w, h).scale(rx, ry, rz)
}

/** A long, flat, webbed frog foot; heel at the origin, toes along +z. */
function webbedFoot() {
  const s = new Shape()
  const pts: [number, number][] = [
    [-0.022, -0.02],
    [0.022, -0.02],
    [0.034, 0.08],
    [0.06, 0.15],
    [0.024, 0.13],
    [0, 0.17],
    [-0.024, 0.13],
    [-0.06, 0.15],
    [-0.034, 0.08],
  ]
  s.moveTo(pts[0][0], pts[0][1])
  for (const [x, y] of pts.slice(1)) s.lineTo(x, y)
  s.closePath()
  const g = new ExtrudeGeometry(s, { depth: 0.022, bevelEnabled: false })
  g.rotateX(Math.PI / 2)
  g.translate(0, -0.02, 0)
  return g
}

/**
 * Thin triangular struts (spokes) between pairs of points, as one
 * geometry: three faces each, so they show from every side.
 */
function struts(pairs: [Vector3, Vector3][], r: number) {
  const pos: number[] = []
  const d = new Vector3()
  const a = new Vector3()
  const b = new Vector3()
  const ring = (c: Vector3, k: number) =>
    new Vector3()
      .copy(c)
      .addScaledVector(a, Math.cos((k * TAU) / 3) * r)
      .addScaledVector(b, Math.sin((k * TAU) / 3) * r)
  for (const [p, q] of pairs) {
    d.subVectors(q, p).normalize()
    a.set(1, 0, 0)
    if (Math.abs(d.dot(a)) > 0.9) a.set(0, 1, 0)
    b.crossVectors(d, a).normalize()
    a.crossVectors(b, d).normalize()
    for (let k = 0; k < 3; k++) {
      const p0 = ring(p, k)
      const p1 = ring(p, k + 1)
      const q0 = ring(q, k)
      const q1 = ring(q, k + 1)
      pos.push(...p0.toArray(), ...q0.toArray(), ...q1.toArray())
      pos.push(...p0.toArray(), ...q1.toArray(), ...p1.toArray())
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.computeVertexNormals()
  return g
}

interface Pose {
  beta: number // wheel angle (rolls the unicycle along)
  pitch: number // frame lean about the axle, + = forward
  lean: number // torso lean on the saddle, + = forward
  nod: number // head tilt, + = chin down
  turn: number // head turn, + = towards his left (the camera)
  frogY: number
  sway: number // the pointing arm drifts a little
  raise: number // 0 = pointing ahead, 1 = pointing at the sky
  fling: number // 0 = hand on hip, 1 = arm flung out
}

const emptyPose = (): Pose => ({
  beta: 0,
  pitch: 0,
  lean: 0,
  nod: 0,
  turn: 0,
  frogY: 0,
  sway: 0,
  raise: 0,
  fling: 0,
})

function lerpPose(a: Pose, b: Pose, w: number, out: Pose) {
  for (const k of Object.keys(out) as (keyof Pose)[])
    out[k] = a[k] + (b[k] - a[k]) * w
}

/** Balancing: rock forward and back, the wheel following, body correcting. */
function idlePose(t: number, out: Pose) {
  const w = TAU / 2.6
  // Zero at t = 0, so the wheel's bounds are exact when the stage measures it.
  out.beta = 0.38 * Math.sin(w * t) + 0.09 * Math.sin(2 * w * t)
  out.pitch = 0.085 * Math.sin(w * t + 1.1) + 0.025 * Math.sin(2 * w * t + 0.3)
  out.lean = -0.45 * out.pitch
  out.nod = -0.35 * out.pitch + 0.05 * Math.sin(2 * w * t + 1.5)
  out.turn = 0.18 + 0.05 * Math.sin(w * t + 0.4)
  out.frogY = 0.006 * Math.sin(2 * w * t)
  out.sway = Math.sin(w * t + 2.0)
  out.raise = 0
  out.fling = 0
}

function stillPose(out: Pose) {
  Object.assign(out, emptyPose())
  out.turn = 0.18
}

/** The hop's pose (spin, height and extra wheel turn are applied directly). */
function hopPose(p: number, out: Pose) {
  const u = clamp01((p - 0.12) / 0.6)
  out.beta = 0
  out.pitch = -0.22 * Math.sin(Math.PI * u)
  out.lean = 0.05 * Math.sin(Math.PI * u)
  out.nod = -0.3
  out.turn = 0.18
  out.frogY = p < 0.12 ? -0.04 * Math.sin((Math.PI * p) / 0.12) : 0
  out.sway = 0
  out.raise = 1
  out.fling = 1
}

const datboi: CharacterFactory = ({ reducedMotion }) => {
  const root = new Group()
  const skin = ps1Material({ color: GREEN })
  const skinDark = ps1Material({ color: GREEN_DARK })
  const mouth = ps1Material({ color: MOUTH })
  const eye = ps1Material({ color: EYE })
  const copper = ps1Material({ color: COPPER })
  const tyre = ps1Material({ color: TYRE })
  const spoke = ps1Material({ color: SPOKE })
  const metal = ps1Material({ color: METAL })
  const saddle = ps1Material({ color: SADDLE })
  const add = (
    parent: Object3D,
    g: BufferGeometry,
    m: Material,
    x = 0,
    y = 0,
    z = 0,
  ) => {
    const mesh = new Mesh(g, m)
    mesh.position.set(x, y, z)
    parent.add(mesh)
    return mesh
  }

  const ride = new Group()
  ride.rotation.y = HEADING
  root.add(ride)
  const hop = new Group()
  ride.add(hop)
  const roll = new Group() // origin at the axle
  hop.add(roll)

  // ─── wheel ─────────────────────────────────────────────────────────────────
  const wheel = new Group()
  roll.add(wheel)
  {
    const tg = new TorusGeometry(WHEEL_R - TYRE_T, TYRE_T, 4, 18)
    tg.rotateY(Math.PI / 2)
    add(wheel, tg, tyre)
    // Many thin spokes, laced from both hub flanges so they cross.
    const pairs: [Vector3, Vector3][] = []
    const rimR = WHEEL_R - TYRE_T * 1.7
    for (let i = 0; i < SPOKES; i++) {
      const a = (i / SPOKES) * TAU
      const side = i % 2 ? 1 : -1
      const h = a + side * 0.5
      pairs.push([
        new Vector3(side * 0.024, Math.cos(h) * 0.024, Math.sin(h) * 0.024),
        new Vector3(0, Math.cos(a) * rimR, Math.sin(a) * rimR),
      ])
    }
    add(wheel, struts(pairs, 0.0042), spoke)
    const hub = new CylinderGeometry(0.026, 0.026, 0.062, 6)
    hub.rotateZ(Math.PI / 2)
    add(wheel, hub, metal)
  }
  // Cranks turn with the wheel (a unicycle is direct drive).
  for (let i = 0; i < 2; i++) {
    const crank = new Group()
    crank.position.x = SIDES[i] * 0.075
    crank.rotation.x = CRANK_PHASE[i]
    const arm = new BoxGeometry(0.018, CRANK + 0.024, 0.026)
    arm.translate(0, -CRANK / 2, 0)
    add(crank, arm, metal)
    wheel.add(crank)
  }
  // Pedals stay level; they are placed at the crank tips every frame.
  const pedals = SIDES.map(() =>
    add(roll, new BoxGeometry(0.075, 0.018, 0.045), saddle),
  )

  // ─── frame: fork, seat post, saddle; it leans about the axle ──────────────
  const frame = new Group()
  roll.add(frame)
  for (const side of SIDES) {
    const leg = add(frame, limb(0.011, 0.011), copper, side * 0.04, CROWN_Y)
    leg.scale.y = CROWN_Y
  }
  add(frame, new BoxGeometry(0.1, 0.028, 0.04), copper, 0, CROWN_Y + 0.006)
  {
    const len = SEAT_Y - CROWN_Y - 0.02
    const post = add(frame, limb(0.012, 0.012), copper, 0, SEAT_Y - 0.02)
    post.scale.y = len
  }
  add(frame, blob(0.055, 0.022, 0.11, 7, 4), saddle, 0, SEAT_Y - 0.01, -0.01)

  // ─── the frog ──────────────────────────────────────────────────────────────
  const frog = new Group()
  frog.position.y = SEAT_Y
  frame.add(frog)
  const torso = new Group()
  frog.add(torso)
  {
    // A long, slender pear: round belly, narrowing to the head (no neck).
    const body = add(
      torso,
      new LatheGeometry(
        [
          new Vector2(0, -0.005),
          new Vector2(0.09, 0.012),
          new Vector2(0.138, 0.08),
          new Vector2(0.14, 0.16),
          new Vector2(0.117, 0.255),
          new Vector2(0.093, 0.325),
          new Vector2(0.078, 0.385),
          new Vector2(0.052, 0.435),
          new Vector2(0, 0.45),
        ],
        8,
      ),
      skin,
    )
    body.scale.z = 0.86
  }

  // Head: small, wide-mouthed, eyes on top, snout tipped up.
  const head = new Group()
  head.position.set(0, 0.405, 0.012)
  head.scale.setScalar(1.32)
  torso.add(head)
  {
    add(head, blob(0.078, 0.052, 0.108, 8, 5), skin, 0, 0.026, 0.05)
    add(head, blob(0.07, 0.038, 0.092, 7, 4), skin, 0, -0.008, 0.036)
    // The mouth: a long dark line round the snout, from cheek to cheek.
    const mg = new TorusGeometry(1, 0.06, 3, 9, Math.PI * 1.04)
    mg.rotateX(Math.PI / 2)
    mg.rotateY(-Math.PI * 0.02)
    const m = add(head, mg, mouth, 0, 0.008, 0.042)
    m.scale.set(0.074, 0.08, 0.104)
    for (const side of SIDES) {
      add(head, blob(0.034, 0.032, 0.034, 6, 4), skin, side * 0.046, 0.062, 0)
      const e = add(
        head,
        new IcosahedronGeometry(1, 0),
        eye,
        side * 0.058,
        0.074,
        0.014,
      )
      e.scale.set(0.02, 0.021, 0.02)
    }
  }

  // Arms: segments stretched between joints worked out every frame.
  const upperGeo = limb(0.03, 0.024)
  const foreGeo = limb(0.024, 0.019)
  const jointGeo = new IcosahedronGeometry(0.026, 0)
  const palmGeo = new BoxGeometry(0.046, 0.05, 0.014).translate(0, -0.022, 0)
  const fingerGeo = new BoxGeometry(0.011, 0.05, 0.01).translate(0, -0.025, 0)
  const arms = SIDES.map((side) => {
    // His right arm (the pointing one) is on the far side: a shade darker.
    const m = side > 0 ? skin : skinDark
    const shoulder = new Vector3(side * 0.08, SHOULDER_Y, -0.005)
    const upper = add(torso, upperGeo, m)
    const fore = add(torso, foreGeo, m)
    const elbowJoint = add(torso, jointGeo, m)
    const hand = new Group()
    torso.add(hand)
    add(hand, palmGeo, m)
    for (const k of [-1, 0, 1]) {
      const f = add(hand, fingerGeo, m, k * 0.016, -0.042, 0)
      f.rotation.z = k * 0.3
    }
    return { side, shoulder, upper, fore, elbowJoint, hand }
  })

  // Legs: solved every frame from the hips to the pedals.
  const legs = SIDES.map((side) => {
    const m = side > 0 ? skin : skinDark
    const thigh = add(frame, limb(0.044, 0.032), m)
    const knee = add(frame, jointGeo, m)
    const shin = add(frame, limb(0.032, 0.022), m)
    const foot = new Group()
    add(foot, webbedFoot(), m)
    foot.rotation.order = 'YXZ'
    frame.add(foot)
    return { thigh, knee, shin, foot }
  })

  // ─── solve + apply ─────────────────────────────────────────────────────────
  const X = new Vector3(1, 0, 0)
  const DOWN = new Vector3(0, -1, 0)
  const hip = new Vector3()
  const ankle = new Vector3()
  const pedal = new Vector3()
  const dir = new Vector3()
  const pole = new Vector3()
  const knee = new Vector3()
  const elbow = new Vector3()
  const wrist = new Vector3()
  const u = new Vector3()
  const f = new Vector3()
  const tmp = new Vector3()

  /** Stretches a `limb` mesh from `from` to `to`. */
  const bone = (o: Object3D, from: Vector3, to: Vector3) => {
    o.position.copy(from)
    tmp.subVectors(to, from)
    const len = Math.max(tmp.length(), 1e-4)
    o.quaternion.setFromUnitVectors(DOWN, tmp.divideScalar(len))
    o.scale.set(1, len, 1)
  }
  const dirOf = (out: Vector3, a: Vector3, b: Vector3, w: number) =>
    out.copy(a).lerp(b, w).normalize()

  // Arm directions (torso space): pointing ahead and out to his right,
  // up at the sky; hand on hip with the elbow out, flung out and up.
  const POINT = new Vector3(-0.46, -0.2, 0.86).normalize()
  const POINT_UP = new Vector3(-0.3, 0.94, 0.2).normalize()
  const HIP_UPPER = new Vector3(0.55, -0.75, -0.28).normalize()
  const HIP_FORE = new Vector3(-0.32, -0.74, 0.46).normalize()
  const FLING_UPPER = new Vector3(0.85, 0.35, 0.15).normalize()
  const FLING_FORE = new Vector3(0.55, 0.8, 0.1).normalize()

  const apply = (
    p: Pose,
    extraSpin: number,
    hopY: number,
    wheelExtra: number,
  ) => {
    hop.position.y = hopY
    hop.rotation.y = extraSpin
    roll.position.set(0, WHEEL_R, WHEEL_R * p.beta)
    wheel.rotation.x = p.beta + wheelExtra
    frame.rotation.x = p.pitch
    frog.position.y = SEAT_Y + p.frogY
    torso.rotation.x = -0.1 + p.lean
    head.rotation.set(-0.6 + p.nod, p.turn, 0, 'YXZ')

    // Arms.
    for (const a of arms) {
      if (a.side < 0) {
        dirOf(u, POINT, POINT_UP, p.raise)
        u.x += 0.04 * p.sway
        u.y += 0.05 * p.sway
        u.normalize()
        f.copy(u)
      } else {
        dirOf(u, HIP_UPPER, FLING_UPPER, p.fling)
        dirOf(f, HIP_FORE, FLING_FORE, p.fling)
      }
      elbow.copy(a.shoulder).addScaledVector(u, UPPER)
      wrist.copy(elbow).addScaledVector(f, FORE)
      bone(a.upper, a.shoulder, elbow)
      bone(a.fore, elbow, wrist)
      a.elbowJoint.position.copy(elbow)
      a.hand.position.copy(wrist)
      a.hand.quaternion.setFromUnitVectors(DOWN, f)
    }

    // Legs: two-bone IK from the hips to the pedals.
    for (let i = 0; i < 2; i++) {
      const side = SIDES[i]
      const g = p.beta + wheelExtra + CRANK_PHASE[i]
      // Pedal in axle space, then into the leaning frame's space.
      pedal.set(side * PEDAL_X, -CRANK * Math.cos(g), -CRANK * Math.sin(g))
      pedals[i].position.copy(pedal)
      ankle.copy(pedal).add(tmp.set(0, 0.03, -0.035))
      ankle.applyAxisAngle(X, -p.pitch)
      hip.set(side * HIP.x, HIP.y + p.frogY, HIP.z)
      dir.subVectors(ankle, hip)
      let d = dir.length()
      dir.divideScalar(d)
      d = Math.min(
        THIGH + SHIN - 0.002,
        Math.max(Math.abs(THIGH - SHIN) + 0.01, d),
      )
      const cosA = (THIGH * THIGH + d * d - SHIN * SHIN) / (2 * THIGH * d)
      const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA))
      // Knees forward and splayed out, like a frog's.
      pole.set(side * 0.55, 0.25, 1).normalize()
      pole.addScaledVector(dir, -pole.dot(dir)).normalize()
      knee
        .copy(hip)
        .addScaledVector(dir, THIGH * cosA)
        .addScaledVector(pole, THIGH * sinA)
      const leg = legs[i]
      bone(leg.thigh, hip, knee)
      bone(leg.shin, knee, ankle)
      leg.knee.position.copy(knee)
      leg.foot.position.copy(ankle)
      leg.foot.rotation.set(-p.pitch, side * 0.35, 0)
    }
  }

  const idle = emptyPose()
  const act = emptyPose()
  const pose = emptyPose()
  let pendingSelect = false
  let selectAt: number | null = null

  function update(t: number) {
    if (reducedMotion) {
      stillPose(pose)
      apply(pose, 0, 0, 0)
      return
    }
    idlePose(t, idle)
    if (pendingSelect) {
      selectAt = t
      pendingSelect = false
    }
    const p = selectAt === null ? -1 : t - selectAt
    if (p >= 0 && p < SELECT_S) {
      hopPose(p, act)
      const w = smoothstep(0, 0.12, p) * (1 - smoothstep(0.8, SELECT_S, p))
      lerpPose(idle, act, w, pose)
      const k = (p - 0.12) / 0.6
      const air = k > 0 && k < 1
      apply(
        pose,
        air ? TAU * easeInOut(k) : 0,
        air ? 0.36 * 4 * k * (1 - k) : 0,
        air ? TAU * k : 0,
      )
    } else {
      selectAt = null
      apply(idle, 0, 0, 0)
    }
  }
  update(0)

  return {
    root,
    update,
    select() {
      if (!reducedMotion) pendingSelect = true
    },
    dispose: () => disposeTree(root),
  }
}

export default datboi
