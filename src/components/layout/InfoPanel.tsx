'use client'

import clsx from 'clsx'
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentPropsWithoutRef,
  type ReactNode,
} from 'react'
import styles from './InfoPanel.module.css'

/**
 * The info column that the event, about and camp pages share, and the
 * "Hide info" pill. On a split screen (SPLIT) the info is a column on the
 * right; the pill, top right, slides it out to the right and the rest of the
 * page takes the room (each page decides how: the event's poster glides to
 * the middle and grows, the about select widens and the windows centre, the
 * camp photos grow). Its choice is
 * remembered for the session, per page (`storageKey`: all event pages share
 * one). Hidden, the column is inert and out of the accessibility tree.
 * Phones: a plain scrolling page, no pill.
 *
 * The pieces: useInfoPanel (the state), InfoControls + InfoToggle (the pill,
 * top right), InfoScript (applies a remembered "hidden" before the first
 * paint), infoFrameAttrs + `frameClass` on the page's frame (data-info, and
 * the spring the rest of the page moves on), infoColumnAttrs + the
 * `panelClass` slide on the column (InfoPanel.module.css). InfoSplit and
 * InfoColumn put them together for a server-rendered page; the event page
 * (EventStage.tsx) uses the pieces itself.
 */

/**
 * Split screen from here on; below it (phones, portrait tablets) one simple
 * scrolling column. Same query in the pages' CSS and in their Tailwind
 * variants: `[@media(min-width:768px)_and_(min-aspect-ratio:4/5)]:`.
 */
export const SPLIT = '(min-width: 768px) and (min-aspect-ratio: 4/5)'

/** On the page's frame (the element with data-info): --info-spring. */
export const frameClass = styles.frame

/** The column's slide out and back (only on a split screen). */
export const panelClass = styles.panel

interface Memory {
  read(): boolean
  set(hidden: boolean): void
  subscribe(listener: () => void): () => void
}

const memories = new Map<string, Memory>()

/** Hidden or shown, remembered for the session (in memory if storage is blocked). */
function memory(key: string): Memory {
  let m = memories.get(key)
  if (m) return m
  let hidden: boolean | null = null
  const listeners = new Set<() => void>()
  m = {
    read() {
      if (hidden === null) {
        try {
          hidden = sessionStorage.getItem(key) === 'hidden'
        } catch {
          hidden = false
        }
      }
      return hidden
    },
    set(value) {
      hidden = value
      try {
        sessionStorage.setItem(key, value ? 'hidden' : 'shown')
      } catch {}
      listeners.forEach((listener) => listener())
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
  memories.set(key, m)
  return m
}

function subscribeSplit(listener: () => void) {
  const query = matchMedia(SPLIT)
  query.addEventListener('change', listener)
  return () => query.removeEventListener('change', listener)
}

const isSplit = () => matchMedia(SPLIT).matches
const no = () => false

/**
 * `hidden`: the visitor's choice (kept on phones too, for when the screen
 * turns); `collapsed`: actually out of sight, a split screen with the info
 * hidden.
 */
export function useInfoPanel(storageKey: string) {
  const m = memory(storageKey)
  const hidden = useSyncExternalStore(m.subscribe, m.read, no)
  const split = useSyncExternalStore(subscribeSplit, isSplit, no)
  return { hidden, collapsed: hidden && split, setHidden: m.set }
}

/**
 * Top right, on the header's row, level with the logo and the bar: even at
 * 320px the bar leaves the event page's × its own 44px with air on both
 * sides. First in the tab order after the header.
 */
export function InfoControls({ children }: { children: ReactNode }) {
  return (
    <div
      className={clsx(
        styles.controls,
        'fixed right-[max(0.75rem,env(safe-area-inset-right))] top-[max(13px,env(safe-area-inset-top))] z-40 flex items-center gap-2 sm:right-[max(1.25rem,env(safe-area-inset-right))]',
      )}
    >
      {children}
    </div>
  )
}

/**
 * The "Hide info" / "Show info" pill, split screen only. Its label and icon
 * follow aria-expanded (InfoPanel.module.css), which InfoScript may already
 * have set before React hydrates.
 */
export function InfoToggle({
  hidden,
  onToggle,
  controls,
}: {
  hidden: boolean
  onToggle(): void
  /** The info column's id. */
  controls: string
}) {
  return (
    <button
      type='button'
      onClick={onToggle}
      aria-expanded={!hidden}
      aria-controls={controls}
      // InfoScript sets aria-expanded early for a remembered "hidden".
      suppressHydrationWarning
      className={clsx(
        styles.toggle,
        'glass hidden h-11 cursor-pointer items-center gap-2 rounded-full border border-ink/10 pl-3.5 pr-4 text-[13px] font-medium text-ink shadow-[0_8px_30px_-12px_rgb(0_0_0/0.3)] transition-colors hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent [@media(min-width:768px)_and_(min-aspect-ratio:4/5)]:inline-flex',
      )}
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
        <path d='M12.25 4v12' className={styles.divider} />
        <path
          d='M12.5 4h2.25a2.25 2.25 0 0 1 2.25 2.25v7.5A2.25 2.25 0 0 1 14.75 16H12.5Z'
          fill='currentColor'
          stroke='none'
          className={styles.shade}
        />
      </svg>
      <span className={styles.whenShown}>Hide info</span>
      <span className={styles.whenHidden}>Show info</span>
    </button>
  )
}

/**
 * Put it first inside the page's frame (the element with data-info, spread
 * from infoFrameAttrs), after the pill. A full page load (a reload, a direct
 * visit) with the info hidden earlier in the session: it marks the frame and
 * the pill hidden as soon as the frame opens, before anything in it is
 * parsed, so even a paint mid-way through the HTML already has the info out
 * of the way, no slide on load. React then agrees (both elements suppress
 * the hydration warning for it). Client-side navigations render the right
 * state straight away; there it's an inert text/plain block, so React has no
 * script to warn about (Next's "Preventing flash before hydration" guide).
 */
export function InfoScript({
  storageKey,
  controls,
}: {
  storageKey: string
  controls: string
}) {
  return (
    <InlineScript
      html={`try{if(sessionStorage.getItem(${JSON.stringify(storageKey)})==='hidden'){document.currentScript.parentElement.setAttribute('data-info','hidden');var b=document.querySelector('[aria-controls=${JSON.stringify(controls)}]');if(b)b.setAttribute('aria-expanded','false')}}catch(e){}`}
    />
  )
}

/**
 * A script that runs while the server's HTML is parsed (a full page load)
 * and is an inert text/plain block when React renders it on the client.
 */
export function InlineScript({ html }: { html: string }) {
  return (
    <script
      type={typeof window === 'undefined' ? 'text/javascript' : 'text/plain'}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: html }}
    />
  )
}

