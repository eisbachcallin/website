/**
 * The clown, built from three.js primitives: a hierarchy of pivots (hips,
 * chest, shoulders, elbows, neck, head, thighs, knees, ankles) dressed in
 * lathed and parametric shapes, toon shaded with an inverted-hull outline.
 * Legs are solved with two-bone IK so the big shoes stay on the floor.
 */

import {
  BackSide,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  CircleGeometry,
  Color,
  DataTexture,
  Float32BufferAttribute,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  NearestFilter,
  PlaneGeometry,
  Quaternion,
  RedFormat,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three'
import type { Material, Object3D, Texture } from 'three'
import type { Pose } from './dance'

export type RGB = [number, number, number]

export interface Palette {
  accent: RGB
  frame: RGB
  outline: RGB
  dark: boolean
}

// ───────────── Proportions (1 unit ≈ 1 m, the clown is ~2.3 tall) ─────────────

const HIP_H = 0.8
const THIGH = 0.36
const SHIN = 0.34
const ANKLE_H = 0.12
const HEAD_R = 0.27
const UPPER_ARM = 0.3
const FOREARM = 0.26
const KNEE_SPLAY = 0.38
const TOE_OUT = 0.42

const RED = '#ff3b30'
const WHITE = '#ffffff'
const FACE = '#fff3e8'
const BLUSH = '#ff6f7d'

// ───────────── Geometry helpers ─────────────

/** A rounded, tapered tube hanging down from its pivot: sleeves, trouser legs. */
function limb(rTop: number, rBot: number, len: number, seg = 20) {
  const capT = rTop * 0.55
  const capB = rBot * 0.35
  const pts: Vector2[] = []
  const K = 6
  for (let k = 0; k <= K; k++) {
    const t = (k / K) * (Math.PI / 2)
    pts.push(new Vector2(rBot * Math.sin(t), -len - capB * Math.cos(t)))
  }
  for (let k = 0; k <= K; k++) {
    const t = (k / K) * (Math.PI / 2)
    pts.push(new Vector2(rTop * Math.cos(t), capT * Math.sin(t)))
  }
  return new LatheGeometry(pts, seg)
}

function ellipsoid(rx: number, ry: number, rz: number, w = 24, h = 16) {
  return new SphereGeometry(1, w, h).scale(rx, ry, rz)
}

/**
 * A pleated ruff: a squashed torus whose tube swells and dips in waves.
 * Built with wrapped indices so normals stay smooth all the way round.
 */
function ruff(R: number, r: number, pleats: number, segV = 10) {
  const segU = pleats * 8
  const pos = new Float32Array(segU * segV * 3)
  for (let i = 0; i < segU; i++) {
    const th = (i / segU) * Math.PI * 2
    const w = Math.cos(pleats * th)
    for (let j = 0; j < segV; j++) {
      const ph = (j / segV) * Math.PI * 2
      const rr = r * (1 + 0.22 * w)
      const rad = R + rr * Math.cos(ph) + r * 0.25 * w
      const y =
        rr * Math.sin(ph) * 0.5 + r * 0.45 * w * (0.5 + 0.5 * Math.cos(ph))
      const o = (i * segV + j) * 3
      pos[o] = rad * Math.cos(th)
      pos[o + 1] = y
      pos[o + 2] = -rad * Math.sin(th)
    }
  }
  const idx: number[] = []
  for (let i = 0; i < segU; i++) {
    const i2 = (i + 1) % segU
    for (let j = 0; j < segV; j++) {
      const j2 = (j + 1) % segV
      const a = i * segV + j
      const b = i2 * segV + j
      const c = i2 * segV + j2
      const d = i * segV + j2
      idx.push(a, b, d, b, c, d)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** A point on the head's surface: yaw around, pitch up. */
function onHead(yaw: number, pitch: number, r = HEAD_R) {
  return new Vector3(
    r * Math.cos(pitch) * Math.sin(yaw),
    r * Math.sin(pitch),
    r * Math.cos(pitch) * Math.cos(yaw),
  )
}

/** A pivot at the head's centre, turned so its +z pokes out at (yaw, pitch). */
function headPivot(parent: Object3D, yaw: number, pitch: number) {
  const g = new Group()
  g.rotation.set(-pitch, yaw, 0, 'YXZ')
  parent.add(g)
  return g
}

// ───────────── Materials ─────────────

/** Three hard bands of light: the cel-shaded look. */
function toonGradient() {
  const t = new DataTexture(new Uint8Array([84, 84, 176, 255]), 4, 1, RedFormat)
  t.minFilter = t.magFilter = NearestFilter
  t.generateMipmaps = false
  t.needsUpdate = true
  return t
}

/** Inverted hull: the mesh again, pushed out along its normals, back faces only. */
function outlineMaterial(thickness: number) {
  const m = new MeshBasicMaterial({ color: 0x111114, side: BackSide })
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uOutline = { value: thickness }
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'uniform float uOutline;\nvoid main() {')
      .replace(
        '#include <begin_vertex>',
        'vec3 transformed = position + normal * uOutline;',
      )
  }
  m.customProgramCacheKey = () => 'clown-outline'
  return m
}

function shadowTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d')!
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, 'rgba(0,0,0,1)')
  g.addColorStop(0.55, 'rgba(0,0,0,0.55)')
  g.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  return new CanvasTexture(c)
}

