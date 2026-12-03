'use client'

import {
  cameFromWall,
  flightImage,
  takeFlight,
  type FlyerFlight,
} from '@/lib/flyerTransition'
import { motionAllowed, subscribeMotion } from '@/lib/motion'
import clsx from 'clsx'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
} from 'react'
import { displayFont } from '@/components/layout/displayFont'
import DitherBackdrop from './DitherBackdrop'
import styles from './EventStage.module.css'
import InteractiveFlyer from './InteractiveFlyer'
import { landFlight, type Landing } from './landFlight'

const INFO_KEY = 'ec-event-info'
/**
 * Split screen from here on; below it (phones, portrait tablets) it's one
 * simple scrolling column. Same query in EventStage.module.css and in the
 * Tailwind variants below.
 */
const DESKTOP = '(min-width: 768px) and (min-aspect-ratio: 4/5)'

// Hidden or shown info, remembered for the session across event pages.
let infoHidden: boolean | null = null
const infoListeners = new Set<() => void>()

function readInfoHidden() {
  if (infoHidden === null) {
    try {
      infoHidden = sessionStorage.getItem(INFO_KEY) === 'hidden'
    } catch {
      infoHidden = false
    }
  }
  return infoHidden
}

function setInfoHidden(hidden: boolean) {
  infoHidden = hidden
  try {
    sessionStorage.setItem(INFO_KEY, hidden ? 'hidden' : 'shown')
  } catch {}
  infoListeners.forEach((listener) => listener())
}

function subscribeInfo(listener: () => void) {
  infoListeners.add(listener)
  return () => {
    infoListeners.delete(listener)
  }
}

function subscribeDesktop(listener: () => void) {
  const query = matchMedia(DESKTOP)
  query.addEventListener('change', listener)
  return () => query.removeEventListener('change', listener)
}

/** Typing somewhere, Escape belongs to that field. */
const isField = (el: EventTarget | null) =>
  el instanceof HTMLElement &&
  !!el.closest(
    'input, textarea, select, [contenteditable]:not([contenteditable="false"])',
  )

interface EventStageProps {
  slug: string
  title: string
  cover: string
  width: number
  height: number
  /** e.g. 'Fri 12 Jun 2026', under the flyer in the zoom view. */
  caption: string
  /** The info column: title, ticket, write-up. */
  children: ReactNode
}

/**
 * The event page's frame. Desktop: the flyer centred on the left, the info on
 * the right, all on one screen; "Hide info" slides the info away and the
 * flyer glides to the middle. Phones: flyer first, info below, scrolling.
 * Arriving from the wall, the clicked flyer flies in from its tile. The
 * close button (and Escape) goes back to the wall.
 */