/**
 * On the page's frame: data-info for the CSS. A remembered "hidden" may
 * already be in the DOM (InfoScript), so React accepts what it finds there.
 */
export function infoFrameAttrs(hidden: boolean) {
  return {
    'data-info': hidden ? 'hidden' : 'shown',
    suppressHydrationWarning: true,
  }
}

/** On the info column: out of the tab order and the accessibility tree while out of sight. */
export function infoColumnAttrs(collapsed: boolean) {
  return { inert: collapsed, 'aria-hidden': collapsed || undefined }
}

const InfoContext = createContext({ id: '', collapsed: false })

/** How long the page's own moves may take after a click on the pill. */
const MOVING_MS = 1000

/**
 * A page's frame with an info column (InfoColumn, anywhere inside) and the
 * pill. `className` lays it out; the frame carries data-info for the CSS,
 * and data-info-moving for a second after each click on the pill: what
 * glides along with the info (the about windows, the camp photos) only
 * transitions then, so a window restored down or a resized screen just
 * moves, at once.
 */
export function InfoSplit({
  storageKey,
  infoId,
  className,
  children,
  ...rest
}: {
  storageKey: string
  /** The info column's id (aria-controls). */
  infoId: string
} & Omit<ComponentPropsWithoutRef<'div'>, 'id'>) {
  const { hidden, collapsed, setHidden } = useInfoPanel(storageKey)
  const [moving, setMoving] = useState(false)
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])

  function toggle() {
    // In the same render as the new state, so the transitions are on when
    // the values change.
    setMoving(true)
    setHidden(!hidden)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setMoving(false), MOVING_MS)
  }

  return (
    <>
      <InfoControls>
        <InfoToggle hidden={hidden} onToggle={toggle} controls={infoId} />
      </InfoControls>
      <div
        {...rest}
        {...infoFrameAttrs(hidden)}
        className={clsx(frameClass, className)}
        data-info-moving={moving || undefined}
      >
        <InfoScript storageKey={storageKey} controls={infoId} />
        <InfoContext value={{ id: infoId, collapsed }}>{children}</InfoContext>
      </div>
    </>
  )
}

/** The info column itself (inside InfoSplit): slides out, inert while hidden. */
export function InfoColumn({
  className,
  children,
}: {
  className?: string
  children: ReactNode
}) {
  const { id, collapsed } = useContext(InfoContext)
  return (
    <article
      id={id}
      {...infoColumnAttrs(collapsed)}
      className={clsx(panelClass, className)}
    >
      {children}
    </article>
  )
}
