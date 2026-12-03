import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  type ColorRepresentation,
  CylinderGeometry,
  Euler,
  Group,
  type Material,
  Mesh,
  type Object3D,
  Raycaster,
  SphereGeometry,
  Vector3,
} from 'three'
import { ps1Material } from '../ps1'

/**
 * A low-poly PS1 person with a joint hierarchy, built in a T-pose: arms
 * straight out to the sides (palms down), legs straight, feet on y = 0,
 * facing +z. Every pivot at rest has zero rotation, so a pose is just a few
 * rotations on top of `reset()`. Characters dress it by adding meshes to the
 * pivots (they move with the joint) and recolouring or swapping the parts.
 */

/** +1 is the character's left (+x), -1 its right (-x); it faces +z. */
export type Side = 1 | -1
export const SIDES: readonly Side[] = [1, -1]

export interface HumanoidColors {
  skin: ColorRepresentation
  /** Shirt: chest and belly. */
  torso: ColorRepresentation
  /** Trousers: hips, thighs and shins. */
  pants: ColorRepresentation
  foot: ColorRepresentation
  head?: ColorRepresentation
  neck?: ColorRepresentation
  belly?: ColorRepresentation
  /** Sleeve (defaults to the torso colour). */
  upperArm?: ColorRepresentation
  /** Defaults to the skin. */
  forearm?: ColorRepresentation
  hand?: ColorRepresentation
  thigh?: ColorRepresentation
  shin?: ColorRepresentation
}

export interface HumanoidOptions {
  colors: HumanoidColors
  /** Feet to the top of the head (hair and hats go on top). */
  height?: number
  /** Floor to the hip joints. */
  legLength?: number
  headHeight?: number
  headWidth?: number
  headDepth?: number
  neckLength?: number
  neckRadius?: number
  /** Share of the torso (waist to shoulders) that is chest. */
  chestRatio?: number
  /** Chest width at the shoulders. */
  chestWidth?: number
  waistWidth?: number
  /** Outer width of the hips. */
  hipWidth?: number
  torsoDepth?: number
  /** Put an edge on the front and back centre lines (for two-tone suits) instead of a flat front face. */
  torsoSeam?: boolean
  upperArmLength?: number
  forearmLength?: number
  handLength?: number
  /** Radii at the shoulder, elbow and wrist. */
  armRadius?: readonly [number, number, number]
  /** Radii at the hip, knee and ankle. */
  legRadius?: readonly [number, number, number]
  /** Distance between the hip joints. */
  legGap?: number
  footLength?: number
  footWidth?: number
  ankleHeight?: number
  limbSegments?: number
}

export type HumanoidDims = Required<Omit<HumanoidOptions, 'colors'>> & {
  /** Top of the hips above the hip joints (the spine pivot, pelvis-local). */
  waistY: number
  /** Crotch below the hip joints. */
  crotch: number
  bellyHeight: number
  chestHeight: number
  /** Shoulder joints, chest-local. */
  shoulderX: number
  shoulderY: number
  thighLength: number
  shinLength: number
}

export interface ArmRig {
  shoulder: Group
  elbow: Group
  wrist: Group
  upper: Mesh
  fore: Mesh
  hand: Mesh
}

export interface LegRig {
  hip: Group
  knee: Group
  ankle: Group
  thigh: Mesh
  shin: Mesh
  foot: Mesh
}

export interface Humanoid {
  root: Group
  /** At the hip joints; move it to bob or sway the whole body. */
  pelvis: Group
  /** At the waist. */
  spine: Group
  /** At the bottom of the chest. */
  chest: Group
  /** At the top of the chest. */
  neck: Group
  /** At the top of the neck (the chin); the head mesh sits above it. */
  head: Group
  hips: Mesh
  belly: Mesh
  chestMesh: Mesh
  neckMesh: Mesh
  headMesh: Mesh
  arm(side: Side): ArmRig
  leg(side: Side): LegRig
  dims: HumanoidDims
  /** One shared PS1 material per colour. */
  mat(color: ColorRepresentation): Material
  /** One shared PS1 material that uses the geometry's vertex colours. */
  vmat(): Material
  /** Back to the rest T-pose (pivot positions, rotations and scales). */
  reset(): void
  /** Registers an extra pivot so `reset()` restores it too. */
  track(o: Object3D): void
}

