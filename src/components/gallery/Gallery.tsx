'use client'

import clsx from 'clsx'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import {
  GalleryEngine,
  type GalleryItem,
  type GalleryMode,
  type GallerySnapshot,
  type Marker,
} from './engine'
import FallbackGrid from './FallbackGrid'
import { paintSpecial, type SpecialKind } from './specials'

const STORAGE_KEY = 'ebc:gallery:v3'

interface Saved {
  seed: number
  signature: string
  snapshot: GallerySnapshot
}

interface Props {
  items: GalleryItem[]
  featured: number
}

/** Floating signposts for the non-flyer tiles. */
const MARKERS: Record<SpecialKind, { emoji: string; label: string }> = {
  about: { emoji: '👋', label: 'About us' },
  camp: { emoji: '🏕️', label: 'Camp' },
  teaser: { emoji: '👀', label: 'What’s next?' },
}

function readSaved(signature: string): Saved | null {
  try {
    const saved = JSON.parse(
      sessionStorage.getItem(STORAGE_KEY) ?? 'null',
    ) as Saved | null
    return saved?.signature === signature ? saved : null
  } catch {
    return null
  }
}

let webgl2Support: boolean | undefined
function hasWebGL2() {
  if (webgl2Support === undefined) {
    try {
      const gl = document
        .createElement('canvas')
        .getContext('webgl2', { antialias: false })
      webgl2Support = !!gl
      gl?.getExtension('WEBGL_lose_context')?.loseContext()
    } catch {
      webgl2Support = false
    }
  }
  return webgl2Support
}

/** Theme colours from the CSS tokens (RGB channels), as 0..1 floats for WebGL. */
function readColors() {
  const css = getComputedStyle(document.documentElement)
  const rgb = (name: string): [number, number, number] => {
    const [r = 0, g = 0, b = 0] = css
      .getPropertyValue(`--c-${name}`)
      .trim()
      .split(/\s+/)
      .map(Number)
    return [r / 255, g / 255, b / 255]
  }
  return { bg: rgb('paper'), border: rgb('frame'), ink: rgb('ink') }
}

export function formatDate(iso: string) {
  const [y, m, d] = iso.slice(0, 10).split('-')
  return `${d}.${m}.${y}`
}

function isSpecial(
  item: GalleryItem,
): item is GalleryItem & { kind: SpecialKind } {
  return item.kind !== 'event'
}

type Rect = { x: number; y: number; w: number; h: number }

