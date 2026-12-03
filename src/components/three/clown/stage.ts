/**
 * The 404 stage: renderer, camera, lights and the render loop around the
 * clown. Loaded with a dynamic import, so three.js only ships on this page.
 *
 * It watches the page by itself: canvas size, theme colours, reduced motion,
 * the pointer, and whether it is on screen at all (no frames when hidden).
 * While motion is paused (src/lib/motion.ts) it freezes mid-dance and draws
 * no frames; played again, it dances on.
 */

import {
  AmbientLight,
  DirectionalLight,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
} from 'three'
import { isMotionPaused, subscribeMotion } from '@/lib/motion'
import { BPM, dance, idle, neutralPose } from './dance'
import { createClown } from './rig'
import type { Palette, RGB } from './rig'

export interface ClownStage {
  /** Spin (or, with reduced motion, wave). */
  poke(): void
  dispose(): void
}

interface Options {
  onReady: () => void
  onLost: () => void
}

const REDUCED = '(prefers-reduced-motion: reduce)'
const TAU = Math.PI * 2

/** The world-space box the camera keeps in view (the clown, a jump, a spin). */
const VIEW = { centreY: 1.33, halfH: 1.5, halfW: 1.15 }

function readRGB(style: CSSStyleDeclaration, name: string): RGB {
  const parts = style
    .getPropertyValue(name)
    .trim()
    .split(/[\s,]+/)
    .map(Number)
  return parts.length >= 3 && parts.every((n) => Number.isFinite(n))
    ? [parts[0], parts[1], parts[2]]
    : [0, 0, 0]
}

function readPalette(): Palette {
  const style = getComputedStyle(document.documentElement)
  const ink = readRGB(style, '--c-ink')
  const paper = readRGB(style, '--c-paper')
  const lum = ([r, g, b]: RGB) => 0.2126 * r + 0.7152 * g + 0.0722 * b
  const dark = lum(paper) < lum(ink)
  return {
    accent: readRGB(style, '--c-accent'),
    frame: readRGB(style, '--c-frame'),
    // Comic-book outline: always the darker of the two.
    outline: dark ? paper : ink,
    dark,
  }
}

const easeInOut = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
/** Overshoots and settles: the clown pops in. */
const easeOutBack = (t: number) => {
  const c = 2.2
  return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2)
}

