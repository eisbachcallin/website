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
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
} from 'react'
import { displayFont } from '@/components/layout/displayFont'
import {
  frameClass,
  infoColumnAttrs,
  InfoControls,
  infoFrameAttrs,
  InfoScript,
  InfoToggle,
  InlineScript,
  panelClass,
  useInfoPanel,
} from '@/components/layout/InfoPanel'
import DitherBackdrop from './DitherBackdrop'
import styles from './EventStage.module.css'
import InteractiveFlyer from './InteractiveFlyer'
import { landFlight, type Landing } from './landFlight'

/** Hidden or shown info, remembered for the session across event pages. */
const INFO_KEY = 'ec-event-info'

/**
 * How much bigger the poster may be in the middle (--grow, 1 to 2): the
 * centred poster's width (the probe's) over its width beside the info.
 * `now`: without the poster's transition (the first time). Self-contained:
 * GROW_SCRIPT runs it as it is.
 */
function setGrow(
  stage: HTMLElement,
  probe: HTMLElement,
  poster: HTMLElement,
  now?: boolean,
) {
  const grow =
    poster.offsetWidth && probe.offsetWidth
      ? Math.min(2, Math.max(1, probe.offsetWidth / poster.offsetWidth))
      : 1
  if (now) poster.style.transition = 'none'
  stage.style.setProperty('--grow', grow.toFixed(4))
  if (now) {
    // Applied with no transition (a call a minifier keeps forces the style
    // update), then the poster is back to its CSS.
    poster.getBoundingClientRect()
    poster.style.transition = ''
  }
}

/**
 * Right after the poster (probe, poster, script): a full page load measures
 * --grow while the HTML is parsed, so a poster that starts in the middle
 * (the info hidden earlier, InfoScript) has its size at the first paint, not
 * once React arrives.
 */
const GROW_SCRIPT = `try{var p=document.currentScript.previousElementSibling;(${setGrow})(p.parentElement,p.previousElementSibling,p,true)}catch(e){}`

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
  // Split screen (InfoPanel.tsx SPLIT): the info beside the poster.
  const { hidden, collapsed, setHidden } = useInfoPanel(INFO_KEY)

  // How much bigger the poster gets when it moves to the middle (setGrow).
  // Before the flight below (it lands on the poster's box), and the first
  // time at once: a poster already in the middle (the info hidden earlier)
  // is at its size from the start, not growing into it.
  useLayoutEffect(() => {
    const stage = stageRef.current
    const poster = posterRef.current
    const probe = probeRef.current
    if (!stage || !poster || !probe) return
    setGrow(stage, probe, poster, true)
    const observer = new ResizeObserver(() => setGrow(stage, probe, poster))
    observer.observe(stage)
    return () => observer.disconnect()
  }, [])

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
    setHidden(!hidden)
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
      <InfoControls>
        <InfoToggle
          hidden={hidden}
          onToggle={toggleInfo}
          controls='event-info'
        />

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
      </InfoControls>

      <div
        ref={stageRef}
        {...infoFrameAttrs(hidden)}
        style={{ '--ar': `${width} / ${height}` } as CSSProperties}
        className={clsx(
          styles.stage,
          frameClass,
          // Desktop is one screen: no page scroll, no footer.
          '[@media(min-width:768px)_and_(min-aspect-ratio:4/5)]:[body:has(&)_footer]:hidden [@media(min-width:768px)_and_(min-aspect-ratio:4/5)]:[html:has(&)]:overflow-hidden',
        )}
      >
        <InfoScript storageKey={INFO_KEY} controls='event-info' />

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

        <InlineScript html={GROW_SCRIPT} />

        <div
          id='event-info'
          {...infoColumnAttrs(collapsed)}
          // The title's and the lineup's face (displayFont.ts).
          className={clsx(styles.info, panelClass, displayFont.variable)}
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