const setRGB = (c: Color, [r, g, b]: RGB) =>
  c.setRGB(r / 255, g / 255, b / 255, SRGBColorSpace)

// ───────────── The clown ─────────────

interface Leg {
  side: 1 | -1
  thigh: Group
  knee: Group
  ankle: Group
}

interface Arm {
  side: 1 | -1
  shoulder: Group
  elbow: Group
}

export interface PoseExtras {
  /** 0..1, how far the clown has popped in. */
  scale: number
  /** 1 open … ~0 shut. */
  blink: number
  dt: number
}

export function createClown(palette: Palette) {
  const gradientMap = toonGradient()
  const toon = (color: string) => new MeshToonMaterial({ color, gradientMap })

  const mats = {
    suitA: toon(WHITE),
    suitB: toon(WHITE),
    hat: toon(WHITE),
    hair: toon(WHITE),
    red: toon(RED),
    pompom: toon(RED),
    white: toon(WHITE),
    face: toon(FACE),
    ink: new MeshBasicMaterial({ color: 0x141418 }),
    shine: new MeshBasicMaterial({ color: WHITE }),
    blush: new MeshBasicMaterial({
      color: BLUSH,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
    outline: outlineMaterial(0.014),
    outlineThin: outlineMaterial(0.008),
  }
  const shadowMap = shadowTexture()
  const shadowMat = new MeshBasicMaterial({
    map: shadowMap,
    color: 0x000000,
    transparent: true,
    depthWrite: false,
  })
  const textures: Texture[] = [gradientMap, shadowMap]

  /** Adds a mesh (and its outline) to a parent. */
  const add = (
    parent: Object3D,
    geo: BufferGeometry,
    mat: Material,
    at?: Vector3 | [number, number, number],
    outline: Material | null = mats.outline,
  ) => {
    const m = new Mesh(geo, mat)
    if (Array.isArray(at)) m.position.set(...at)
    else if (at) m.position.copy(at)
    if (outline) m.add(new Mesh(geo, outline))
    parent.add(m)
    return m
  }

  const root = new Group()
  const hips = new Group()
  hips.position.y = HIP_H
  root.add(hips)

  // ── Torso: a baggy barrel split down the middle into the two suit colours.
  const chest = new Group()
  chest.position.y = 0.02
  hips.add(chest)
  const torsoProfile: [number, number][] = [
    [0, -0.13],
    [0.12, -0.12],
    [0.22, -0.08],
    [0.3, 0.02],
    [0.345, 0.15],
    [0.345, 0.28],
    [0.305, 0.42],
    [0.23, 0.53],
    [0.12, 0.6],
    [0, 0.62],
  ]
  const torsoPts = torsoProfile.map(([r, y]) => new Vector2(r, y))
  // phi 0..π is +x: the clown's left (our right).
  add(chest, new LatheGeometry(torsoPts, 18, 0, Math.PI), mats.suitA)
  add(chest, new LatheGeometry(torsoPts, 18, Math.PI, Math.PI), mats.suitB)
  const radiusAt = (y: number) => {
    for (let i = 1; i < torsoProfile.length; i++) {
      const [r1, y1] = torsoProfile[i]
      if (y1 >= y) {
        const [r0, y0] = torsoProfile[i - 1]
        return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0)
      }
    }
    return 0
  }
  const pompomGeo = new SphereGeometry(0.052, 10, 8)
  for (const y of [0.1, 0.26, 0.42]) {
    add(chest, pompomGeo, mats.pompom, [0, y, radiusAt(y) + 0.015])
  }

  // ── Arms: baggy sleeves, bell cuffs with a little ruff, white mitts.
  const upperGeo = limb(0.095, 0.1, UPPER_ARM)
  const foreGeo = limb(0.088, 0.118, FOREARM)
  const cuffGeo = ruff(0.075, 0.028, 9)
  const palmGeo = ellipsoid(0.078, 0.09, 0.066)
  const thumbGeo = new SphereGeometry(0.036, 12, 10)
  const arms: Arm[] = ([1, -1] as const).map((side) => {
    const sleeve = side === 1 ? mats.suitA : mats.suitB
    const shoulder = new Group()
    shoulder.position.set(side * 0.27, 0.45, 0)
    chest.add(shoulder)
    add(shoulder, upperGeo, sleeve)
    const elbow = new Group()
    elbow.position.y = -UPPER_ARM
    shoulder.add(elbow)
    add(elbow, foreGeo, sleeve)
    add(elbow, cuffGeo, mats.white, [0, -FOREARM - 0.02, 0])
    const hand = new Group()
    hand.position.y = -FOREARM - 0.1
    elbow.add(hand)
    add(hand, palmGeo, mats.white)
    add(hand, thumbGeo, mats.white, [-side * 0.02, 0.01, 0.07])
    return { side, shoulder, elbow }
  })

  // ── Legs: baggy trousers flaring into bell-bottoms, huge shoes.
  const thighGeo = limb(0.155, 0.15, THIGH)
  const shinGeo = limb(0.14, 0.22, SHIN - 0.03)
  const shoeGeo = ellipsoid(0.15, 0.09, 0.29)
  const toeGeo = ellipsoid(0.145, 0.11, 0.13)
  const shoePomGeo = new SphereGeometry(0.045, 10, 8)
  const legs: Leg[] = ([1, -1] as const).map((side) => {
    const cloth = side === 1 ? mats.suitA : mats.suitB
    const thigh = new Group()
    thigh.position.set(side * 0.13, -0.02, 0)
    hips.add(thigh)
    add(thigh, thighGeo, cloth)
    const knee = new Group()
    knee.position.y = -THIGH
    thigh.add(knee)
    add(knee, shinGeo, cloth)
    const ankle = new Group()
    ankle.position.y = -SHIN
    knee.add(ankle)
    add(ankle, shoeGeo, mats.red, [0, -0.03, 0.08])
    add(ankle, toeGeo, mats.red, [0, -0.01, 0.29])
    add(ankle, shoePomGeo, mats.white, [0, 0.1, 0.28])
    return { side, thigh, knee, ankle }
  })

  // ── Neck, ruffled collar, head.
  const neck = new Group()
  neck.position.y = 0.6
  chest.add(neck)
  add(neck, ruff(0.19, 0.085, 12), mats.white, [0, 0.02, 0])
  const head = new Group()
  head.position.y = 0.3
  neck.add(head)
  add(head, new SphereGeometry(HEAD_R, 40, 28), mats.face)

  // Nose, with a shine.
  const nose = add(
    head,
    new SphereGeometry(0.088, 24, 18),
    mats.red,
    onHead(0, -0.06, HEAD_R + 0.04),
  )
  add(
    nose,
    new SphereGeometry(0.022, 10, 8),
    mats.shine,
    [-0.03, 0.038, 0.066],
    null,
  )

  // Eyes (blinking ovals with a highlight) and arched brows.
  const eyeGeo = ellipsoid(0.034, 0.056, 0.024, 16, 12)
  const shineGeo = new SphereGeometry(0.012, 8, 6)
  const browGeo = new TorusGeometry(0.056, 0.012, 6, 16, 1.9)
  const eyes: Mesh[] = []
  const brows: Group[] = []
  for (const side of [1, -1]) {
    const ep = headPivot(head, side * 0.36, 0.17)
    const eye = add(ep, eyeGeo, mats.ink, [0, 0, HEAD_R - 0.006], null)
    add(eye, shineGeo, mats.shine, [0.012, 0.022, 0.018], null)
    eyes.push(eye)
    const bp = headPivot(head, side * 0.38, 0.44)
    const brow = add(bp, browGeo, mats.ink, [0, -0.04, HEAD_R - 0.002], null)
    brow.rotation.z = Math.PI / 2 - 0.95
    brows.push(bp)
    // Rosy cheeks.
    const cp = headPivot(head, side * 0.66, -0.16)
    add(
      cp,
      new CircleGeometry(0.05, 20),
      mats.blush,
      [0, 0, HEAD_R + 0.002],
      null,
    )
  }

  // A wide painted grin, drawn along the head's surface.
  const smilePts: Vector3[] = []
  for (let i = 0; i <= 12; i++) {
    const t = i / 6 - 1
    smilePts.push(onHead(t * 0.6, -0.24 - 0.3 * (1 - t * t), HEAD_R + 0.004))
  }
  add(
    head,
    new TubeGeometry(new CatmullRomCurve3(smilePts), 32, 0.022, 8),
    mats.red,
    undefined,
    null,
  )
  const dimpleGeo = new SphereGeometry(0.026, 12, 10)
  add(head, dimpleGeo, mats.red, smilePts[0], null)
  add(head, dimpleGeo, mats.red, smilePts[12], null)

  // Tufts of hair above the ears.
  const hairGroups: Group[] = []
  const tuftGeo = new SphereGeometry(1, 10, 8)
  for (const side of [1, -1]) {
    const g = new Group()
    head.add(g)
    hairGroups.push(g)
    const tufts: [number, number, number][] = [
      [1.25, 0.32, 0.1],
      [1.5, 0.08, 0.115],
      [1.72, 0.36, 0.1],
      [1.38, -0.18, 0.09],
      [1.95, 0.08, 0.095],
      // Round the back: a horseshoe hairline.
      [2.2, 0.3, 0.09],
      [2.45, 0.05, 0.095],
      [2.75, 0.24, 0.095],
      [3.0, 0.0, 0.09],
    ]
    for (const [yaw, pitch, r] of tufts) {
      const m = add(
        g,
        tuftGeo,
        mats.hair,
        onHead(side * yaw, pitch, HEAD_R + 0.01),
      )
      m.scale.setScalar(r)
    }
  }

  // A tiny cone hat, worn at a jaunty angle, with a pompom on top.
  const hatBase = new Group()
  hatBase.position.copy(onHead(0, 1.2, HEAD_R - 0.02))
  hatBase.rotation.set(-0.12, 0, -0.32)
  head.add(hatBase)
  const hatSpring = new Group()
  hatBase.add(hatSpring)
  add(
    hatSpring,
    new LatheGeometry(
      [
        [0, 0],
        [0.12, 0],
        [0.125, 0.02],
        [0.012, 0.32],
        [0, 0.33],
      ].map(([r, y]) => new Vector2(r, y)),
      24,
    ),
    mats.hat,
  )
  const band = add(
    hatSpring,
    new TorusGeometry(0.112, 0.022, 10, 28),
    mats.white,
    [0, 0.035, 0],
  )
  band.rotation.x = Math.PI / 2
  add(hatSpring, new SphereGeometry(0.05, 10, 8), mats.pompom, [0, 0.34, 0])

  // Soft shadow on the floor (not part of the body, so it stays put).
  const shadow = new Mesh(new PlaneGeometry(1, 1), shadowMat)
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = 0.002
  shadow.renderOrder = -1

  // ───────────── Colours ─────────────

  function setPalette(p: Palette) {
    setRGB(mats.suitA.color, p.accent)
    setRGB(mats.suitB.color, p.frame)
    setRGB(mats.hat.color, p.accent)
    setRGB(mats.hair.color, p.frame)
    setRGB(mats.outline.color, p.outline)
    setRGB(mats.outlineThin.color, p.outline)
    shadowBase = p.dark ? 0.6 : 0.2
  }
  let shadowBase = 0.2
  setPalette(palette)

  // ───────────── Posing ─────────────

  const DOWN = new Vector3(0, -1, 0)
  const AXIS_X = new Vector3(1, 0, 0)
  const AXIS_Y = new Vector3(0, 1, 0)
  const v = new Vector3()
  const target = new Vector3()
  const qa = new Quaternion()
  const qb = new Quaternion()
  const qc = new Quaternion()

  /** Two-bone IK: knees bend forward (and a bit outward), feet stay flat. */
  function solveLeg(leg: Leg, footYaw: number, heel: number) {
    v.copy(target)
    hips.worldToLocal(v)
    v.sub(leg.thigh.position)
    const reach = THIGH + SHIN
    const d = Math.min(Math.max(v.length(), 0.22), reach * 0.999)
    v.normalize()
    const hipBend = Math.acos(
      Math.min(1, (THIGH * THIGH + d * d - SHIN * SHIN) / (2 * THIGH * d)),
    )
    const knee =
      Math.PI -
      Math.acos(
        Math.max(
          -1,
          (THIGH * THIGH + SHIN * SHIN - d * d) / (2 * THIGH * SHIN),
        ),
      )
    qa.setFromUnitVectors(DOWN, v)
    qb.setFromAxisAngle(AXIS_Y, leg.side * KNEE_SPLAY)
    qc.setFromAxisAngle(AXIS_X, -hipBend)
    leg.thigh.quaternion.copy(qa).multiply(qb).multiply(qc)
    leg.knee.rotation.set(knee, 0, 0)
    // Shoe orientation in world space, then expressed relative to the shin.
    leg.knee.getWorldQuaternion(qa).invert()
    qb.setFromAxisAngle(AXIS_Y, footYaw + leg.side * TOE_OUT)
    qc.setFromAxisAngle(AXIS_X, heel)
    leg.ankle.quaternion.copy(qa).multiply(qb).multiply(qc)
  }

  // Hat on a damped spring, pushed around by the head's acceleration.
  const headPos = new Vector3()
  const prevPos = new Vector3()
  const prevVel = new Vector3()
  const vel = new Vector3()
  const acc = new Vector3()
  const spring = { roll: 0, rollV: 0, pitch: 0, pitchV: 0 }
  let springPrimed = 0

  function pose(p: Pose, x: PoseExtras) {
    const s = x.scale
    root.position.set(p.x, p.y * s, 0)
    root.rotation.y = p.yaw
    root.scale.set(
      s * (1 + p.squash * 0.5),
      s * (1 - p.squash),
      s * (1 + p.squash * 0.5),
    )
    hips.position.x = p.hipX
    hips.rotation.set(0, p.hipTwist, p.hipRoll)
    chest.rotation.set(p.chestPitch, p.chestTwist, p.chestRoll)
    head.rotation.set(p.headPitch, p.headYaw, p.headRoll)

    // Arms are mirrored: the right side flips y and z rotations.
    for (const a of arms) {
      const L = a.side === 1
      a.shoulder.rotation.set(
        -(L ? p.lFwd : p.rFwd),
        0,
        a.side * (L ? p.lOut : p.rOut),
      )
      a.elbow.rotation.set(
        -(L ? p.lElbow : p.rElbow),
        0,
        a.side * (L ? p.lElbowOut : p.rElbowOut),
      )
    }

    root.updateMatrixWorld()
    const c = Math.cos(p.yaw)
    const sn = Math.sin(p.yaw)
    for (const leg of legs) {
      const L = leg.side === 1
      const fx = leg.side * (L ? p.lFootX : p.rFootX) * s
      const fz = (L ? p.lFootZ : p.rFootZ) * s
      const heel = L ? p.lHeel : p.rHeel
      const lift = L ? p.lLift : p.rLift
      // Lifting the heel pivots on the toe, so the ankle rises.
      const ankleY = (ANKLE_H * Math.cos(heel) + 0.28 * Math.sin(heel)) * s
      target.set(p.x + c * fx + sn * fz, ankleY + lift * s, -sn * fx + c * fz)
      solveLeg(leg, p.yaw, heel)
    }

    for (const e of eyes) e.scale.y = x.blink
    for (const b of brows) b.rotation.x = -(0.44 + p.brow * 0.09)
    for (const h of hairGroups) {
      const k = 1 + 0.07 * p.hair
      h.scale.set(k, 1 + 0.12 * p.hair, k)
    }

    // Hat wobble.
    const dt = Math.max(x.dt, 1 / 240)
    head.getWorldPosition(headPos)
    if (springPrimed < 2) {
      if (springPrimed === 1) vel.subVectors(headPos, prevPos).divideScalar(dt)
      prevVel.copy(vel)
      springPrimed++
    } else {
      vel.subVectors(headPos, prevPos).divideScalar(dt)
      acc.subVectors(vel, prevVel).divideScalar(dt)
      prevVel.copy(vel)
      const fRoll = Math.max(-6, Math.min(6, acc.x * 0.5))
      const fPitch = Math.max(-6, Math.min(6, -acc.z * 0.5 + acc.y * 0.15))
      spring.rollV += (-160 * spring.roll - 9 * spring.rollV + fRoll) * dt
      spring.pitchV += (-160 * spring.pitch - 9 * spring.pitchV + fPitch) * dt
      spring.roll += spring.rollV * dt
      spring.pitch += spring.pitchV * dt
      spring.roll = Math.max(-0.5, Math.min(0.5, spring.roll))
      spring.pitch = Math.max(-0.5, Math.min(0.5, spring.pitch))
    }
    prevPos.copy(headPos)
    hatSpring.rotation.set(spring.pitch, 0, spring.roll)

    // Shadow: follows the body, shrinks and fades as it leaves the floor.
    const air = Math.max(0, p.y)
    const k = s * (1 - Math.min(0.6, air * 0.9))
    shadow.position.x = p.x + p.hipX * 0.5
    shadow.scale.set(1.15 * k, 0.6 * k, 1)
    shadowMat.opacity = shadowBase * (1 - Math.min(0.7, air))
  }

  function dispose() {
    const geos = new Set<BufferGeometry>()
    const materials = new Set<Material>()
    const collect = (o: Object3D) =>
      o.traverse((n) => {
        if (n instanceof Mesh) {
          geos.add(n.geometry)
          materials.add(n.material as Material)
        }
      })
    collect(root)
    collect(shadow)
    geos.forEach((g) => g.dispose())
    materials.forEach((m) => m.dispose())
    textures.forEach((t) => t.dispose())
  }

  return { root, shadow, head, pose, setPalette, dispose }
}

export type Clown = ReturnType<typeof createClown>
