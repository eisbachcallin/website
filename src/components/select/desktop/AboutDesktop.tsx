'use client'

import { OPEN_RESIDENTS } from '@/components/buddy/store'
import { SPLIT } from '@/components/layout/InfoPanel'
import type { Resident } from '@/config/residents'
import { RAVE_TRACK, play, stop } from '@/lib/audio'
import clsx from 'clsx'
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
} from 'react'
import { flushSync } from 'react-dom'
import { selectFonts } from '../fonts'
import ResidentSelect from '../ResidentSelect'
import styles from './desktop.module.css'
import { DesktopIcon, DesktopLink } from './DesktopIcon'
import Win98Window, { type WindowPlace } from './Win98Window'

type WinId = 'select' | 'urgent'
type IconId = WinId | 'gallery' | 'camp'

interface WinState {
  /** Where it was dragged to (desktop). */
  place?: WindowPlace
  min?: boolean
  max?: boolean
  closed?: boolean
}

type Wins = Record<WinId, WinState>

const KEY = 'ec-about-windows'
/** Draggable windows on a split screen; below, one column in the page. */
const DESKTOP = SPLIT
/** No hover (touch screens): the rave window plays on a tap instead. */
const TOUCH = '(hover: none)'
const INITIAL: Wins = { select: {}, urgent: {} }

// The windows' state, remembered for the session (in memory if storage is
// blocked).
let wins: Wins | null = null
const listeners = new Set<() => void>()

function readWins(): Wins {
  if (wins) return wins
  let saved: Partial<Wins> = {}
  try {
    saved = JSON.parse(sessionStorage.getItem(KEY) ?? '{}') ?? {}
  } catch {}
  wins = {
    select: { ...saved.select },
    urgent: { ...saved.urgent },
  }
  // Arriving for a resident (/about#Miso, the buddy): the select is open.
  if (location.hash.length > 1) {
    wins.select = { ...wins.select, closed: false, min: false }
  }
  return wins
}

function updateWin(id: WinId, patch: WinState) {
  const current = readWins()
  wins = { ...current, [id]: { ...current[id], ...patch } }
  try {
    sessionStorage.setItem(KEY, JSON.stringify(wins))
  } catch {}
  for (const listener of listeners) listener()
}

function subscribeWins(onChange: () => void) {
  listeners.add(onChange)
  return () => {
    listeners.delete(onChange)
  }
}

function subscribeMedia(query: string) {
  return (onChange: () => void) => {
    const media = window.matchMedia(query)
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }
}

const subscribeDesktop = subscribeMedia(DESKTOP)
const subscribeTouch = subscribeMedia(TOUCH)

const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
}

