/**
 * The about page's character select, in three.js: seven residents on a
 * turntable, the one in front lit under a spotlight, its two neighbours as
 * flat dark silhouettes, the rest out of sight behind. Selecting (the
 * SELECT button, Enter, a click on the front character) plays the front
 * character's move.
 *
 * PS1/N64 look, kept clean: the scene is drawn at about 320 lines straight
 * onto a canvas just that small, scaled up by a whole number of device
 * pixels with crisp edges, and vertices snap to that pixel grid (see
 * `ps1.ts`), so polygons wobble a little as they move. Simple fog, no
 * dithering.
 *
 * Everyone shares one scale, one unit to the metre: a small character looks
 * small. Only one that would overflow its slot is shrunk to fit.
 *
 * Loaded with a dynamic import, so three.js and the models only ship once
 * /about has painted. It renders only while it's on screen, the tab is
 * visible and the first-visit intro isn't covering the page.
 *
 * `createOffscreenSelectStage` is the same scene in a canvas that isn't on
 * the page, drawn only when its owner asks (the wall's "About" tile).
 */

import {
  AdditiveBlending,
  AmbientLight,
  type Box3,
  BufferAttribute,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Fog,
  Group,
  HemisphereLight,
  InstancedMesh,
  type Material,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PerspectiveCamera,
  RingGeometry,
  Scene,
  SpotLight,
  Vector3,
  WebGLRenderer,
} from 'three'
import { isMotionPaused, subscribeMotion } from '@/lib/motion'
import { solidBox } from './bounds'
import { CHARACTERS } from './characters'
import {
  PS1_UNIFORMS,
  disposeTree,
  ps1Material,
  ps1Patch,
  ps1Unlit,
} from './ps1'
import {
  CHARACTER_IDS,
  type CharacterFactory,
  type CharacterRig,
} from './types'

export interface SelectStage {
  /** Turn the ring by `delta` slots (+1: the next resident comes in from the right). */
  step(delta: number): void
  /** Turn to a resident (index in CHARACTER_IDS) the short way round. */
  turnTo(index: number): void
  /** The front character plays its move (a hop if it has none). */
  select(): void
  dispose(): void
}

export interface SelectStageOptions {
  /** The box (over the canvas host) the front character is framed in. */
  frame: HTMLElement
  /** Who starts in front (index in CHARACTER_IDS). */
  initial: number
  reducedMotion: boolean
  /** A different resident has come to the front (also while turning). */
  onFront(index: number): void
  /** The front character has been drawn for the first time. */
  onReady(): void
  /** The GPU let go of the canvas: show the static list instead. */
  onLost(): void
  /** The front character was clicked or tapped (not dragged). */
  onActivate?(): void
}

declare global {
  interface Window {
    /** Development only: deterministic control for screenshots. */
    __select?: {
      state(): {
        p: number
        target: number
        front: number
        loaded: number
        frames: number
        /** How many select moves have played. */
        selects: number
      }
      /** Freeze the idle loops at `t` seconds (NaN: run in real time). */
      freeze(t: number): void
      /** Skip the rest of the turn. */
      settle(): void
      /** Play the front character's move. */
      select(): void
      /** Screen boxes (CSS px, page coordinates) of the shown characters. */
      boxes(): {
        index: number
        role: string
        x: number
        y: number
        w: number
        h: number
      }[]
      /** Each character's solid size in metres, and the scale it is shown at. */
      sizes(): { id: string; w: number; h: number; d: number; scale: number }[]
    }
  }
}

const N = CHARACTER_IDS.length
const SPACING = (Math.PI * 2) / N
/** Ring radius: where the residents stand on the turntable. */
const R = 2.3
/** How many lines the PS1 draws, about (a whole number of device pixels each). */
const LINES = 320
/** Camera distance from the front character, and how far it looks down. */
const DIST = 7.5
const ELEVATION = 0.17
/** The world-space span (feet to above the head) the frame shows. */
const LOOK_Y = 0.92
const SPAN = 2.45
/**
 * The most room a character gets, in metres. Anyone bigger is shrunk to
 * fit: wider bumps into the neighbours, taller leaves the frame.
 */
const SLOT = { h: 2.25, w: 2.3, d: 2.6 }
/** Where a neighbour shows up, sideways from the front, at the front's depth. */
const NEIGHBOUR_X =
  (R * Math.sin(SPACING) * DIST) / (DIST + R * (1 - Math.cos(SPACING)))

const LAYER_LIT = 1
const LAYER_SILHOUETTE = 2

type Role = 'lit' | 'silhouette' | 'hidden'

interface Slot {
  holder: Group
  fit: Group
  blob: Mesh
  rig: CharacterRig | null
  /** Clock time when the rig was made: its idle loop starts there. */
  born: number
  /** Loaded (or failed): nothing more is coming for this slot. */
  settled: boolean
  role: Role
  /** How far the fit lifts the character (something poked below the floor). */
  lift: number
  /** Solid size (m) before scaling, and the scale it's shown at. */
  size: Vector3
  scale: number
  /** A little hop for characters without a move of their own. */
  hopAt: number
}

const mod = (n: number, m: number) => ((n % m) + m) % m
/** The nearest way to get from slot position `p` to resident `i`. */
const shortest = (i: number, p: number) => {
  let d = mod(i - p, N)
  if (d > N / 2) d -= N
  return d
}