const DEFAULTS: Required<Omit<HumanoidOptions, 'colors'>> = {
  height: 1.75,
  legLength: 0.9,
  headHeight: 0.27,
  headWidth: 0.22,
  headDepth: 0.24,
  neckLength: 0.06,
  neckRadius: 0.05,
  chestRatio: 0.64,
  chestWidth: 0.42,
  waistWidth: 0.32,
  hipWidth: 0.34,
  torsoDepth: 0.22,
  torsoSeam: false,
  upperArmLength: 0.29,
  forearmLength: 0.26,
  handLength: 0.17,
  armRadius: [0.055, 0.045, 0.036],
  legRadius: [0.085, 0.062, 0.046],
  legGap: 0.19,
  footLength: 0.25,
  footWidth: 0.1,
  ankleHeight: 0.08,
  limbSegments: 6,
}

export function buildHumanoid(opts: HumanoidOptions): Humanoid {
  const o = { ...DEFAULTS, ...opts }
  const c = opts.colors
  const waistY = 0.12
  const crotch = 0.1
  const torso = o.height - o.headHeight - o.neckLength - o.legLength - waistY
  const bellyHeight = torso * (1 - o.chestRatio)
  const chestHeight = torso * o.chestRatio
  const shoulderX = o.chestWidth / 2 - o.armRadius[0] * 0.6
  const shoulderY = chestHeight - o.armRadius[0] * 1.05
  const thighLength = (o.legLength - o.ankleHeight) / 2
  const shinLength = thighLength
  const dims: HumanoidDims = {
    ...o,
    waistY,
    crotch,
    bellyHeight,
    chestHeight,
    shoulderX,
    shoulderY,
    thighLength,
    shinLength,
  }

  const mats = new Map<string, Material>()
  const mat = (color: ColorRepresentation) => {
    const key = new Color(color).getHexString()
    let m = mats.get(key)
    if (!m) mats.set(key, (m = ps1Material({ color })))
    return m
  }
  const vmat = () => {
    let m = mats.get('vertex')
    if (!m) mats.set('vertex', (m = ps1Material({ vertexColors: true })))
    return m
  }

  const rest: [Object3D, Vector3, Euler, Vector3][] = []
  const track = (obj: Object3D) => {
    rest.push([
      obj,
      obj.position.clone(),
      obj.rotation.clone(),
      obj.scale.clone(),
    ])
  }
  const pivot = (parent: Object3D, x: number, y: number, z: number) => {
    const g = new Group()
    g.position.set(x, y, z)
    parent.add(g)
    track(g)
    return g
  }
  const add = (
    parent: Object3D,
    geo: BufferGeometry,
    color: ColorRepresentation,
  ) => {
    const m = new Mesh(geo, mat(color))
    parent.add(m)
    return m
  }

  const seg = o.limbSegments
  const root = new Group()
  const pelvis = pivot(root, 0, o.legLength, 0)
  const hips = add(
    pelvis,
    frustum(
      o.waistWidth,
      o.hipWidth,
      o.torsoDepth * 0.96,
      o.torsoDepth * 0.92,
      waistY + crotch,
      8,
      o.torsoSeam,
    ),
    c.pants,
  )
  hips.position.y = (waistY - crotch) / 2

  const spine = pivot(pelvis, 0, waistY, 0)
  const belly = add(
    spine,
    frustum(
      o.waistWidth * 1.02,
      o.waistWidth,
      o.torsoDepth,
      o.torsoDepth * 0.96,
      bellyHeight + 0.02,
      8,
      o.torsoSeam,
      true,
    ),
    c.belly ?? c.torso,
  )
  belly.position.y = bellyHeight / 2

  const chest = pivot(spine, 0, bellyHeight, 0)
  const chestMesh = add(
    chest,
    frustum(
      o.chestWidth,
      o.waistWidth * 1.02,
      o.torsoDepth * 0.94,
      o.torsoDepth,
      chestHeight,
      8,
      o.torsoSeam,
    ),
    c.torso,
  )
  chestMesh.position.y = chestHeight / 2

  const neck = pivot(chest, 0, chestHeight, 0)
  const neckGeo = new CylinderGeometry(
    o.neckRadius,
    o.neckRadius * 1.1,
    o.neckLength + 0.06,
    6,
  )
  neckGeo.translate(0, o.neckLength / 2 - 0.01, 0)
  const neckMesh = add(neck, neckGeo, c.neck ?? c.skin)

  const head = pivot(neck, 0, o.neckLength, 0)
  const headGeo = new SphereGeometry(1, 8, 6)
  const hp = headGeo.attributes.position
  for (let i = 0; i < hp.count; i++) {
    const y = hp.getY(i)
    if (y < 0) {
      // A narrower jaw.
      hp.setX(i, hp.getX(i) * (1 + 0.2 * y))
      hp.setZ(i, hp.getZ(i) * (1 + 0.08 * y))
    }
  }
  headGeo.scale(o.headWidth / 2, o.headHeight / 2, o.headDepth / 2)
  headGeo.translate(0, o.headHeight / 2, 0.01)
  const headMesh = add(head, headGeo, c.head ?? c.skin)

  const arms = new Map<Side, ArmRig>()
  const legs = new Map<Side, LegRig>()
  for (const side of SIDES) {
    const [r0, r1, r2] = o.armRadius
    const shoulder = pivot(chest, side * shoulderX, shoulderY, 0)
    const upper = add(
      shoulder,
      limb(side, r0, r1, o.upperArmLength + r1 * 0.6, seg, true),
      c.upperArm ?? c.torso,
    )
    const elbow = pivot(shoulder, side * o.upperArmLength, 0, 0)
    const fore = add(
      elbow,
      limb(side, r1, r2, o.forearmLength + r2 * 0.5, seg, true),
      c.forearm ?? c.skin,
    )
    const wrist = pivot(elbow, side * o.forearmLength, 0, 0)
    const hand = add(
      wrist,
      handGeometry(side, o.handLength, r2),
      c.hand ?? c.skin,
    )
    arms.set(side, { shoulder, elbow, wrist, upper, fore, hand })

    const [l0, l1, l2] = o.legRadius
    const hip = pivot(pelvis, (side * o.legGap) / 2, 0, 0)
    const thigh = add(
      hip,
      limb(0, l0, l1, thighLength + l1 * 0.6, seg, true),
      c.thigh ?? c.pants,
    )
    const knee = pivot(hip, 0, -thighLength, 0)
    const shin = add(
      knee,
      limb(0, l1, l2, shinLength + l2 * 0.4, seg, true),
      c.shin ?? c.thigh ?? c.pants,
    )
    const ankle = pivot(knee, 0, -shinLength, 0)
    const footGeo = new BoxGeometry(o.footWidth, o.ankleHeight, o.footLength)
    taperEnd(footGeo, 'z', 1, 0.8, 0.75)
    footGeo.translate(0, -o.ankleHeight / 2, o.footLength / 2 - 0.06)
    const foot = add(ankle, footGeo, c.foot)
    legs.set(side, { hip, knee, ankle, thigh, shin, foot })
  }

  return {
    root,
    pelvis,
    spine,
    chest,
    neck,
    head,
    hips,
    belly,
    chestMesh,
    neckMesh,
    headMesh,
    arm: (side) => arms.get(side)!,
    leg: (side) => legs.get(side)!,
    dims,
    mat,
    vmat,
    reset() {
      for (const [obj, p, r, s] of rest) {
        obj.position.copy(p)
        obj.rotation.copy(r)
        obj.scale.copy(s)
      }
    },
    track,
  }
}

