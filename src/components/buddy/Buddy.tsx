'use client'

import { Glyph } from '@/components/select/desktop/glyphs'
import { isSecret } from '@/components/select/types'
import { setBuddyMusic, setBuddyMuted, useBuddyMuted } from '@/lib/audio'
import clsx from 'clsx'
import { usePathname, useRouter } from 'next/navigation'
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'
import styles from './buddy.module.css'
import type { BuddyStage } from './buddyStage'
import {
  NOBODY_HOME,
  NOT_FOUND_MARK,
  OPEN_RESIDENTS,
  dismissBuddy,
  moveBuddy,
  pickedJustNow,
  readBuddy,
  subscribeBuddy,
  type BuddyState,
} from './store'

const REDUCED = '(prefers-reduced-motion: reduce)'

function subscribeReduced(onChange: () => void) {
  const media = window.matchMedia(REDUCED)
  media.addEventListener('change', onChange)
  return () => media.removeEventListener('change', onChange)
}

function subscribeResize(onChange: () => void) {
  window.addEventListener('resize', onChange)
  // A classic scrollbar coming or going (another page, no resize event)
  // changes the width too.
  const root = new ResizeObserver(onChange)
  root.observe(document.documentElement)
  return () => {
    window.removeEventListener('resize', onChange)
    root.disconnect()
  }
}
const viewportWidth = () => viewport().w
const viewportHeight = () => viewport().h

function hasWebGL2() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2')
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    return !!gl
  } catch {
    return false
  }
}

function viewport() {
  return {
    w: document.documentElement.clientWidth || window.innerWidth,
    h: window.innerHeight,
  }
}

/** Keeps the whole figure on screen. */
function clamp(x: number, y: number, size: number, vw?: number, vh?: number) {
  if (vw === undefined || vh === undefined) ({ w: vw, h: vh } = viewport())
  return {
    x: Math.round(Math.min(Math.max(0, x), Math.max(0, vw - size))),
    y: Math.round(Math.min(Math.max(0, y), Math.max(0, vh - size))),
  }
}

/**
 * The picked resident as a small 3D figure that follows the visitor around
 * the site, with their own music loop. Drag to move; click or Enter goes
 * back to the residents (Nobody goes back to a 404); the speaker mutes the
 * music; × dismisses. Mounted once in the root layout, so it persists
 * across pages.
 */
export default function Buddy() {
  const buddy = useSyncExternalStore(subscribeBuddy, readBuddy, () => null)
  if (!buddy) return null
  // A different resident is a new figure (and a new 3D scene).
  return <BuddyFigure key={buddy.id} buddy={buddy} />
}

