'use client'

import { OPEN_RESIDENTS } from '@/components/buddy/store'
import type { Resident } from '@/config/residents'
import clsx from 'clsx'
import Link from 'next/link'
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { selectFonts } from '../fonts'
import ResidentSelect from '../ResidentSelect'
import styles from './desktop.module.css'
import DesktopIcon from './DesktopIcon'
import Win98Window, { type WindowPlace } from './Win98Window'

type WinId = 'select' | 'urgent'

interface WinState {
  /** Where it was dragged to (desktop). */
  place?: WindowPlace
  min?: boolean
  max?: boolean
  closed?: boolean
}

type Wins = Record<WinId, WinState>

const KEY = 'ec-about-windows'
/** Draggable windows from here on; below, one column in the page. */
const DESKTOP = '(min-width: 768px)'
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

function subscribeDesktop(onChange: () => void) {
  const media = window.matchMedia(DESKTOP)
  media.addEventListener('change', onChange)
  return () => media.removeEventListener('change', onChange)
}

/**
 * The about page's windows: the resident select in a classic Windows
 * window, plus the flyer's little "Urgent" window. Drag them by the title
 * bar; _ rolls one up to its title bar, □ makes the select (nearly) full
 * screen, × closes it to a desktop icon. Phones get them full width in the
 * page, not draggable.
 */
export default function AboutDesktop({ residents }: { residents: Resident[] }) {
  const state = useSyncExternalStore(subscribeWins, readWins, () => INITIAL)
  const desktop = useSyncExternalStore(
    subscribeDesktop,
    () => window.matchMedia(DESKTOP).matches,
    () => false,
  )
  // Stacking order, last on top. The Urgent note starts on top, like on the flyer.
  const [order, setOrder] = useState<WinId[]>(['select', 'urgent'])
  const iconRef = useRef<HTMLButtonElement>(null)
  const focusNext = useRef<'icon' | 'select' | null>(null)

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

  // Keyboard focus follows a window closing to its icon and back.
  useEffect(() => {
    if (focusNext.current === 'icon' && select.closed) iconRef.current?.focus()
    if (focusNext.current === 'select' && !select.closed)
      document.getElementById('win-select')?.closest('section')?.focus()
    focusNext.current = null
  }, [select.closed])

  const z = (id: WinId) => 10 + order.indexOf(id)
  const top = order[order.length - 1]

  return (
    <div className={clsx(selectFonts, styles.windows)}>
      {select.closed ? (
        <DesktopIcon
          ref={iconRef}
          label='Residents.exe'
          className={styles.icon}
          onOpen={() => {
            focusNext.current = 'select'
            updateWin('select', { closed: false, min: false })
            front('select')
          }}
        />
      ) : (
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
            focusNext.current = 'icon'
            updateWin('select', { closed: true, min: false, max: false })
          }}
          onActivate={() => front('select')}
          className={styles.selectWin}
          style={{ zIndex: z('select') }}
        >
          <ResidentSelect residents={residents} startId={startId} />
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
          onMinimize={() => updateWin('urgent', { min: !urgent.min })}
          onClose={() => updateWin('urgent', { closed: true })}
          onActivate={() => front('urgent')}
          className={styles.urgentWin}
          style={{ zIndex: z('urgent') }}
        >
          <div className={styles.checker}>
            <Link href='/' className={styles.rave}>
              <span className={styles.raveBlock}>
                <span className={styles.raveText}>I WANT TO RAVE!</span>
              </span>
              <span className={styles.raveHint}>
                take me to the flyers <span aria-hidden>→</span>
              </span>
            </Link>
          </div>
        </Win98Window>
      )}
    </div>
  )
}
