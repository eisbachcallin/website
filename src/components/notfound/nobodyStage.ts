/**
 * The 404's secret select screen in three.js: Nobody alone on the about
 * select's turntable (select/stage.ts), under its spotlight, the other
 * plates round the ring empty. The same PS1 look, kept clean: about 320
 * lines drawn straight onto a canvas that small, scaled up by a whole
 * number of device pixels with crisp edges, vertices snapped to that grid.
 *
 * Drag him to turn him round (he turns back when let go); a click on him
 * selects, like the Select button. Loaded with a dynamic import (with only
 * his model), after the page has painted. Renders only while on screen,
 * the tab visible and the first-visit intro gone; reduced or paused motion
 * draws one still pose and redraws only when something changes.
 */

import {
  AdditiveBlending,
  AmbientLight,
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
import { isMotionPaused, motionAllowed, subscribeMotion } from '@/lib/motion'
import { solidBox } from '@/components/select/bounds'
import { CHARACTERS } from '@/components/select/characters'
import {
  PS1_UNIFORMS,
  disposeTree,
  ps1Material,
  ps1Patch,
  ps1Unlit,
} from '@/components/select/ps1'
import { SECRET_ID, type CharacterRig } from '@/components/select/types'

export interface NobodyStage {
  /** His move (nothing while motion is reduced or paused). */
  select(): void
  /** Development: deterministic control for screenshots. */
  debug: {
    /** Hold the idle loop at `t` seconds (NaN: run in real time again). */
    freeze(t: number): void
    /** Turn him (radians, 0 faces the camera; NaN: back to his own angle). */
    yaw(rad: number): void
    /** Draw him as a flat dark silhouette. */
    silhouette(on: boolean): void
    /** Triangles in the character. */
    triangles(): number
    /** Frames drawn so far. */
    frames(): number
    /** His screen box (CSS px, page coordinates). */
    box(): { x: number; y: number; w: number; h: number } | null
  }
  dispose(): void
}

export interface NobodyStageOptions {
  /** The box (over the canvas host) he is framed in. */
  frame: HTMLElement
  reducedMotion: boolean
  /** Drawn for the first time. */
  onReady(): void
  /** No WebGL after all, or the GPU let go: show the text only. */
  onLost(): void
  /** He was clicked or tapped (not dragged). */
  onActivate(): void
}

/** About how many lines the PS1 draws (the about select's). */
const LINES = 320
const DIST = 7.5
const ELEVATION = 0.17
/**
 * The world-space span the frame shows: the plate to the top of his afro.
 * (Mid-kickflip he jumps up into the eyebrow's band: the canvas fills the
 * whole scene.)
 */
const LOOK_Y = 1.02
const SPAN = 2.3
/** Sideways room either side of him (arms out, the board). */
const HALF_W = 1.05
/** The about select's turntable: its radius and its seven plates. */
const R = 2.3
const PLATES = 7
/** Turned a little, the board's nose toward you. */
const YAW = 0.42

export function createNobodyStage(
  host: HTMLElement,
  options: NobodyStageOptions,
): NobodyStage {
  const { frame, reducedMotion } = options
  const canvas = document.createElement('canvas')
  canvas.style.cssText =
    'position:absolute;left:0;top:0;display:block;image-rendering:pixelated;image-rendering:crisp-edges'
  canvas.setAttribute('aria-hidden', 'true')
  const renderer = new WebGLRenderer({
    canvas,
    antialias: false,
    alpha: true,
    premultipliedAlpha: true,
    stencil: false,
  })
  renderer.setPixelRatio(1)
  renderer.setClearColor(0x000000, 0)
  host.appendChild(canvas)

  // ───────────── Scene (the about select's, one plate lit) ─────────────

  const scene = new Scene()
  scene.fog = new Fog(0x2c0b5e, DIST + 1.2, DIST + 9)
  const camera = new PerspectiveCamera(32, 1, 0.1, 60)
  const look = new Vector3(0, LOOK_Y, 0)
  camera.position.set(
    0,
    LOOK_Y + DIST * Math.sin(ELEVATION),
    DIST * Math.cos(ELEVATION),
  )
  camera.lookAt(look)
  scene.add(new HemisphereLight(0xe8dcff, 0x2a0b4d, 1.5))
  scene.add(new AmbientLight(0xffffff, 0.22))
  const key = new DirectionalLight(0xffffff, 2.0)
  key.position.set(2, 4 + LOOK_Y, 3)
  key.target.position.copy(look)
  scene.add(key, key.target)
  const spot = new SpotLight(0xfff0cc, 2.4, 0, 0.4, 0.55, 0)
  spot.position.set(0, 5.2, 0.9)
  spot.target.position.set(0, 0, 0)
  scene.add(spot, spot.target)

  // The turntable, its front plate under him; the others stand empty.
  const turntable = new Group()
  turntable.position.z = -R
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
  const plateGeo = new CircleGeometry(0.82, 6)
  const plateMat = ps1Material({ color: 0x4b1c9e })
  for (let i = 0; i < PLATES; i++) {
    const a = (i / PLATES) * Math.PI * 2
    const plate = new Mesh(plateGeo, plateMat)
    plate.rotation.set(-Math.PI / 2, 0, a)
    plate.position.set(Math.sin(a) * R, 0.008, Math.cos(a) * R)
    turntable.add(plate)
  }

  const BULBS = 36
  const bulbs = new InstancedMesh(
    new CylinderGeometry(0.05, 0.05, 0.02, 6, 1),
    ps1Unlit({ color: 0xffffff }),
    BULBS,
  )
  const BULB_COLOURS = [0xffe14d, 0xff4fd8, 0x5ff2ff].map((c) => new Color(c))
  const DIM = new Color(0x3a1670)
  {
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
  }
  turntable.add(bulbs)

  // The pool of light and the beam on him.
  const pool = new Mesh(
    new CircleGeometry(1.0, 16),
    ps1Unlit({ color: 0xffe9b0, transparent: true, opacity: 0.32 }),
  )
  const poolMat = pool.material as MeshBasicMaterial
  poolMat.blending = AdditiveBlending
  poolMat.depthWrite = false
  pool.rotation.x = -Math.PI / 2
  pool.position.y = 0.012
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
  cone.position.y = 2.4
  cone.renderOrder = 2
  scene.add(pool, cone)

  // His shadow: under the board, smaller and fainter the higher he jumps.
  const blob = new Mesh(
    new CircleGeometry(1, 12),
    ps1Unlit({ color: 0x000000, transparent: true, opacity: 0.45 }),
  )
  const blobMat = blob.material as MeshBasicMaterial
  blobMat.depthWrite = false
  blob.rotation.x = -Math.PI / 2
  blob.position.y = 0.02
  blob.renderOrder = 1
  scene.add(blob)

  const turn = new Group()
  turn.rotation.y = YAW
  scene.add(turn)
  const shadowMat = ps1Patch(
    new MeshBasicMaterial({ color: 0x12042a, side: DoubleSide }),
  )

  // ───────────── State ─────────────

  let rig: CharacterRig | null = null
  let dead = false
  let lost = false
  let ready = false
  let raf = 0
  let last = 0
  let clock = 0
  let frozen = NaN
  let onScreen = true
  /** Motion paused (the site's button): no loop, the pose held. */
  let paused = isMotionPaused()
  /** A redraw is due (reduced motion only draws when something changed). */
  let pending = true
  let silhouette = false
  let drawn = 0
  /** Turned by hand; springs back to YAW when let go. */
  let yaw = YAW
  let held = false
  let fixedYaw = NaN
  let rw = 1
  let rh = 1
  let cw = 1
  let ch = 1
  const still = () => reducedMotion || paused

  function shade() {
    const box = solidBox(turn)
    if (box.isEmpty()) return
    const air = Math.max(0, box.min.y - 0.12)
    const fade = 1 / (1 + air * 2.2)
    const c = box.getCenter(new Vector3())
    blob.position.x = c.x
    blob.position.z = c.z
    blob.scale.set(0.62 * fade + 0.1, 0.3 * fade + 0.06, 1)
    blobMat.opacity = 0.45 * (0.35 + 0.65 * fade)
  }

  function animate(dt: number) {
    const t = Number.isNaN(frozen) ? clock : frozen
    if (rig) rig.update(t, Number.isNaN(frozen) && !still() ? dt : 0)
    // Bulbs: a slow chase round the turntable.
    const chase = still() ? 0 : Math.floor(t * 6)
    for (let i = 0; i < BULBS; i++) {
      const on = (i + chase) % 3 === 0
      bulbs.setColorAt(i, on ? BULB_COLOURS[((i / 3) % 3) | 0] : DIM)
    }
    if (bulbs.instanceColor) bulbs.instanceColor.needsUpdate = true
    const pulse = still() ? 0 : 0.03 * Math.sin(t * 2.1)
    poolMat.opacity = 0.32 + pulse
    coneMat.opacity = 0.08 + pulse * 0.5
    // Let go: he turns back to face you.
    if (!held) {
      yaw =
        still() || dt === 0 ? YAW : yaw + (YAW - yaw) * (1 - Math.exp(-dt * 7))
    }
    turn.rotation.y = Number.isNaN(fixedYaw) ? yaw : fixedYaw
    shade()
  }

  function draw(dt: number) {
    if (dead || lost) return
    animate(dt)
    // The buddy shares the snap grid: put ours back.
    PS1_UNIFORMS.uPs1Snap.value.set(rw / 2, rh / 2)
    if (silhouette && rig) {
      // (Development only: a flat dark cut-out.)
      const swapped: [Mesh, Mesh['material']][] = []
      const hidden: Object3D[] = []
      rig.root.traverse((o) => {
        if (o.userData.noSilhouette && o.visible) {
          o.visible = false
          hidden.push(o)
        } else if ((o as Mesh).isMesh) {
          swapped.push([o as Mesh, (o as Mesh).material])
          ;(o as Mesh).material = shadowMat
        }
      })
      renderer.render(scene, camera)
      for (const o of hidden) o.visible = true
      for (const [m, material] of swapped) m.material = material
    } else renderer.render(scene, camera)
    drawn++
    if (!ready && rig) {
      ready = true
      options.onReady()
    }
  }

  /** Draw now if nothing is running to do it. */
  function request() {
    pending = true
    if (!raf) draw(0)
  }

  function loop(now: number) {
    raf = requestAnimationFrame(loop)
    const dt = last ? Math.min((now - last) / 1000, 0.1) : 1 / 60
    last = now
    // Reduced motion: nothing moves by itself, so only draw changes.
    if (reducedMotion && !pending && !held && yaw === YAW) return
    pending = false
    if (Number.isNaN(frozen) && !still()) clock += dt
    draw(dt)
  }

  function running() {
    return (
      !!rig &&
      !dead &&
      !lost &&
      !paused &&
      onScreen &&
      document.visibilityState === 'visible' &&
      document.documentElement.dataset.intro !== 'play'
    )
  }

  function sync() {
    if (dead) return
    const run = running()
    if (run && !raf) {
      last = 0
      raf = requestAnimationFrame(loop)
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
    rw = Math.ceil((w * dpr) / k)
    rh = Math.ceil((h * dpr) / k)
    cw = (rw * k) / dpr
    ch = (rh * k) / dpr
    canvas.style.width = `${cw}px`
    canvas.style.height = `${ch}px`
    renderer.setSize(rw, rh, false)
    // Frame him in `frame`.
    const hr = host.getBoundingClientRect()
    const fr = frame.getBoundingClientRect()
    const fw = Math.max(fr.width, 1)
    const fh = Math.max(fr.height, 1)
    const fx = fr.left - hr.left + fw / 2
    const fy = fr.top - hr.top + fh / 2
    const unit = Math.max(SPAN / fh, HALF_W / (fw / 2))
    const fullW = 2 * Math.max(fx, cw - fx)
    const fullH = 2 * Math.max(fy, ch - fy)
    camera.aspect = fullW / fullH
    camera.fov = (2 * Math.atan((fullH * unit) / 2 / DIST) * 180) / Math.PI
    camera.setViewOffset(fullW, fullH, fullW / 2 - fx, fullH / 2 - fy, cw, ch)
    camera.updateProjectionMatrix()
    request()
  }

  /** His screen box, in CSS px of the canvas. */
  const corner = new Vector3()
  function screenBox() {
    if (!rig) return null
    const box = solidBox(turn)
    if (box.isEmpty()) return null
    camera.updateMatrixWorld()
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
    return { x0, y0, x1, y1 }
  }

  // ───────────── Pointer: drag to turn him, click to select ─────────────

  let press: { id: number; x: number; y: number; yaw: number } | null = null
  const over = (clientX: number, clientY: number) => {
    const b = screenBox()
    if (!b) return false
    const r = canvas.getBoundingClientRect()
    const x = clientX - r.left
    const y = clientY - r.top
    const pad = 12
    return (
      x >= b.x0 - pad && x <= b.x1 + pad && y >= b.y0 - pad && y <= b.y1 + pad
    )
  }
  const onDown = (e: PointerEvent) => {
    if (e.button !== 0 || press) return
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, yaw }
  }
  const onMove = (e: PointerEvent) => {
    if (!press) {
      if (e.pointerType === 'mouse')
        host.style.cursor = over(e.clientX, e.clientY) ? 'pointer' : ''
      return
    }
    if (e.pointerId !== press.id) return
    const dx = e.clientX - press.x
    const dy = e.clientY - press.y
    if (!held) {
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy)) return
      held = true
      host.style.cursor = 'grabbing'
      try {
        host.setPointerCapture(e.pointerId)
      } catch {}
    }
    yaw = press.yaw + dx * 0.012
    request()
  }
  const release = (e: PointerEvent, cancelled: boolean) => {
    if (!press || e.pointerId !== press.id) return
    const start = press
    press = null
    if (held) {
      held = false
      host.style.cursor = ''
      request()
      return
    }
    if (cancelled) return
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) < 8)
      if (over(e.clientX, e.clientY)) options.onActivate()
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
  // Paused: hold this pose (turned back to face you). Played again: carry on.
  const unsubscribeMotion = subscribeMotion(() => {
    const now = isMotionPaused()
    if (now === paused || dead) return
    paused = now
    sync()
    if (paused) request()
  })

  CHARACTERS[SECRET_ID]()
    .then((factory) => {
      if (dead) return
      rig = factory({ reducedMotion })
      rig.update(0, 0)
      turn.add(rig.root)
      resize()
      request()
      sync()
    })
    .catch((err) => {
      if (dead) return
      console.error(`"${SECRET_ID}" failed to load`, err)
      options.onLost()
    })
  resize()

  return {
    select() {
      if (!rig || reducedMotion || !motionAllowed()) return
      rig.select?.()
      request()
    },
    // (Each draws straight away, so a script's steps land in order.)
    debug: {
      freeze(t) {
        frozen = t
        draw(0)
      },
      yaw(rad) {
        fixedYaw = rad
        draw(0)
      },
      silhouette(on) {
        silhouette = on
        draw(0)
      },
      triangles() {
        let tris = 0
        rig?.root.traverse((o) => {
          const g = (o as Mesh).geometry
          if (g)
            tris += (g.index ? g.index.count : g.attributes.position.count) / 3
        })
        return Math.round(tris)
      },
      frames: () => drawn,
      box() {
        const b = screenBox()
        if (!b) return null
        const r = canvas.getBoundingClientRect()
        return {
          x: Math.round(r.left + b.x0),
          y: Math.round(r.top + b.y0),
          w: Math.round(b.x1 - b.x0),
          h: Math.round(b.y1 - b.y0),
        }
      },
    },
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
      if (rig) {
        turn.remove(rig.root)
        rig.dispose()
        rig = null
      }
      bulbs.dispose()
      disposeTree(scene)
      shadowMat.dispose()
      renderer.dispose()
      // (A lost context has nothing left to give back.)
      if (!lost) renderer.forceContextLoss()
      canvas.remove()
    },
  }
}
