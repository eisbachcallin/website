'use client'

import type { BuddyStage } from '@/components/buddy/buddyStage'
import {
  NOT_FOUND_MARK,
  chooseBuddy,
  readBuddy,
  subscribeBuddy,
} from '@/components/buddy/store'
import { SECRET_ID, SECRET_NAME } from '@/components/select/types'
import { type } from '@/components/type/type'
import { motionAllowed } from '@/lib/motion'
import clsx from 'clsx'
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react'

type Status = 'loading' | 'ready' | 'fallback'

const REDUCED = '(prefers-reduced-motion: reduce)'
/** His move and the banner, then he follows you (as on /about). */
const BUDDY_AFTER = 950
const BANNER_FOR = 1900

declare global {
  interface Window {
    /** Development only: deterministic control for screenshots. */
    __nobody?: BuddyStage['debug'] & {
      /** Press Select. */
      select(): void
      /** Only his move (no banner, no buddy). */
      greet(): void
      ready(): boolean
    }
  }
}

/** Asks for a throwaway WebGL 2 context (and hands it straight back). */
function hasWebGL2() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2')
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    return !!gl
  } catch {
    return false
  }
}

function subscribeReduced(onChange: () => void) {
  const media = window.matchMedia(REDUCED)
  media.addEventListener('change', onChange)
  return () => media.removeEventListener('change', onChange)
}

/**
 * The 404's secret: Nobody, a happy party clown built like the residents
 * (select/characters/nobody.ts), skipping and waving on a transparent
 * canvas in their clean PS1 look (the buddy's stage, bigger). He isn't a
 * resident and shows up nowhere else: pressing Select plays his move, a
 * short "Nobody selected!" and then he follows the visitor around the site
 * like a resident would. three.js loads after paint (this file ships with
 * every page, being the root not-found's: keep it light); without WebGL 2
 * only the caption stays.
 */