export function createClownStage(
  host: HTMLElement,
  { onReady, onLost }: Options,
): ClownStage {
  const canvas = document.createElement('canvas')
  canvas.style.cssText =
    'display:block;width:100%;height:100%;touch-action:manipulation'
  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'low-power',
  })
  renderer.setClearColor(0x000000, 0)
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  host.appendChild(canvas)

  const scene = new Scene()
  const camera = new PerspectiveCamera(24, 1, 0.1, 40)
  const camDist = 7.4
  camera.position.set(0, VIEW.centreY + 0.85, camDist)
  camera.lookAt(0, VIEW.centreY, 0)

  scene.add(new AmbientLight(0xffffff, 1.7))
  const key = new DirectionalLight(0xffffff, 1.45)
  key.position.set(-2.5, 4, 3.5)
  scene.add(key)

  const clown = createClown(readPalette())
  scene.add(clown.root, clown.shadow)

  // ───────────── State ─────────────

  const media = window.matchMedia(REDUCED)
  let reduced = media.matches
  let paused = isMotionPaused()
  let onScreen = true
  let raf = 0
  let last = 0
  let time = 0
  let beat = 0
  let entrance = reduced || paused ? 1 : 0
  let pokeAt = -1
  let pokeDir = 1
  let ready = false
  let nextBlink = 2.5
  let pointerX = 0
  let pointerY = 0
  let lookX = 0
  let lookY = 0
  const pose = neutralPose()

  // ───────────── Loop ─────────────

  function frame(now: number) {
    raf = requestAnimationFrame(frame)
    const dt = last ? Math.min((now - last) / 1000, 1 / 20) : 1 / 60
    last = now
    step(dt)
  }

  /** Advance `dt` seconds and draw (0: just draw the pose it's in). */
  function step(dt: number) {
    time += dt

    if (reduced) {
      idle(time, pose)
    } else {
      beat += (dt * BPM) / 60
      dance(beat, pose)
    }

    // Turn a little toward the pointer: body some, head more.
    const follow = 1 - Math.exp(-dt * 5)
    lookX += (pointerX - lookX) * follow
    lookY += (pointerY - lookY) * follow
    pose.yaw += lookX * 0.5
    pose.headYaw += lookX * 0.35
    pose.headPitch += lookY * 0.28

    // Poke: a jump-spin, or a friendly wave when motion is reduced.
    if (pokeAt >= 0) {
      const u = (time - pokeAt) / (reduced ? 1.8 : 0.95)
      if (u >= 1) pokeAt = -1
      else if (reduced) {
        const env = Math.sin(Math.PI * u)
        pose.lOut += env * 2.0
        pose.lElbowOut += env * (0.9 + 0.35 * Math.sin(u * TAU * 3))
        pose.lFwd += env * -0.2
        pose.headRoll -= env * 0.12
        pose.brow += env
      } else {
        const up = Math.sin(Math.PI * u)
        pose.yaw += pokeDir * TAU * easeInOut(u)
        pose.y = Math.max(pose.y, 0.4 * up)
        pose.lLift = pose.rLift = pose.y + 0.12 * up
        pose.lOut += 1.3 * up
        pose.rOut += 1.3 * up
        pose.lElbow *= 1 - up
        pose.rElbow *= 1 - up
        pose.brow = Math.max(pose.brow, up)
        pose.squash -= 0.06 * up
      }
    }

    // Pop in.
    if (entrance < 1) entrance = Math.min(1, entrance + dt / 0.7)
    const scale = reduced ? 1 : easeOutBack(entrance)

    // Blink every few seconds.
    let blink = 1
    if (time > nextBlink) {
      const b = (time - nextBlink) / 0.14
      if (b >= 1) nextBlink = time + 2 + Math.random() * 3
      else blink = Math.max(0.08, Math.abs(1 - 2 * b))
    }

    clown.pose(pose, { scale: Math.max(scale, 0.001), blink, dt })
    renderer.render(scene, camera)

    if (!ready) {
      ready = true
      onReady()
    }
  }

  function sync() {
    const run = onScreen && !paused && document.visibilityState === 'visible'
    if (run && !raf) {
      last = 0
      raf = requestAnimationFrame(frame)
    } else if (!run && raf) {
      cancelAnimationFrame(raf)
      raf = 0
    }
    // Paused before the first frame: stand there, already popped in.
    if (paused && !ready) {
      entrance = 1
      step(0)
    }
  }

  // ───────────── Watchers ─────────────

  function resize() {
    const w = host.clientWidth
    const h = host.clientHeight
    if (!w || !h) return
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    // Fit both the height and the width of the dance floor.
    const halfH = Math.max(VIEW.halfH, VIEW.halfW / camera.aspect)
    camera.fov = (2 * Math.atan(halfH / camDist) * 180) / Math.PI
    camera.updateProjectionMatrix()
    if (!raf) renderer.render(scene, camera)
  }
  const resizeObserver = new ResizeObserver(resize)
  resizeObserver.observe(host)
  resize()

  const intersection = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting
    sync()
  })
  intersection.observe(host)

  const onVisibility = () => sync()
  document.addEventListener('visibilitychange', onVisibility)

  const onMotion = () => {
    reduced = media.matches
    if (reduced) entrance = 1
  }
  media.addEventListener('change', onMotion)

  const themeObserver = new MutationObserver(() => {
    clown.setPalette(readPalette())
    // No frames coming (paused, off screen): show the new colours now.
    if (!raf) renderer.render(scene, camera)
  })
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme', 'class', 'style'],
  })

  const onPointer = (e: PointerEvent) => {
    const r = host.getBoundingClientRect()
    const cx = r.left + r.width / 2
    const cy = r.top + r.height * 0.3
    const clamp = (n: number) => Math.max(-1, Math.min(1, n))
    pointerX = clamp((e.clientX - cx) / Math.max(320, window.innerWidth * 0.5))
    pointerY = clamp((e.clientY - cy) / Math.max(320, window.innerHeight * 0.6))
  }
  const onLeave = () => {
    pointerX = 0
    pointerY = 0
  }
  window.addEventListener('pointermove', onPointer, { passive: true })
  document.documentElement.addEventListener('pointerleave', onLeave)

  const onContextLost = (e: Event) => {
    e.preventDefault()
    onLost()
  }
  canvas.addEventListener('webglcontextlost', onContextLost)

  const unsubscribeMotion = subscribeMotion(() => {
    paused = isMotionPaused()
    sync()
  })

  sync()

  const api: ClownStage = {
    poke() {
      if (pokeAt >= 0 || paused) return
      pokeAt = time
      pokeDir = lookX < -0.05 ? -1 : lookX > 0.05 ? 1 : pokeDir * -1
    },
    dispose() {
      cancelAnimationFrame(raf)
      raf = 0
      resizeObserver.disconnect()
      intersection.disconnect()
      themeObserver.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      media.removeEventListener('change', onMotion)
      unsubscribeMotion()
      window.removeEventListener('pointermove', onPointer)
      document.documentElement.removeEventListener('pointerleave', onLeave)
      canvas.removeEventListener('webglcontextlost', onContextLost)
      clown.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      canvas.remove()
    },
  }
  return api
}
