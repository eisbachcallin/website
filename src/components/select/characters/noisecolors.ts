import {
  BoxGeometry,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  LatheGeometry,
  Mesh,
  OctahedronGeometry,
  PlaneGeometry,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  type BufferGeometry,
  type Material,
  type Object3D,
} from 'three'
import { disposeTree, ps1Material, ps1Unlit } from '../ps1'
import type { CharacterFactory } from '../types'

/**
 * Noise Colors: two rats in snapbacks and gold chains nodding along to a
 * big 80s ghetto blaster that sits on the ground between them.
 */

const BEAT = 60 / 88 // seconds per beat, an 88 BPM hip-hop bob
const SELECT_TIME = 1.15
const TAIL_PITCH = [-0.9, 0.5, 0.55, 0.6, 0.55]
const TAIL_YAW = [0.45, 0.25, 0.1, -0.05, -0.1]

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const smooth = (a: number, b: number, x: number) => {
  const k = clamp01((x - a) / (b - a))
  return k * k * (3 - 2 * k)
}
const lerp = (a: number, b: number, k: number) => a + (b - a) * k

function add(
  parent: Object3D,
  geo: BufferGeometry,
  mat: Material,
  x = 0,
  y = 0,
  z = 0,
) {
  const mesh = new Mesh(geo, mat)
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}

/** A joint pose for a left arm; the right arm mirrors it. */
interface ArmPose {
  sx: number
  sy: number
  sz: number
  ex: number
  ez: number
}

interface Arm {
  shoulder: Group
  elbow: Group
  side: 1 | -1
}

function setArm(arm: Arm, p: ArmPose) {
  arm.shoulder.rotation.set(p.sx, p.sy * arm.side, p.sz * arm.side)
  arm.elbow.rotation.set(p.ex, 0, p.ez * arm.side)
}

function mixPose(a: ArmPose, b: ArmPose, k: number): ArmPose {
  return {
    sx: lerp(a.sx, b.sx, k),
    sy: lerp(a.sy, b.sy, k),
    sz: lerp(a.sz, b.sz, k),
    ex: lerp(a.ex, b.ex, k),
    ez: lerp(a.ez, b.ez, k),
  }
}