export default function SecretClown({ caption }: { caption: ReactNode }) {
  const hostRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<BuddyStage | null>(null)
  const buddyTimer = useRef(0)
  const bannerTimer = useRef(0)
  /** Picked, about to appear as the buddy. */
  const pending = useRef(false)
  const [status, setStatus] = useState<Status>('loading')
  const [banner, setBanner] = useState(0)
  const [live, setLive] = useState('')
  const reduced = useSyncExternalStore(
    subscribeReduced,
    () => window.matchMedia(REDUCED).matches,
    () => false,
  )
  const buddy = useSyncExternalStore(subscribeBuddy, readBuddy, () => null)
  const following = buddy?.id === SECRET_ID

  const select = useCallback(() => {
    stageRef.current?.greet()
    setBanner((n) => n + 1)
    setLive(
      `${SECRET_NAME} selected. ${SECRET_NAME} now follows you around the site: click him to come back here.`,
    )
    window.clearTimeout(buddyTimer.current)
    pending.current = true
    buddyTimer.current = window.setTimeout(
      () => {
        pending.current = false
        chooseBuddy(SECRET_ID, SECRET_NAME)
      },
      motionAllowed() ? BUDDY_AFTER : 0,
    )
    window.clearTimeout(bannerTimer.current)
    bannerTimer.current = window.setTimeout(() => setBanner(0), BANNER_FOR)
  }, [])

  useEffect(
    () => () => {
      window.clearTimeout(bannerTimer.current)
      window.clearTimeout(buddyTimer.current)
      // Left mid-select: he still follows.
      if (pending.current) chooseBuddy(SECRET_ID, SECRET_NAME)
      pending.current = false
    },
    [],
  )

  // The 3D clown, loaded after paint. Reduced motion is baked into the
  // character (a still pose), so a change rebuilds it.
  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    let cancelled = false
    const load = hasWebGL2()
      ? import('@/components/buddy/buddyStage')
      : Promise.reject(new Error('WebGL 2 is not available'))
    load
      .then(({ createBuddyStage }) => {
        if (cancelled) return
        const stage = createBuddyStage(host, {
          id: SECRET_ID,
          reducedMotion: reduced,
          greet: false,
          // The select ring's resolution (select/stage.ts): he looks like the
          // residents, and his face reads.
          lines: 320,
          fill: 0.8,
          yaw: 0.3,
          onReady: () => {
            if (!cancelled) setStatus('ready')
          },
          onLost: () => {
            if (cancelled) return
            stageRef.current?.dispose()
            stageRef.current = null
            setStatus('fallback')
          },
        })
        stageRef.current = stage
        if (process.env.NODE_ENV === 'development')
          window.__nobody = {
            ...stage.debug,
            select,
            greet: () => stage.greet(),
            ready: () => stage.debug.triangles() > 0,
          }
      })
      .catch(() => {
        if (!cancelled) setStatus('fallback')
      })
    return () => {
      cancelled = true
      stageRef.current?.dispose()
      stageRef.current = null
      if (process.env.NODE_ENV === 'development') delete window.__nobody
    }
  }, [reduced, select])

  const figcaption = (
    <figcaption className='mt-5 text-right'>{caption}</figcaption>
  )
  if (status === 'fallback') return <figure>{figcaption}</figure>
  const ready = status === 'ready'

  return (
    <figure
      // Clicking the buddy here (he's home) makes him bow instead (Buddy.tsx).
      {...{ [NOT_FOUND_MARK]: '' }}
      // As tall as the screen allows under the header with his button and
      // caption (one screen from 1280×720 up), never tiny on a phone held
      // sideways.
      className='mx-auto w-full max-w-[min(100%,max(16rem,calc((100dvh_-_17.5rem)*5/6)))]'
    >
      <div className='relative aspect-[5/6] w-full'>
        <div
          ref={hostRef}
          role='img'
          aria-label={`${SECRET_NAME}, a grinning clown in a pink-and-teal suit and a party hat, ${
            reduced ? 'waving hello' : 'skipping on the spot and waving'
          }.`}
          className={clsx(
            'nobody-host',
            'absolute inset-0 transition-opacity duration-500 motion-reduce:transition-none',
            ready ? 'opacity-100' : 'opacity-0',
          )}
        />
        {banner > 0 && (
          <div
            key={banner}
            aria-hidden
            className='pointer-events-none absolute inset-x-0 top-[60%] flex justify-center'
          >
            {/* The sticker's shape, in the tagline's and title's type. */}
            <div className='nobody-banner flex flex-col items-center'>
              <p className='rounded-full bg-ink px-5 pb-2 pt-1.5 font-display text-[2.75rem] font-bold leading-none tracking-[-0.035em] text-paper shadow-[0_10px_28px_-10px_rgb(0_0_0/0.5)]'>
                {SECRET_NAME}
              </p>
              <p className='-mt-1.5 rotate-[-3deg] rounded-full bg-accent px-3 py-1 font-display text-[1.625rem] font-bold leading-none tracking-[-0.03em] text-on-accent shadow-[0_6px_16px_-6px_rgb(0_0_0/0.4)]'>
                selected!
              </p>
            </div>
          </div>
        )}
      </div>

      <div
        className={clsx(
          '-mt-1 flex flex-col items-center gap-2 transition-opacity duration-500 motion-reduce:transition-none',
          ready ? 'opacity-100' : 'pointer-events-none opacity-0',
        )}
      >
        <button
          type='button'
          data-default
          onClick={select}
          disabled={!ready}
          aria-describedby='nobody-hint'
          className='nobody-button'
        >
          <span className='nobody-label'>
            {following ? (
              <>
                Selected <span aria-hidden>✓</span>
              </>
            ) : (
              <>
                <span className='underline underline-offset-2'>S</span>
                elect
                {/* A lone "Select" says nothing to a screen reader: whom? */}
                <span className='sr-only'> {SECRET_NAME}</span>
              </>
            )}
          </span>
        </button>
        <p id='nobody-hint' className={clsx(type.meta, 'min-h-4')}>
          {following ? `${SECRET_NAME} is following you around the site.` : ''}
        </p>
      </div>
      {figcaption}
      <p aria-live='polite' aria-atomic className='sr-only'>
        {live}
      </p>
    </figure>
  )
}