/**
 * Where the character meets the floor, for its shadow blob: the spread of
 * its lowest parts (feet, hooves, a wheel, a body lying down), so a
 * T-pose's arms don't count. Someone who floats casts the whole of
 * themselves. Call after `solidBox` (it updates the world matrices).
 */
function footprint(root: Object3D, box: Box3) {
  const floats = box.min.y > 0.25
  const band = floats
    ? Infinity
    : box.min.y + Math.max(0.12, (box.max.y - box.min.y) * 0.15)
  const v = new Vector3()
  let x0 = Infinity
  let x1 = -Infinity
  let z0 = Infinity
  let z1 = -Infinity
  const visit = (o: Object3D) => {
    if (!o.visible || o.userData.noSilhouette) return
    const mesh = o as Mesh & { isInstancedMesh?: boolean }
    const pos =
      mesh.isMesh && !mesh.isInstancedMesh
        ? mesh.geometry?.getAttribute('position')
        : undefined
    if (pos) {
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld)
        if (v.y > band) continue
        x0 = Math.min(x0, v.x)
        x1 = Math.max(x1, v.x)
        z0 = Math.min(z0, v.z)
        z1 = Math.max(z1, v.z)
      }
    }
    for (const child of o.children) visit(child)
  }
  visit(root)
  if (x0 > x1) {
    x0 = box.min.x
    x1 = box.max.x
    z0 = box.min.z
    z1 = box.max.z
  }
  return {
    x: (x0 + x1) / 2,
    z: (z0 + z1) / 2,
    rx: (x1 - x0) / 2,
    rz: (z1 - z0) / 2,
    /** How high its lowest point floats. */
    air: Math.max(0, box.min.y),
  }
}

/** A box in CSS px of the canvas. */
interface FrameBox {
  x: number
  y: number
  w: number
  h: number
}

interface ScreenBox {
  index: number
  role: Role
  x0: number
  y0: number
  x1: number
  y1: number
}

interface RingOptions {
  initial: number
  reducedMotion: boolean
  /** The little embedded one asks for the low-power GPU. */
  lowPower?: boolean
  onFront(index: number): void
  onReady(): void
  /** Something changed (a character arrived, a move started) and nothing is animating: draw it. */
  requestDraw(): void
}

/**
 * The scene, the ring and its spring, and drawing one frame: everything the
 * about page's stage and the embedded one share. Whoever owns it decides
 * when frames happen and how big the canvas is.
 */
interface Ring {
  renderer: WebGLRenderer
  /** Ring position in slots (resident `p` is in front), its velocity, and where it's heading. */
  p: number
  v: number
  goal: number
  /** A finger or the mouse holds the ring: the spring lets go. */
  dragging: boolean
  /**
   * Nothing moves by itself: the idle loops, the bulbs and the spotlight
   * hold their pose, turns land at once, moves don't play.
   */
  still: boolean
  readonly front: number
  /** How far one slot is on screen, in CSS px. */
  readonly pxPerSlot: number
  /** Advance the clock and the spring by `dt` seconds, then draw. */
  tick(dt: number): void
  draw(dt: number): void
  /** Skip the rest of the turn and draw. */
  settleNow(): void
  /**
   * Render size in PS1 pixels, the CSS size the canvas is shown at, and the
   * box (CSS px, in the canvas) the front character is framed in.
   */
  layout(
    w: number,
    h: number,
    cssW: number,
    cssH: number,
    frame: FrameBox,
  ): void
  /** Screen boxes of the shown characters, in CSS px of the canvas. */
  boxes(): ScreenBox[]
  playSelect(): void
  freeze(t: number): void
  state(): {
    p: number
    target: number
    front: number
    loaded: number
    frames: number
    selects: number
  }
  sizes(): { id: string; w: number; h: number; d: number; scale: number }[]
  dispose(): void
}

