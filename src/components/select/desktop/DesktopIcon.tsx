'use client'

import clsx from 'clsx'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  useRef,
  type FocusEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type Ref,
} from 'react'
import { PixelIcon, type IconName } from './icons'
import styles from './win98.module.css'

interface IconProps {
  icon: IconName
  /** The name under the picture (and the accessible name). */
  label: ReactNode
  /** The tooltip. */
  title: string
  selected: boolean
  onSelect(): void
  className?: string
}

/**
 * Desktop icons open like on Windows: a mouse click selects, a double
 * click opens; Enter (or Space) opens; a tap opens straight away.
 */
function usePress(open: () => void, select: () => void) {
  const pointer = useRef('')
  return {
    onPointerDown(e: PointerEvent) {
      pointer.current = e.pointerType
    },
    /** Tabbing (or arrowing) onto an icon selects it, like on Windows. */
    onFocus(e: FocusEvent) {
      if (e.currentTarget.matches(':focus-visible')) select()
    },
    /** This click opens: from the keyboard, a finger or a pen. */
    opens(e: MouseEvent) {
      return e.detail === 0 || pointer.current !== 'mouse'
    },
    onDoubleClick() {
      // A finger's first tap has opened it already.
      if (pointer.current === 'mouse') open()
    },
  }
}

function Face({ icon, label }: Pick<IconProps, 'icon' | 'label'>) {
  return (
    <>
      <PixelIcon name={icon} className={styles.iconPicture} />
      <span className={styles.iconLabel}>{label}</span>
    </>
  )
}

/** A program on the desktop: opens (or brings back) its window. */
export function DesktopIcon({
  icon,
  label,
  title,
  selected,
  onSelect,
  onOpen,
  className,
  ref,
}: IconProps & { onOpen(): void; ref?: Ref<HTMLButtonElement> }) {
  const press = usePress(onOpen, onSelect)
  return (
    <button
      ref={ref}
      type='button'
      title={title}
      data-desktop-icon=''
      data-selected={selected || undefined}
      onPointerDown={press.onPointerDown}
      onFocus={press.onFocus}
      onClick={(e) => (press.opens(e) ? onOpen() : onSelect())}
      onDoubleClick={press.onDoubleClick}
      className={clsx(styles.chrome, styles.icon, className)}
    >
      <Face icon={icon} label={label} />
    </button>
  )
}

/** A shortcut to another page: a real link (new tab with ⌘/Ctrl). */
export function DesktopLink({
  icon,
  label,
  title,
  selected,
  onSelect,
  href,
  className,
}: IconProps & { href: string }) {
  const router = useRouter()
  const press = usePress(() => router.push(href), onSelect)
  return (
    <Link
      href={href}
      title={title}
      data-desktop-icon=''
      data-selected={selected || undefined}
      onPointerDown={press.onPointerDown}
      onFocus={press.onFocus}
      onClick={(e) => {
        // ⌘/Ctrl/Shift-click: a new tab or window, as usual.
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
        if (press.opens(e)) return
        e.preventDefault()
        onSelect()
      }}
      onDoubleClick={press.onDoubleClick}
      draggable={false}
      className={clsx(styles.chrome, styles.icon, className)}
    >
      <Face icon={icon} label={label} />
    </Link>
  )
}