/* ---------------------------------------------------------------------------
 * Geometry helpers
 * ------------------------------------------------------------------------- */

/**
 * An n-sided frustum centred on the origin (y from -h/2 to h/2), elliptical:
 * `w` across x and `d` across z, top and bottom set separately. With `seam`
 * an edge runs down the front and back centre; otherwise a face looks front.
 */
export function frustum(
  wTop: number,
  wBottom: number,
  dTop: number,
  dBottom: number,
  h: number,
  n = 8,
  seam = false,
  open = false,
): BufferGeometry {
  const g = new CylinderGeometry(1, 1, h, n, 1, open, seam ? 0 : Math.PI / n)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const top = p.getY(i) > 0
    p.setX(i, (p.getX(i) * (top ? wTop : wBottom)) / 2)
    p.setZ(i, (p.getZ(i) * (top ? dTop : dBottom)) / 2)
  }
  return g
}

/**
 * A limb segment from the pivot outwards: along `side * x` for arms
 * (side = ±1), or straight down for legs (side = 0). `open` drops the end
 * caps (the body's limbs hide them in the next part anyway).
 */
export function limb(
  side: Side | 0,
  rNear: number,
  rFar: number,
  len: number,
  n = 6,
  open = false,
): BufferGeometry {
  const g = new CylinderGeometry(rNear, rFar, len, n, 1, open)
  g.translate(0, -len / 2, 0)
  if (side !== 0) g.rotateZ((side * Math.PI) / 2)
  return g
}