function createRing(canvas: HTMLCanvasElement, options: RingOptions): Ring {
  const { reducedMotion } = options
  const renderer = new WebGLRenderer({
    canvas,
    antialias: false,
    alpha: true,
    premultipliedAlpha: true,
    stencil: false,
    ...(options.lowPower ? { powerPreference: 'low-power' as const } : {}),
  })
  renderer.setPixelRatio(1)
  renderer.autoClear = false
  renderer.setClearColor(0x000000, 0)

  // ───────────── Scene ─────────────

  const scene = new Scene()
  scene.fog = new Fog(0x2c0b5e, DIST + 1.2, DIST + 9)
  const camera = new PerspectiveCamera(32, 1, 0.1, 60)
  const look = new Vector3(0, LOOK_Y, R)
  camera.position.set(
    0,
    LOOK_Y + DIST * Math.sin(ELEVATION),
    R + DIST * Math.cos(ELEVATION),
  )
  camera.lookAt(look)

  // Like the dev turntable: a lavender sky, a deep purple bounce, a key light.
  scene.add(new HemisphereLight(0xe8dcff, 0x2a0b4d, 1.5))
  scene.add(new AmbientLight(0xffffff, 0.22))
  const key = new DirectionalLight(0xffffff, 2.0)
  key.position.set(2, 4 + LOOK_Y, R + 3)
  key.target.position.copy(look)
  scene.add(key, key.target)
  // The spotlight on whoever is in front.
  const spot = new SpotLight(0xfff0cc, 2.4, 0, 0.4, 0.55, 0)
  spot.position.set(0, 5.2, R + 0.9)
  spot.target.position.set(0, 0, R)
  scene.add(spot, spot.target)

  // The turntable: a dark disc with a lighter track and a chase of bulbs.
  const turntable = new Group()
  scene.add(turntable)
  const disc = new Mesh(
    new CylinderGeometry(R + 1.05, R + 1.3, 0.32, 28, 1),
    ps1Material({ color: 0x2a0a5a }),
  )
  disc.position.y = -0.16
  const track = new Mesh(
    new RingGeometry(R - 0.62, R + 0.62, 28, 1),
    ps1Material({ color: 0x3c1282 }),
  )
  track.rotation.x = -Math.PI / 2
  track.position.y = 0.004
  turntable.add(disc, track)

  const BULBS = 36
  const bulbs = new InstancedMesh(
    new CylinderGeometry(0.05, 0.05, 0.02, 6, 1),
    ps1Unlit({ color: 0xffffff }),
    BULBS,
  )
  const BULB_COLOURS = [0xffe14d, 0xff4fd8, 0x5ff2ff].map((c) => new Color(c))
  const DIM = new Color(0x3a1670)
  const dummy = new Object3D()
  for (let i = 0; i < BULBS; i++) {
    const a = (i / BULBS) * Math.PI * 2
    dummy.position.set(
      Math.sin(a) * (R + 0.88),
      0.012,
      Math.cos(a) * (R + 0.88),
    )
    dummy.updateMatrix()
    bulbs.setMatrixAt(i, dummy.matrix)
    bulbs.setColorAt(i, DIM)
  }
  turntable.add(bulbs)

  // The pool of light and the beam on the front spot (they don't turn).
  const pool = new Mesh(
    new CircleGeometry(1.0, 16),
    ps1Unlit({ color: 0xffe9b0, transparent: true, opacity: 0.32 }),
  )
  const poolMat = pool.material as MeshBasicMaterial
  poolMat.blending = AdditiveBlending
  poolMat.depthWrite = false
  pool.rotation.x = -Math.PI / 2
  pool.position.set(0, 0.012, R)
  pool.renderOrder = 1

  const coneGeo = new CylinderGeometry(0.1, 1.0, 4.8, 14, 1, true)
  {
    // Brighter near the lamp, fading towards the floor.
    const pos = coneGeo.getAttribute('position')
    const colours = new Float32Array(pos.count * 3)
    for (let i = 0; i < pos.count; i++) {
      const k = 0.25 + 0.75 * ((pos.getY(i) + 2.4) / 4.8)
      colours.set([k, k, k], i * 3)
    }
    coneGeo.setAttribute('color', new BufferAttribute(colours, 3))
  }
  const cone = new Mesh(
    coneGeo,
    ps1Unlit({
      color: 0xfff1c8,
      vertexColors: true,
      transparent: true,
      opacity: 0.08,
      doubleSided: true,
    }),
  )
  const coneMat = cone.material as MeshBasicMaterial
  coneMat.blending = AdditiveBlending
  coneMat.depthWrite = false
  cone.position.set(0, 2.4, R)
  cone.renderOrder = 2
  scene.add(pool, cone)

  // The flat dark silhouette every neighbour is drawn with.
  const SILHOUETTE = 0x12042a
  const silhouette = ps1Patch(
    new MeshBasicMaterial({ color: SILHOUETTE, side: DoubleSide }),
  )
  // A cut-out (a sprite on a card, its shape in the texture's alpha) keeps
  // its shape as a silhouette: same texture and alpha test, the same dark.
  const cutouts = new Map<Material, MeshBasicMaterial>()
  function cutoutFor(o: Object3D) {
    const mesh = o as Mesh
    const m = mesh.material as MeshBasicMaterial
    if (!mesh.isMesh || Array.isArray(m) || !m?.map) return null
    if (!(m.alphaTest > 0) && !o.userData.silhouetteCutout) return null
    let cut = cutouts.get(m)
    if (!cut) {
      cut = ps1Patch(
        new MeshBasicMaterial({
          color: SILHOUETTE,
          map: m.map,
          alphaTest: m.alphaTest > 0 ? m.alphaTest : 0.5,
          side: m.side,
        }),
      )
      // Only the texture's alpha counts: the same flat dark as everyone.
      const snap = cut.onBeforeCompile
      cut.onBeforeCompile = (shader, renderer) => {
        snap.call(cut, shader, renderer)
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <map_fragment>',
          '#ifdef USE_MAP\n  diffuseColor.a *= texture2D( map, vMapUv ).a;\n#endif',
        )
      }
      cut.customProgramCacheKey = () => 'ps1-cutout'
      // Not replaced by the pass's flat override.
      cut.allowOverride = false
      cutouts.set(m, cut)
    }
    return cut
  }

  const slots: Slot[] = CHARACTER_IDS.map((_, i) => {
    const holder = new Group()
    const a = i * SPACING
    holder.position.set(Math.sin(a) * R, 0, Math.cos(a) * R)
    holder.rotation.y = a
    const plate = new Mesh(
      new CircleGeometry(0.82, 6),
      ps1Material({ color: 0x4b1c9e }),
    )
    plate.rotation.x = -Math.PI / 2
    plate.position.y = 0.008
    const blob = new Mesh(
      new CircleGeometry(1, 12),
      ps1Unlit({ color: 0x000000, transparent: true, opacity: 0.45 }),
    )
    ;(blob.material as Material).depthWrite = false
    blob.rotation.x = -Math.PI / 2
    blob.position.y = 0.02
    blob.scale.setScalar(0.6)
    blob.renderOrder = 1
    const fit = new Group()
    holder.add(plate, blob, fit)
    holder.visible = false
    turntable.add(holder)
    return {
      holder,
      fit,
      blob,
      rig: null,
      born: 0,
      settled: false,
      role: 'hidden' as Role,
      lift: 0,
      size: new Vector3(),
      scale: 1,
      hopAt: -1,
    }
  })

  // ───────────── State ─────────────

  let dead = false
  let clock = 0
  let still = false
  let frozen = NaN
  let frames = 0
  let ready = false
  let dragging = false
  /** Ring position in slots (resident `p` is in front), its velocity, and where it's heading. */
  let p = options.initial
  let v = 0
  let goal = options.initial
  let front = mod(Math.round(p), N)
  let selects = 0
  let loaded = 0
  // Layout, in CSS px of the canvas.
  let cw = 1
  let ch = 1
  /** The render size in PS1 pixels. */
  let rw = 1
  let rh = 1
  let pxPerSlot = 200

  // Springy, with a little PS1-menu overshoot; quick and flat for reduced motion.
  const STIFF = reducedMotion ? 900 : 165
  const DAMP = 2 * (reducedMotion ? 1 : 0.6) * Math.sqrt(STIFF)

  function setRole(slot: Slot, role: Role) {
    slot.role = role
    slot.holder.visible = role !== 'hidden'
  }

  /** Puts the shown characters on their render layers (every frame, so late-added parts follow). */
  function layer(slot: Slot) {
    if (!slot.rig) return
    const l = slot.role === 'lit' ? LAYER_LIT : LAYER_SILHOUETTE
    slot.fit.traverse((o) => o.layers.set(l))
  }

  function place(i: number, factory: CharacterFactory) {
    const slot = slots[i]
    let rig: CharacterRig
    try {
      rig = factory({ reducedMotion })
      rig.update(0, 0)
    } catch (err) {
      console.error(`Character "${CHARACTER_IDS[i]}" failed to build`, err)
      settle(i)
      return
    }
    // Everyone at the same scale, centred on their spot; only a character
    // too big for the slot is shrunk to fit it.
    const box = solidBox(rig.root)
    const size = box.getSize(new Vector3())
    let scale = 1
    if (!box.isEmpty()) {
      scale = Math.min(
        1,
        SLOT.h / Math.max(box.max.y, size.y, 0.01),
        SLOT.w / Math.max(size.x, 0.01),
        SLOT.d / Math.max(size.z, 0.01),
      )
      const centre = box.getCenter(new Vector3())
      slot.lift = box.min.y < -0.01 ? -box.min.y * scale : 0
      slot.fit.position.set(-centre.x * scale, slot.lift, -centre.z * scale)
    }
    slot.size.copy(size)
    slot.scale = scale
    slot.fit.scale.setScalar(scale)
    // The shadow blob: under the feet, a little wider than they spread;
    // smaller and fainter the higher someone floats.
    if (!box.isEmpty()) {
      const foot = footprint(rig.root, box)
      const fade = 1 / (1 + foot.air * scale * 1.2)
      const radius = (r: number) =>
        Math.min(0.9, Math.max(0.2, (r * scale + 0.14) * fade))
      slot.blob.scale.set(radius(foot.rx), radius(foot.rz), 1)
      slot.blob.position.x = slot.fit.position.x + foot.x * scale
      slot.blob.position.z = slot.fit.position.z + foot.z * scale
      ;(slot.blob.material as MeshBasicMaterial).opacity =
        0.45 * (0.4 + 0.6 * fade)
    }
    slot.fit.add(rig.root)
    slot.rig = rig
    slot.born = clock
    settle(i)
  }

  function settle(i: number) {
    slots[i].settled = true
    loaded++
    options.requestDraw()
  }

  // Load the front first, then outwards.
  const order: number[] = []
  for (const d of [0, 1, -1, 2, -2, 3, -3]) {
    const i = mod(options.initial + d, N)
    if (!order.includes(i)) order.push(i)
  }
  for (const i of order) {
    CHARACTERS[CHARACTER_IDS[i]]()
      .then((factory) => {
        if (!dead) place(i, factory)
      })
      .catch((err) => {
        if (dead) return
        console.error(`Character "${CHARACTER_IDS[i]}" failed to load`, err)
        settle(i)
      })
  }

  // ───────────── A frame ─────────────

  function roles() {
    for (let i = 0; i < N; i++) {
      const d = Math.abs(shortest(i, p))
      const role: Role = d < 0.5 ? 'lit' : d < 1.5 ? 'silhouette' : 'hidden'
      if (role !== slots[i].role) setRole(slots[i], role)
    }
    const now = mod(Math.round(p), N)
    if (now !== front) {
      front = now
      options.onFront(front)
    }
  }

  function spring(dt: number) {
    if (dragging) return
    if (still) {
      p = goal
      v = 0
      return
    }
    let rest = dt
    while (rest > 1e-6) {
      const h = Math.min(rest, 1 / 240)
      v += (-STIFF * (p - goal) - DAMP * v) * h
      p += v * h
      rest -= h
    }
    if (Math.abs(p - goal) < 1e-4 && Math.abs(v) < 1e-3) {
      p = goal
      v = 0
    }
  }

  /**
   * The front character plays its move (reduced or paused motion: holds
   * still).
   */
  function playSelect() {
    const slot = slots[mod(Math.round(goal), N)]
    if (!slot.rig) return
    selects++
    if (reducedMotion || still) return
    if (slot.rig.select) slot.rig.select()
    else slot.hopAt = clock
    options.requestDraw()
  }

  function animate(dt: number) {
    // Held still, the clock doesn't run (tick), so everyone keeps their pose.
    const t = Number.isNaN(frozen) ? clock : frozen
    const step = Number.isNaN(frozen) && !still ? dt : 0
    for (const slot of slots) {
      if (slot.role === 'hidden' || !slot.rig) continue
      slot.rig.update(Math.max(0, t - slot.born), step)
      // Mid-hop when motion stopped: back on the floor.
      if (still && slot.hopAt >= 0) {
        slot.hopAt = -1
        slot.fit.position.y = slot.lift
      }
      if (slot.hopAt >= 0) {
        const u = (clock - slot.hopAt) / 0.55
        if (u >= 1) slot.hopAt = -1
        slot.fit.position.y =
          slot.lift + (u >= 1 ? 0 : Math.sin(Math.PI * u) * 0.35)
      }
      layer(slot)
    }

    // Bulbs: a slow chase round the turntable.
    const chase = reducedMotion ? 0 : Math.floor(t * 6)
    for (let i = 0; i < BULBS; i++) {
      const on = (i + chase) % 3 === 0
      bulbs.setColorAt(i, on ? BULB_COLOURS[((i / 3) % 3) | 0] : DIM)
    }
    if (bulbs.instanceColor) bulbs.instanceColor.needsUpdate = true

    const pulse = reducedMotion ? 0 : 0.03 * Math.sin(t * 2.1)
    poolMat.opacity = 0.32 + pulse
    coneMat.opacity = 0.08 + pulse * 0.5
  }

  function draw(dt: number) {
    if (dead) return
    roles()
    animate(dt)
    turntable.rotation.y = -p * SPACING

    renderer.clear()

    // Another canvas on the page (the buddy) may have moved the shared
    // snap grid: put ours back.
    PS1_UNIFORMS.uPs1Snap.value.set(rw / 2, rh / 2)

    // Pass 1: the neighbours, flat and dark, minus their glows. They go
    // first so the front character's light cones and glows (which don't
    // write depth) are drawn over them, not hidden behind them.
    const hidden: Object3D[] = []
    const swapped: [Mesh, Mesh['material']][] = []
    for (const slot of slots) {
      if (slot.role !== 'silhouette' || !slot.rig) continue
      slot.fit.traverse((o) => {
        if (o.userData.noSilhouette && o.visible) {
          o.visible = false
          hidden.push(o)
          return
        }
        const cut = cutoutFor(o)
        if (cut) {
          swapped.push([o as Mesh, (o as Mesh).material])
          ;(o as Mesh).material = cut
        }
      })
    }
    if (slots.some((s) => s.role === 'silhouette' && s.rig)) {
      camera.layers.set(LAYER_SILHOUETTE)
      scene.overrideMaterial = silhouette
      renderer.render(scene, camera)
      scene.overrideMaterial = null
    }
    for (const o of hidden) o.visible = true
    for (const [mesh, material] of swapped) mesh.material = material

    // Pass 2: the floor, the lights and the lit character.
    camera.layers.set(0)
    camera.layers.enable(LAYER_LIT)
    renderer.render(scene, camera)
    frames++

    if (!ready && slots[front].settled) {
      ready = true
      options.onReady()
    }
  }

  // ───────────── Layout ─────────────

  function layout(
    w: number,
    h: number,
    cssW: number,
    cssH: number,
    frame: FrameBox,
  ) {
    rw = w
    rh = h
    cw = cssW
    ch = cssH
    renderer.setSize(rw, rh, false)
    // Frame the front character in `frame`, with its neighbours beside it.
    const fw = Math.max(frame.w, 1)
    const fh = Math.max(frame.h, 1)
    const fx = frame.x + fw / 2
    const fy = frame.y + fh / 2
    // Wide frames keep both neighbours in; narrow ones let them peek in from the edges.
    const reach = NEIGHBOUR_X / (fw > fh ? 0.8 : 0.98)
    const unit = Math.max(SPAN / fh, reach / (fw / 2))
    pxPerSlot = NEIGHBOUR_X / unit
    const fullW = 2 * Math.max(fx, cw - fx)
    const fullH = 2 * Math.max(fy, ch - fy)
    camera.aspect = fullW / fullH
    camera.fov = (2 * Math.atan((fullH * unit) / 2 / DIST) * 180) / Math.PI
    camera.setViewOffset(fullW, fullH, fullW / 2 - fx, fullH / 2 - fy, cw, ch)
    camera.updateProjectionMatrix()
  }

  const corner = new Vector3()
  function boxes() {
    const out: ScreenBox[] = []
    camera.updateMatrixWorld()
    for (let i = 0; i < N; i++) {
      const slot = slots[i]
      if (slot.role === 'hidden' || !slot.rig) continue
      const box = solidBox(slot.fit)
      if (box.isEmpty()) continue
      let x0 = Infinity
      let y0 = Infinity
      let x1 = -Infinity
      let y1 = -Infinity
      for (let c = 0; c < 8; c++) {
        corner
          .set(
            c & 1 ? box.max.x : box.min.x,
            c & 2 ? box.max.y : box.min.y,
            c & 4 ? box.max.z : box.min.z,
          )
          .project(camera)
        const x = ((corner.x + 1) / 2) * cw
        const y = ((1 - corner.y) / 2) * ch
        x0 = Math.min(x0, x)
        x1 = Math.max(x1, x)
        y0 = Math.min(y0, y)
        y1 = Math.max(y1, y)
      }
      out.push({ index: i, role: slot.role, x0, y0, x1, y1 })
    }
    return out
  }

  return {
    renderer,
    get p() {
      return p
    },
    set p(value) {
      p = value
    },
    get v() {
      return v
    },
    set v(value) {
      v = value
    },
    get goal() {
      return goal
    },
    set goal(value) {
      goal = value
    },
    get dragging() {
      return dragging
    },
    set dragging(value) {
      dragging = value
    },
    get still() {
      return still
    },
    set still(value) {
      still = value
    },
    get front() {
      return front
    },
    get pxPerSlot() {
      return pxPerSlot
    },
    tick(dt) {
      if (!still) clock += dt
      spring(dt)
      draw(dt)
    },
    draw,
    settleNow() {
      p = goal
      v = 0
      draw(0)
    },
    layout,
    boxes,
    playSelect,
    freeze(t) {
      frozen = t
    },
    state: () => ({ p, target: goal, front, loaded, frames, selects }),
    sizes: () =>
      slots.map((s, i) => ({
        id: CHARACTER_IDS[i],
        w: +s.size.x.toFixed(2),
        h: +s.size.y.toFixed(2),
        d: +s.size.z.toFixed(2),
        scale: +s.scale.toFixed(3),
      })),
    dispose() {
      if (dead) return
      dead = true
      for (const slot of slots) {
        if (!slot.rig) continue
        slot.fit.remove(slot.rig.root)
        slot.rig.dispose()
        slot.rig = null
      }
      bulbs.dispose()
      disposeTree(scene)
      silhouette.dispose()
      // The cut-outs share their textures with the rigs (freed above).
      for (const cut of cutouts.values()) cut.dispose()
      renderer.dispose()
      // (A lost context has nothing left to give back.)
      if (!renderer.getContext().isContextLost()) renderer.forceContextLoss()
    },
  }
}