export default function EventStage({
  slug,
  title,
  cover,
  width,
  height,
  caption,
  children,
}: EventStageProps) {
  const router = useRouter()
  const stageRef = useRef<HTMLDivElement>(null)
  const posterRef = useRef<HTMLDivElement>(null)
  const enterRef = useRef<HTMLDivElement>(null)
  const probeRef = useRef<HTMLDivElement>(null)
  const landing = useRef<Landing | null>(null)
  const landed = useRef(false)

  // Only set on a client-side navigation from the wall (see flyerTransition).
  // Motion paused or reduced: no flight, the page just appears (its CSS
  // entrance is a short fade for reduced motion, instant when paused).
  const [flight] = useState<FlyerFlight | null>(() => {
    const f = takeFlight(slug)
    return f && motionAllowed() ? f : null
  })
  const hidden = useSyncExternalStore(
    subscribeInfo,
    readInfoHidden,
    () => false,
  )
  const desktop = useSyncExternalStore(
    subscribeDesktop,
    () => matchMedia(DESKTOP).matches,
    () => false,
  )
  const collapsed = hidden && desktop

  // The flyer flies in from the wall: set up before the first paint, so the
  // first frame already shows it on its tile.
  useLayoutEffect(() => {
    const poster = posterRef.current
    const enter = enterRef.current
    if (!flight || landed.current || !poster || !enter) return
    const current = landFlight({
      flight,
      image: flightImage(flight),
      target: poster,
      poster: enter,
      onLanded: () => {
        landed.current = true
      },
    })
    landing.current = current
    // Motion paused mid-flight: land at once.
    const unsubscribe = subscribeMotion(() => {
      if (!motionAllowed()) current.cancel()
    })
    return () => {
      unsubscribe()
      current.cancel()
      landing.current = null
    }
  }, [flight])

  // How much bigger the poster gets when it moves to the middle.
  useLayoutEffect(() => {
    const stage = stageRef.current
    const poster = posterRef.current
    const probe = probeRef.current
    if (!stage || !poster || !probe) return
    const measure = () => {
      const grow =
        poster.offsetWidth && probe.offsetWidth
          ? Math.min(2, Math.max(1, probe.offsetWidth / poster.offsetWidth))
          : 1
      stage.style.setProperty('--grow', grow.toFixed(4))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(stage)
    return () => observer.disconnect()
  }, [])

  const close = useCallback(() => {
    // Back keeps the wall where the visitor left it; otherwise open it anew.
    if (cameFromWall()) router.back()
    else router.push('/')
  }, [router])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing) return
      // The zoomed flyer (a dialog) closes first.
      if (document.querySelector('dialog[open]') || isField(e.target)) return
      e.preventDefault()
      close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [close])

  function toggleInfo() {
    // Still flying in? Land now, the poster is about to move anyway.
    landing.current?.cancel()
    setInfoHidden(!hidden)
  }

  function onCloseClick(e: MouseEvent<HTMLAnchorElement>) {
    // New tab, new window: let the link do its thing.
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
      return
    e.preventDefault()
    close()
  }

  return (
    <>
      <DitherBackdrop instant={!!flight} />

      {/* First in the tab order after the header: hide the info, close. */}
      <div
        className={clsx(
          styles.controlsEnter,
          // On the header's row, level with the logo and the bar: even at
          // 320px the bar leaves the × its own 44px with air on both sides.
          'fixed right-[max(0.75rem,env(safe-area-inset-right))] top-[max(13px,env(safe-area-inset-top))] z-40 flex items-center gap-2 sm:right-[max(1.25rem,env(safe-area-inset-right))]',
        )}
      >
        <button
          type='button'
          onClick={toggleInfo}
          aria-expanded={!hidden}
          aria-controls='event-info'
          className='glass hidden h-11 cursor-pointer items-center gap-2 rounded-full border border-ink/10 pl-3.5 pr-4 text-[13px] font-medium text-ink shadow-[0_8px_30px_-12px_rgb(0_0_0/0.3)] transition-colors hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent [@media(min-width:768px)_and_(min-aspect-ratio:4/5)]:inline-flex'
        >
          <svg
            viewBox='0 0 20 20'
            aria-hidden
            className='size-[18px]'
            fill='none'
            stroke='currentColor'
            strokeWidth='1.6'
            strokeLinejoin='round'
          >
            <rect x='2.75' y='3.75' width='14.5' height='12.5' rx='2.5' />
            <path
              d='M12.25 4v12'
              className='transition-transform duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)] motion-reduce:transition-none'
              style={{ transform: hidden ? 'translateX(2.5px)' : 'none' }}
            />
            <path
              d='M12.5 4h2.25a2.25 2.25 0 0 1 2.25 2.25v7.5A2.25 2.25 0 0 1 14.75 16H12.5Z'
              fill='currentColor'
              stroke='none'
              className='transition-opacity duration-300'
              style={{ opacity: hidden ? 0 : 0.35 }}
            />
          </svg>
          {hidden ? 'Show info' : 'Hide info'}
        </button>

        <Link
          href='/'
          onClick={onCloseClick}
          aria-label='Close, back to all flyers'
          title='Back to all flyers (Esc)'
          className='glass group grid size-11 shrink-0 place-items-center rounded-full border border-ink/10 text-ink shadow-[0_8px_30px_-12px_rgb(0_0_0/0.3)] transition-colors hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent'
        >
          <svg
            viewBox='0 0 20 20'
            aria-hidden
            className='size-[18px] transition-transform duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:rotate-90 motion-reduce:transition-none'
            fill='none'
            stroke='currentColor'
            strokeWidth='1.8'
            strokeLinecap='round'
          >
            <path d='m5.5 5.5 9 9m0-9-9 9' />
          </svg>
        </Link>
      </div>

      <div
        ref={stageRef}
        data-info={hidden ? 'hidden' : 'shown'}
        style={{ '--ar': `${width} / ${height}` } as CSSProperties}
        className={clsx(
          styles.stage,
          // Desktop is one screen: no page scroll, no footer.
          '[@media(min-width:768px)_and_(min-aspect-ratio:4/5)]:[body:has(&)_footer]:hidden [@media(min-width:768px)_and_(min-aspect-ratio:4/5)]:[html:has(&)]:overflow-hidden',
        )}
      >
        <div ref={probeRef} aria-hidden className={styles.probe} />

        <div ref={posterRef} className={styles.poster}>
          <div
            ref={enterRef}
            data-flight={flight ? '' : undefined}
            className={styles.posterEnter}
          >
            <InteractiveFlyer
              src={cover}
              width={width}
              height={height}
              title={title}
              caption={caption}
            />
          </div>
        </div>

        <div
          id='event-info'
          inert={collapsed}
          aria-hidden={collapsed || undefined}
          // The title's and the lineup's face (displayFont.ts).
          className={clsx(styles.info, displayFont.variable)}
        >
          <div
            data-flight={flight ? '' : undefined}
            className={styles.infoEnter}
          >
            {children}
          </div>
        </div>
      </div>
    </>
  )
}
