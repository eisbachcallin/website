import clsx from 'clsx'
import type { Ref } from 'react'
import styles from './win98.module.css'

/** 32×32 pixel art: a little window with the purple select screen and a figure on it. */
function ProgramIcon() {
  return (
    <svg
      aria-hidden
      viewBox='0 0 32 32'
      width={40}
      height={40}
      shapeRendering='crispEdges'
    >
      <rect x='1' y='3' width='30' height='26' fill='#0a0a0a' />
      <rect x='1' y='3' width='29' height='25' fill='#ffffff' />
      <rect x='2' y='4' width='28' height='24' fill='#c0c0c0' />
      <rect x='3' y='5' width='26' height='4' fill='#000080' />
      <rect x='16' y='5' width='13' height='4' fill='#1084d0' />
      <rect x='25' y='6' width='3' height='2' fill='#c0c0c0' />
      <rect x='3' y='10' width='26' height='17' fill='#2a0761' />
      <rect x='3' y='22' width='26' height='5' fill='#4b1c9e' />
      <rect x='7' y='24' width='18' height='1' fill='#ff4fd8' />
      {/* The figure under its spotlight. */}
      <rect x='14' y='12' width='4' height='4' fill='#ffd8a8' />
      <rect x='13' y='16' width='6' height='5' fill='#ff4fd8' />
      <rect x='13' y='21' width='2' height='2' fill='#5ff2ff' />
      <rect x='17' y='21' width='2' height='2' fill='#5ff2ff' />
      <rect x='5' y='17' width='2' height='3' fill='#5ff2ff' />
      <rect x='25' y='17' width='2' height='3' fill='#5ff2ff' />
    </svg>
  )
}

/** A closed window's desktop icon: one click (or Enter) opens it again. */
export default function DesktopIcon({
  label,
  onOpen,
  className,
  ref,
}: {
  label: string
  onOpen(): void
  className?: string
  ref?: Ref<HTMLButtonElement>
}) {
  return (
    <button
      ref={ref}
      type='button'
      onClick={onOpen}
      title={`Open ${label}`}
      className={clsx(styles.chrome, styles.icon, className)}
    >
      <ProgramIcon />
      <span className={styles.iconLabel}>{label}</span>
    </button>
  )
}