/** A palm-down mitten hand with a thumb, pointing along `side * x`. */
export function handGeometry(
  side: Side,
  len: number,
  wristRadius: number,
): BufferGeometry {
  const w = Math.max(wristRadius * 2.5, len * 0.52)
  const t = Math.max(wristRadius * 1.2, len * 0.26)
  const palm = new BoxGeometry(len, t, w)
  taperEnd(palm, 'x', 1, 0.8, 0.85)
  palm.translate(len / 2 - wristRadius * 0.3, 0, 0)
  if (side < 0) palm.scale(-1, 1, 1)
  const thumb = new BoxGeometry(len * 0.42, t * 0.75, w * 0.32)
  thumb.rotateY(-0.55)
  thumb.translate(len * 0.25, -t * 0.1, w * 0.55)
  if (side < 0) thumb.scale(-1, 1, 1)
  return merge([palm, thumb])
}

/** Scales the vertices at one end of a box along `axis` (end: 1 = +, -1 = -). */
export function taperEnd(
  g: BufferGeometry,
  axis: 'x' | 'y' | 'z',
  end: 1 | -1,
  a: number,
  b: number,
) {
  const p = g.attributes.position
  const [u, v] =
    axis === 'x'
      ? (['y', 'z'] as const)
      : axis === 'y'
        ? (['x', 'z'] as const)
        : (['x', 'y'] as const)
  const get = { x: p.getX.bind(p), y: p.getY.bind(p), z: p.getZ.bind(p) }
  const set = { x: p.setX.bind(p), y: p.setY.bind(p), z: p.setZ.bind(p) }
  for (let i = 0; i < p.count; i++) {
    if (get[axis](i) * end > 0) {
      set[u](i, get[u](i) * a)
      set[v](i, get[v](i) * b)
    }
  }
  return g
}

