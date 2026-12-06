'use client'

import { motionAllowed } from '@/lib/motion'
import Image from 'next/image'
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react'

/** Degrees the flyer leans towards the pointer at its edges. */
const MAX_TILT = 9
const BOUNCY = 'cubic-bezier(0.34, 1.56, 0.64, 1)'
/** Zoom inside the lightbox. */
const LOUPE = 2.4
/**
 * Shown size, see EventStage.module.css: split screen, as tall as the screen
 * allows (also when it grows into the middle); otherwise the column width.
 */
const SIZES =
  '(min-width: 768px) and (min-aspect-ratio: 4/5) calc((100vh - 6rem) * 0.72), min(30rem, calc(100vw - 2rem))'

/** Motion paused or reduced (read at each use, so it follows the switch). */
const reducedMotion = () => !motionAllowed()
const clamp01 = (n: number) => Math.min(1, Math.max(0, n))

// The card tilts by CSS variables set straight from pointer events, so React
// never re-renders while you play with it.
const CARD: CSSProperties = {
  transform:
    'perspective(1100px) rotateX(var(--rx, 0deg)) rotateY(var(--ry, 0deg)) scale(var(--s, 1))',
}
// A white glare that follows the pointer...
const GLARE: CSSProperties = {
  background:
    'radial-gradient(circle at var(--gx, 50%) var(--gy, 50%), rgb(255 255 255 / 0.7), rgb(255 255 255 / 0.15) 28%, rgb(255 255 255 / 0) 58%)',
  mixBlendMode: 'overlay',
}
// ...over a holographic foil band that slides the other way.
const FOIL: CSSProperties = {
  background:
    'linear-gradient(115deg, transparent 22%, rgb(255 70 210 / 0.6) 36%, rgb(70 225 255 / 0.6) 47%, rgb(255 236 90 / 0.55) 58%, rgb(150 110 255 / 0.5) 66%, transparent 78%)',
  backgroundSize: '250% 250%',
  backgroundPosition: 'calc(100% - var(--gx, 50%)) calc(100% - var(--gy, 50%))',
  mixBlendMode: 'color-dodge',
}

interface InteractiveFlyerProps {
  src: string
  width: number
  height: number
  title: string
  /** Shown under the flyer in the lightbox, e.g. 'Fri 10 Oct 2025'. */
  caption: string
}

type Opening = { from: DOMRect; placeholder: string }

/**
 * The flyer as a thing to play with: it leans towards the pointer with a
 * holographic glare, and opens full screen on click (Escape closes).
 * Reduced or paused motion keeps it flat and skips the flying. Fills its
 * parent, which has the flyer's aspect ratio.
 */
