'use client'

import { type CSSProperties, useLayoutEffect, useRef } from 'react'
import {
  DEPTH,
  EXIT_AT_MS,
  EXIT_MS,
  LOGO_PATHS,
  LOGO_SIZE,
  SKIP_EXIT_MS,
  SPIN_MS,
  STAGE_UNITS,
  TILT,
  TURNS,
} from './logo'
import type { IntroScene } from './scene'

declare global {
  interface Window {
    /** Set by the head script: 1 queued, 2 playing, 0 done. */
    __ecIntro?: number
  }
}

const easeInOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2
/** Swells a little before it goes: the logo takes a breath, then vanishes. */
const easeInBack = (t: number) => 2.70158 * t * t * t - 1.70158 * t * t

/** Numbers the CSS needs to put the flat logo exactly where the 3D one is. */
const stageVars = {
  '--intro-units': STAGE_UNITS,
  '--intro-logo': LOGO_SIZE,
  '--intro-depth': DEPTH,
  '--intro-tilt': `${TILT}deg`,
} as CSSProperties

function FlatLogo({ className }: { className: string }) {
  return (
    <svg className={className} viewBox={`0 0 ${LOGO_SIZE} ${LOGO_SIZE}`}>
      {LOGO_PATHS.map((p) => (
        <path key={p.d.slice(0, 24)} d={p.d} />
      ))}
    </svg>
  )
}

/**
 * First-load intro: the logo as a neon wireframe, two eased turns on a purple
 * screen, then the purple irises shut to reveal the page. It's in every
 * page's HTML but hidden; the inline head script (IntroScript) un-hides it
 * before the first paint, once per browser session, when motion is welcome.
 * The flat CSS logo shows (and spins) until three.js is ready, and stays if
 * WebGL isn't there.
 */
export default function Intro() {
  const overlayRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const flatRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const overlay = overlayRef.current
    const stage = stageRef.current
    const flat = flatRef.current
    if (!overlay || !stage || !flat || window.__ecIntro !== 1) return

    const root = document.documentElement
    window.__ecIntro = 2
    // React's dev-only remount resets <html> attributes; put ours back.
    root.dataset.intro = 'play'
    overlay.dataset.live = ''

    let raf = 0
    let last = -1
    let elapsed = 0
    let exitAt = EXIT_AT_MS
    let exitMs = EXIT_MS
    let scene: IntroScene | null = null
    let canvas: HTMLCanvasElement | null = null
    let torn = false

    const skip = () => {
      if (elapsed < exitAt) {
        exitAt = elapsed
        exitMs = SKIP_EXIT_MS
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (!e.repeat) skip()
    }
    // Any key (Escape included), a click or tap, or a scroll skips it.
    // Nothing is prevented, so Tab still moves focus into the page.
    window.addEventListener('keydown', onKey)
    window.addEventListener('wheel', skip, { passive: true })
    overlay.addEventListener('pointerdown', skip)

    const resize = new ResizeObserver(() =>
      scene?.setSize(stage.clientWidth, stage.clientHeight),
    )
    resize.observe(stage)

    import('./scene')
      .then(({ createIntroScene }) => {
        if (torn) return
        const c = document.createElement('canvas')
        c.className = 'intro-canvas'
        try {
          scene = createIntroScene(c)
        } catch {
          return // no WebGL: the CSS logo carries on
        }
        canvas = c
        scene.setSize(stage.clientWidth, stage.clientHeight)
        stage.appendChild(c)
      })
      .catch(() => {}) // three didn't load: the CSS logo carries on

    const teardown = () => {
      if (torn) return
      torn = true
      cancelAnimationFrame(raf)
      resize.disconnect()
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('wheel', skip)
      overlay.removeEventListener('pointerdown', skip)
      scene?.dispose()
      scene = null
      canvas?.remove()
      canvas = null
      delete stage.dataset.gl
      delete overlay.dataset.live
      overlay.style.clipPath = ''
      overlay.style.opacity = ''
      stage.style.transform = ''
      flat.style.transform = ''
    }

    const finish = () => {
      window.__ecIntro = 0
      delete root.dataset.intro
      teardown()
      // For anything that wants to make an entrance once the page shows.
      window.dispatchEvent(new Event('ec-intro-done'))
    }

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      // Real time, but a hidden tab or a long stall pauses the intro instead
      // of skipping ahead.
      if (last >= 0) elapsed += Math.min(now - last, 250)
      last = now
      // 'play' locks scrolling; 'leave' lets go (and lets clicks through)
      // while the purple irises out.
      const phase = elapsed < exitAt ? 'play' : 'leave'
      if (root.dataset.intro !== phase) root.dataset.intro = phase

      const angle =
        easeInOutCubic(Math.min(elapsed / SPIN_MS, 1)) * TURNS * 2 * Math.PI
      if (scene) {
        scene.render(angle)
        if (!('gl' in stage.dataset)) stage.dataset.gl = ''
      } else {
        flat.style.transform = `rotateX(${-TILT}deg) rotateY(${angle}rad)`
      }

      if (elapsed < exitAt) return
      // Exit: the purple irises in until it hugs the logo, which swells a
      // touch and then shrinks to nothing, taking the last purple with it.
      const p = Math.min((elapsed - exitAt) / exitMs, 1)
      const scale = Math.max(0, 1 - easeInBack(p))
      const hug =
        (stage.clientWidth / 2) * (LOGO_SIZE / STAGE_UNITS) * scale * 1.15
      const far = Math.hypot(window.innerWidth, window.innerHeight) / 2
      const radius = far + (hug - far) * easeInOutCubic(Math.min(p / 0.6, 1))
      overlay.style.clipPath = `circle(${radius.toFixed(1)}px at 50% 50%)`
      overlay.style.opacity = p > 0.85 ? ((1 - p) / 0.15).toFixed(3) : ''
      stage.style.transform = `scale(${scale.toFixed(4)})`
      if (p >= 1) finish()
    }
    raf = requestAnimationFrame(frame)

    return () => {
      // Unmounted mid-play (React's dev remount): queue it again.
      if (window.__ecIntro === 2) window.__ecIntro = 1
      teardown()
    }
  }, [])

  return (
    <div
      ref={overlayRef}
      className='intro'
      aria-hidden='true'
      style={stageVars}
    >
      <div ref={stageRef} className='intro-stage'>
        <div ref={flatRef} className='intro-flat'>
          <FlatLogo className='intro-back' />
          <FlatLogo className='intro-front' />
        </div>
      </div>
    </div>
  )
}