/** Merges geometries (position only, plus colour when all have it) into one non-indexed geometry. */
export function merge(geos: BufferGeometry[]): BufferGeometry {
  const parts = geos.map((g) => (g.index ? g.toNonIndexed() : g))
  const withColor = parts.every((g) => g.attributes.color)
  let count = 0
  for (const g of parts) count += g.attributes.position.count
  const pos = new Float32Array(count * 3)
  const col = withColor ? new Float32Array(count * 3) : null
  let off = 0
  for (const g of parts) {
    pos.set(g.attributes.position.array as Float32Array, off * 3)
    if (col) col.set(g.attributes.color.array as Float32Array, off * 3)
    off += g.attributes.position.count
  }
  for (const g of geos) g.dispose()
  for (const g of parts) g.dispose()
  const out = new BufferGeometry()
  out.setAttribute('position', new BufferAttribute(pos, 3))
  if (col) out.setAttribute('color', new BufferAttribute(col, 3))
  out.computeVertexNormals()
  return out
}

const _a = new Vector3()
const _b = new Vector3()
const _c = new Vector3()
const _d = new Vector3()
const _n = new Vector3()
const _col = new Color()

/**
 * Colours each face (non-indexed, for flat colour per facet) from its
 * centroid and normal. Use with a vertex-colour material.
 */
export function paint(
  geo: BufferGeometry,
  pick: (
    centroid: Vector3,
    normal: Vector3,
    face: number,
  ) => ColorRepresentation,
): BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo
  if (g !== geo) geo.dispose()
  const p = g.attributes.position
  const colors = new Float32Array(p.count * 3)
  const centroid = new Vector3()
  for (let i = 0; i + 2 < p.count; i += 3) {
    _a.fromBufferAttribute(p, i)
    _b.fromBufferAttribute(p, i + 1)
    _c.fromBufferAttribute(p, i + 2)
    centroid.copy(_a).add(_b).add(_c).divideScalar(3)
    _n.subVectors(_c, _b).cross(_d.subVectors(_a, _b)).normalize()
    _col.set(pick(centroid, _n, i / 3))
    for (let k = 0; k < 3; k++) {
      colors[(i + k) * 3] = _col.r
      colors[(i + k) * 3 + 1] = _col.g
      colors[(i + k) * 3 + 2] = _col.b
    }
  }
  g.setAttribute('color', new BufferAttribute(colors, 3))
  return g
}

/**
 * A new geometry with only the faces of `geo` that pass `keep` (by centroid
 * and normal), pushed out by `grow` from `centre`: hairlines, beards and
 * shells that follow the surface they cover.
 */
export function shell(
  geo: BufferGeometry,
  keep: (centroid: Vector3, normal: Vector3) => boolean,
  grow = 1.04,
  centre = new Vector3(),
): BufferGeometry {
  const src = geo.index ? geo.toNonIndexed() : geo
  const p = src.attributes.position
  const out: number[] = []
  const centroid = new Vector3()
  for (let i = 0; i + 2 < p.count; i += 3) {
    _a.fromBufferAttribute(p, i)
    _b.fromBufferAttribute(p, i + 1)
    _c.fromBufferAttribute(p, i + 2)
    centroid.copy(_a).add(_b).add(_c).divideScalar(3)
    _n.subVectors(_c, _b).cross(_d.subVectors(_a, _b)).normalize()
    if (!keep(centroid, _n)) continue
    for (const v of [_a, _b, _c]) {
      v.sub(centre).multiplyScalar(grow).add(centre)
      out.push(v.x, v.y, v.z)
    }
  }
  if (src !== geo) src.dispose()
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(out), 3))
  g.computeVertexNormals()
  return g
}

/** Moves every distinct vertex by a seeded random offset (frizzy hair, rocks). */
export function jitter(geo: BufferGeometry, amount: number, seed = 1) {
  const p = geo.attributes.position
  const offsets = new Map<string, [number, number, number]>()
  let s = Math.max(1, Math.floor(seed * 9973)) % 2147483647
  const rnd = () => {
    s = (s * 16807) % 2147483647
    return (s / 2147483647 - 0.5) * 2 * amount
  }
  for (let i = 0; i < p.count; i++) {
    const key = `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`
    let o = offsets.get(key)
    if (!o) offsets.set(key, (o = [rnd(), rnd(), rnd()]))
    p.setXYZ(i, p.getX(i) + o[0], p.getY(i) + o[1], p.getZ(i) + o[2])
  }
  geo.computeVertexNormals()
  return geo
}

