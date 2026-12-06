'use client'

import Tooltip from '@/components/navigation/Tooltip'
import { isMuted, setMuted, useMuted } from '@/lib/audio'
import clsx from 'clsx'
import { useLayoutEffect } from 'react'
import styles from './MuteToggle.module.css'

const icon = 'col-start-1 row-start-1 size-[18px]'

/**
 * Runs while the HTML is parsed, before the button paints: a saved mute
 * shows as html[data-mute] from the first frame (src/lib/audio.ts keeps it
 * up to date after that). Only the server's copy runs: on the client it's
 * rendered as an inert text/plain block, so React has no script to warn
 * about (see Next's "Preventing flash before hydration" guide).
 */
const SCRIPT = `try{if(localStorage.getItem('ec-mute')==='1')document.documentElement.setAttribute('data-mute','')}catch(e){}`

/**
 * Speaker icon button next to pause: mutes every soundtrack and sound
 * effect on the site (motion carries on) until pressed again. Remembered
 * across visits and tabs. Like the pause button, its icon and tooltip show
 * what a click does; aria-pressed says whether it's muted.
 */
export default function MuteToggle({ className }: { className?: string }) {
  const muted = useMuted()

  // React's development remount clears attributes it didn't set on <html>:
  // put it back before paint (nothing to do in production).
  useLayoutEffect(() => {
    document.documentElement.toggleAttribute('data-mute', isMuted())
  }, [muted])

  return (
    <>
      <script
        type={typeof window === 'undefined' ? 'text/javascript' : 'text/plain'}
        suppressHydrationWarning
        dangerouslySetInnerHTML={{ __html: SCRIPT }}
      />
      <button
        type='button'
        aria-pressed={muted}
        onClick={() => setMuted(!isMuted())}
        className={clsx(
          'group relative grid cursor-pointer place-items-center text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
          className,
        )}
      >
        <span className='sr-only'>Mute sound</span>
        <span
          aria-hidden
          className='grid size-[18px] transition-transform duration-300 group-active:scale-90 motion-reduce:transition-none'
        >
          {/* A speaker with sound waves: shown while sound is on */}
          <svg
            viewBox='0 0 24 24'
            fill='none'
            stroke='currentColor'
            strokeWidth='1.8'
            strokeLinecap='round'
            className={clsx(icon, styles.whenSound)}
          >
            <path
              fill='currentColor'
              stroke='none'
              d='M3.5 10a1 1 0 0 1 1-1h2.8l4.3-3.8a.8.8 0 0 1 1.4.6v12.4a.8.8 0 0 1-1.4.6L7.3 15H4.5a1 1 0 0 1-1-1Z'
            />
            <path d='M16 9.3a3.9 3.9 0 0 1 0 5.4M18.7 6.7a7.6 7.6 0 0 1 0 10.6' />
          </svg>
          {/* The speaker, crossed out: shown while muted */}
          <svg
            viewBox='0 0 24 24'
            fill='none'
            stroke='currentColor'
            strokeWidth='1.8'
            strokeLinecap='round'
            className={clsx(icon, styles.whenMuted)}
          >
            <path
              fill='currentColor'
              stroke='none'
              d='M3.5 10a1 1 0 0 1 1-1h2.8l4.3-3.8a.8.8 0 0 1 1.4.6v12.4a.8.8 0 0 1-1.4.6L7.3 15H4.5a1 1 0 0 1-1-1Z'
            />
            <path d='M16.2 9.4l5.2 5.2M21.4 9.4l-5.2 5.2' />
          </svg>
        </span>
        <Tooltip>
          <span className={styles.whenSound}>Mute sound</span>
          <span className={styles.whenMuted}>Unmute sound</span>
        </Tooltip>
      </button>
    </>
  )
}