export function createSelectStage(
  host: HTMLElement,
  options: SelectStageOptions,
): SelectStage {
  const { frame, reducedMotion } = options
  const canvas = document.createElement('canvas')
  canvas.style.cssText =
    'position:absolute;left:0;top:0;display:block;image-rendering:pixelated;image-rendering:crisp-edges'
  canvas.setAttribute('aria-hidden', 'true')

  let dead = false
  let raf = 0
  let last = 0
  let onScreen = true
  let lost = false
  /**
   * Motion paused (the button next to the theme icon): no frame loop at all.
   * Turns, drags, loads and resizes still draw, one frame each, straight away.
   */
  let paused = isMotionPaused()
  /** Something changed that the next frame should show (reduced motion). */
  let pending = true

  const ring = createRing(canvas, {
    initial: options.initial,
    reducedMotion,
    onFront: options.onFront,
    onReady: options.onReady,
    requestDraw: () => {
      pending = true
      if (!raf) ring.draw(0)
    },
  })
  ring.still = paused
  host.appendChild(canvas)

  // ───────────── Loop ─────────────

  function frameLoop(now: number) {
    raf = requestAnimationFrame(frameLoop)
    const dt = last ? Math.min((now - last) / 1000, 0.1) : 1 / 60
    last = now
    // Reduced motion: nothing moves on its own, so a still ring needs no
    // new frame until it turns, is dragged, resized or something loads.
    if (
      reducedMotion &&
      !pending &&
      !ring.dragging &&
      ring.p === ring.goal &&
      ring.v === 0
    ) {
      return
    }
    pending = false
    ring.tick(dt)
  }

  function running() {
    return (
      onScreen &&
      !lost &&
      !paused &&
      document.visibilityState === 'visible' &&
      document.documentElement.dataset.intro !== 'play'
    )
  }

  function sync() {
    if (dead) return
    const run = running()
    if (run && !raf) {
      last = 0
      raf = requestAnimationFrame(frameLoop)
    } else if (!run && raf) {
      cancelAnimationFrame(raf)
      raf = 0
    }
  }

  // ───────────── Layout ─────────────

  function resize() {
    const w = host.clientWidth
    const h = host.clientHeight
    if (!w || !h) return
    const dpr = Math.min(window.devicePixelRatio || 1, 3)
    // A whole number of device pixels per PS1 pixel keeps them crisp.
    const k = Math.max(1, Math.round((h * dpr) / LINES))
    const rw = Math.ceil((w * dpr) / k)
    const rh = Math.ceil((h * dpr) / k)
    const cw = (rw * k) / dpr
    const ch = (rh * k) / dpr
    canvas.style.width = `${cw}px`
    canvas.style.height = `${ch}px`
    const hr = host.getBoundingClientRect()
    const fr = frame.getBoundingClientRect()
    ring.layout(rw, rh, cw, ch, {
      x: fr.left - hr.left,
      y: fr.top - hr.top,
      w: fr.width,
      h: fr.height,
    })
    pending = true
    // Draw now, loop or not: resizing the canvas has just wiped it, and the
    // loop's next frame comes after this one is painted, so a window that
    // keeps changing size (the about select widening as the info hides)
    // would otherwise show an empty scene all the way.
    ring.draw(0)
  }

  // ───────────── Pointer: click a silhouette, drag ─────────────

  /** The character under the pointer, if any (the front one wins where they overlap). */
  function hit(clientX: number, clientY: number) {
    const r = canvas.getBoundingClientRect()
    const x = clientX - r.left
    const y = clientY - r.top
    const pad = 10
    const shown = ring.boxes()
    const inside = (b: ScreenBox) =>
      x >= b.x0 - pad && x <= b.x1 + pad && y >= b.y0 - pad && y <= b.y1 + pad
    // The front character covers its neighbours where they overlap.
    return (
      shown.find((b) => b.role === 'lit' && inside(b)) ??
      shown.find((b) => b.role === 'silhouette' && inside(b)) ??
      null
    )
  }

  let press: {
    id: number
    x: number
    y: number
    p: number
  } | null = null
  let dragV = 0
  let lastMoveAt = 0

  const onDown = (e: PointerEvent) => {
    if (e.button !== 0 || press) return
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, p: ring.p }
    dragV = 0
    lastMoveAt = e.timeStamp
  }
  const onMove = (e: PointerEvent) => {
    if (!press) {
      if (e.pointerType === 'mouse')
        host.style.cursor = hit(e.clientX, e.clientY) ? 'pointer' : ''
      return
    }
    if (e.pointerId !== press.id) return
    const dx = e.clientX - press.x
    const dy = e.clientY - press.y
    if (!ring.dragging) {
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy)) return
      ring.dragging = true
      host.style.cursor = 'grabbing'
      try {
        host.setPointerCapture(e.pointerId)
      } catch {}
    }
    // Dragging left pulls the next resident in from the right.
    const next = press.p - dx / (ring.pxPerSlot * 0.9)
    const dts = Math.max((e.timeStamp - lastMoveAt) / 1000, 1 / 240)
    dragV = dragV * 0.6 + ((next - ring.p) / dts) * 0.4
    lastMoveAt = e.timeStamp
    ring.p = next
    ring.v = 0
    if (!raf) ring.draw(0)
  }
  const release = (e: PointerEvent, cancelled: boolean) => {
    if (!press || e.pointerId !== press.id) return
    const start = press
    press = null
    if (ring.dragging) {
      ring.dragging = false
      host.style.cursor = ''
      // Land on the nearest resident; a quick flick that hasn't got past
      // anyone yet still moves one along.
      const fling = e.timeStamp - lastMoveAt < 80 ? dragV : 0
      const from = Math.round(start.p)
      const dir = Math.sign(fling)
      let to = Math.round(ring.p)
      if (Math.abs(fling) > 1.5 && (to - from) * dir <= 0) to = from + dir
      ring.goal = Math.max(from - 3, Math.min(from + 3, to))
      ring.v = reducedMotion ? 0 : Math.max(-4, Math.min(4, fling * 0.3))
      if (!raf) ring.settleNow()
      return
    }
    if (cancelled) return
    const b = hit(e.clientX, e.clientY)
    if (!b) return
    if (b.role === 'lit') options.onActivate?.()
    else stage.turnTo(b.index)
  }
  const onUp = (e: PointerEvent) => release(e, false)
  const onCancel = (e: PointerEvent) => release(e, true)
  const onLeave = () => {
    if (!press) host.style.cursor = ''
  }
  host.addEventListener('pointerdown', onDown)
  host.addEventListener('pointermove', onMove)
  host.addEventListener('pointerup', onUp)
  host.addEventListener('pointercancel', onCancel)
  host.addEventListener('pointerleave', onLeave)

  // ───────────── Watchers ─────────────

  const resizeObserver = new ResizeObserver(resize)
  resizeObserver.observe(host)
  resizeObserver.observe(frame)
  resize()

  const intersection = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting
    sync()
  })
  intersection.observe(host)
  const onVisibility = () => sync()
  document.addEventListener('visibilitychange', onVisibility)
  // The first-visit intro covers the page: wait for it.
  const introObserver = new MutationObserver(sync)
  introObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-intro'],
  })

  const onContextLost = (e: Event) => {
    e.preventDefault()
    lost = true
    sync()
    options.onLost()
  }
  canvas.addEventListener('webglcontextlost', onContextLost)

  // Paused: land any turn and hold this pose. Played again: carry on.
  const unsubscribeMotion = subscribeMotion(() => {
    const now = isMotionPaused()
    if (now === paused || dead) return
    paused = now
    ring.still = now
    sync()
    if (paused && !lost) ring.settleNow()
  })

  if (process.env.NODE_ENV !== 'production') {
    window.__select = {
      state: ring.state,
      freeze: (t) => {
        ring.freeze(t)
        pending = true
        if (!raf) ring.draw(0)
      },
      settle: () => ring.settleNow(),
      select: () => stage.select(),
      boxes: () => {
        const r = canvas.getBoundingClientRect()
        return ring.boxes().map((b) => ({
          index: b.index,
          role: b.role,
          x: Math.round(r.left + b.x0),
          y: Math.round(r.top + b.y0),
          w: Math.round(b.x1 - b.x0),
          h: Math.round(b.y1 - b.y0),
        }))
      },
      sizes: ring.sizes,
    }
  }

  sync()

  const stage: SelectStage = {
    step(delta) {
      ring.goal = Math.round(ring.goal) + delta
      if (!raf) ring.settleNow()
    },
    turnTo(index) {
      ring.goal = Math.round(ring.goal) + shortest(index, ring.goal)
      if (!raf) ring.settleNow()
    },
    select: () => ring.playSelect(),
    dispose() {
      if (dead) return
      dead = true
      cancelAnimationFrame(raf)
      raf = 0
      resizeObserver.disconnect()
      intersection.disconnect()
      introObserver.disconnect()
      unsubscribeMotion()
      document.removeEventListener('visibilitychange', onVisibility)
      canvas.removeEventListener('webglcontextlost', onContextLost)
      host.removeEventListener('pointerdown', onDown)
      host.removeEventListener('pointermove', onMove)
      host.removeEventListener('pointerup', onUp)
      host.removeEventListener('pointercancel', onCancel)
      host.removeEventListener('pointerleave', onLeave)
      host.style.cursor = ''
      ring.dispose()
      canvas.remove()
      if (window.__select) delete window.__select
    },
  }
  return stage
}

