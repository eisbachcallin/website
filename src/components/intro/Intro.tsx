'use client'

import { motionAllowed, subscribeMotion } from '@/lib/motion'
import { type CSSProperties, useLayoutEffect, useRef } from 'react'
import {
  DEPTH,
  FLASH_HOLD_MS,
  FLASH_MS,
  GALLERY_WAIT_MS,
  LOGO_OUT_MS,
  LOGO_PATHS,
  LOGO_SIZE,
  OUTLINE_OUT_MS,
  SKIP_OUT_MS,
  SKIP_RATE,
  SPIN_MS,
  STAGE_UNITS,
  TILT,
} from './logo'
import { createOutlines, type Outlines } from './outlines'
import type { IntroScene } from './scene'
import { hash, readWall, type Wall } from './wall'
import { createWipe, type Wipe } from './wipe'

declare global {
  interface Window {
    /** Set by the head script: 1 queued, 2 playing, 0 done. */
    __ecIntro?: number
  }
}

const clamp01 = (v: number) => Math.min(Math.max(v, 0), 1)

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
 * First-load intro on a purple screen: the logo as a neon wireframe makes
 * one steady turn and glitches out. On the homepage the poster outlines
 * flash in meanwhile, all at once and glitching, right where the gallery's
 * posters are; the purple is then wiped away from the centre as the posters
 * pop in, and the outlines glitch out. Every other page goes from the logo
 * straight to the wipe.
 * It's in every page's HTML but hidden; the inline head script (IntroScript)
 * un-hides it before the first paint, once per browser session, when motion
 * is welcome. The flat CSS logo shows (and spins) until three.js is ready,
 * and stays if WebGL isn't there; acts 2 and 3 are plain 2D canvas.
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
    /** When act 3 starts: 'leave' lets the gallery pop in, and the wipe runs. */
    let leaveAt = gridAt + FLASH_MS + FLASH_HOLD_MS
    let skipAt = Infinity
    let scene: IntroScene | null = null
    let canvas: HTMLCanvasElement | null = null
    /** The angle the 3D canvas shows; NaN when it needs drawing. */
    let drawn = NaN
    let wall: Wall | null = null
    let outlines: Outlines | null = null
    /** Act 2 has settled whether there are outlines (only on the gallery). */
    let decided = false
    let wipe: Wipe | null = null
    let wipeTried = false
    /** The wipe's own clock: it runs faster once skipped. */
    let wipeT = 0
    let wipeDone = false
    /** When the neon starts glitching out. */
    let neonOutAt = Infinity
    /** Re-read the posters on the next frame (after a resize, or a late gallery). */
    let reform = false
    const layers: HTMLCanvasElement[] = []
    let torn = false

    // Skipping goes straight to a quick wipe and lets go of the page at once.
    const skip = () => {
      if (skipAt !== Infinity) return
      skipAt = elapsed
      leaveAt = Math.min(leaveAt, elapsed)
      neonOutAt = Math.min(neonOutAt, elapsed)
    }
    const onKey = (e: KeyboardEvent) => {
      if (!e.repeat) skip()
    }
    // Any key (Escape included), a press anywhere, or a scroll skips it.
    // Nothing is prevented: Tab still moves focus into the page, and once
    // the wipe is under way, a press or drag still reaches the gallery.
    window.addEventListener('keydown', onKey)
    window.addEventListener('wheel', skip, { passive: true })
    window.addEventListener('pointerdown', skip, true)

    // The gallery came back (re-mounted) while its outlines are up: re-read.
    const onGalleryReady = () => {
      if (wall && !wipeDone && skipAt === Infinity) reform = true
    }
    window.addEventListener('ec-gallery-ready', onGalleryReady)

    /** Re-reads the posters (if there are any) and resizes the canvases. */
    const measure = () => {
      const w = overlay.clientWidth
      const h = overlay.clientHeight
      // Keep the last good read if the gallery is briefly away.
      if (wall) wall = readWall() ?? wall
      if (wall) outlines?.setWall(wall, w, h)
      if (!wipeDone) wipe?.setWall(wall, w, h)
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
        // Too late once the spin is over: the CSS logo glitches out instead.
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

    /** The logo going out: flicker, jitter, an RGB split and a squash. */
    const glitchLogo = (k: number, t: number) => {
      const step = Math.floor(t / 35)
      const flicker = hash(step, 3) < 0.3 ? 0.35 : 1
      const jx = (hash(step, 1) * 2 - 1) * 14 * Math.sqrt(k)
      const split = (2 + 7 * k).toFixed(1)
      stage.style.opacity = ((1 - k) * flicker).toFixed(3)
      stage.style.transform = `translateX(${jx.toFixed(1)}px) scale(${(1 + 0.08 * k).toFixed(3)}, ${(1 - 0.55 * k * k).toFixed(3)})`
      stage.style.setProperty(
        '--intro-split',
        `drop-shadow(${split}px 0 0 rgb(255 43 214 / 0.8)) drop-shadow(-${split}px 0 0 rgb(0 229 255 / 0.8))`,
      )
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
      outlines?.dispose()
      outlines = null
      wipe?.dispose()
      wipe = null
      for (const c of layers.splice(0)) c.remove()
      delete stage.dataset.gl
      delete overlay.dataset.live
      overlay.style.removeProperty('--intro-bg')
      stage.style.removeProperty('--intro-split')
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
      const dt = last >= 0 ? Math.min(now - last, 250) : 0
      last = now
      elapsed += dt
      const t = elapsed
      if (reform) {
        reform = false
        if (outlines || wipe) measure()
      }

      // On the homepage, act 2 waits a moment for the gallery if it isn't
      // there yet, so the neon lands on its real posters; the logo rests on
      // its last pose meanwhile and everything after shifts back.
      const holding =
        !decided &&
        skipAt === Infinity &&
        t >= SPIN_MS &&
        t < SPIN_MS + GALLERY_WAIT_MS &&
        !window.__ecGallery &&
        !!document.getElementById('gallery-anchor')
      if (holding) {
        gridAt = t
        leaveAt = gridAt + FLASH_MS + FLASH_HOLD_MS
      }

      // Act 2: with the gallery there, its poster outlines flash in and hold
      // while the logo glitches out. Anywhere else (or if the gallery never
      // came) there are none, and the wipe follows once the logo's gone.
      const g = t - gridAt
      if (!holding && g >= 0 && !decided && skipAt === Infinity) {
        decided = true
        wall = readWall()
        if (wall) {
          const c = document.createElement('canvas')
          outlines = createOutlines(c)
          if (outlines) {
            c.className = 'intro-grid'
            overlay.appendChild(c)
            layers.push(c)
            outlines.setWall(wall, overlay.clientWidth, overlay.clientHeight)
            reform = false
          }
        } else leaveAt = gridAt + LOGO_OUT_MS
      }

      // 'play' locks scrolling and holds the gallery's posters back; 'leave'
      // lets both go (and lets clicks through) while the purple is wiped.
      const phase = t < leaveAt ? 'play' : 'leave'
      if (root.dataset.intro !== phase) root.dataset.intro = phase

      // Act 1: one turn at a constant speed.
      const angle = Math.min(t / SPIN_MS, 1) * 2 * Math.PI
      if (scene) {
        if (angle !== drawn) scene.render(angle)
        drawn = angle
        if (!('gl' in stage.dataset)) stage.dataset.gl = ''
      } else {
        flat.style.transform = `rotateX(${-TILT}deg) rotateY(${angle}rad)`
      }
      // ...then the logo glitches out (straight away, and quicker, when
      // skipped mid-spin).
      const logoOut = clamp01(
        (t - Math.min(gridAt, skipAt)) /
          (skipAt < gridAt ? SKIP_OUT_MS : LOGO_OUT_MS),
      )
      if (logoOut > 0) glitchLogo(logoOut, t)
      if (logoOut >= 1) dropLogo()

      // Act 3: the wipe, quicker when skipped. Its canvas takes over the
      // purple from the CSS (identical on the first frame).
      if (t >= leaveAt) {
        if (!wipeTried) {
          wipeTried = true
          // Skipped before act 2: the wipe can still follow the gallery's
          // pop-in if it's there.
          if (!decided) {
            decided = true
            wall = readWall()
          }
          const c = document.createElement('canvas')
          wipe = createWipe(c)
          if (wipe) {
            c.className = 'intro-bg'
            overlay.insertBefore(c, stage)
            layers.push(c)
            // The busiest frame of the intro: reuse the posters already
            // read rather than measuring them again.
            wipe.setWall(wall, overlay.clientWidth, overlay.clientHeight)
            reform = false
          }
        }
        // Stalls are clamped like the gallery's pop-in clock (50 ms), so the
        // front never runs ahead of the posters it's pinned to.
        wipeT +=
          Math.min(dt, 50, t - leaveAt) * (skipAt === Infinity ? 1 : SKIP_RATE)
        if (wipe) {
          wipeDone = wipe.render(wipeT) || wipeDone
          overlay.style.setProperty('--intro-bg', '0')
        } else {
          // No 2D canvas: just fade the CSS purple.
          const k = clamp01(wipeT / 400)
          overlay.style.setProperty('--intro-bg', (1 - k).toFixed(3))
          wipeDone = k >= 1
        }
      }

      // Once the wipe is through, the outlines glitch out.
      if (wipeDone) neonOutAt = Math.min(neonOutAt, t)
      const neonOut = clamp01(
        (t - neonOutAt) / (skipAt === Infinity ? OUTLINE_OUT_MS : SKIP_OUT_MS),
      )
      outlines?.render(g, neonOut, t)

      if (wipeDone && (!outlines || neonOut >= 1) && logoOut >= 1) finish()
    }
    raf = requestAnimationFrame(frame)

    // Motion paused (or reduced) mid-play, e.g. from another tab: it's over.
    const unsubscribeMotion = subscribeMotion(() => {
      if (!torn && !motionAllowed()) finish()
    })

    return () => {
      unsubscribeMotion()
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
