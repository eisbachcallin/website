import {
  BoxGeometry,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  Matrix4,
  Mesh,
  Vector3,
  type ColorRepresentation,
  type Material,
} from 'three'
import { disposeTree, ps1Material } from '../ps1'
import type { CharacterFactory } from '../types'

/**
 * Miso (DJ / producer): a galloping horse. A chunky PS1 bay with a dark
 * mane and tail, lighter muzzle and dark hooves, galloping in place.
 *
 * Built nose along +z, then turned 60° towards +x (the viewer's right) so
 * the side view, which is what makes a horse read, faces the camera.
 */

const TAU = Math.PI * 2
const HEADING = (60 * Math.PI) / 180
/** Strides per second: calm enough to read as an idle, not a race. */
const STRIDE_HZ = 1.5
/** Height of the torso's centre above the ground. */
const BODY_Y = 1.2
const SELECT_S = 1.25

const COAT = 0x8c552d
const COAT_FAR = 0x6f4122
const MANE = 0x2a1810
const MUZZLE = 0xc49a72
const HOOF = 0x25201d
const EYE = 0x0e0907

// ─── geometry helpers ────────────────────────────────────────────────────────

interface Ring {
  z: number
  y: number
  w: number
  h: number
}

/**
 * A low-poly tube through elliptical rings along +z, one flat colour per
 * band (vertex colours), capped at both ends.
 */
function loft(
  rings: Ring[],
  sides: number,
  bands: ColorRepresentation[],
): BufferGeometry {
  const pts = rings.map((r) => {
    const ring: number[][] = []
    for (let k = 0; k < sides; k++) {
      const a = ((k + 0.5) / sides) * TAU
      ring.push([Math.cos(a) * r.w * 0.5, r.y + Math.sin(a) * r.h * 0.5, r.z])
    }
    return ring
  })
  const cols = bands.map((c) => new Color(c))
  const pos: number[] = []
  const col: number[] = []
  const tri = (a: number[], b: number[], c: number[], color: Color) => {
    pos.push(...a, ...b, ...c)
    for (let i = 0; i < 3; i++) col.push(color.r, color.g, color.b)
  }
  for (let i = 0; i < rings.length - 1; i++) {
    const c = cols[Math.min(i, cols.length - 1)]
    for (let k = 0; k < sides; k++) {
      const k1 = (k + 1) % sides
      const a = pts[i][k]
      const b = pts[i][k1]
      const cc = pts[i + 1][k1]
      const d = pts[i + 1][k]
      tri(a, b, cc, c)
      tri(a, cc, d, c)
    }
  }
  const first = pts[0]
  const last = pts[pts.length - 1]
  for (let k = 1; k < sides - 1; k++) {
    tri(first[0], first[k + 1], first[k], cols[0])
    tri(last[0], last[k], last[k + 1], cols[cols.length - 1])
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new Float32BufferAttribute(col, 3))
  g.computeVertexNormals()
  return g
}

/** A tapered six-sided limb hanging down (-y) from its pivot. */
function limb(rTop: number, rBottom: number, len: number, depth = 1) {
  const g = new CylinderGeometry(rTop, rBottom, len, 6, 1)
  g.translate(0, -len / 2, 0)
  g.scale(0.9, 1, depth)
  return g
}

const smoothstep = (a: number, b: number, x: number) => {
  const u = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return u * u * (3 - 2 * u)
}
const frac = (x: number) => x - Math.floor(x)

// ─── pose ────────────────────────────────────────────────────────────────────

/** Legs in order: left fore, right fore, left hind, right hind. */
interface Pose {
  bounce: number
  pitch: number
  rear: number
  neck: number
  head: number
  ears: number
  legs: number[][] // [hip, knee/hock, fetlock] offsets from rest
  tail: number[]
  tailYaw: number
  mane: number[]
}

const MANE_N = 6
const TAIL_N = 3

function emptyPose(): Pose {
  return {
    bounce: 0,
    pitch: 0,
    rear: 0,
    neck: 0,
    head: 0,
    ears: 0,
    legs: [0, 1, 2, 3].map(() => [0, 0, 0]),
    tail: Array(TAIL_N).fill(0),
    tailYaw: 0,
    mane: Array(MANE_N).fill(0),
  }
}

function lerpPose(a: Pose, b: Pose, w: number, out: Pose) {
  const l = (x: number, y: number) => x + (y - x) * w
  out.bounce = l(a.bounce, b.bounce)
  out.pitch = l(a.pitch, b.pitch)
  out.rear = l(a.rear, b.rear)
  out.neck = l(a.neck, b.neck)
  out.head = l(a.head, b.head)
  out.ears = l(a.ears, b.ears)
  out.tailYaw = l(a.tailYaw, b.tailYaw)
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 3; j++) out.legs[i][j] = l(a.legs[i][j], b.legs[i][j])
  for (let i = 0; i < TAIL_N; i++) out.tail[i] = l(a.tail[i], b.tail[i])
  for (let i = 0; i < MANE_N; i++) out.mane[i] = l(a.mane[i], b.mane[i])
}