/* ───────────────────────── Embedded (offscreen) ───────────────────────── */

export interface OffscreenSelectStageOptions {
  /** Render size in PS1 pixels. */
  width: number
  height: number
  /** The box (in those pixels) the front character is framed in. */
  frame: FrameBox
  /** Who starts in front (index in CHARACTER_IDS). */
  initial: number
  reducedMotion: boolean
  /** A different resident has come to the front (also while turning). */
  onFront?(index: number): void
  /** The front character has been drawn for the first time. */
  onReady?(): void
  /** The GPU let go of the canvas. */
  onLost?(): void
}

/**
 * The same select, drawn into a canvas that isn't on the page (the wall's
 * "About" tile copies it into its own texture). Nothing runs by itself:
 * the owner calls `render()` for every frame it wants, and turning only
 * moves on when it does. Pointer input is the owner's business too.
 */
export interface OffscreenSelectStage extends SelectStage {
  /** What `render()` draws into; read it straight after (no preserved buffer). */
  readonly canvas: HTMLCanvasElement
  /** Who is in front (index in CHARACTER_IDS). */
  readonly front: number
  /** Still turning towards the last step(). */
  readonly turning: boolean
  /** A character arrived or a move started since the last render(). */
  readonly dirty: boolean
  /** Advance `dt` seconds (turn, idle loops, moves) and draw. */
  render(dt: number): void
  /** Hold still (motion paused or reduced): see Ring.still. Marks it dirty. */
  setStill(still: boolean): void
}

