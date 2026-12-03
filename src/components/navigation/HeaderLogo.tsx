'use client'

import Logo from '@/assets/Logo'
import { motionAllowed, subscribeMotion } from '@/lib/motion'
import clsx from 'clsx'
import Link from 'next/link'
import {
  useEffect,
  useRef,
  type CSSProperties,
  type FocusEvent,
  type PointerEvent,
} from 'react'
import styles from './HeaderLogo.module.css'
import type { LogoWire } from './logoWire'

/** Strips around the coin's rim: enough that it reads as round mid-turn. */
const RIM_STRIPS = 32

/** Wait between two turns on its own, in ms (a random pick in between). */
const MIN_WAIT = 9000
const MAX_WAIT = 16000

/** The resting logo's size in CSS px (.view in the CSS: 120px at a third). */
const LOGO_PX = 40
/** The wireframe's turn, in ms: it fades in, turns once, fades back out. */
const WIRE_MS = 1700
const FADE_IN_MS = 220
const FADE_OUT_MS = 260
const TURN_AT = 80
const TURN_MS = 1420
/**
 * The turn's angle in degrees at points through it (0–1), eased in and out
 * in between: a little wind-up, one full turn that overshoots a touch, and
 * back to flat, so the logo it fades back into lines up.
 */
const TURN_KEYS: [number, number][] = [
  [0, 0],
  [0.16, -20],
  [0.84, 372],
  [1, 360],
]
/** At mid-turn: tipped this far towards you (radians), and this much larger. */
const TILT = (20 * Math.PI) / 180
const LIFT = 0.08
/**
 * The WebGL context is kept this long after a turn, for a hover right after
 * it; then it's freed, and the next turn sets up a new one.
 */
const LINGER_MS = 6000

const clamp01 = (v: number) => Math.min(Math.max(v, 0), 1)
const smooth = (v: number) => v * v * (3 - 2 * v)

/** The turn's angle in radians at `k` (0–1), from TURN_KEYS. */
function turnAngle(k: number) {
  let i = 1
  while (i < TURN_KEYS.length - 1 && k > TURN_KEYS[i][0]) i++
  const [k0, a0] = TURN_KEYS[i - 1]
  const [k1, a1] = TURN_KEYS[i]
  const u = clamp01((k - k0) / (k1 - k0))
  return (
    ((a0 + (a1 - a0) * (0.5 - 0.5 * Math.cos(Math.PI * u))) * Math.PI) / 180
  )
}

const accent = (k: number) =>
  `color-mix(in srgb, rgb(var(--c-accent)) ${Math.round(k * 100)}%, #000)`

// Each strip's angle and shade: brightest at the sides (they face you as the
// coin turns), darker at the top and bottom, and darker towards the back.
const rim = Array.from({ length: RIM_STRIPS }, (_, i) => {
  const angle = (i * 360) / RIM_STRIPS
  const light = 0.55 + 0.45 * Math.abs(Math.sin((angle * Math.PI) / 180))
  return {
    '--a': `${angle}deg`,
    '--front': accent(light),
    '--back': accent(light * 0.72),
  } as CSSProperties
})

/**
 * The logo, top left: a link home. Now and then (never while the tab is
 * hidden or the intro plays, never with reduced or paused motion) and on
 * hover or keyboard focus it turns into a neon wireframe, like the intro's
 * logo, drawn straight on the page, and makes one full turn. three.js
 * (logoWire.ts) loads on the first turn and only draws while one plays;
 * without WebGL the logo turns as a CSS coin instead.
 */
