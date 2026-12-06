'use client'

import Tooltip from '@/components/navigation/Tooltip'
import { isMotionPaused, setMotionPaused, useMotionPaused } from '@/lib/motion'
import clsx from 'clsx'
import styles from './MotionToggle.module.css'

const icon = 'col-start-1 row-start-1 size-[18px]'

/**
 * While the visitor has paused motion (html[data-motion="paused"], set by
 * src/lib/motion.ts and, on load, by the head script), CSS animations and
 * transitions finish instantly. Durations stay just above zero so
 * transitionend/animationend still fire for code that waits on them. A
 * global rule, so it lives here rather than in the CSS module.
 */
const PAUSED_CSS = `html[data-motion='paused'],html[data-motion='paused'] *,html[data-motion='paused'] *::before,html[data-motion='paused'] *::after{animation-duration:0.01ms!important;animation-delay:0s!important;animation-iteration-count:1!important;transition-duration:0.01ms!important;transition-delay:0s!important;scroll-behavior:auto!important}`

/**
 * Pause/play icon button next to the theme toggle: stops every animation on
 * the site (and any music or sound effects) until pressed again. Remembered
 * across visits. Like the theme icon, it shows what a click does.
 */
export default function MotionToggle({ className }: { className?: string }) {
  const paused = useMotionPaused()

  return (
    <>
      <style href='ec-motion-paused' precedence='default'>
        {PAUSED_CSS}
      </style>
      <button
        type='button'
        aria-pressed={paused}
        onClick={() => setMotionPaused(!isMotionPaused())}
        className={clsx(
          'group relative grid cursor-pointer place-items-center text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
          className,
        )}
      >
        <span className='sr-only'>Pause motion and sound</span>
        <span
          aria-hidden
          className='grid size-[18px] transition-transform duration-300 group-active:scale-90 motion-reduce:transition-none'
        >
          {/* Pause: shown while things move */}
          <svg
            viewBox='0 0 24 24'
            className={clsx(icon, styles.whenPlaying)}
            fill='currentColor'
          >
            <rect x='6' y='4.5' width='4' height='15' rx='1.2' />
            <rect x='14' y='4.5' width='4' height='15' rx='1.2' />
          </svg>
          {/* Play: shown while paused */}
          <svg
            viewBox='0 0 24 24'
            className={clsx(icon, styles.whenPaused)}
            fill='currentColor'
          >
            <path d='M8 4.8v14.4a1 1 0 0 0 1.5.86l11.2-7.2a1 1 0 0 0 0-1.72L9.5 3.94A1 1 0 0 0 8 4.8Z' />
          </svg>
        </span>
        <Tooltip>
          <span className={styles.whenPlaying}>Pause motion &amp; sound</span>
          <span className={styles.whenPaused}>Play motion &amp; sound</span>
        </Tooltip>
      </button>
    </>
  )
}
