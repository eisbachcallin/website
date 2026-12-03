'use client'

import { type CSSProperties, useLayoutEffect, useRef } from 'react'
import { createIntroGrid, type IntroGrid } from './grid'
import {
  BG_FADE_MS,
  DEPTH,
  GALLERY_WAIT_MS,
  GRID_MS,
  LINE_FADE_MS,
  LINE_HOLD_MS,
  LINE_STAGGER_MS,
  LOGO_FADE_MS,
  LOGO_PATHS,
  LOGO_SIZE,
  SKIP_MS,
  SPIN_MS,
  STAGE_UNITS,
  TILT,
} from './logo'
import type { IntroScene } from './scene'

declare global {
  interface Window {
    /** Set by the head script: 1 queued, 2 playing, 0 done. */
    __ecIntro?: number
  }
}

const clamp01 = (v: number) => Math.min(Math.max(v, 0), 1)
const smoothstep = (t: number) => t * t * (3 - 2 * t)
const easeOutCubic = (t: number) => 1 - (1 - t) ** 3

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
 * First-load intro, in three acts on a purple screen: the logo as a neon
 * wireframe makes one steady turn; it dissolves into neon poster outlines
 * that zoom out to where the gallery's posters rest; then the purple fades,
 * the real posters pop in inside the outlines, and the outlines fade too.
 * It's in every page's HTML but hidden; the inline head script (IntroScript)
 * un-hides it before the first paint, once per browser session, when motion
 * is welcome. The flat CSS logo shows (and spins) until three.js is ready,
 * and stays if WebGL isn't there; the outlines are plain 2D canvas.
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
    /** When act 2 starts: the end of the spin, plus any wait for the gallery. */
    let gridAt = SPIN_MS
    /** When the gallery is let go and the purple starts to fade. */
    let leaveAt = gridAt + GRID_MS
    let skipAt = Infinity
    let scene: IntroScene | null = null
    let canvas: HTMLCanvasElement | null = null
    /** The angle the 3D canvas shows; NaN when it needs drawing. */
    let drawn = NaN
    let grid: IntroGrid | null = null
    let gridCanvas: HTMLCanvasElement | null = null
    let gridTried = false
    /** Re-read the posters on the next frame (after a resize, or a late gallery). */
    let reform = false
    let torn = false

    // Skipping fades out whatever is on screen, quickly, and lets go of the
    // page at once.
    const skip = () => {
      if (skipAt !== Infinity) return
      skipAt = elapsed
      leaveAt = Math.min(leaveAt, elapsed)
    }
    const onKey = (e: KeyboardEvent) => {
      if (!e.repeat) skip()
    }
    // Any key (Escape included), a press anywhere, or a scroll skips it.
    // Nothing is prevented: Tab still moves focus into the page, and once
    // the purple is fading, a press or drag still reaches the gallery.
    window.addEventListener('keydown', onKey)
    window.addEventListener('wheel', skip, { passive: true })
    window.addEventListener('pointerdown', skip, true)

    // The gallery turned up after the outlines set off for the stand-in
    // wall: send them to the real posters instead.
    const onGalleryReady = () => {
      if (grid && skipAt === Infinity && elapsed < leaveAt) reform = true
    }
    window.addEventListener('ec-gallery-ready', onGalleryReady)

    /** Sizes the outline canvas and reads where the posters are. */
    const formGrid = () => {
      const w = overlay.clientWidth
      const h = overlay.clientHeight
      const logoRadius = (stage.clientWidth * LOGO_SIZE) / 2 / STAGE_UNITS
      grid?.form(w, h, w / 2, h / 2, logoRadius)
    }

    // The posters are re-read on the next frame, not here: the gallery
    // re-measures in its own observer, which runs after this one.
    const resize = new ResizeObserver(() => {
      if (scene) {
        scene.setSize(stage.clientWidth, stage.clientHeight)
        if (!Number.isNaN(drawn)) scene.render(drawn)
      }
      reform = true
    })
    resize.observe(stage)
    resize.observe(overlay)

    import('./scene')
      .then(({ createIntroScene }) => {
        // Too late once the spin is over: the CSS logo dissolves instead.
        if (torn || elapsed >= SPIN_MS) return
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

    /** Frees the WebGL logo (before the gallery's posters need the GPU). */
    const dropLogo = () => {
      scene?.dispose()
      scene = null
      canvas?.remove()
      canvas = null
    }

    const teardown = () => {
      if (torn) return
      torn = true
      cancelAnimationFrame(raf)
      resize.disconnect()
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('wheel', skip)
      window.removeEventListener('pointerdown', skip, true)
      window.removeEventListener('ec-gallery-ready', onGalleryReady)
      dropLogo()
      grid?.dispose()
      grid = null
      gridCanvas?.remove()
      gridCanvas = null
      delete stage.dataset.gl
      delete overlay.dataset.live
      overlay.style.removeProperty('--intro-bg')
      stage.style.opacity = ''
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
      const t = elapsed
      if (reform && grid) {
        reform = false
        formGrid()
      }

      // On the homepage, act 2 waits a moment for the gallery if it isn't
      // there yet, so the outlines land on its real posters; the logo rests
      // on its last pose meanwhile and everything after shifts back.
      const holding =
        !gridTried &&
        skipAt === Infinity &&
        t >= SPIN_MS &&
        t < SPIN_MS + GALLERY_WAIT_MS &&
        !window.__ecGallery &&
        !!document.getElementById('gallery-anchor')
      if (holding) {
        gridAt = t
        leaveAt = gridAt + GRID_MS
      }

      // 'play' locks scrolling and holds the gallery's posters back; 'leave'
      // lets both go (and lets clicks through) while the purple fades.
      const phase = t < leaveAt ? 'play' : 'leave'
      if (root.dataset.intro !== phase) root.dataset.intro = phase
      const skipFade = 1 - clamp01((t - skipAt) / SKIP_MS)

      // Act 1: one turn at a constant speed.
      const angle = Math.min(t / SPIN_MS, 1) * 2 * Math.PI
      if (scene) {
        if (angle !== drawn) scene.render(angle)
        drawn = angle
        if (!('gl' in stage.dataset)) stage.dataset.gl = ''
      } else {
        flat.style.transform = `rotateX(${-TILT}deg) rotateY(${angle}rad)`
      }

      // Act 2: the logo swells a touch and dissolves while the poster
      // outlines zoom out of it to the wall.
      const g = t - gridAt
      const dissolve = clamp01(g / LOGO_FADE_MS)
      stage.style.opacity = ((1 - dissolve) * skipFade).toFixed(3)
      stage.style.transform =
        dissolve > 0
          ? `scale(${(1 + 0.2 * easeOutCubic(dissolve)).toFixed(4)})`
          : ''
      if (dissolve >= 1) dropLogo()
      if (!holding && g >= 0 && !gridTried && skipAt === Infinity) {
        gridTried = true
        const c = document.createElement('canvas')
        c.className = 'intro-grid'
        grid = createIntroGrid(c)
        if (grid) {
          gridCanvas = c
          overlay.appendChild(c)
          formGrid()
          reform = false
        }
      }

      // Act 3: the purple fades, then the outlines, nearest first, framing
      // the real posters as they pop in underneath.
      const out = t - leaveAt
      const bg = (1 - smoothstep(clamp01(out / BG_FADE_MS))) * skipFade
      overlay.style.setProperty('--intro-bg', bg.toFixed(3))
      grid?.render(
        g,
        (wave) =>
          skipFade *
          (1 -
            clamp01(
              (out - LINE_HOLD_MS - wave * LINE_STAGGER_MS) / LINE_FADE_MS,
            )),
      )

      const end = Math.min(
        leaveAt +
          (grid ? LINE_HOLD_MS + LINE_STAGGER_MS + LINE_FADE_MS : BG_FADE_MS),
        skipAt + SKIP_MS,
      )
      if (t >= end) finish()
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
