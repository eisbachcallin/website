'use client'

import {
  NOT_FOUND_MARK,
  chooseBuddy,
  readBuddy,
  subscribeBuddy,
} from '@/components/buddy/store'
import { Glyph } from '@/components/select/desktop/glyphs'
import { SECRET_ID, SECRET_NAME } from '@/components/select/types'
import { claimSelectMusic, trackFor } from '@/lib/audio'
import { motionAllowed, useMotionAllowed } from '@/lib/motion'
import clsx from 'clsx'
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type KeyboardEvent,
} from 'react'
import type { NobodyStage } from './nobodyStage'
import PixelWord, { TECHNO_ROWS } from './PixelWord'

type Status = 'loading' | 'ready' | 'fallback'

const REDUCED = '(prefers-reduced-motion: reduce)'
/**
 * His kickflip, then the banner once he's landed (it would hide the board
 * flipping), then he follows you (as on /about). Without motion: at once.
 */
const BANNER_AT = 950
const BANNER_FOR = 2000
const BUDDY_AFTER = 1400
const TITLE = 'Nobody.exe'

/** Low stats are cool cyan, high ones hot magenta (the about select's meter). */
const SEGMENTS = [
  '#5ff8ff',
  '#6fe2ff',
  '#82ccff',
  '#96b4ff',
  '#a99cff',
  '#bb84ff',
  '#cc6cff',
  '#dc56f6',
  '#ee46e6',
  '#ff3dd2',
]

const STATS = [
  { label: 'Kickflips', value: 10 },
  { label: 'Honk', value: 9 },
  { label: 'Exists', value: 0 },
]