export function createOffscreenSelectStage(
  options: OffscreenSelectStageOptions,
): OffscreenSelectStage {
  const canvas = document.createElement('canvas')
  let dirty = true
  let dead = false
  const ring = createRing(canvas, {
    initial: options.initial,
    reducedMotion: options.reducedMotion,
    lowPower: true,
    onFront: (i) => options.onFront?.(i),
    onReady: () => options.onReady?.(),
    requestDraw: () => {
      dirty = true
    },
  })
  const { width, height } = options
  ring.layout(width, height, width, height, options.frame)

  const onContextLost = (e: Event) => {
    e.preventDefault()
    options.onLost?.()
  }
  canvas.addEventListener('webglcontextlost', onContextLost)

  return {
    canvas,
    get front() {
      return ring.front
    },
    get turning() {
      return ring.p !== ring.goal
    },
    get dirty() {
      return dirty
    },
    render(dt) {
      if (dead) return
      dirty = false
      ring.tick(dt)
    },
    setStill(still) {
      if (still === ring.still) return
      ring.still = still
      dirty = true
    },
    step(delta) {
      ring.goal = Math.round(ring.goal) + delta
      dirty = true
    },
    turnTo(index) {
      ring.goal = Math.round(ring.goal) + shortest(index, ring.goal)
      dirty = true
    },
    select: () => ring.playSelect(),
    dispose() {
      if (dead) return
      dead = true
      canvas.removeEventListener('webglcontextlost', onContextLost)
      ring.dispose()
      canvas.width = canvas.height = 1
    },
  }
}
