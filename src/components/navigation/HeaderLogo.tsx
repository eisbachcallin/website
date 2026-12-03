'use client'

import Logo from '@/assets/Logo'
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

/** Strips around the coin's rim: enough that it reads as round mid-turn. */
const RIM_STRIPS = 32

/** Wait between two turns on its own, in ms (a random pick in between). */
const MIN_WAIT = 9000
const MAX_WAIT = 16000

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
 * hidden or the intro plays, never with reduced motion) and on hover or
 * keyboard focus it turns into a coin and makes one full turn.
 */
export default function HeaderLogo({ className }: { className?: string }) {
  const ref = useRef<HTMLAnchorElement>(null)
  const spinRef = useRef<() => void>(() => {})

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const still = matchMedia('(prefers-reduced-motion: reduce)')
    let timer: number | undefined

    const schedule = () => {
      window.clearTimeout(timer)
      if (document.hidden || still.matches) return
      timer = window.setTimeout(
        () => {
          if (document.hidden) return
          if (document.documentElement.hasAttribute('data-intro')) schedule()
          else spin()
        },
        MIN_WAIT + Math.random() * (MAX_WAIT - MIN_WAIT),
      )
    }

    const spin = () => {
      schedule()
      if (still.matches || el.hasAttribute('data-spin')) return
      el.setAttribute('data-spin', '')
    }

    const onVisibility = () => {
      if (document.hidden) window.clearTimeout(timer)
      else schedule()
    }
    // Reduced motion switched on mid-turn: the animation stops, so no
    // animationend will come to settle it. Switched off: start turning.
    const onMotion = () => {
      if (still.matches) el.removeAttribute('data-spin')
      schedule()
    }

    spinRef.current = spin
    schedule()
    document.addEventListener('visibilitychange', onVisibility)
    still.addEventListener('change', onMotion)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisibility)
      still.removeEventListener('change', onMotion)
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
    </Link>
  )
}