/** Arrow keys move between the desktop icons, by where they stand. */
function onIconsKeyDown(e: KeyboardEvent<HTMLElement>) {
  const dir = ARROWS[e.key]
  const from = (e.target as Element).closest('[data-desktop-icon]')
  // With a modifier it's the browser's (⌘/Alt+← is Back).
  if (!dir || !from || e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return
  const a = from.getBoundingClientRect()
  let best: HTMLElement | null = null
  let bestScore = Infinity
  for (const el of e.currentTarget.querySelectorAll<HTMLElement>(
    '[data-desktop-icon]',
  )) {
    if (el === from) continue
    const b = el.getBoundingClientRect()
    const dx = b.left + b.width / 2 - (a.left + a.width / 2)
    const dy = b.top + b.height / 2 - (a.top + a.height / 2)
    // Ahead in that direction; nearest, and best in line.
    const ahead = dx * dir[0] + dy * dir[1]
    if (ahead < 4) continue
    const score = ahead + 2 * Math.abs(dir[0] ? dy : dx)
    if (score < bestScore) {
      best = el
      bestScore = score
    }
  }
  if (!best) return
  e.preventDefault()
  best.focus()
}

/**
 * The Urgent window's music (the 'rave' channel, src/lib/audio.ts): it plays
 * while a mouse is over the window (or keyboard focus is in it, the same
 * thing for the keyboard) and fades when it leaves; clicking does nothing.
 * Touch screens have no hover: there a tap on "I WANT TO RAVE!" plays it
 * until the next tap. Either way it ends when the window is closed or
 * rolled up, or the visitor leaves /about. The buddy's loop dips meanwhile;
 * the select's music (the front resident's track) goes quiet, then returns.
 */
function useRaveMusic(open: boolean, touch: boolean) {
  const [hover, setHover] = useState(false)
  const [focus, setFocus] = useState(false)
  /** Touch screens: tapped on, until the next tap. */
  const [tapped, setTapped] = useState(false)
  const on = open && (touch ? tapped : hover || focus)

  useEffect(() => {
    if (on) play('rave', RAVE_TRACK, { volume: 1 })
    else stop('rave')
  }, [on])
  // Leaving /about.
  useEffect(() => () => stop('rave'), [])

  return {
    on,
    tapped,
    onHover: setHover,
    onKeyboardFocus: setFocus,
    toggle() {
      setTapped((t) => !t)
    },
    /** Closed or rolled up: it ends here (and a closed window has no mouse or focus in it). */
    reset(closed: boolean) {
      setTapped(false)
      if (closed) {
        setHover(false)
        setFocus(false)
      }
    },
  }
}

/** Bring a window's keyboard focus in, once it's (back) on screen. */
function focusWindow(id: WinId) {
  requestAnimationFrame(() =>
    document.getElementById(`win-${id}`)?.closest('section')?.focus(),
  )
}

/**
 * A window was closed: focus goes to its icon, or (phones, the icons behind
 * the open select) to the window still open.
 */
function focusIcon(icon: HTMLElement | null, otherwise: WinId) {
  if (icon && !icon.closest('[inert]')) icon.focus()
  else focusWindow(otherwise)
}

/**
 * The about page as a little desktop: the resident select in a classic
 * Windows window, the flyer's "Urgent" window, and desktop icons that are
 * always there: Residents.exe and Rave.exe open (or bring back) their
 * windows, Gallery and Camp go to those pages. Drag the windows by the
 * title bar; _ rolls one up to its title bar, □ makes the select (nearly)
 * full screen, × closes it to its icon. Phones get them full width in the
 * page, not draggable, and the icons on the desktop behind the select:
 * they show (and take focus) once it's rolled up or closed.
 */
export default function AboutDesktop({ residents }: { residents: Resident[] }) {
  const state = useSyncExternalStore(subscribeWins, readWins, () => INITIAL)
  const desktop = useSyncExternalStore(
    subscribeDesktop,
    () => window.matchMedia(DESKTOP).matches,
    () => false,
  )
  const touch = useSyncExternalStore(
    subscribeTouch,
    () => window.matchMedia(TOUCH).matches,
    () => false,
  )
  // Stacking order, last on top. The Urgent note starts on top, like on the flyer.
  const [order, setOrder] = useState<WinId[]>(['select', 'urgent'])
  const residentsIcon = useRef<HTMLButtonElement>(null)
  const raveIcon = useRef<HTMLButtonElement>(null)
  /** The desktop icon picked with one click (Windows' selection). */
  const [selected, setSelected] = useState<IconId | null>(null)

  const front = useCallback((id: WinId) => {
    setOrder((o) =>
      o[o.length - 1] === id ? o : [...o.filter((w) => w !== id), id],
    )
  }, [])
  const placeSelect = useCallback(
    (place: WindowPlace) => updateWin('select', { place }),
    [],
  )
  const placeUrgent = useCallback(
    (place: WindowPlace) => updateWin('urgent', { place }),
    [],
  )

  const select = state.select
  const urgent = state.urgent
  const rave = useRaveMusic(!urgent.closed && !urgent.min, touch)

  /** An icon opens its window: back from closed or rolled up, in front, focused. */
  const openWin = useCallback(
    (id: WinId) => {
      const s = readWins()[id]
      if (s.closed || s.min) updateWin(id, { closed: false, min: false })
      front(id)
      focusWindow(id)
    },
    [front],
  )

  // A click anywhere else drops the icon selection.
  useEffect(() => {
    if (!selected) return
    const onDown = (e: PointerEvent) => {
      if (!(e.target as Element).closest?.('[data-desktop-icon]'))
        setSelected(null)
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [selected])

  /** Who the select starts on when it opens again (the buddy's resident). */
  const [startId, setStartId] = useState<string>()

  // The buddy was clicked here: bring the select back.
  useEffect(() => {
    const onOpen = (e: Event) => {
      const id = (e as CustomEvent<{ id?: string }>).detail?.id
      if (id) setStartId(id)
      const s = readWins().select
      if (s.closed || s.min) updateWin('select', { closed: false, min: false })
      front('select')
    }
    // Arriving for a resident (/about#Miso from an event page, the buddy)
    // after the select was closed earlier in this visit: readWins() only
    // looks at the hash on its very first read, and a client-side
    // navigation fires no hashchange.
    if (location.hash.length > 1) {
      const s = readWins().select
      if (s.closed || s.min) updateWin('select', { closed: false, min: false })
    }
    window.addEventListener(OPEN_RESIDENTS, onOpen)
    window.addEventListener('hashchange', onOpen)
    return () => {
      window.removeEventListener(OPEN_RESIDENTS, onOpen)
      window.removeEventListener('hashchange', onOpen)
    }
  }, [front])

  const z = (id: WinId) => 10 + order.indexOf(id)
  const top = order[order.length - 1]
  /** Phones: the open select covers the icons (desktop.module.css). */
  const iconsCovered = !desktop && !select.closed && !select.min

  return (
    <div className={clsx(selectFonts, styles.windows)}>
      <div
        role='group'
        aria-label='Desktop'
        onKeyDown={onIconsKeyDown}
        inert={iconsCovered}
        className={styles.icons}
      >
        <DesktopIcon
          ref={residentsIcon}
          icon='residents'
          label={
            <>
              Residents
              <wbr />
              .exe
            </>
          }
          title='The resident select'
          selected={selected === 'select'}
          onSelect={() => setSelected('select')}
          onOpen={() => openWin('select')}
        />
        <DesktopIcon
          ref={raveIcon}
          icon='rave'
          label='Rave.exe'
          title='I WANT TO RAVE!'
          selected={selected === 'urgent'}
          onSelect={() => setSelected('urgent')}
          onOpen={() => openWin('urgent')}
        />
        <DesktopLink
          icon='gallery'
          label='Gallery'
          title='All our flyers'
          href='/'
          selected={selected === 'gallery'}
          onSelect={() => setSelected('gallery')}
        />
        <DesktopLink
          icon='camp'
          label='Camp'
          title='Eisbach Callin Camp'
          href='/camp'
          selected={selected === 'camp'}
          onSelect={() => setSelected('camp')}
        />
      </div>

      {!select.closed && (
        <Win98Window
          title='Resident Select'
          titleId='win-select'
          active={top === 'select'}
          draggable={desktop && !select.max}
          place={desktop && !select.max ? select.place : undefined}
          onPlace={placeSelect}
          minimized={!!select.min}
          maximized={desktop && !!select.max}
          onMinimize={() => updateWin('select', { min: !select.min })}
          onMaximize={
            desktop
              ? () => {
                  updateWin('select', { max: !select.max, min: false })
                  front('select')
                }
              : undefined
          }
          onClose={() => {
            // Closed to its icon: keyboard focus goes there too (on phones
            // once the icons are out from behind it).
            flushSync(() =>
              updateWin('select', { closed: true, min: false, max: false }),
            )
            focusIcon(residentsIcon.current, 'urgent')
          }}
          onActivate={() => front('select')}
          className={styles.selectWin}
          style={{ zIndex: z('select') }}
        >
          {/* The front resident's track plays while it's open (not rolled up). */}
          <ResidentSelect
            residents={residents}
            startId={startId}
            music={!select.min}
          />
        </Win98Window>
      )}

      {!urgent.closed && (
        <Win98Window
          title='Urgent'
          titleId='win-urgent'
          active={top === 'urgent'}
          draggable={desktop}
          place={desktop ? urgent.place : undefined}
          onPlace={placeUrgent}
          minimized={!!urgent.min}
          onMinimize={() => {
            if (!urgent.min) rave.reset(false)
            updateWin('urgent', { min: !urgent.min })
          }}
          onClose={() => {
            rave.reset(true)
            flushSync(() => updateWin('urgent', { closed: true }))
            focusIcon(raveIcon.current, 'select')
          }}
          onActivate={() => front('urgent')}
          onHover={rave.onHover}
          onKeyboardFocus={rave.onKeyboardFocus}
          className={styles.urgentWin}
          style={{ zIndex: z('urgent') }}
        >
          {/* Music while the mouse is over the window (useRaveMusic); on a
              touch screen a tap plays it until the next tap, so there it's
              a toggle button. The text blinks, like on the flyer (not while
              motion is paused: the pause button is how to stop it, and it
              silences the music too). */}
          {touch ? (
            <button
              type='button'
              aria-pressed={rave.tapped}
              onClick={rave.toggle}
              data-playing={rave.on || undefined}
              className={clsx(styles.checker, styles.raveButton)}
            >
              <RaveText />
            </button>
          ) : (
            <div data-playing={rave.on || undefined} className={styles.checker}>
              <RaveText />
            </div>
          )}
        </Win98Window>
      )}
    </div>
  )
}

function RaveText() {
  return (
    <span className={styles.rave}>
      <span className={styles.raveText}>I WANT TO RAVE!</span>
    </span>
  )
}