const _ray = new Raycaster()
const _from = new Vector3()
const _dir = new Vector3()
const _z = new Vector3(0, 0, 1)

function hitLocal(target: Mesh, from: Vector3, dir: Vector3) {
  target.updateWorldMatrix(true, false)
  _from.copy(from).applyMatrix4(target.matrixWorld)
  _dir.copy(dir).transformDirection(target.matrixWorld)
  _ray.set(_from, _dir)
  const hit = _ray.intersectObject(target, false)[0]
  if (!hit || !hit.face) return null
  return {
    point: target.worldToLocal(hit.point.clone()),
    normal: hit.face.normal.clone(),
  }
}

/**
 * Sticks a flat decal (facing +z) onto `target`'s surface where a ray from
 * `from` along `dir` (both in the target's local space) hits it, and parents
 * it to the target. Returns false when the ray misses.
 */
export function stick(
  target: Mesh,
  decal: Object3D,
  from: Vector3,
  dir: Vector3,
  lift = 0.004,
): boolean {
  const hit = hitLocal(target, from, dir)
  if (!hit) return false
  decal.position.copy(hit.point).addScaledVector(hit.normal, lift)
  decal.quaternion.setFromUnitVectors(_z, hit.normal)
  target.add(decal)
  return true
}

/**
 * Wraps a flat decal geometry (laid out in the target's local x/y, facing
 * +z) onto the front of `target` by pushing each vertex onto the surface.
 * With `back`, the decal should face -z and lands on the back instead.
 */
export function project(
  geo: BufferGeometry,
  target: Mesh,
  lift = 0.005,
  back = false,
) {
  const p = geo.attributes.position
  const z = back ? -1 : 1
  const from = new Vector3()
  const dir = new Vector3(0, 0, -z)
  for (let i = 0; i < p.count; i++) {
    from.set(p.getX(i), p.getY(i), 2 * z)
    const hit = hitLocal(target, from, dir)
    if (hit) p.setZ(i, hit.point.z + lift * z)
  }
  return geo
}

/** The front (+z) of `target`'s surface at local (x, y), or `fallback` if nothing is there. */
export function surfaceZ(target: Mesh, x: number, y: number, fallback = 0) {
  const hit = hitLocal(target, new Vector3(x, y, 2), new Vector3(0, 0, -1))
  return hit ? hit.point.z : fallback
}

/* ---------------------------------------------------------------------------
 * Animation helpers
 * ------------------------------------------------------------------------- */

/** Smooth interpolation through [time, value] keys (times ascending). */
export function keys(p: number, k: readonly (readonly [number, number])[]) {
  if (p <= k[0][0]) return k[0][1]
  for (let i = 1; i < k.length; i++) {
    if (p <= k[i][0]) {
      const [t0, v0] = k[i - 1]
      const [t1, v1] = k[i]
      const u = (p - t0) / (t1 - t0 || 1)
      return v0 + (v1 - v0) * u * u * (3 - 2 * u)
    }
  }
  return k[k.length - 1][1]
}

export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x)
export const smooth = (x: number) => {
  const u = clamp01(x)
  return u * u * (3 - 2 * u)
}

/**
 * Times a short "chosen!" move against the rig's own clock: call `start()`
 * from `select()`, `tick(t)` first thing in `update(t)`, then read `p`
 * (0..1 while playing, -1 otherwise).
 */
export function selectTimer(duration: number) {
  let last = 0
  let from = -Infinity
  const s = {
    p: -1,
    start() {
      from = last
    },
    tick(t: number) {
      last = t
      const p = (t - from) / duration
      s.p = p >= 0 && p < 1 ? p : -1
      return s.p
    },
  }
  return s
}
