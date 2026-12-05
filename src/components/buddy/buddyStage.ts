/**
 * The buddy's little 3D view: the chosen resident idling on a transparent
 * canvas, in the select's clean PS1/N64 look (low resolution, crisp
 * pixels, snapped vertices, smooth shading). One small WebGL context, at
 * most 30 frames a second, nothing while the tab is hidden, the canvas is
 * off screen or the first-visit intro plays; reduced or paused motion draws
 * one still pose (pausing holds the one it's in; played again, it carries
 * on). The 404 page shows its secret clown with it too, bigger.
 *
 * Loaded with a dynamic import, with only that one character's module.
 */

import {
  AmbientLight,
  CircleGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  type Material,
  Mesh,
  type MeshBasicMaterial,
  type Object3D,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three'
import { motionAllowed, subscribeMotion } from '@/lib/motion'
import { solidBox } from '@/components/select/bounds'
import { CHARACTERS } from '@/components/select/characters'
import { PS1_UNIFORMS, disposeTree, ps1Unlit } from '@/components/select/ps1'
import type { BuddyId, CharacterRig } from '@/components/select/types'

export interface BuddyStage {
  /** Play the character's move (or a hop). */
  greet(): void
  /** Development: deterministic control for screenshots. */
  debug: {
    /** Hold the idle loop at `t` seconds (NaN: run in real time again). */
    freeze(t: number): void
    /** Turn the figure (radians, 0 faces the camera). */
    yaw(rad: number): void
    /** Draw it as a flat dark silhouette. */
    silhouette(on: boolean): void
    /** Triangles in the character. */
    triangles(): number
    /** Frames drawn so far. */
    frames(): number
  }
  dispose(): void
}

export interface BuddyStageOptions {
  id: BuddyId
  reducedMotion: boolean
  /** Play the move once it has loaded (it was just picked). */
  greet: boolean
  /** Drawn for the first time. */
  onReady(): void
  /** No WebGL after all, or the GPU let go: hide the buddy. */
  onLost(): void
  /** About how many lines tall the PS1 picture is (120: the buddy's). */
  lines?: number
  /** How much of the picture the character fills at rest, 0–1 (0.86). */
  fill?: number
  /** Turned this far (radians) from facing the camera (a slight three-quarter view). */
  yaw?: number
}

const FPS = 30
const ELEVATION = 0.16
const FOV = 26

export function createBuddyStage(
  host: HTMLElement,
  options: BuddyStageOptions,
): BuddyStage {
  const { reducedMotion } = options
  const LINES = options.lines ?? 120
  const FILL = options.fill ?? 0.86
  const canvas = document.createElement('canvas')
  canvas.style.cssText =
    'position:absolute;inset:0;width:100%;height:100%;display:block;image-rendering:pixelated;image-rendering:crisp-edges'
  canvas.setAttribute('aria-hidden', 'true')
  const renderer = new WebGLRenderer({
    canvas,
    antialias: false,
    alpha: true,
    premultipliedAlpha: true,
    stencil: false,
    powerPreference: 'low-power',
  })
  renderer.setPixelRatio(1)
  renderer.setClearColor(0x000000, 0)
  host.appendChild(canvas)

  const scene = new Scene()
  // The select's lights: a lavender sky, a deep purple bounce, a key light.
  scene.add(new HemisphereLight(0xe8dcff, 0x2a0b4d, 1.5))
  scene.add(new AmbientLight(0xffffff, 0.3))
  const key = new DirectionalLight(0xffffff, 2.0)
  key.position.set(2, 4, 3)
  scene.add(key)
  const camera = new PerspectiveCamera(FOV, 1, 0.05, 60)

  const turn = new Group()
  turn.rotation.y = options.yaw ?? 0.32
  scene.add(turn)
  // A soft shadow on the ground, smaller the higher someone floats.
  const blob = new Mesh(
    new CircleGeometry(1, 12),
    ps1Unlit({ color: 0x000000, transparent: true, opacity: 0.28 }),
  )
  ;(blob.material as Material).depthWrite = false
  blob.rotation.x = -Math.PI / 2
  blob.position.y = 0.01
  blob.renderOrder = 1
  blob.visible = false
  scene.add(blob)

  let rig: CharacterRig | null = null
  let dead = false
  let raf = 0
  let last = 0
  let clock = 0
  let ready = false
  let lost = false
  let hopAt = -1
  let rw = 1
  let rh = 1
  let onScreen = true
  let frozen = NaN
  let silhouette = false
  let drawn = 0
  const shadowMat = ps1Unlit({ color: 0x14052b })

  function frame() {
    if (!rig) return
    // What to keep in the picture: the body, plus some of its glow or
    // beam above it (Visionaer's beam), not all of it.
    const solid = solidBox(turn)
    if (solid.isEmpty()) return
    const all = solidBox(turn, true)
    const size = solid.getSize(new Vector3())
    const extra = Math.max(size.x, size.y) * 0.45
    solid.max.y = Math.max(
      solid.max.y,
      Math.min(all.max.y, solid.max.y + extra),
    )
    const centre = solid.getCenter(new Vector3())
    const full = solid.getSize(new Vector3())
    // Start from the box's bounding sphere, then pull in (or back) until
    // the box's corners just fill the picture.
    const radius = Math.max(0.2, full.length() / 2)
    let dist = radius / Math.sin(((FOV / 2) * Math.PI) / 180)
    const corner = new Vector3()
    const place = () => {
      camera.position.set(
        centre.x,
        centre.y + dist * Math.sin(ELEVATION),
        centre.z + dist * Math.cos(ELEVATION),
      )
      camera.lookAt(centre)
      camera.near = Math.max(0.05, dist - radius * 2)
      camera.far = dist + radius * 4
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
    }
    for (let i = 0; i < 4; i++) {
      place()
      let reach = 0
      for (let c = 0; c < 8; c++) {
        corner
          .set(
            c & 1 ? solid.max.x : solid.min.x,
            c & 2 ? solid.max.y : solid.min.y,
            c & 4 ? solid.max.z : solid.min.z,
          )
          .project(camera)
        reach = Math.max(reach, Math.abs(corner.x), Math.abs(corner.y))
      }
      // A little room round the edge for the idle loop to move in.
      dist *= reach / FILL
    }
    place()

    const air = Math.max(0, solid.min.y)
    const fade = 1 / (1 + air * 1.4)
    blob.visible = true
    blob.position.set(centre.x, 0.01, centre.z)
    blob.scale.set(
      Math.max(0.15, (size.x / 2 + 0.1) * fade),
      Math.max(0.12, (size.z / 2 + 0.08) * fade),
      1,
    )
    ;(blob.material as MeshBasicMaterial).opacity = 0.28 * (0.4 + 0.6 * fade)
  }

  function draw() {
    if (lost) return
    // The select on /about shares the snap grid: set ours each time.
    PS1_UNIFORMS.uPs1Snap.value.set(rw / 2, rh / 2)
    if (silhouette && rig) {
      // (Development only: a flat dark cut-out, glows hidden.)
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

  function step(dt: number) {
    if (!rig) return
    if (Number.isNaN(frozen)) clock += dt
    else {
      clock = frozen
      dt = 0
    }
    rig.update(clock, dt)
    if (hopAt >= 0) {
      const u = (clock - hopAt) / 0.5
      if (u >= 1) hopAt = -1
      rig.root.position.y = u >= 1 ? 0 : Math.sin(Math.PI * u) * 0.25
    }
  }

  function loop(now: number) {
    raf = requestAnimationFrame(loop)
    if (last && now - last < 1000 / FPS - 2) return
    const dt = last ? Math.min((now - last) / 1000, 0.1) : 1 / FPS
    last = now
    step(dt)
    draw()
  }

  function running() {
    return (
      !!rig &&
      !reducedMotion &&
      motionAllowed() &&
      !lost &&
      onScreen &&
      document.visibilityState === 'visible' &&
      !document.documentElement.dataset.intro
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

  function resize() {
    const w = host.clientWidth
    const h = host.clientHeight
    if (!w || !h) return
    const dpr = Math.min(window.devicePixelRatio || 1, 3)
    // A whole number of device pixels per PS1 pixel keeps them crisp.
    const k = Math.max(1, Math.round((h * dpr) / LINES))
    rw = Math.ceil((w * dpr) / k)
    rh = Math.ceil((h * dpr) / k)
    renderer.setSize(rw, rh, false)
    camera.aspect = rw / rh
    camera.updateProjectionMatrix()
    if (!raf) draw()
  }

  CHARACTERS[options.id]()
    .then((factory) => {
      if (dead) return
      rig = factory({ reducedMotion })
      rig.update(0, 0)
      turn.add(rig.root)
      frame()
      if (options.greet) stage.greet()
      resize()
      draw()
      sync()
    })
    .catch((err) => {
      if (dead) return
      console.error(`Buddy "${options.id}" failed to load`, err)
      options.onLost()
    })

  const resizeObserver = new ResizeObserver(resize)
  resizeObserver.observe(host)
  // (The buddy is always on screen; the 404's clown can be scrolled away.)
  const visibleObserver = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting
    sync()
  })
  visibleObserver.observe(host)
  const onVisibility = () => sync()
  document.addEventListener('visibilitychange', onVisibility)
  const introObserver = new MutationObserver(sync)
  introObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-intro'],
  })
  const unsubscribeMotion = subscribeMotion(() => {
    // Stopped mid-hop: back on the ground for the still pose.
    if (!motionAllowed() && rig && hopAt >= 0) {
      hopAt = -1
      rig.root.position.y = 0
      draw()
    }
    sync()
  })
  const onContextLost = (e: Event) => {
    e.preventDefault()
    lost = true
    sync()
    options.onLost()
  }
  canvas.addEventListener('webglcontextlost', onContextLost)
  resize()

  /** Draw the current pose now (nothing is running to do it). */
  const redraw = () => {
    if (!rig) return
    step(0)
    draw()
  }

  const stage: BuddyStage = {
    greet() {
      if (!rig || reducedMotion || !motionAllowed()) return
      if (rig.select) rig.select()
      else hopAt = clock
    },
    debug: {
      freeze(t) {
        frozen = t
        redraw()
      },
      yaw(rad) {
        turn.rotation.y = rad
        redraw()
      },
      silhouette(on) {
        silhouette = on
        redraw()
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
    },
    dispose() {
      if (dead) return
      dead = true
      cancelAnimationFrame(raf)
      raf = 0
      resizeObserver.disconnect()
      visibleObserver.disconnect()
      introObserver.disconnect()
      unsubscribeMotion()
      document.removeEventListener('visibilitychange', onVisibility)
      canvas.removeEventListener('webglcontextlost', onContextLost)
      if (rig) {
        turn.remove(rig.root)
        rig.dispose()
        rig = null
      }
      disposeTree(scene)
      shadowMat.dispose()
      renderer.dispose()
      // (A lost context has nothing left to give back.)
      if (!lost) renderer.forceContextLoss()
      canvas.remove()
    },
  }
  return stage
}
