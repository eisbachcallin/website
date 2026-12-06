'use client'

import clsx from 'clsx'
import {
  useEffect,
  useRef,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
} from 'react'
import { Glyph } from './glyphs'
import styles from './win98.module.css'

/** The title bar stays reachable: this much of it on screen, sideways. */
const KEEP = 160
/** Clear of the floating header. */
const TOP = 60
const TITLE_H = 38

export interface WindowPlace {
  x: number
  y: number
}

/** Where a window of this size may go: its title bar stays on screen. */
export function clampPlace(x: number, y: number, w: number): WindowPlace {
  const vw = document.documentElement.clientWidth || window.innerWidth
  const vh = window.innerHeight
  const keep = Math.min(w, KEEP)
  return {
    x: Math.round(Math.min(Math.max(x, keep - w), vw - keep)),
    y: Math.round(Math.min(Math.max(y, TOP), Math.max(TOP, vh - TITLE_H))),
  }
}

export interface Win98WindowProps {
  title: string
  titleId: string
  /** Drawn on top of the other windows (its title bar is the bright one). */
  active: boolean
  /** Dragged by the title bar (desktop only, not while maximised). */
  draggable: boolean
  /** Where it was dragged to; until then CSS places it. */
  place?: WindowPlace
  onPlace?(place: WindowPlace): void
  minimized?: boolean
  maximized?: boolean
  /** Leave out to show the □ button disabled. */
  onMaximize?(): void
  onMinimize?(): void
  onClose?(): void
  /** Any press or focus inside: bring it to the front. */
  onActivate?(): void
  /** A mouse (or a hovering pen) came over the window, or left it. */
  onHover?(over: boolean): void
  /**
   * Keyboard focus came into the window (the keyboard's hover), or left it
   * (or a click moved it inside).
   */
  onKeyboardFocus?(within: boolean): void
  className?: string
  bodyClassName?: string
  style?: CSSProperties
  children: ReactNode
}

/**
 * A classic Windows 98/2000 window: grey bevelled frame, navy-to-blue title
 * bar, _ □ × buttons. Drag it by the title bar (mouse, pen or touch); the
 * title bar can't leave the screen. Double-click the title to maximise.
 * Position, size and stacking are the caller's (CSS vars --x / --y are set
 * here once it has been dragged; data-dragging while it moves).
 */
export default function Win98Window({
  title,
  titleId,
  active,
  draggable,
  place,
  onPlace,
  minimized = false,
  maximized = false,
  onMaximize,
  onMinimize,
  onClose,
  onActivate,
  onHover,
  onKeyboardFocus,
  className,
  bodyClassName,
  style,
  children,
}: Win98WindowProps) {
  const ref = useRef<HTMLElement>(null)
  const drag = useRef<{
    id: number
    sx: number
    sy: number
    x0: number
    y0: number
    at: WindowPlace
    moved: boolean
  } | null>(null)

  // The screen got smaller: keep the title bar on it.
  useEffect(() => {
    if (!place || !draggable || !onPlace) return
    const fit = () => {
      const el = ref.current
      if (!el || drag.current) return
      const at = clampPlace(place.x, place.y, el.offsetWidth)
      if (at.x !== place.x || at.y !== place.y) onPlace(at)
    }
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [place, draggable, onPlace])

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (!draggable || e.button !== 0 || drag.current) return
    if ((e.target as Element).closest('button')) return
    const el = ref.current
    if (!el) return
    // Where it is on screen, even while CSS moves it along (a
    // transition): the drag takes it from there.
    const r = el.getBoundingClientRect()
    drag.current = {
      id: e.pointerId,
      sx: e.clientX,
      sy: e.clientY,
      x0: r.left,
      y0: r.top,
      at: { x: r.left, y: r.top },
      moved: false,
    }
    e.preventDefault()
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {}
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current
    const el = ref.current
    if (!d || !el || e.pointerId !== d.id) return
    d.at = clampPlace(
      d.x0 + e.clientX - d.sx,
      d.y0 + e.clientY - d.sy,
      el.offsetWidth,
    )
    el.style.setProperty('--x', `${d.at.x}px`)
    el.style.setProperty('--y', `${d.at.y}px`)
    // Only once it really moves: a plain click on the title bar leaves a
    // window where CSS has it.
    if (!d.moved) {
      d.moved = true
      el.setAttribute('data-dragging', '')
    }
  }

  function onPointerEnd(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current
    if (!d || e.pointerId !== d.id) return
    drag.current = null
    const el = ref.current
    el?.removeAttribute('data-dragging')
    if (d.at.x !== d.x0 || d.at.y !== d.y0) onPlace?.(d.at)
    else if (d.moved && !place) {
      // Put back where it started: CSS places it again.
      el?.style.removeProperty('--x')
      el?.style.removeProperty('--y')
    }
  }

  return (
    <section
      ref={ref}
      tabIndex={-1}
      aria-labelledby={titleId}
      data-active={active || undefined}
      data-draggable={draggable || undefined}
      data-minimized={minimized || undefined}
      data-maximized={maximized || undefined}
      onPointerDownCapture={onActivate}
      onFocusCapture={onActivate}
      onPointerEnter={
        onHover &&
        ((e) => {
          if (e.pointerType !== 'touch') onHover(true)
        })
      }
      onPointerLeave={
        onHover &&
        ((e) => {
          if (e.pointerType !== 'touch') onHover(false)
        })
      }
      onFocus={
        onKeyboardFocus &&
        ((e) => onKeyboardFocus(e.target.matches(':focus-visible')))
      }
      onBlur={
        onKeyboardFocus &&
        ((e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) onKeyboardFocus(false)
        })
      }
      className={clsx(styles.chrome, styles.window, className)}
      style={
        {
          ...style,
          ...(place && { '--x': `${place.x}px`, '--y': `${place.y}px` }),
        } as CSSProperties
      }
    >
      <div
        className={styles.titleBar}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onDoubleClick={(e) => {
          if (!(e.target as Element).closest('button')) onMaximize?.()
        }}
      >
        <h2 id={titleId} className={styles.title}>
          {title}
        </h2>
        <div className={styles.controls}>
          <button
            type='button'
            aria-label={minimized ? `Restore ${title}` : `Minimize ${title}`}
            aria-expanded={!minimized}
            onClick={onMinimize}
            disabled={!onMinimize}
            className={styles.ctrl}
          >
            <Glyph name={minimized ? 'restore' : 'minimize'} />
          </button>
          <button
            type='button'
            // "Restore down", as Windows says: a rolled-up window's _ button
            // is already "Restore".
            aria-label={
              maximized ? `Restore down ${title}` : `Maximize ${title}`
            }
            aria-pressed={onMaximize ? maximized : undefined}
            onClick={onMaximize}
            disabled={!onMaximize}
            className={styles.ctrl}
          >
            <Glyph name={maximized ? 'restore' : 'maximize'} />
          </button>
          <button
            type='button'
            aria-label={`Close ${title}`}
            onClick={onClose}
            disabled={!onClose}
            data-close
            className={styles.ctrl}
          >
            <Glyph name='close' />
          </button>
        </div>
      </div>
      <div className={clsx(styles.body, bodyClassName)}>{children}</div>
    </section>
  )
}
