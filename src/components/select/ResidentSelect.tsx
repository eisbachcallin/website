'use client'

import {
  OPEN_RESIDENTS,
  chooseBuddy,
  readBuddy,
  subscribeBuddy,
} from '@/components/buddy/store'
import type { Resident } from '@/config/residents'
import {
  claimSelectMusic,
  setMuted,
  trackFor,
  useMuted,
  type SelectMusic,
} from '@/lib/audio'
import { motionAllowed, useMotionAllowed, useMotionPaused } from '@/lib/motion'
import clsx from 'clsx'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
} from 'react'
import win from './desktop/win98.module.css'
import {
  LinkChips,
  NameArt,
  PixelArrow,
  SpeakerIcon,
  StatBars,
  pad2,
} from './parts'
import { nameFontsReady } from './nameStyles'
import ResidentList from './ResidentList'
import styles from './select.module.css'
import { createBlips, type Blips } from './sound'
import type { SelectStage } from './stage'
import { CHARACTER_IDS, type CharacterId } from './types'

type Status = 'loading' | 'ready' | 'fallback'

const N = CHARACTER_IDS.length
const REDUCED = '(prefers-reduced-motion: reduce)'
/** The select move and the banner, then the buddy appears. */
const BUDDY_AFTER = 950
const BANNER_FOR = 1900
/**
 * The front resident's track follows once the ring has rested on them this
 * long (ms), so spinning past someone doesn't flash their track.
 */
const MUSIC_SETTLE = 160
const mod = (n: number, m: number) => ((n % m) + m) % m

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

/** Focus is somewhere the arrow keys already mean something. */
function ownsArrows(el: Element | null) {
  return !!el?.closest(
    'input, textarea, select, [contenteditable=""], [contenteditable="true"], [role="slider"], [role="radio"], [role="tab"], [role="menuitem"], [role="option"], [role="listbox"], [role="spinbutton"], [role="textbox"], [role="combobox"], [role="grid"], [role="tree"]',
  )
}

/** Enter means something here already (a link, a button, a field). */
function ownsEnter(el: Element | null) {
  return !!el?.closest(
    'a, button, input, textarea, select, summary, [contenteditable=""], [contenteditable="true"], [role="button"], [role="link"]',
  )
}

/**
 * The about page's PS1-style character select, made to live inside a
 * window: the residents stand on a turntable on deep purple; ◄ ► (or arrow
 * keys, a swipe, a click on a silhouette) turn it, and the panel follows
 * whoever is in front. SELECT (or Enter, or a click on the front character)
 * picks them: their move, a "<NAME> SELECTED!" moment, and then a small
 * version of them follows the visitor around the site. three.js loads after
 * paint; without WebGL 2 the residents show as a plain list.
 *
 * Music: whoever is in front plays their own track (src/config/music.ts),
 * in place of the buddy's loop (claimSelectMusic in src/lib/audio.ts), and
 * picking them hands it on to the buddy without a seam. It stops when the
 * select goes (or `music` turns off) and the buddy's loop comes back.
 */