export default function InteractiveFlyer({
  src,
  width,
  height,
  title,
  caption,
}: InteractiveFlyerProps) {
  const stageRef = useRef<HTMLButtonElement>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const imageRef = useRef<HTMLImageElement>(null)
  const frame = useRef(0)
  const [opening, setOpening] = useState<Opening | null>(null)

  useEffect(() => () => cancelAnimationFrame(frame.current), [])

  function tiltTowards(event: ReactPointerEvent) {
    const stage = stageRef.current
    const card = cardRef.current
    if (!stage || !card || reducedMotion()) return
    const box = stage.getBoundingClientRect()
    const x = clamp01((event.clientX - box.left) / box.width)
    const y = clamp01((event.clientY - box.top) / box.height)
    cancelAnimationFrame(frame.current)
    frame.current = requestAnimationFrame(() => {
      card.dataset.tilt = ''
      card.style.setProperty(
        '--rx',
        `${((0.5 - y) * 2 * MAX_TILT).toFixed(2)}deg`,
      )
      card.style.setProperty(
        '--ry',
        `${((x - 0.5) * 2 * MAX_TILT).toFixed(2)}deg`,
      )
      card.style.setProperty('--gx', `${(x * 100).toFixed(1)}%`)
      card.style.setProperty('--gy', `${(y * 100).toFixed(1)}%`)
    })
  }

  function settle() {
    cancelAnimationFrame(frame.current)
    const card = cardRef.current
    if (!card) return
    delete card.dataset.tilt
    card.style.setProperty('--rx', '0deg')
    card.style.setProperty('--ry', '0deg')
  }

  function open() {
    const stage = stageRef.current
    if (!stage) return
    settle()
    setOpening({
      from: stage.getBoundingClientRect(),
      placeholder: imageRef.current?.currentSrc ?? '',
    })
  }

  return (
    <>
      <button
        ref={stageRef}
        type='button'
        onClick={open}
        onPointerMove={(e) => {
          // Touch: lean while the finger rests on it (a scroll cancels it).
          if (e.pointerType === 'mouse' || e.buttons) tiltTowards(e)
        }}
        onPointerDown={(e) => e.pointerType !== 'mouse' && tiltTowards(e)}
        onPointerUp={(e) => e.pointerType !== 'mouse' && settle()}
        onPointerCancel={settle}
        onPointerLeave={settle}
        // Starts with the visible "Zoom" badge's word (label in name).
        aria-label={`Zoom the flyer to full screen: ${title}`}
        aria-haspopup='dialog'
        className='group/flyer relative block size-full cursor-zoom-in rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-4 focus-visible:ring-offset-paper'
      >
        <div
          ref={cardRef}
          data-flyer-card
          style={CARD}
          className='group/card relative size-full shadow-[0_30px_60px_-34px_rgb(0_0_0/0.45)] transition-[transform,box-shadow] duration-700 ease-[cubic-bezier(0.34,1.56,0.64,1)] will-change-transform data-[tilt]:shadow-[0_40px_70px_-30px_rgb(0_0_0/0.55)] data-[tilt]:duration-150 data-[tilt]:ease-out data-[tilt]:[--s:1.025] motion-reduce:transition-none dark:shadow-[0_30px_60px_-30px_rgb(0_0_0/0.8)]'
        >
          <Image
            ref={imageRef}
            preload
            src={src}
            width={width}
            height={height}
            alt={`Flyer: ${title}`}
            sizes={SIZES}
            className='block size-full bg-surface object-cover'
          />
          <span
            aria-hidden
            style={FOIL}
            className='pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 group-data-[tilt]/card:opacity-40'
          />
          <span
            aria-hidden
            style={GLARE}
            className='pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 group-data-[tilt]/card:opacity-100'
          />
          <span
            aria-hidden
            className='glass pointer-events-none absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full border border-ink/10 px-3 py-1.5 text-sm font-medium text-ink opacity-0 shadow-[0_6px_20px_-8px_rgb(0_0_0/0.4)] transition duration-300 group-hover/flyer:opacity-100 group-focus-visible/flyer:opacity-100 [@media(hover:none)]:opacity-100'
          >
            <svg
              viewBox='0 0 20 20'
              className='size-4'
              fill='none'
              stroke='currentColor'
              strokeWidth='1.8'
              strokeLinecap='round'
            >
              <circle cx='8.5' cy='8.5' r='5.5' />
              <path d='m12.7 12.7 4.3 4.3M8.5 6v5M6 8.5h5' />
            </svg>
            Zoom
          </span>
        </div>
      </button>

      {opening && (
        <Lightbox
          src={src}
          width={width}
          height={height}
          title={title}
          caption={caption}
          opening={opening}
          onClosed={() => setOpening(null)}
        />
      )}
    </>
  )
}

/** Transform that puts the `to` box exactly over `from` (origin: top left). */
const flip = (from: DOMRect, to: DOMRect) =>
  `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`