/**
 * One leg through a gallop stride. `phi` is 0 at hoof strike; the hoof is
 * planted (sweeping back) for the stance fraction, then lifts, folds and
 * swings forward to reach for the next strike.
 */
function gallopLeg(phi: number, front: boolean, out: number[]) {
  const stance = front ? 0.36 : 0.4
  const reach = front ? -0.6 : -0.55
  const push = front ? 0.5 : 0.4
  if (phi < stance) {
    const u = phi / stance
    out[0] = reach + (push - reach) * u
    out[1] = front ? 0 : 0.1 * Math.sin(Math.PI * u)
    out[2] = -0.3 * Math.sin(Math.PI * u)
  } else {
    const v = (phi - stance) / (1 - stance)
    out[0] = push + (reach - push) * (0.5 - 0.5 * Math.cos(Math.PI * v))
    const fold = Math.sin(Math.PI * Math.min(1, Math.pow(v, 0.8) / 0.8))
    out[1] = front ? 1.8 * fold : -1.25 * fold
    out[2] = front ? 0.9 * fold : 0.9 * fold
  }
}

/** Footfall order of a transverse gallop: hinds, then fores. */
const LEG_OFFSET = [0.4, 0.5, 0, 0.1]

function idlePose(t: number, out: Pose) {
  const s = t * STRIDE_HZ
  const phi = frac(s)
  out.bounce = 0.05 * Math.cos(TAU * (phi - 0.95))
  out.pitch = 0.07 * Math.sin(TAU * (phi - 0.2))
  out.rear = 0
  out.neck = 0.13 * Math.sin(TAU * (phi - 0.25))
  out.head = -0.07 * Math.sin(TAU * (phi - 0.32))
  out.ears = 0.08 * Math.sin(TAU * (phi - 0.1))
  for (let i = 0; i < 4; i++)
    gallopLeg(frac(s - LEG_OFFSET[i]), i < 2, out.legs[i])
  for (let i = 0; i < TAIL_N; i++)
    out.tail[i] = 0.16 * Math.sin(TAU * phi - 1.1 - i * 1.0)
  out.tailYaw = 0.12 * Math.sin(TAU * phi * 0.5)
  for (let i = 0; i < MANE_N; i++)
    out.mane[i] = 0.22 * Math.sin(TAU * phi - 1.3 - i * 0.75)
}

/** Rearing up and pawing the air; `p` is seconds into the move. */
function rearPose(p: number, out: Pose) {
  const paw = TAU * 2.6 * p
  out.bounce = -0.05
  out.pitch = 0
  // Up about 30°, neck arched back and head tucked, so the ears stay under
  // the stage's headroom (about 2.65 m before the stage scales him down).
  out.rear = 0.5
  out.neck = 0.9
  out.head = -0.3
  out.ears = -0.25
  // Fore legs: folded, pawing in turn.
  for (let i = 0; i < 2; i++) {
    const w = Math.sin(paw + i * Math.PI)
    out.legs[i][0] = -0.75 + 0.45 * w
    out.legs[i][1] = 1.35 - 0.55 * w
    out.legs[i][2] = 0.7
  }
  // Hind legs: planted under the body, hocks bent.
  for (let i = 2; i < 4; i++) {
    out.legs[i][0] = 0.25
    out.legs[i][1] = -0.35
    out.legs[i][2] = 0.15
  }
  for (let i = 0; i < TAIL_N; i++)
    out.tail[i] = -0.25 + 0.1 * Math.sin(paw * 0.5 - i)
  out.tailYaw = 0
  for (let i = 0; i < MANE_N; i++)
    out.mane[i] = 0.35 * Math.sin(paw * 0.7 - i * 0.8)
}

// ─── the horse ───────────────────────────────────────────────────────────────