export default function Gallery({ items, featured }: Props) {
  const router = useRouter()
  const stageRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const engineRef = useRef<GalleryEngine | null>(null)
  const markerRefs = useRef(new Map<number, HTMLButtonElement>())
  const controlsRef = useRef<HTMLDivElement>(null)

  // This component only ever renders in the browser (loaded with ssr: false),
  // so reading storage and the URL in initialisers is safe.
  const [signature] = useState(
    () =>
      `${items.length}:${items[0]?.slug}:${items[featured]?.slug}:${items.at(-1)?.slug}`,
  )
  const [saved] = useState(() => readSaved(signature))
  const [seed] = useState(
    () => saved?.seed ?? Math.floor(Math.random() * 2 ** 31),
  )
  const [mode, setMode] = useState<GalleryMode>(() => {
    const view = new URLSearchParams(location.search).get('view')
    if (view === 'date') return 'row'
    if (view === 'shuffle') return 'grid'
    return saved?.snapshot.mode ?? 'grid'
  })
  const [webgl, setWebgl] = useState(hasWebGL2)
  const [center, setCenter] = useState(featured)
  const [announced, setAnnounced] = useState('')
  const [ready, setReady] = useState(false)
  const [hint, setHint] = useState(() => !saved)
  const [focusRect, setFocusRect] = useState<Rect | null>(null)
  const [indexFocused, setIndexFocused] = useState(false)

  // Latest values for the long-lived engine callbacks. The engine outlives
  // re-renders (e.g. tapping the logo while already home refetches the page
  // and hands us new prop objects), so it reads these instead of capturing them.
  const live = useRef({ items, router, mode, indexFocused })
  useEffect(() => {
    live.current = { items, router, mode, indexFocused }
  })
  const lastSnapshot = useRef<GallerySnapshot | null>(saved?.snapshot ?? null)

  useEffect(() => {
    const stage = stageRef.current
    const canvas = canvasRef.current
    const anchor = document.getElementById('gallery-anchor')
    if (!webgl || !stage || !canvas || !anchor) return
    const all = live.current.items

    let engine: GalleryEngine
    try {
      engine = new GalleryEngine({
        canvas,
        stage,
        anchor,
        anchorImage: anchor.querySelector('img'),
        items: all,
        featured,
        seed,
        mode: live.current.mode,
        restore: lastSnapshot.current,
        reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
        colors: readColors(),
        callbacks: {
          onCenterChange: (item) => setCenter(item),
          onSettle: (item) => {
            const it = live.current.items[item]
            if (it.href.startsWith('/')) live.current.router.prefetch(it.href)
            // One announcement per stop; the focused index link already says it.
            if (!live.current.indexFocused) setAnnounced(captionText(it))
          },
          onActivate: (item, { newTab }) => {
            const it = live.current.items[item]
            if (it.kind === 'teaser') {
              // Tapping the eyes makes them spin; the caption has the real link.
              if (newTab) window.open(it.href, '_blank', 'noopener')
              return
            }
            if (newTab) window.open(it.href, '_blank', 'noopener')
            else live.current.router.push(it.href)
          },
          onFirstFrame: () => setReady(true),
          onFirstInteraction: () => setHint(false),
          onModeSettled: () => setFocusRect(engine.centerRect()),
          onLayout: () => setFocusRect(engine.centerRect()),
          onFatal: () => setWebgl(false),
          onContextRestored: () => paint(),
        },
      })
    } catch (err) {
      console.error(err)
      queueMicrotask(() => setWebgl(false))
      return
    }
    engineRef.current = engine
    queueMicrotask(() => setFocusRect(engine.centerRect()))

    // The about/camp/teaser tiles are painted in the page's fonts and colours.
    let paintRun = 0
    const paint = () => {
      const run = ++paintRun
      all.forEach((item, i) => {
        if (!isSpecial(item)) return
        paintSpecial(item.kind, item.image)
          .then(
            (c) =>
              run === paintRun &&
              engineRef.current === engine &&
              engine.setPainted(i, c),
          )
          .catch((err) => console.error(err))
      })
    }
    paint()

    const markers: Marker[] = []
    markerRefs.current.forEach((el, item) => markers.push({ item, el }))
    engine.setMarkers(markers, controlsRef.current)

    const save = () => {
      lastSnapshot.current = engine.snapshot()
      try {
        const data: Saved = { seed, signature, snapshot: lastSnapshot.current }
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(data))
      } catch {}
    }
    window.addEventListener('pagehide', save)

    // Follow light/dark switches.
    const themeObserver = new MutationObserver(() => {
      engine.setColors(readColors())
      paint()
    })
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-theme', 'style'],
    })

    // Keyboard users tabbing through the (visually hidden) index:
    // bring the focused entry's tile to the centre.
    const index = document.getElementById('gallery-index')
    const onIndexFocus = (e: FocusEvent) => {
      const slug = (e.target as HTMLElement).closest<HTMLElement>('[data-slug]')
        ?.dataset.slug
      const item = live.current.items.findIndex((i) => i.slug === slug)
      // The ring only makes sense if the wall can actually show that entry
      // (about/camp aren't in the date row).
      setIndexFocused(item >= 0 && engine.focusItem(item))
    }
    const onIndexBlur = () => setIndexFocused(false)
    index?.addEventListener('focusin', onIndexFocus)
    index?.addEventListener('focusout', onIndexBlur)

    return () => {
      save()
      paintRun++
      window.removeEventListener('pagehide', save)
      themeObserver.disconnect()
      index?.removeEventListener('focusin', onIndexFocus)
      index?.removeEventListener('focusout', onIndexBlur)
      engine.destroy()
      engineRef.current = null
      // Leaving the page for real (not a Strict Mode re-run): give the GPU
      // context back instead of waiting for garbage collection.
      if (!canvas.isConnected) {
        const gl = canvas.getContext('webgl2')
        canvas.width = canvas.height = 1
        gl?.getExtension('WEBGL_lose_context')?.loseContext()
      }
    }
    // The engine lives for the whole visit: only a real change of the item
    // list (signature) or of WebGL support rebuilds it.
  }, [webgl, signature, seed, featured])

  useEffect(() => {
    engineRef.current?.refresh()
  }, [hint, ready])

  const choose = (next: GalleryMode) => {
    setMode(next)
    setHint(false)
    engineRef.current?.setMode(next)
    const url = new URL(location.href)
    if (next === 'row') url.searchParams.set('view', 'date')
    else url.searchParams.delete('view')
    history.replaceState(history.state, '', url)
  }

  const current = items[center]
  const specials = items
    .map((item, i) => ({ item, i }))
    .filter(
      (s): s is { item: GalleryItem & { kind: SpecialKind }; i: number } =>
        isSpecial(s.item),
    )

  if (!webgl) {
    return (
      <FallbackGrid items={items} featured={featured} seed={seed} mode={mode}>
        <SortSwitch mode={mode} onChoose={choose} />
      </FallbackGrid>
    )
  }

  return (
    <div
      ref={stageRef}
      tabIndex={0}
      role='group'
      aria-roledescription='gallery'
      aria-label='Event flyers. Drag or use the arrow keys to move, Enter opens the flyer in the middle.'
      className='gallery-ui-stage group absolute inset-0 cursor-grab touch-none select-none bg-paper outline-none'
      style={{ WebkitTouchCallout: 'none' }}
    >
      <canvas
        ref={canvasRef}
        aria-hidden
        className={clsx(
          'absolute inset-0 h-full w-full transition-opacity duration-300',
          ready ? 'opacity-100' : 'opacity-0',
        )}
      />
      <span className='sr-only' aria-live='polite'>
        {announced}
      </span>

      {focusRect && (
        <div
          aria-hidden
          className={clsx(
            'pointer-events-none absolute outline outline-2 outline-offset-4 outline-accent transition-opacity',
            indexFocused
              ? 'opacity-100'
              : 'opacity-0 group-focus-visible:opacity-100',
          )}
          style={{
            left: focusRect.x,
            top: focusRect.y,
            width: focusRect.w,
            height: focusRect.h,
          }}
        />
      )}

      {/* Signposts to About, Camp and what's next. Mouse/touch shortcuts only:
          the header and the event index cover the same places for everyone. */}
      <div
        aria-hidden
        className='pointer-events-none absolute inset-0 overflow-hidden'
      >
        {specials.map(({ item, i }) => (
          <button
            key={item.slug}
            ref={(el) => {
              if (el) markerRefs.current.set(i, el)
              else markerRefs.current.delete(i)
            }}
            type='button'
            tabIndex={-1}
            data-gallery-ui
            data-state='hidden'
            onClick={(e) => {
              const state = e.currentTarget.dataset.state
              if (state === 'on' && item.kind !== 'teaser')
                router.push(item.href)
              else engineRef.current?.focusItem(i)
              setHint(false)
            }}
            className='gallery-marker group/marker pointer-events-auto cursor-pointer transition-opacity duration-300 data-[state=hidden]:pointer-events-none data-[state=hidden]:opacity-0'
          >
            {/* Anchor: above the poster ("on") or centred on the edge point ("edge"). */}
            <span className='block -translate-x-1/2 -translate-y-[calc(100%+6px)] transition-transform duration-300 group-data-[state=edge]/marker:-translate-y-1/2'>
              <span className='gallery-marker-bob flex items-center gap-1.5 whitespace-nowrap rounded-full border border-ink/10 bg-surface/95 py-1.5 pl-2.5 pr-1.5 text-sm font-semibold text-ink shadow-[0_10px_30px_-10px_rgb(0_0_0/0.35)]'>
                <span aria-hidden className='text-base leading-none'>
                  {MARKERS[item.kind].emoji}
                </span>
                {MARKERS[item.kind].label}
                <span
                  aria-hidden
                  className='gallery-marker-arrow grid size-6 place-items-center rounded-full bg-accent text-xs text-on-accent'
                  style={{ transform: 'rotate(var(--angle, 90deg))' }}
                >
                  →
                </span>
              </span>
            </span>
          </button>
        ))}
      </div>

      <div
        ref={controlsRef}
        data-gallery-ui
        className='gallery-controls pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center gap-2.5 px-4'
      >
        {hint && ready && (
          <p className='gallery-marker-bob pointer-events-none rounded-full border border-ink/10 bg-surface/95 px-3.5 py-1.5 text-sm font-medium text-muted'>
            <span aria-hidden>✋ </span>Drag to explore
          </p>
        )}
        {current && <Caption item={current} />}
        <SortSwitch mode={mode} onChoose={choose} />
      </div>
    </div>
  )
}