function Lightbox({
  src,
  width,
  height,
  title,
  caption,
  opening,
  onClosed,
}: InteractiveFlyerProps & {
  opening: Opening
  onClosed: () => void
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const frameRef = useRef<HTMLDivElement>(null)
  const loupeRef = useRef<HTMLButtonElement>(null)
  const closing = useRef(false)
  const [zoomed, setZoomed] = useState(false)

  useEffect(() => {
    const dialog = dialogRef.current
    const frame = frameRef.current
    if (!dialog || !frame) return
    if (!dialog.open) dialog.showModal()
    // The page behind stays put while the flyer is open.
    const root = document.documentElement
    const overflow = root.style.overflow
    root.style.overflow = 'hidden'
    if (!reducedMotion()) {
      dialog.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 240,
        easing: 'ease-out',
      })
      // Fly from where the flyer sits on the page.
      frame.animate(
        [
          { transform: flip(opening.from, frame.getBoundingClientRect()) },
          { transform: 'none' },
        ],
        { duration: 560, easing: BOUNCY },
      )
    }
    return () => {
      root.style.overflow = overflow
    }
  }, [opening])

  function close() {
    const dialog = dialogRef.current
    const frame = frameRef.current
    if (!dialog || !frame || closing.current) return
    closing.current = true
    if (reducedMotion()) {
      dialog.close()
      return
    }
    setZoomed(false)
    const back = frame.animate(
      [
        { transform: 'none' },
        { transform: flip(opening.from, frame.getBoundingClientRect()) },
      ],
      {
        duration: 320,
        easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
        fill: 'forwards',
      },
    )
    dialog.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: 320,
      easing: 'ease-in',
      fill: 'forwards',
    })
    back.finished.then(
      () => dialog.close(),
      () => dialog.close(),
    )
  }

  /** Points the loupe at the pointer; keyboard zoom aims at the middle. */
  function aim(point?: { clientX: number; clientY: number }) {
    const loupe = loupeRef.current
    if (!loupe) return
    const box = loupe.getBoundingClientRect()
    const x = point ? clamp01((point.clientX - box.left) / box.width) : 0.5
    const y = point ? clamp01((point.clientY - box.top) / box.height) : 0.5
    loupe.style.setProperty('--zx', `${(x * 100).toFixed(1)}%`)
    loupe.style.setProperty('--zy', `${(y * 100).toFixed(1)}%`)
  }

  return (
    <dialog
      ref={dialogRef}
      aria-label={`Flyer: ${title}`}
      onClose={onClosed}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => e.target === e.currentTarget && close()}
      className='fixed inset-0 m-0 h-full max-h-none w-full max-w-none overflow-hidden border-0 bg-paper/85 p-4 text-ink backdrop-blur-xl backdrop:bg-transparent open:flex open:flex-col open:items-center open:justify-center'
    >
      <button
        type='button'
        onClick={close}
        className='glass absolute right-3 top-3 z-10 inline-flex cursor-pointer items-center gap-2 rounded-full border border-ink/10 py-2 pl-4 pr-3 text-sm font-medium shadow-[0_8px_30px_-12px_rgb(0_0_0/0.3)] transition-colors hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:right-5 sm:top-5'
      >
        Close
        <svg
          viewBox='0 0 20 20'
          aria-hidden
          className='size-4'
          fill='none'
          stroke='currentColor'
          strokeWidth='1.8'
          strokeLinecap='round'
        >
          <path d='m5 5 10 10M15 5 5 15' />
        </svg>
      </button>

      <div
        ref={frameRef}
        style={
          {
            '--ar': `${width} / ${height}`,
            aspectRatio: `${width} / ${height}`,
            // Until the big version arrives, show the one already on the page.
            backgroundImage: opening.placeholder
              ? `url("${opening.placeholder}")`
              : undefined,
          } as CSSProperties
        }
        className='relative w-[min(100%,calc((100dvh_-_8.5rem)*var(--ar)))] origin-top-left overflow-hidden bg-surface bg-[length:100%_100%] shadow-[0_40px_120px_-40px_rgb(0_0_0/0.6)]'
      >
        <button
          ref={loupeRef}
          type='button'
          aria-label={zoomed ? 'Zoom out' : 'Zoom in'}
          aria-pressed={zoomed}
          onClick={(e) => {
            // detail is 0 for Enter/Space.
            aim(e.detail ? e : undefined)
            setZoomed((z) => !z)
          }}
          onPointerMove={(e) => zoomed && aim(e)}
          className={`block size-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent ${
            zoomed ? 'cursor-zoom-out touch-none' : 'cursor-zoom-in'
          }`}
        >
          <Image
            src={src}
            width={width}
            height={height}
            alt=''
            sizes='(min-width: 1024px) 1080px, 100vw'
            style={{
              transform: zoomed ? `scale(${LOUPE})` : 'none',
              transformOrigin: 'var(--zx, 50%) var(--zy, 50%)',
            }}
            className='size-full object-contain transition-transform duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)] motion-reduce:transition-none'
          />
        </button>
      </div>

      <p className='mt-4 flex max-w-full flex-wrap items-baseline justify-center gap-x-3 gap-y-1 text-center text-sm'>
        <span className='font-semibold'>{title}</span>
        <span className='font-mono tabular-nums text-muted'>{caption}</span>
        <span className='hidden text-muted [@media(hover:hover)]:inline'>
          {zoomed ? 'Move to look around' : 'Click to zoom'} · Esc to close
        </span>
        <span className='text-muted [@media(hover:hover)]:hidden'>
          {zoomed ? 'Drag to look around' : 'Tap to zoom'}
        </span>
      </p>
    </dialog>
  )
}