const factory: CharacterFactory = ({ reducedMotion }) => {
  const root = new Group()

  // ---- palette -----------------------------------------------------------
  const mat = {
    furA: ps1Material({ color: 0x86849a }),
    furB: ps1Material({ color: 0xaaa3a6 }),
    belly: ps1Material({ color: 0xd2c8c6 }),
    pink: ps1Material({ color: 0xf08ea8 }),
    earIn: ps1Material({ color: 0xffb4c6 }),
    black: ps1Material({ color: 0x15131b }),
    gold: ps1Material({ color: 0xffcc3a, emissive: 0x6a4200 }),
    red: ps1Material({ color: 0xe0302a }),
    blue: ps1Material({ color: 0x2c63f0 }),
    white: ps1Unlit({ color: 0xffffff }),
    box: ps1Material({ color: 0x2c2c34 }),
    chrome: ps1Material({ color: 0xd4d9e4, emissive: 0x202430 }),
    grille: ps1Material({ color: 0x17171c }),
    cone: ps1Material({ color: 0x3a3a46 }),
    tape: ps1Material({ color: 0x4a3626 }),
    vuG: ps1Unlit({ color: 0x5dff7a }),
    vuY: ps1Unlit({ color: 0xffe14a }),
    vuR: ps1Unlit({ color: 0xff4a3a }),
    star: ps1Unlit({ color: 0xfff27a }),
  }

  // ---- shared geometry -----------------------------------------------------
  const geo = {
    foot: new BoxGeometry(0.09, 0.05, 0.21),
    leg: new CylinderGeometry(0.06, 0.05, 0.16, 5, 1, true),
    body: new LatheGeometry(
      [
        new Vector2(0.19, 0.03),
        new Vector2(0.235, 0.17),
        new Vector2(0.215, 0.3),
        new Vector2(0.16, 0.42),
        new Vector2(0.09, 0.52),
        new Vector2(0.0, 0.56),
      ],
      7,
    ),
    belly: new OctahedronGeometry(1, 0),
    head: new IcosahedronGeometry(0.165, 1),
    snout: new ConeGeometry(0.105, 0.24, 6).rotateX(Math.PI / 2),
    nose: new OctahedronGeometry(0.038, 0),
    eye: new OctahedronGeometry(0.034, 0),
    eyeGlint: new PlaneGeometry(0.016, 0.016),
    ear: new CylinderGeometry(0.095, 0.095, 0.024, 6).rotateX(Math.PI / 2),
    earIn: new CircleGeometry(0.066, 6),
    crown: new SphereGeometry(0.172, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2),
    brim: new BoxGeometry(0.21, 0.016, 0.16),
    button: new BoxGeometry(0.03, 0.02, 0.03),
    lens: new BoxGeometry(0.085, 0.052, 0.02),
    bridge: new BoxGeometry(0.04, 0.012, 0.012),
    glint: new PlaneGeometry(0.022, 0.012),
    chain: new TorusGeometry(0.135, 0.024, 3, 9),
    pendant: new CylinderGeometry(0.058, 0.058, 0.024, 6).rotateX(Math.PI / 2),
    upper: new CylinderGeometry(0.042, 0.036, 0.17, 5, 1, true).translate(
      0,
      -0.085,
      0,
    ),
    fore: new CylinderGeometry(0.036, 0.03, 0.15, 5, 1, true).translate(
      0,
      -0.075,
      0,
    ),
    hand: new IcosahedronGeometry(0.05, 0),
  }

  // Tail: tapered segments pointing back along -z, each hinged at its base.
  const TAIL_LEN = 0.135
  const tailGeo = [0, 1, 2, 3, 4].map((i) =>
    new CylinderGeometry(
      0.03 - i * 0.005,
      0.034 - i * 0.005,
      TAIL_LEN + 0.01,
      4,
      1,
      true,
    )
      .rotateX(-Math.PI / 2)
      .translate(0, 0, -TAIL_LEN / 2),
  )

  interface Rat {
    group: Group
    hips: Group
    head: Group
    inner: Arm
    outer: Arm
    tail: Group[]
    inward: 1 | -1
    baseX: number
  }

  function makeRat(opts: {
    fur: Material
    cap: Material
    capYaw: number
    shades: boolean
    inward: 1 | -1
    x: number
  }): Rat {
    const group = new Group()
    group.position.set(opts.x, 0, -0.14)
    root.add(group)

    for (const s of [-1, 1]) {
      add(group, geo.foot, mat.pink, s * 0.085, 0.025, 0.06)
      add(group, geo.leg, opts.fur, s * 0.09, 0.1, 0)
    }

    const hips = new Group()
    hips.position.y = 0.15
    group.add(hips)
    const body = add(hips, geo.body, opts.fur)
    body.scale.z = 0.86
    const belly = add(hips, geo.belly, mat.belly, 0, 0.17, 0.17)
    belly.scale.set(0.14, 0.16, 0.06)

    // Chunky gold chain draped over the chest, with a medallion.
    const chain = add(hips, geo.chain, mat.gold, 0, 0.41, 0.07)
    chain.rotation.x = Math.PI / 2 - 0.75
    add(hips, geo.pendant, mat.gold, 0, 0.29, 0.205).rotation.x = -0.3

    // Arms.
    const arms = ([1, -1] as const).map((side) => {
      const shoulder = new Group()
      shoulder.rotation.order = 'YXZ'
      shoulder.position.set(side * 0.165, 0.4, 0.02)
      hips.add(shoulder)
      add(shoulder, geo.upper, opts.fur)
      const elbow = new Group()
      elbow.position.y = -0.17
      shoulder.add(elbow)
      add(elbow, geo.fore, opts.fur)
      add(elbow, geo.hand, mat.pink, 0, -0.17, 0)
      return { shoulder, elbow, side } as Arm
    })
    const inner = opts.inward === 1 ? arms[0] : arms[1]
    const outer = opts.inward === 1 ? arms[1] : arms[0]

    // Tail, hinged at the base of the back.
    const tail: Group[] = []
    let parent: Object3D = hips
    for (let i = 0; i < tailGeo.length; i++) {
      const joint = new Group()
      if (i === 0) joint.position.set(0, 0.05, -0.17)
      else joint.position.z = -TAIL_LEN
      parent.add(joint)
      add(joint, tailGeo[i], mat.pink)
      tail.push(joint)
      parent = joint
    }

    // Head.
    const neck = new Group()
    neck.position.set(0, 0.5, 0.02)
    hips.add(neck)
    const head = new Group()
    neck.add(head)
    const skull = add(head, geo.head, opts.fur, 0, 0.13, 0.02)
    skull.scale.set(1, 0.92, 0.95)
    add(head, geo.snout, opts.fur, 0, 0.09, 0.25).rotation.x = 0.14
    add(head, geo.nose, mat.pink, 0, 0.075, 0.37)
    for (const s of [-1, 1]) {
      if (!opts.shades) {
        const eye = add(head, geo.eye, mat.black, s * 0.07, 0.16, 0.15)
        eye.scale.set(0.9, 1.15, 0.8)
        add(head, geo.eyeGlint, mat.white, s * 0.07 - 0.01, 0.172, 0.178)
      }
      const ear = new Group()
      ear.position.set(s * 0.15, 0.25, -0.01)
      ear.rotation.set(0, s * 0.35, -s * 0.55)
      head.add(ear)
      add(ear, geo.ear, opts.fur)
      add(ear, geo.earIn, mat.earIn, 0, 0, 0.013)
    }
    if (opts.shades) {
      for (const s of [-1, 1]) {
        const lens = add(head, geo.lens, mat.black, s * 0.055, 0.165, 0.165)
        lens.rotation.set(0, s * 0.3, s * -0.08)
        add(head, geo.glint, mat.white, s * 0.055 - 0.015, 0.178, 0.177)
      }
      add(head, geo.bridge, mat.black, 0, 0.175, 0.178)
    }

    // Snapback.
    const cap = new Group()
    cap.position.set(0, 0.2, 0.01)
    cap.rotation.set(-0.12, opts.capYaw, 0)
    head.add(cap)
    add(cap, geo.crown, opts.cap).scale.y = 0.72
    add(cap, geo.brim, opts.cap, 0, 0.004, 0.22)
    add(cap, geo.button, opts.cap, 0, 0.125, 0)

    return {
      group,
      hips,
      head,
      inner,
      outer,
      tail,
      inward: opts.inward,
      baseX: opts.x,
    }
  }

  const ratA = makeRat({
    fur: mat.furA,
    cap: mat.red,
    capYaw: 0.45,
    shades: true,
    inward: 1,
    x: -0.56,
  })
  const ratB = makeRat({
    fur: mat.furB,
    cap: mat.blue,
    capYaw: Math.PI,
    shades: false,
    inward: -1,
    x: 0.56,
  })
  const rats = [ratA, ratB]

  // ---- ghetto blaster -------------------------------------------------------
  const blaster = new Group()
  blaster.position.set(0, 0, 0.12)
  root.add(blaster)
  add(blaster, new BoxGeometry(0.76, 0.38, 0.2), mat.box, 0, 0.22, 0)
  for (const s of [-1, 1])
    add(
      blaster,
      new BoxGeometry(0.1, 0.035, 0.16),
      mat.grille,
      s * 0.3,
      0.017,
      0,
    )
  add(blaster, new PlaneGeometry(0.73, 0.35), mat.chrome, 0, 0.22, 0.101)

  const speakers: Group[] = []
  const ringGeo = new CircleGeometry(0.142, 10)
  const coneGeo = new ConeGeometry(0.118, 0.06, 10, 1, true).rotateX(
    Math.PI / 2,
  )
  const capGeo = new OctahedronGeometry(0.034, 0)
  for (const s of [-1, 1]) {
    const sp = new Group()
    sp.position.set(s * 0.225, 0.215, 0.108)
    blaster.add(sp)
    add(sp, ringGeo, mat.grille)
    const cone = new Group()
    cone.position.z = -0.012
    sp.add(cone)
    add(cone, coneGeo, mat.cone, 0, 0, 0.03)
    add(cone, capGeo, mat.chrome, 0, 0, 0.062)
    speakers.push(cone)
  }

  // Cassette deck with turning reels.
  add(blaster, new PlaneGeometry(0.15, 0.13), mat.grille, 0, 0.215, 0.104)
  add(blaster, new PlaneGeometry(0.11, 0.045), mat.tape, 0, 0.225, 0.107)
  const reelGeo = new CircleGeometry(0.016, 5)
  const reels = [-1, 1].map((s) => {
    const reel = add(blaster, reelGeo, mat.white, s * 0.03, 0.225, 0.11)
    return reel
  })

  // Level meter above the deck.
  const vuGeo = new PlaneGeometry(0.018, 0.05).translate(0, 0.025, 0)
  const vuMats = [mat.vuG, mat.vuG, mat.vuY, mat.vuY, mat.vuR]
  const vu = vuMats.map((m, i) =>
    add(blaster, vuGeo, m, -0.044 + i * 0.022, 0.29, 0.104),
  )

  // Piano keys on top.
  const keyGeo = new BoxGeometry(0.034, 0.024, 0.05)
  for (let i = 0; i < 4; i++)
    add(
      blaster,
      keyGeo,
      i === 1 ? mat.red : mat.chrome,
      -0.06 + i * 0.04,
      0.418,
      0.05,
    )

  // Carry handle.
  const postGeo = new BoxGeometry(0.034, 0.12, 0.045)
  for (const s of [-1, 1])
    add(blaster, postGeo, mat.chrome, s * 0.26, 0.47, -0.02)
  add(
    blaster,
    new CylinderGeometry(0.022, 0.022, 0.52, 6, 1, true).rotateZ(Math.PI / 2),
    mat.chrome,
    0,
    0.535,
    -0.02,
  )
  add(
    blaster,
    new CylinderGeometry(0.03, 0.03, 0.22, 6, 1, true).rotateZ(Math.PI / 2),
    mat.grille,
    0,
    0.535,
    -0.02,
  )

  // Telescopic antenna from the back left corner, leaning in and back.
  const antenna = new Group()
  antenna.position.set(-0.31, 0.41, -0.07)
  antenna.rotation.set(-0.3, 0, -0.22)
  blaster.add(antenna)
  add(
    antenna,
    new CylinderGeometry(0.011, 0.02, 0.62, 4).translate(0, 0.31, 0),
    mat.chrome,
  )
  add(antenna, new OctahedronGeometry(0.028, 0), mat.chrome, 0, 0.62, 0)

  // Impact star for the fist bump.
  const starShape = new Shape()
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2
    const r = i % 2 === 0 ? 0.13 : 0.055
    if (i === 0) starShape.moveTo(Math.cos(a) * r, Math.sin(a) * r)
    else starShape.lineTo(Math.cos(a) * r, Math.sin(a) * r)
  }
  const star = add(root, new ShapeGeometry(starShape), mat.star, 0, 0.98, 0.05)
  star.userData.noSilhouette = true
  star.visible = false

  // ---- poses ------------------------------------------------------------------
  // Rat A: arms folded, too cool. Rat B: outer fist pumping, inner hand on hip.
  const folded: ArmPose = { sx: -0.7, sy: -1.0, sz: 0.45, ex: -1.0, ez: 0 }
  const foldedLow: ArmPose = { sx: -0.65, sy: -1.05, sz: 0.45, ex: -0.9, ez: 0 }
  const pump: ArmPose = { sx: -0.15, sy: 0, sz: 1.25, ex: -0.1, ez: 1.75 }
  const hip: ArmPose = { sx: 0, sy: 0, sz: 0.6, ex: 0, ez: -1.9 }
  const bump: ArmPose = { sx: -0.35, sy: 0, sz: 1.75, ex: 0, ez: 0.25 }

  let pendingSelect = false
  let selectStart = -Infinity

  function update(t: number) {
    if (pendingSelect) {
      selectStart = t
      pendingSelect = false
    }
    const time = reducedMotion ? 0.3 * BEAT : t
    const phase = (time / BEAT) % 1
    const nod = Math.pow(0.5 + 0.5 * Math.cos(phase * Math.PI * 2), 1.6)
    const kick = reducedMotion ? 0 : Math.exp(-phase * 7)

    // Select timeline (seconds since select()).
    const u = t - selectStart
    const on = u >= 0 && u < SELECT_TIME
    const w = on ? smooth(0, 0.15, u) * (1 - smooth(0.8, SELECT_TIME, u)) : 0
    const crouch = on ? smooth(0, 0.14, u) * (1 - smooth(0.14, 0.24, u)) : 0
    const air = on ? clamp01((u - 0.16) / 0.46) : 0
    const jump = on && air > 0 && air < 1 ? 4 * air * (1 - air) : 0
    const land = on ? smooth(0.6, 0.66, u) * (1 - smooth(0.66, 0.85, u)) : 0
    const reach = on ? smooth(0.12, 0.34, u) * (1 - smooth(0.6, 0.85, u)) : 0

    rats.forEach((rat, i) => {
      const lag = i * 0.06
      const p = (phase - lag + 1) % 1
      const n = Math.pow(0.5 + 0.5 * Math.cos(p * Math.PI * 2), 1.6)
      const squash = 0.06 * (crouch + land)

      rat.group.rotation.y = rat.inward * (0.38 + 0.3 * reach)
      rat.group.position.x = rat.baseX + rat.inward * 0.03 * reach
      rat.group.position.y = 0.26 * jump
      rat.hips.position.y = 0.15 - 0.014 * n * (1 - w) - squash * 0.5
      rat.hips.scale.y = 1 - squash
      rat.hips.rotation.x = 0.05 + 0.04 * n * (1 - w) + 0.12 * crouch
      rat.hips.rotation.z = -rat.inward * 0.15 * reach

      rat.head.rotation.x = lerp(0.02 + 0.24 * n, -0.15, w)
      rat.head.rotation.z =
        i === 1 && !reducedMotion
          ? 0.09 * Math.sin((time / BEAT) * Math.PI) * (1 - w)
          : 0
      rat.head.rotation.y = rat.inward * 0.25 * w

      if (i === 0) {
        setArm(rat.outer, mixPose(foldedLow, hip, w * 0.5))
        setArm(rat.inner, mixPose(folded, bump, reach))
      } else {
        const pumped = {
          ...pump,
          sz: pump.sz + 0.18 * n,
          ez: pump.ez - 0.2 * n,
        }
        setArm(rat.outer, mixPose(pumped, { ...pump, sz: 2.2, ez: 0.4 }, w))
        setArm(rat.inner, mixPose(hip, bump, reach))
      }

      // Tail: a lazy travelling wave, sweeping out to the side and
      // curling up at the tip.
      rat.tail.forEach((joint, k) => {
        const wave = reducedMotion
          ? 0
          : Math.sin(time * 2.1 - k * 0.75 + i * 1.7)
        joint.rotation.x = TAIL_PITCH[k] + 0.25 * jump
        joint.rotation.y = rat.inward * TAIL_YAW[k] + wave * 0.16
      })
    })

    // Boombox: kick-drum pulse in the cones, meter, reels.
    for (const cone of speakers) {
      cone.scale.set(1 + 0.08 * kick, 1 + 0.08 * kick, 1 + 0.9 * kick)
    }
    vu.forEach((bar, i) => {
      const lvl = reducedMotion
        ? 0.6 - i * 0.1
        : clamp01(kick * 1.15 - i * 0.17 + 0.12 * Math.sin(t * 9 + i * 2))
      bar.scale.y = 0.15 + 0.85 * lvl
      bar.visible = lvl > 0.05 || i === 0
    })
    for (const reel of reels) reel.rotation.z = reducedMotion ? 0 : -t * 4
    antenna.rotation.z = -0.22 + 0.05 * kick
    void nod

    // Fist-bump flash.
    const flash = on ? smooth(0.32, 0.38, u) * (1 - smooth(0.42, 0.62, u)) : 0
    star.visible = flash > 0.01
    star.scale.setScalar(0.4 + 0.9 * flash)
    star.rotation.z = on ? u * 2 : 0
    star.position.y = 0.98 + 0.26 * jump - 0.26
  }

  update(0)

  return {
    root,
    update,
    select() {
      if (!reducedMotion) pendingSelect = true
    },
    dispose() {
      disposeTree(root)
    },
  }
}

export default factory