const miso: CharacterFactory = ({ reducedMotion }) => {
  const root = new Group()
  const coatV = ps1Material({ vertexColors: true })
  const coat = ps1Material({ color: COAT })
  const coatFar = ps1Material({ color: COAT_FAR })
  const mane = ps1Material({ color: MANE })
  const hoof = ps1Material({ color: HOOF })
  const eye = ps1Material({ color: EYE })
  const mesh = (g: BufferGeometry, m: Material) => new Mesh(g, m)

  const orient = new Group()
  orient.rotation.y = HEADING
  root.add(orient)

  // Rearing pivots about the hind hooves.
  const REAR_Z = -0.6
  const REAR_Y = 0.25
  const rear = new Group()
  rear.position.set(0, REAR_Y, REAR_Z)
  orient.add(rear)

  const body = new Group()
  rear.add(body)
  const bodyRest = { y: BODY_Y - REAR_Y, z: -REAR_Z }

  body.add(
    mesh(
      loft(
        [
          { z: -0.88, y: 0.1, w: 0.26, h: 0.3 },
          { z: -0.76, y: 0.08, w: 0.5, h: 0.58 },
          { z: -0.5, y: 0.05, w: 0.6, h: 0.66 },
          { z: -0.05, y: -0.01, w: 0.56, h: 0.62 },
          { z: 0.38, y: 0.03, w: 0.58, h: 0.68 },
          { z: 0.7, y: 0.02, w: 0.5, h: 0.62 },
          { z: 0.86, y: -0.04, w: 0.34, h: 0.42 },
        ],
        8,
        [COAT],
      ),
      coatV,
    ),
  )

  // Neck: rises up and forward from the withers.
  const NECK_REST = -0.9
  const neck = new Group()
  neck.position.set(0, 0.2, 0.58)
  body.add(neck)
  neck.add(
    mesh(
      loft(
        [
          { z: -0.22, y: -0.08, w: 0.42, h: 0.68 },
          { z: 0.2, y: 0, w: 0.32, h: 0.5 },
          { z: 0.55, y: 0.02, w: 0.25, h: 0.36 },
          { z: 0.8, y: 0.03, w: 0.22, h: 0.3 },
        ],
        8,
        [COAT],
      ),
      coatV,
    ),
  )

  // Mane: dark blades along the crest, streaming back.
  const maneBlades: Group[] = []
  const bladeGeo = () => {
    const g = new ConeGeometry(0.12, 0.36, 4, 1)
    g.translate(0, 0.18, 0)
    g.scale(0.35, 1, 1)
    return g
  }
  for (let i = 0; i < MANE_N; i++) {
    const u = i / (MANE_N - 1)
    const g = new Group()
    g.position.set(0, 0.25 - u * 0.11, 0.0 + u * 0.78)
    g.add(mesh(bladeGeo(), mane))
    neck.add(g)
    maneBlades.push(g)
  }

  // Head: long, pointing forward and down from the poll.
  const HEAD_REST = 1.45
  const head = new Group()
  head.position.set(0, 0.04, 0.8)
  neck.add(head)
  head.add(
    mesh(
      loft(
        [
          { z: -0.1, y: 0.02, w: 0.2, h: 0.22 },
          { z: 0.05, y: -0.06, w: 0.25, h: 0.36 },
          { z: 0.27, y: 0.0, w: 0.21, h: 0.24 },
          { z: 0.45, y: 0.0, w: 0.19, h: 0.21 },
          { z: 0.62, y: -0.02, w: 0.17, h: 0.2 },
        ],
        8,
        [COAT, COAT, COAT, MUZZLE],
      ),
      coatV,
    ),
  )
  const forelock = new Group()
  forelock.position.set(0, 0.1, -0.02)
  forelock.rotation.x = 1.25
  forelock.add(mesh(bladeGeo(), mane))
  head.add(forelock)
  const ears: Group[] = []
  for (const side of [-1, 1]) {
    const ear = new Group()
    ear.position.set(side * 0.065, 0.1, -0.04)
    ear.rotation.set(-0.45, 0, side * -0.22)
    const g = new ConeGeometry(0.05, 0.18, 4, 1)
    g.translate(0, 0.075, 0)
    g.scale(1, 1, 0.6)
    ear.add(mesh(g, coat))
    head.add(ear)
    ears.push(ear)
    const e = mesh(new BoxGeometry(0.03, 0.05, 0.065), eye)
    e.position.set(side * 0.118, 0.05, 0.12)
    head.add(e)
  }

  // Tail: three segments, dark, flaring out.
  const TAIL_REST = 1.3
  const tailRoot = new Group()
  tailRoot.position.set(0, 0.24, -0.84)
  body.add(tailRoot)
  const tailSegs: Group[] = []
  let parent: Group = tailRoot
  const tailShape = [
    [0.05, 0.08, 0.22],
    [0.085, 0.115, 0.25],
    [0.115, 0.025, 0.36],
  ]
  for (let i = 0; i < TAIL_N; i++) {
    const seg = new Group()
    if (i > 0) seg.position.y = -tailShape[i - 1][2]
    seg.add(
      mesh(limb(tailShape[i][0], tailShape[i][1], tailShape[i][2], 1.3), mane),
    )
    parent.add(seg)
    tailSegs.push(seg)
    parent = seg
  }

  // Legs.
  interface Leg {
    hip: Group
    knee: Group
    fet: Group
    rest: [number, number, number]
  }
  const legs: Leg[] = []
  const makeLeg = (front: boolean, side: number): Leg => {
    // Horse-local +x is the horse's left, which turns away from the camera.
    const m = side > 0 ? coatFar : coat
    const hip = new Group()
    hip.position.set(
      side * (front ? 0.16 : 0.17),
      front ? -0.15 : -0.08,
      front ? 0.56 : -0.5,
    )
    const upperLen = front ? 0.47 : 0.6
    hip.add(
      mesh(
        front
          ? limb(0.1, 0.058, upperLen, 1.25)
          : limb(0.15, 0.062, upperLen, 1.45),
        m,
      ),
    )
    const knee = new Group()
    knee.position.y = -upperLen
    hip.add(knee)
    const lowerLen = front ? 0.4 : 0.385
    knee.add(mesh(limb(0.05, 0.042, lowerLen, 1.15), m))
    const fet = new Group()
    fet.position.y = -lowerLen
    knee.add(fet)
    fet.add(mesh(limb(0.044, 0.048, 0.07), m))
    const h = mesh(limb(0.056, 0.074, 0.09, 1.1), hoof)
    h.position.y = -0.07
    fet.add(h)
    body.add(hip)
    return { hip, knee, fet, rest: front ? [0, 0, 0] : [0.22, -0.27, 0.05] }
  }
  legs.push(makeLeg(true, 1), makeLeg(true, -1))
  legs.push(makeLeg(false, 1), makeLeg(false, -1))

  // ─── animation ─────────────────────────────────────────────────────────────

  const idle = emptyPose()
  const act = emptyPose()
  const pose = emptyPose()
  let pendingSelect = false
  let selectAt: number | null = null

  const apply = (p: Pose) => {
    rear.rotation.x = -p.rear
    body.position.set(0, bodyRest.y + p.bounce, bodyRest.z)
    body.rotation.x = p.pitch
    neck.rotation.x = NECK_REST + p.neck
    head.rotation.x = HEAD_REST + p.head
    for (const ear of ears) ear.rotation.x = -0.45 + p.ears
    for (let i = 0; i < 4; i++) {
      const leg = legs[i]
      leg.hip.rotation.x = leg.rest[0] + p.legs[i][0]
      leg.knee.rotation.x = leg.rest[1] + p.legs[i][1]
      leg.fet.rotation.x = leg.rest[2] + p.legs[i][2]
    }
    tailRoot.rotation.set(TAIL_REST + p.tail[0], p.tailYaw, 0)
    for (let i = 1; i < TAIL_N; i++) tailSegs[i].rotation.x = -0.18 + p.tail[i]
    for (let i = 0; i < MANE_N; i++)
      maneBlades[i].rotation.x = -0.78 + p.mane[i]
    plant()
  }

  // Keep the hooves out of the floor: if the pose would push the lowest
  // hoof below y = 0, lift the whole horse by that much (it still leaves
  // the ground freely in the gallop's flight phase).
  const toRoot = new Matrix4()
  const hoofPt = new Vector3()
  const plant = () => {
    rear.position.y = REAR_Y
    orient.updateMatrixWorld(true)
    toRoot.copy(root.matrixWorld).invert()
    let low = Infinity
    for (const leg of legs) {
      for (const z of [-0.075, 0.075]) {
        hoofPt
          .set(0, -0.16, z)
          .applyMatrix4(leg.fet.matrixWorld)
          .applyMatrix4(toRoot)
        low = Math.min(low, hoofPt.y)
      }
    }
    if (low < 0) rear.position.y = REAR_Y - low
  }

  // A frozen mid-gallop stride for visitors who prefer less motion.
  const STILL_T = 0

  return {
    root,
    update(t) {
      if (reducedMotion) {
        idlePose(STILL_T, pose)
        apply(pose)
        return
      }
      idlePose(t, idle)
      if (pendingSelect) {
        selectAt = t
        pendingSelect = false
      }
      const p = selectAt === null ? -1 : t - selectAt
      if (p >= 0 && p < SELECT_S) {
        rearPose(p, act)
        const w = smoothstep(0, 0.28, p) * (1 - smoothstep(0.85, SELECT_S, p))
        lerpPose(idle, act, w, pose)
        apply(pose)
      } else {
        selectAt = null
        apply(idle)
      }
    },
    select() {
      if (!reducedMotion) pendingSelect = true
    },
    dispose: () => disposeTree(root),
  }
}

export default miso