export default function HeaderLogo({ className }: { className?: string }) {
  const ref = useRef<HTMLAnchorElement>(null)
  const stageRef = useRef<HTMLSpanElement>(null)
  const spinRef = useRef<() => void>(() => {})

  useEffect(() => {
    const el = ref.current
    const stage = stageRef.current
    if (!el || !stage) return
    let timer: number | undefined
    let freeTimer: number | undefined
    let raf = 0
    /** A wireframe turn is playing, or three.js is loading for one. */
    let busy = false
    /** No WebGL (or three.js didn't load): the CSS coin turns instead. */
    let noGL = false
    let wire: LogoWire | null = null
    let canvas: HTMLCanvasElement | null = null
    let gone = false

    const schedule = () => {
      window.clearTimeout(timer)
      if (document.hidden || !motionAllowed()) return
      timer = window.setTimeout(
        () => {
          if (document.hidden) return
          if (document.documentElement.hasAttribute('data-intro')) schedule()
          else spin()
        },
        MIN_WAIT + Math.random() * (MAX_WAIT - MIN_WAIT),
      )
    }

    /** Frees the WebGL context; the next turn sets up a new one. */
    const free = () => {
      window.clearTimeout(freeTimer)
      wire?.dispose()
      wire = null
      canvas?.remove()
      canvas = null
    }

    /** Back to the flat logo. */
    const settle = () => {
      cancelAnimationFrame(raf)
      raf = 0
      busy = false
      el.removeAttribute('data-wire')
      el.style.removeProperty('--wire')
      window.clearTimeout(freeTimer)
      freeTimer = window.setTimeout(free, LINGER_MS)
    }

    const coin = () => el.setAttribute('data-spin', '')

    const turn = ({ createLogoWire }: typeof import('./logoWire')) => {
      if (gone) return
      if (document.hidden || !motionAllowed()) {
        busy = false
        return
      }
      if (wire?.lost) free()
      if (!wire) {
        const c = document.createElement('canvas')
        c.className = styles.canvas
        try {
          wire = createLogoWire(c, LOGO_PX)
        } catch {
          busy = false
          noGL = true
          coin()
          return
        }
        canvas = c
        stage.appendChild(c)
      }
      window.clearTimeout(freeTimer)
      const live = wire
      live.setSize(stage.clientWidth, Math.min(window.devicePixelRatio || 1, 3))
      // The theme's neon (HeaderLogo.module.css): deeper on light paper.
      live.setColor(
        getComputedStyle(stage).getPropertyValue('--wire-line').trim() ||
          '#39ff14',
      )
      // The first frame compiles the shaders, while it's still invisible.
      live.render(0, 0, 1)
      el.style.setProperty('--wire', '0')
      el.setAttribute('data-wire', '')

      let start = -1
      const frame = (now: number) => {
        if (start < 0) start = now
        const t = now - start
        if (t >= WIRE_MS || live.lost) return settle()
        const show = Math.min(
          smooth(clamp01(t / FADE_IN_MS)),
          smooth(clamp01((WIRE_MS - t) / FADE_OUT_MS)),
        )
        const k = clamp01((t - TURN_AT) / TURN_MS)
        const lift = Math.sin(Math.PI * k)
        el.style.setProperty('--wire', show.toFixed(3))
        live.render(turnAngle(k), lift * TILT, 1 + lift * LIFT)
        raf = requestAnimationFrame(frame)
      }
      raf = requestAnimationFrame(frame)
    }

    const spin = () => {
      schedule()
      if (!motionAllowed() || busy || el.hasAttribute('data-spin')) return
      if (noGL) return coin()
      busy = true
      import('./logoWire').then(turn, () => {
        busy = false
        if (gone) return
        noGL = true
        coin()
      })
    }

    const onVisibility = () => {
      if (document.hidden) {
        window.clearTimeout(timer)
        if (!busy) free()
      } else schedule()
    }
    // Motion paused or reduced mid-turn: back to flat at once (a stopped CSS
    // animation sends no animationend to settle it). Allowed again: carry on.
    const onMotion = () => {
      if (!motionAllowed()) {
        el.removeAttribute('data-spin')
        if (raf) settle()
      }
      schedule()
    }

    spinRef.current = spin
    schedule()
    document.addEventListener('visibilitychange', onVisibility)
    const unsubscribe = subscribeMotion(onMotion)
    return () => {
      gone = true
      cancelAnimationFrame(raf)
      window.clearTimeout(timer)
      free()
      document.removeEventListener('visibilitychange', onVisibility)
      unsubscribe()
      spinRef.current = () => {}
    }
  }, [])

  return (
    <Link
      ref={ref}
      href='/'
      aria-label='Eisbach Callin, home'
      data-header-logo
      onPointerEnter={(e: PointerEvent) => {
        if (e.pointerType === 'mouse') spinRef.current()
      }}
      onFocus={(e: FocusEvent<HTMLAnchorElement>) => {
        if (e.currentTarget.matches(':focus-visible')) spinRef.current()
      }}
      onAnimationEnd={(e) => {
        if ((e.target as Element).classList.contains(styles.coin))
          e.currentTarget.removeAttribute('data-spin')
      }}
      className={clsx(
        styles.logo,
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-paper',
        className,
      )}
    >
      <span aria-hidden className={styles.view}>
        <span className={styles.coin}>
          <span className={clsx(styles.face, styles.front)}>
            <Logo />
          </span>
          <span className={clsx(styles.face, styles.back)}>
            <Logo />
          </span>
          {rim.map((style, i) => (
            <span key={i} className={styles.rim} style={style} />
          ))}
        </span>
      </span>
      {/* The wireframe's canvas, added here on the first turn. */}
      <span aria-hidden ref={stageRef} className={styles.wire} />
    </Link>
  )
}