export default function ResidentSelect({
  residents,
  startId,
  music = true,
}: {
  residents: Resident[]
  /** Who's in front when it mounts, unless the URL names someone. */
  startId?: string
  /** Play the front resident's track (off while the window is rolled up). */
  music?: boolean
}) {
  // The ring's order is the characters' order.
  const ordered = useMemo(
    () =>
      CHARACTER_IDS.map((id) => residents.find((r) => r.id === id)).filter(
        (r): r is Resident => !!r,
      ),
    [residents],
  )

  const rootRef = useRef<HTMLDivElement>(null)
  const hostRef = useRef<HTMLDivElement>(null)
  const frameRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<SelectStage | null>(null)
  const blipsRef = useRef<Blips | null>(null)
  const musicRef = useRef<SelectMusic | null>(null)
  /** The front resident's track has played since this select mounted. */
  const musicStarted = useRef(false)
  const indexRef = useRef(0)
  const onScreenRef = useRef(false)
  const liveTimer = useRef(0)
  const buddyTimer = useRef(0)
  const bannerTimer = useRef(0)
  /** Picked, about to appear as the buddy. */
  const pending = useRef<Resident | null>(null)

  const [index, setIndex] = useState(0)
  const [status, setStatus] = useState<Status>('loading')
  const [nudge, setNudge] = useState<{ dir: -1 | 1; n: number } | null>(null)
  const [banner, setBanner] = useState<{
    id: CharacterId
    name: string
    n: number
  } | null>(null)
  const [live, setLive] = useState('')
  // The OS setting is baked into the characters (a change rebuilds the
  // stage); pausing motion is followed live, by the stage itself too.
  const reduced = useSyncExternalStore(
    subscribeReduced,
    () => window.matchMedia(REDUCED).matches,
    () => false,
  )
  const motion = useMotionAllowed()
  /** Paused motion silences the select too; the mute stays as it was. */
  const paused = useMotionPaused()
  /** The site's mute: the status bar's speaker is the same switch. */
  const muted = useMuted()
  const buddy = useSyncExternalStore(subscribeBuddy, readBuddy, () => null)

  const resident = ordered[index]
  const following = buddy?.id === resident.id

  /** Sound only starts once someone has played with the select. */
  const unlock = useCallback(() => blipsRef.current?.unlock(), [])

  /** Someone new is in front: panel, blip, and (once it settles) an announcement. */
  const showFront = useCallback(
    (i: number) => {
      if (i === indexRef.current) return
      indexRef.current = i
      setIndex(i)
      blipsRef.current?.cursor()
      window.clearTimeout(liveTimer.current)
      liveTimer.current = window.setTimeout(() => {
        const r = ordered[i]
        setLive(`${r.name}, ${r.role}. ${i + 1} of ${ordered.length}.`)
      }, 350)
    },
    [ordered],
  )

  const go = useCallback(
    (dir: -1 | 1) => {
      unlock()
      setNudge((n) => ({ dir, n: (n?.n ?? 0) + 1 }))
      const stage = stageRef.current
      if (stage) stage.step(dir)
      else showFront(mod(indexRef.current + dir, N))
    },
    [unlock, showFront],
  )

  /** Pick whoever is in front: their move, the banner, then they follow you. */
  const select = useCallback(() => {
    unlock()
    const r = ordered[indexRef.current]
    stageRef.current?.select()
    blipsRef.current?.select()
    setBanner((b) => ({ id: r.id, name: r.name, n: (b?.n ?? 0) + 1 }))
    window.clearTimeout(liveTimer.current)
    setLive(
      `${r.name} selected. ${r.name} now follows you around the site: click them to come back here.`,
    )
    window.clearTimeout(buddyTimer.current)
    pending.current = r
    buddyTimer.current = window.setTimeout(
      () => {
        pending.current = null
        chooseBuddy(r.id, r.name)
      },
      // (Read now, not a dependency: a new select() would rebuild the stage.)
      motionAllowed() ? BUDDY_AFTER : 0,
    )
    window.clearTimeout(bannerTimer.current)
    bannerTimer.current = window.setTimeout(() => setBanner(null), BANNER_FOR)
  }, [ordered, unlock])

  // Sound: silent until the first interaction, and while the site is muted.
  useEffect(() => {
    const blips = createBlips()
    blipsRef.current = blips
    return () => {
      blips.dispose()
      blipsRef.current = null
    }
  }, [])

  // The front resident's music, for as long as the select is here.
  useEffect(() => {
    const claim = claimSelectMusic()
    musicRef.current = claim
    return () => {
      claim.release()
      musicRef.current = null
      musicStarted.current = false
    }
  }, [])

  // Each name has its own face, fetched when first shown: once the page has
  // settled, fetch the rest, so turning the ring never flashes a fallback.
  useEffect(() => {
    const t = window.setTimeout(() => void nameFontsReady(), 2500)
    return () => window.clearTimeout(t)
  }, [])

  useEffect(
    () => () => {
      window.clearTimeout(liveTimer.current)
      window.clearTimeout(bannerTimer.current)
      window.clearTimeout(buddyTimer.current)
      // Closed or left mid-select: they still follow.
      const r = pending.current
      pending.current = null
      if (r) chooseBuddy(r.id, r.name)
    },
    [],
  )

  // Event pages link here by name (/about#Miso), the buddy by id
  // (/about#miso): bring them to the front. Otherwise start on the buddy.
  useEffect(() => {
    const find = (key: string) => {
      const k = key.toLowerCase()
      return k
        ? ordered.findIndex((r) => r.name.toLowerCase() === k || r.id === k)
        : -1
    }
    const fromHash = () => {
      try {
        return find(decodeURIComponent(location.hash.slice(1)))
      } catch {
        return -1
      }
    }
    const turnTo = (i: number) => {
      if (i < 0) return
      if (stageRef.current) stageRef.current.turnTo(i)
      else showFront(i)
    }
    let first = fromHash()
    if (first < 0 && startId) first = find(startId)
    // Someone's already following: the cursor starts on them, like a game
    // remembering your pick.
    if (first < 0) first = find(readBuddy()?.id ?? '')
    if (first >= 0 && first !== indexRef.current) {
      indexRef.current = first
      queueMicrotask(() => setIndex(first))
    }
    const onHash = () => turnTo(fromHash())
    const onOpen = (e: Event) => {
      const id = (e as CustomEvent<{ id?: string }>).detail?.id
      if (id) turnTo(find(id))
    }
    window.addEventListener('hashchange', onHash)
    window.addEventListener(OPEN_RESIDENTS, onOpen)
    return () => {
      window.removeEventListener('hashchange', onHash)
      window.removeEventListener(OPEN_RESIDENTS, onOpen)
    }
    // Only on mount: later turns come in as events.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ordered, showFront])

  // Whoever is in front plays their track (not the plain list's fallback).
  // It reads indexRef, which the effect above has just pointed at the
  // starting resident (the URL's, or the buddy's), so the first render's
  // placeholder never sounds. On arrival it starts at once; after that a
  // new track waits for the ring to rest (meanwhile the last one goes on).
  useEffect(() => {
    const claim = musicRef.current
    if (!claim) return
    const front = ordered[indexRef.current]
    const track =
      music && status !== 'fallback' && front ? trackFor(front.id) : null
    if (!track || track === claim.track || !musicStarted.current) {
      claim.set(track)
      if (track) musicStarted.current = true
      return
    }
    const t = window.setTimeout(() => claim.set(track), MUSIC_SETTLE)
    return () => window.clearTimeout(t)
  }, [music, status, index, ordered])

  // The 3D stage, loaded after paint. Reduced motion is baked into the
  // characters, so a change rebuilds it.
  useEffect(() => {
    const host = hostRef.current
    const frame = frameRef.current
    if (!host || !frame) return
    let cancelled = false
    const load = hasWebGL2()
      ? import('./stage')
      : Promise.reject(new Error('WebGL 2 is not available'))
    load
      .then(({ createSelectStage }) => {
        if (cancelled) return
        stageRef.current = createSelectStage(host, {
          frame,
          initial: indexRef.current,
          reducedMotion: reduced,
          onFront: (i) => {
            if (!cancelled) showFront(i)
          },
          onReady: () => {
            if (!cancelled) setStatus('ready')
          },
          onLost: () => {
            if (cancelled) return
            // The list takes over for good: free the scene and its watchers
            // now rather than when the page is left.
            stageRef.current?.dispose()
            stageRef.current = null
            setStatus('fallback')
          },
          onActivate: () => {
            if (!cancelled) select()
          },
        })
      })
      .catch(() => {
        if (!cancelled) setStatus('fallback')
      })
    return () => {
      cancelled = true
      stageRef.current?.dispose()
      stageRef.current = null
    }
  }, [reduced, showFront, select])

  // Is enough of the select on screen for the arrow keys to belong to it?
  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        onScreenRef.current =
          entry.isIntersecting &&
          (entry.intersectionRatio >= 0.3 ||
            entry.intersectionRect.height >= 260)
      },
      { threshold: [0, 0.15, 0.3, 0.5] },
    )
    observer.observe(root)
    return () => observer.disconnect()
  }, [status])

  // ◄ ► anywhere on the page while the select is in view; Enter too when
  // nothing else has focus.
  useEffect(() => {
    if (status === 'fallback') return
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return
      // The first-visit intro takes any key as "skip".
      if (document.documentElement.dataset.intro) return
      const root = rootRef.current
      if (!root) return
      const active = document.activeElement
      const inside = !!active && root.contains(active)
      const idle = !active || active === document.body
      if (!inside && !onScreenRef.current) return
      if (e.key === 'Enter' && idle && !e.repeat) {
        e.preventDefault()
        select()
        return
      }
      if (ownsArrows(active)) return
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
      e.preventDefault()
      go(e.key === 'ArrowRight' ? 1 : -1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [status, go, select])

  /** Enter inside the window (not on a button or link) selects. */
  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== 'Enter' || e.repeat || e.defaultPrevented) return
    if (ownsEnter(e.target as Element)) return
    e.preventDefault()
    select()
  }

  if (status === 'fallback') return <ResidentList residents={ordered} />

  const arrow = (dir: -1 | 1) => (
    <button
      type='button'
      aria-label={dir < 0 ? 'Previous resident' : 'Next resident'}
      aria-controls='select-panel'
      onClick={() => go(dir)}
      className={clsx(
        styles.arrow,
        'pointer-events-auto grid size-11 shrink-0 place-items-center rounded-sm',
      )}
    >
      {/* The blink stays mounted (the nudge restarts on each use), so both arrows blink in step. */}
      <span className={clsx('block', motion && styles.blink)}>
        <span
          key={nudge?.dir === dir ? nudge.n : 0}
          className={clsx(
            'block',
            nudge?.dir === dir &&
              (dir < 0 ? styles.nudgeLeft : styles.nudgeRight),
          )}
        >
          <PixelArrow dir={dir} />
        </span>
      </span>
    </button>
  )

  return (
    <div
      ref={rootRef}
      role='group'
      aria-roledescription='carousel'
      aria-label='Residents'
      onPointerDownCapture={unlock}
      onKeyDown={onKeyDown}
      className={styles.select}
    >
      <div className={styles.panes}>
        <div className={clsx(styles.scene, styles.well)}>
          <div className={styles.sceneInner}>
            <div
              aria-hidden
              className={clsx(
                styles.backdrop,
                'pointer-events-none absolute inset-0 -z-10',
              )}
            />
            <div
              ref={hostRef}
              aria-hidden
              className={clsx(
                styles.host,
                'absolute inset-0 z-0 overflow-hidden',
              )}
            />

            {/* Over the 3D view; only the buttons take the pointer, so drags
                anywhere else turn the ring. */}
            <div className='pointer-events-none absolute inset-0 z-[2] flex flex-col px-2 pb-3 pt-2.5 sm:px-3'>
              <p
                aria-hidden
                className={clsx(
                  styles.tech,
                  styles.eyebrow,
                  'self-start pl-1 text-[11px]',
                )}
              >
                ▶ 1P · Player select
              </p>
              {/* Where the front character stands; the stage frames it here. */}
              <div ref={frameRef} aria-hidden className='min-h-0 flex-1' />

              {/* ◄ NAME ►: a fixed height, so the frame never jumps. */}
              <div className='flex h-[max(76px,21cqh)] shrink-0 items-end justify-between gap-1'>
                {arrow(-1)}
                <div className='flex min-w-0 flex-1 flex-col items-center justify-end self-stretch text-center'>
                  <h3
                    id='select-name'
                    key={resident.id}
                    className={clsx(motion && styles.namePop)}
                  >
                    <span className='sr-only'>{resident.name}</span>
                    <span aria-hidden>
                      <NameArt id={resident.id} name={resident.name} />
                    </span>
                  </h3>
                  <p
                    aria-hidden={!resident.aka}
                    className={clsx(
                      styles.tech,
                      'mt-1.5 min-h-[1.3em] text-[11px]',
                    )}
                  >
                    {resident.aka && `aka ${resident.aka}`}
                  </p>
                </div>
                {arrow(1)}
              </div>

              <div className='mt-1.5 flex shrink-0 justify-center'>
                <button
                  type='button'
                  data-default
                  onClick={select}
                  aria-describedby='select-hint'
                  className={clsx(win.button, 'pointer-events-auto')}
                >
                  <span className={win.focusLabel}>
                    {following ? (
                      <>
                        Selected <span aria-hidden>✓</span>
                      </>
                    ) : (
                      <>
                        <span className='underline underline-offset-2'>S</span>
                        elect
                      </>
                    )}
                  </span>
                </button>
              </div>
            </div>

            {status === 'loading' && (
              <p
                aria-hidden
                className={clsx(
                  styles.tech,
                  motion && styles.blink,
                  'pointer-events-none absolute inset-x-0 top-[40%] z-[2] text-center text-xs',
                )}
              >
                Now loading…
              </p>
            )}

            {banner && (
              <div
                key={banner.n}
                aria-hidden
                className='pointer-events-none absolute inset-x-2 top-[30%] z-[3] flex flex-col items-center text-center'
              >
                <div className={styles.banner}>
                  <p className='leading-none'>
                    <NameArt
                      id={banner.id}
                      name={banner.name}
                      max={52}
                      width={84}
                      height={22}
                    />
                  </p>
                  <p
                    className={clsx(
                      styles.num,
                      'mt-1 text-[min(30px,6.5cqi)] leading-none',
                    )}
                  >
                    SELECTED!
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Whoever is in front: class, stats, bio, links. */}
        <article
          id='select-panel'
          aria-labelledby='select-name'
          className={clsx(styles.info, styles.well)}
        >
          <div
            key={resident.id}
            className={clsx(styles.infoInner, motion && styles.wipe)}
          >
            <div
              className={clsx(
                styles.strip,
                'flex shrink-0 items-center justify-between px-3 py-1.5',
              )}
            >
              <span className={clsx(styles.stripLabel, 'text-[10.5px]')}>
                1P · Resident
              </span>
              <span className={clsx(styles.num, 'text-[15px] leading-none')}>
                {pad2(index + 1)} - {pad2(N)}
              </span>
            </div>
            <div className='flex min-h-0 flex-1 flex-col gap-3.5 p-3.5'>
              <p className='shrink-0 leading-tight'>
                <span className={clsx(styles.tech, 'mr-2 text-[10.5px]')}>
                  Class
                </span>
                <span className='font-sans text-[13px] font-semibold'>
                  {resident.role}
                </span>
              </p>
              <div className='shrink-0'>
                <StatBars stats={resident.stats} animate={motion} />
              </div>
              <div
                tabIndex={0}
                role='region'
                aria-label={`About ${resident.name}`}
                className={clsx(
                  styles.bio,
                  'rounded-sm pr-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white',
                )}
              >
                <p className='font-sans text-[14px] leading-relaxed text-white/90'>
                  {resident.description}
                </p>
              </div>
              <div className='shrink-0'>
                <LinkChips links={resident.links} />
              </div>
            </div>
          </div>
        </article>
      </div>

      {/* A classic status bar: the sound, and how to play. The speaker is
          the site's mute (the same as the button next to pause), so there's
          one mute for the blips and all the music. While motion and sound
          are paused (the site's button) it shows off and can't be switched;
          the mute is kept for after. */}
      <div className={styles.status}>
        <button
          type='button'
          aria-pressed={!muted && !paused}
          aria-label='Sound'
          title={
            paused
              ? 'Sound paused: press play to hear it'
              : muted
                ? 'Sound off (for the whole site)'
                : 'Sound on (for the whole site)'
          }
          disabled={paused}
          onClick={() => {
            setMuted(!muted)
            if (muted) {
              unlock()
              blipsRef.current?.cursor()
            }
          }}
          className={clsx(win.field, styles.sound)}
        >
          {/* Both, the right one picked by html[data-mute] (set before the
              first paint: MuteToggle.tsx) and the pause's html[data-motion],
              so it's right before React has hydrated too. */}
          <span className='contents [html[data-motion=paused]_&]:hidden [html[data-mute]_&]:hidden'>
            <SpeakerIcon muted={false} />
          </span>
          <span className='hidden [html[data-motion=paused]_&]:contents [html[data-mute]_&]:contents'>
            <SpeakerIcon muted />
          </span>
        </button>
        <p
          id='select-hint'
          className={clsx(win.field, 'min-w-0 flex-1 truncate')}
        >
          <span className='truncate'>
            {following
              ? `${resident.name} is following you around the site`
              : '◄ ► or drag to turn · Enter to select'}
          </span>
        </p>
      </div>

      {/* Event pages link to /about#Miso: land on the select, which turns to them. */}
      <div aria-hidden className='pointer-events-none absolute left-0 top-0'>
        {ordered.map((r) => (
          <span key={r.id} id={r.name} className='absolute left-0 top-0' />
        ))}
      </div>

      <p aria-live='polite' aria-atomic className='sr-only'>
        {live}
      </p>
      <ResidentList residents={ordered} hiddenCopy />
    </div>
  )
}