function captionText(item: GalleryItem) {
  if (item.kind === 'event' && item.date)
    return `${item.title}, ${formatDate(item.date)}`
  return item.title
}

function Caption({ item }: { item: GalleryItem }) {
  const external = item.href.startsWith('http')
  return (
    <Link
      href={item.href}
      prefetch={false}
      {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      className='glass pointer-events-auto flex max-w-full items-baseline gap-2.5 rounded-full border border-ink/10 px-4 py-2 text-[15px] leading-tight text-ink transition-colors hover:border-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent'
    >
      {item.kind === 'event' && item.date && (
        <span className='shrink-0 font-mono text-[13px] tabular-nums text-muted'>
          {formatDate(item.date)}
        </span>
      )}
      <span className='truncate font-semibold tracking-tight'>
        {item.kind === 'teaser' ? 'We’re cooking up the next one' : item.title}
      </span>
      <span aria-hidden className='shrink-0 font-semibold text-accent'>
        {external ? '↗' : '→'}
      </span>
    </Link>
  )
}

function SortSwitch({
  mode,
  onChoose,
}: {
  mode: GalleryMode
  onChoose: (mode: GalleryMode) => void
}) {
  const options: { value: GalleryMode; label: string }[] = [
    { value: 'grid', label: 'Shuffle' },
    { value: 'row', label: 'By date' },
  ]
  return (
    <div
      role='group'
      aria-label='Sort flyers'
      data-gallery-ui
      className='glass pointer-events-auto relative grid grid-cols-2 rounded-full border border-ink/10 p-1 shadow-[0_10px_30px_-12px_rgb(0_0_0/0.3)]'
    >
      <span
        aria-hidden
        className={clsx(
          'absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-full bg-ink transition-transform duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)]',
          mode === 'row' && 'translate-x-full',
        )}
      />
      {options.map((o) => (
        <button
          key={o.value}
          type='button'
          aria-pressed={mode === o.value}
          onClick={() => onChoose(o.value)}
          className={clsx(
            'relative min-h-11 cursor-pointer rounded-full px-5 text-[15px] font-medium transition-colors duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
            mode === o.value ? 'text-paper' : 'text-ink hover:text-accent',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