function BuddyFigure({ buddy }: { buddy: BuddyState }) {
  const router = useRouter()
  const pathname = usePathname()
  const wrapRef = useRef<HTMLDivElement>(null)
  const hostRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<BuddyStage | null>(null)
  const drag = useRef<{
    id: number
    sx: number
    sy: number
    x0: number
    y0: number
    moved: boolean
  } | null>(null)
  const dragged = useRef(false)
  const [failed, setFailed] = useState(false)
  const [ready, setReady] = useState(false)
  const [pop] = useState(pickedJustNow)
  const musicMuted = useBuddyMuted()
  const reduced = useSyncExternalStore(
    subscribeReduced,
    () => window.matchMedia(REDUCED).matches,
    () => false,
  )

  // The 3D figure: three.js and this one character, loaded on demand.
  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    if (!hasWebGL2()) {
      queueMicrotask(() => setFailed(true))
      return
    }
    let cancelled = false
    import('./buddyStage')
      .then(({ createBuddyStage }) => {
        if (cancelled) return
        stageRef.current = createBuddyStage(host, {
          id: buddy.id,
          reducedMotion: reduced,
          greet: pop,
          onReady: () => {
            if (!cancelled) setReady(true)
          },
          onLost: () => {
            if (cancelled) return
            // Gone for good: free the scene and its watchers now, not when
            // the buddy is dismissed.
            stageRef.current?.dispose()
            stageRef.current = null
            setFailed(true)
          },
        })
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })
    return () => {
      cancelled = true
      stageRef.current?.dispose()
      stageRef.current = null
    }
  }, [buddy.id, reduced, pop])

  // Their music loop while they're here (src/lib/audio.ts handles the
  // unlock, crossfades and fade-out).
  useEffect(() => {
    if (failed) return
    setBuddyMusic(buddy.id)
    return () => setBuddyMusic(null)
  }, [buddy.id, failed])

  // A smaller window pulls the buddy back on screen in this window only: the
  // saved spot is shared by every tab, so a narrow tab must never save its
  // squeezed position. Only a drag or the arrow keys save a move.
  const vw = useSyncExternalStore(subscribeResize, viewportWidth, () => 0)
  const vh = useSyncExternalStore(subscribeResize, viewportHeight, () => 0)

  function place(x: number, y: number) {
    const el = wrapRef.current
    if (!el) return { x, y }
    const at = clamp(x, y, el.offsetWidth)
    el.style.left = `${at.x}px`
    el.style.top = `${at.y}px`
    el.style.right = 'auto'
    el.style.bottom = 'auto'
    return at
  }

  function onPointerDown(e: PointerEvent<HTMLButtonElement>) {
    if (e.button !== 0 || drag.current) return
    const rect = wrapRef.current!.getBoundingClientRect()
    drag.current = {
      id: e.pointerId,
      sx: e.clientX,
      sy: e.clientY,
      x0: rect.left,
      y0: rect.top,
      moved: false,
    }
    dragged.current = false
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {}
  }

  function onPointerMove(e: PointerEvent<HTMLButtonElement>) {
    const d = drag.current
    if (!d || e.pointerId !== d.id) return
    const dx = e.clientX - d.sx
    const dy = e.clientY - d.sy
    if (!d.moved) {
      if (Math.hypot(dx, dy) < 5) return
      d.moved = true
      wrapRef.current?.setAttribute('data-dragging', '')
    }
    e.preventDefault()
    place(d.x0 + dx, d.y0 + dy)
  }

  function endDrag(e: PointerEvent<HTMLButtonElement>) {
    const d = drag.current
    if (!d || e.pointerId !== d.id) return
    drag.current = null
    if (!d.moved) return
    dragged.current = true
    wrapRef.current?.removeAttribute('data-dragging')
    const at = place(d.x0 + e.clientX - d.sx, d.y0 + e.clientY - d.sy)
    moveBuddy(at.x, at.y)
  }

  function goToResidents() {
    if (isSecret(buddy.id)) {
      // Already on a 404 page: he just takes a bow.
      if (document.querySelector(`[${NOT_FOUND_MARK}]`))
        stageRef.current?.greet()
      else router.push(NOBODY_HOME)
      return
    }
    if (pathname === '/about') {
      window.dispatchEvent(
        new CustomEvent(OPEN_RESIDENTS, { detail: { id: buddy.id } }),
      )
      stageRef.current?.greet()
    } else router.push(`/about#${buddy.id}`)
  }

  function onClick() {
    // The end of a drag isn't a click.
    if (dragged.current) {
      dragged.current = false
      return
    }
    goToResidents()
  }

  // Arrow keys move it too (Shift: further).
  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    const step = e.shiftKey ? 64 : 16
    const dir: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    }
    const d = dir[e.key]
    if (!d) return
    e.preventDefault()
    const rect = wrapRef.current!.getBoundingClientRect()
    const at = place(rect.left + d[0], rect.top + d[1])
    moveBuddy(at.x, at.y)
  }

  if (failed) return null

  const secret = isSecret(buddy.id)

  const placed = buddy.x !== undefined && buddy.y !== undefined
  // The saved spot, kept on screen. The size matches buddy.module.css (198px
  // from 768px wide, else 144px); use the same media query, because vw
  // excludes a classic scrollbar and would undersize it at 768–785px.
  const shown = !placed
    ? null
    : vw > 0
      ? clamp(
          buddy.x!,
          buddy.y!,
          window.matchMedia('(min-width: 768px)').matches ? 198 : 144,
          vw,
          vh,
        )
      : { x: buddy.x!, y: buddy.y! }
  // Which half of the screen it's in, so the tooltip hangs inwards (86px is
  // about half its width). The default spot is bottom right.
  const side =
    shown && typeof window !== 'undefined'
      ? shown.x + 86 < window.innerWidth / 2
        ? 'left'
        : 'right'
      : 'right'

  return (
    <div
      ref={wrapRef}
      className={clsx(styles.buddy, pop && styles.pop)}
      style={
        shown
          ? { left: shown.x, top: shown.y, right: 'auto', bottom: 'auto' }
          : undefined
      }
      data-side={side}
      // The wall's markers keep clear of it (gallery/engine.ts).
      data-wall-obstacle=''
      // Development: clear of Next's dev indicator (buddy.module.css).
      data-dev={process.env.NODE_ENV === 'development' || undefined}
      // Fades in once drawn, so there's never an empty box.
      data-ready={ready || undefined}
    >
      <button
        type='button'
        aria-label={
          secret
            ? `${buddy.name} is following you — back to the page that doesn’t exist`
            : `${buddy.name} is following you — back to the residents`
        }
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClick={onClick}
        onKeyDown={onKeyDown}
        onDragStart={(e) => e.preventDefault()}
        className={styles.figure}
      >
        <span
          ref={hostRef}
          className={clsx(
            styles.host,
            'transition-opacity duration-300',
            ready ? 'opacity-100' : 'opacity-0',
          )}
        />
      </button>
      <span aria-hidden className={styles.tip}>
        {buddy.name} · {secret ? 'click to go nowhere' : 'click to visit'}, drag
        to move
      </span>
      <button
        type='button'
        aria-label={`Mute ${buddy.name}’s music`}
        aria-pressed={musicMuted}
        title={
          musicMuted
            ? `Play ${buddy.name}’s music`
            : `Mute ${buddy.name}’s music`
        }
        onClick={() => setBuddyMuted(!musicMuted)}
        className={styles.mute}
      >
        <Glyph name={musicMuted ? 'speakerMuted' : 'speaker'} />
      </button>
      <button
        type='button'
        aria-label={`Dismiss ${buddy.name}`}
        title={`Send ${buddy.name} home`}
        onClick={dismissBuddy}
        className={styles.dismiss}
      >
        <Glyph name='close' />
      </button>
    </div>
  )
}