declare global {
  interface Window {
    /** Development only: deterministic control for screenshots. */
    __nobody?: NobodyStage['debug'] & {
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

/** Enter means something here already (a link, a button, a field). */
function ownsEnter(el: Element | null) {
  return !!el?.closest(
    'a, button, input, textarea, select, summary, [contenteditable=""], [contenteditable="true"], [role="button"], [role="link"]',
  )
}

/**
 * The 404's secret: Nobody, a rainbow circus clown on a skateboard (built
 * like the residents, select/characters/nobody.ts), alone on a character
 * select in a Windows 98 window, in the about select's PS1 look. He isn't a
 * resident and shows up nowhere else: Select (or Enter, or a click on him)
 * plays his kickflip, a "NOBODY SELECTED!" and then he follows the visitor
 * around the site like a resident would. three.js loads after paint; this
 * file ships with every page (the root not-found's), so it stays light and
 * its styles live in globals.css (the nobody- block). Without WebGL 2 the
 * window goes and the page's text stays. While the window shows (not
 * rolled up) his track plays in place of the buddy's loop, as on the about
 * select (claimSelectMusic in src/lib/audio.ts): with Nobody as the buddy
 * it's the same loop going on, and leaving hands back to the buddy's.
 */
export default function SecretClown() {
  const hostRef = useRef<HTMLDivElement>(null)
  const frameRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<NobodyStage | null>(null)
  const buddyTimer = useRef(0)
  const bannerTimer = useRef(0)
  /** Picked, about to appear as the buddy. */
  const pending = useRef(false)
  const [status, setStatus] = useState<Status>('loading')
  const [banner, setBanner] = useState(0)
  const [live, setLive] = useState('')
  const [minimized, setMinimized] = useState(false)
  const reduced = useSyncExternalStore(
    subscribeReduced,
    () => window.matchMedia(REDUCED).matches,
    () => false,
  )
  const motion = useMotionAllowed()
  const buddy = useSyncExternalStore(subscribeBuddy, readBuddy, () => null)
  const following = buddy?.id === SECRET_ID

  const select = useCallback(() => {
    stageRef.current?.select()
    const moving = motionAllowed()
    window.clearTimeout(bannerTimer.current)
    bannerTimer.current = window.setTimeout(
      () => {
        setBanner((n) => n + 1)
        bannerTimer.current = window.setTimeout(() => setBanner(0), BANNER_FOR)
      },
      moving ? BANNER_AT : 0,
    )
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
      moving ? BUDDY_AFTER : 0,
    )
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

  // His music, while his window shows (not rolled up, not gone for lack of
  // WebGL 2).
  const showing = status !== 'fallback' && !minimized
  useEffect(() => {
    if (!showing) return
    const music = claimSelectMusic()
    music.set(trackFor(SECRET_ID))
    return music.release
  }, [showing])

  // The 3D select, loaded after paint. Reduced motion is baked into the
  // character (a still pose), so a change rebuilds it.
  useEffect(() => {
    const host = hostRef.current
    const frame = frameRef.current
    if (!host || !frame) return
    let cancelled = false
    const load = hasWebGL2()
      ? import('./nobodyStage')
      : Promise.reject(new Error('WebGL 2 is not available'))
    load
      .then(({ createNobodyStage }) => {
        if (cancelled) return
        const stage = createNobodyStage(host, {
          frame,
          reducedMotion: reduced,
          onReady: () => {
            if (!cancelled) setStatus('ready')
          },
          onLost: () => {
            if (cancelled) return
            stageRef.current?.dispose()
            stageRef.current = null
            setStatus('fallback')
          },
          onActivate: () => {
            if (!cancelled) select()
          },
        })
        stageRef.current = stage
        if (process.env.NODE_ENV === 'development')
          window.__nobody = {
            ...stage.debug,
            select,
            greet: () => stage.select(),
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

  // Enter selects while nothing else has focus (the window is the page's
  // only game).
  useEffect(() => {
    if (status === 'fallback') return
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Enter' || e.repeat || e.defaultPrevented) return
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
      // The first-visit intro takes any key as "skip".
      if (document.documentElement.dataset.intro) return
      const active = document.activeElement
      if (active && active !== document.body) return
      e.preventDefault()
      select()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [status, select])

  /** Enter inside the window (not on a button) selects too. */
  function onKeyDown(e: KeyboardEvent<HTMLElement>) {
    if (e.key !== 'Enter' || e.repeat || e.defaultPrevented) return
    if (ownsEnter(e.target as Element)) return
    e.preventDefault()
    select()
  }

  if (status === 'fallback') return null
  const ready = status === 'ready'

  return (
    <section
      // Clicking the buddy here (he's home) makes him bow instead (Buddy.tsx).
      {...{ [NOT_FOUND_MARK]: '' }}
      aria-labelledby='nobody-title'
      tabIndex={-1}
      data-minimized={minimized || undefined}
      onKeyDown={onKeyDown}
      className='nobody-window'
    >
      <div className='nobody-titlebar'>
        <h2 id='nobody-title' className='nobody-title'>
          {TITLE}
        </h2>
        <div className='nobody-controls'>
          <button
            type='button'
            aria-label={minimized ? `Restore ${TITLE}` : `Minimize ${TITLE}`}
            aria-expanded={!minimized}
            onClick={() => setMinimized((m) => !m)}
            className='nobody-ctrl'
          >
            <Glyph name={minimized ? 'restore' : 'minimize'} />
          </button>
          <button
            type='button'
            aria-label={`Maximize ${TITLE}`}
            disabled
            className='nobody-ctrl'
          >
            <Glyph name='maximize' />
          </button>
          {/* Nobody can't be closed. */}
          <button
            type='button'
            aria-label={`Close ${TITLE}`}
            disabled
            data-close
            className='nobody-ctrl'
          >
            <Glyph name='close' />
          </button>
        </div>
      </div>

      <div className='nobody-body'>
        <div className='nobody-panes'>
          <div className='nobody-scene nobody-well'>
            <div className='nobody-stage'>
              <div aria-hidden className='nobody-backdrop' />
              <div
                ref={hostRef}
                role='img'
                aria-label={`${SECRET_NAME}, a rainbow clown with a big afro and red shoes, ${
                  reduced
                    ? 'standing on his skateboard'
                    : 'riding his skateboard, leaning back and forth'
                }.`}
                className={clsx(
                  'nobody-host',
                  'transition-opacity duration-500 motion-reduce:transition-none',
                  ready ? 'opacity-100' : 'opacity-0',
                )}
              />

              {/* Over the 3D view; only the button takes the pointer, so a
                  drag anywhere else turns him. */}
              <div className='pointer-events-none absolute inset-0 z-[2] flex flex-col px-2 pb-3 pt-2.5 sm:px-3'>
                <p aria-hidden className='nobody-tech self-start pl-1'>
                  ▶ 1P · Secret select
                </p>
                {/* Where he stands; the stage frames him here. */}
                <div ref={frameRef} aria-hidden className='min-h-0 flex-1' />
                <h3 className='flex shrink-0 justify-center'>
                  <span className='sr-only'>{SECRET_NAME}</span>
                  <PixelWord text='NOBODY' className='nobody-name' />
                </h3>
                <p aria-hidden className='nobody-tech mt-1.5 text-center'>
                  aka the eighth resident
                </p>
                <div className='mt-2 flex shrink-0 justify-center'>
                  <button
                    type='button'
                    data-default
                    onClick={select}
                    disabled={!ready}
                    aria-describedby='nobody-hint'
                    className='nobody-button pointer-events-auto'
                  >
                    <span className='nobody-label'>
                      {following ? (
                        <>
                          Selected <span aria-hidden>✓</span>
                        </>
                      ) : (
                        <>
                          <span className='underline underline-offset-2'>
                            S
                          </span>
                          elect
                          {/* A lone "Select" says nothing to a screen reader: whom? */}
                          <span className='sr-only'> {SECRET_NAME}</span>
                        </>
                      )}
                    </span>
                  </button>
                </div>
              </div>

              {!ready && (
                <p
                  aria-hidden
                  className={clsx(
                    'nobody-tech pointer-events-none absolute inset-x-0 top-[40%] z-[2] text-center',
                    motion && 'nobody-blink',
                  )}
                >
                  Now loading…
                </p>
              )}

              {banner > 0 && (
                <div
                  key={banner}
                  aria-hidden
                  className='pointer-events-none absolute inset-x-2 top-[24%] z-[3] flex justify-center'
                >
                  <div className='nobody-banner flex flex-col items-center gap-2'>
                    <PixelWord text='NOBODY' className='nobody-banner-name' />
                    <PixelWord
                      text='SELECTED!'
                      rows={TECHNO_ROWS}
                      shadow='#6b1fd6'
                      className='nobody-banner-selected'
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* His card: class, stats, a line about him. */}
          <article
            aria-label={`About ${SECRET_NAME}`}
            className='nobody-info nobody-well'
          >
            <div className='nobody-card'>
              <div className='nobody-strip'>
                <span>1P · Secret</span>
                <span className='nobody-num' aria-label='Eighth of seven'>
                  08 - 07
                </span>
              </div>
              <div className='flex flex-col gap-3.5 p-3.5'>
                <p className='leading-tight'>
                  <span className='nobody-tech mr-2'>Class</span>
                  <span className='font-sans text-[13px] font-semibold'>
                    Kickflip clown
                  </span>
                </p>
                <dl className='grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3.5 gap-y-2'>
                  {STATS.map((stat, row) => (
                    <div key={stat.label} className='contents'>
                      <dt className='nobody-tech'>{stat.label}</dt>
                      <dd className='flex items-center gap-3'>
                        <span aria-hidden className='nobody-bar'>
                          {SEGMENTS.map((colour, i) => {
                            const on = i < stat.value
                            return (
                              <span
                                key={i}
                                className={clsx(
                                  'nobody-seg',
                                  on && motion && 'nobody-seg-in',
                                )}
                                style={
                                  on
                                    ? ({
                                        '--seg': colour,
                                        animationDelay: `${row * 70 + i * 30}ms`,
                                      } as CSSProperties)
                                    : undefined
                                }
                                data-on={on || undefined}
                              />
                            )
                          })}
                        </span>
                        <span className='nobody-num w-[2.6ch] text-right'>
                          {stat.value}
                          <span className='sr-only'> out of 10</span>
                        </span>
                      </dd>
                    </div>
                  ))}
                </dl>
                <p className='text-pretty font-sans text-[14px] leading-relaxed text-white/90'>
                  Lives on pages that don’t exist. Nobody kickflips like him,
                  nobody honks like him, and nobody has ever seen him on a
                  lineup.
                </p>
              </div>
            </div>
          </article>
        </div>

        {/* A classic status bar: how to play. */}
        <p id='nobody-hint' className='nobody-field'>
          {following ? (
            <span className='truncate'>
              {SECRET_NAME} is following you around the site
            </span>
          ) : (
            <>
              <span className='truncate [@media(pointer:coarse)]:hidden'>
                Click him or press Enter to select · drag to turn
              </span>
              <span className='hidden truncate [@media(pointer:coarse)]:inline'>
                Tap him to select · drag to turn him
              </span>
            </>
          )}
        </p>
      </div>
      <p aria-live='polite' aria-atomic className='sr-only'>
        {live}
      </p>
    </section>
  )
}
