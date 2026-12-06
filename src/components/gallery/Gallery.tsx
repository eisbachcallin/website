'use client'

import clsx from 'clsx'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import {
  setChannelVolume,
  setTileMusic,
  trackFor,
  type TrackId,
} from '@/lib/audio'
import { launchFlight } from '@/lib/flyerTransition'
import { PixelIcon, type IconName } from '@/components/select/desktop/icons'
import { CHARACTER_IDS, type CharacterId } from '@/components/select/types'
import {
  GalleryEngine,
  type GalleryItem,
  type GalleryMode,
  type GallerySnapshot,
  type Marker,
} from './engine'
import type { AboutLive } from './aboutLive'
import { paintAboutLoading } from './aboutTile'
import FallbackGrid from './FallbackGrid'
import { Dither } from './dither'
import { loudnessToGain, proximityLoudness } from './math'
import { paintSpecial, type SpecialKind } from './specials'
import {
  GALLERY_STORAGE_KEY,
  markWallShown,
  returningToWall,
  useGalleryView,
} from './viewStore'

const STORAGE_KEY = GALLERY_STORAGE_KEY

interface Saved {
  seed: number
  signature: string
  snapshot: GallerySnapshot
}

interface Props {
  items: GalleryItem[]
  featured: number
}

/**
 * Floating signposts for the non-flyer tiles: the about desktop's program
 * icons (select/desktop/icons.tsx), named in plain words the way Windows
 * named its own (My Computer, Recycle Bin), so they say where they go.
 */
const MARKERS: Record<SpecialKind, { icon: IconName; label: string }> = {
  about: { icon: 'residents', label: 'About us' },
  camp: { icon: 'camp', label: 'Camp' },
  teaser: { icon: 'pot', label: 'What’s next?' },
}

/**
 * The About tile's music (see tileMusic in the component): how loud it
 * sounds by how far the tile is from the middle of the wall, in cells
 * (poster + gap): math.ts proximityLoudness(cells, TILE_FLOOR, TILE_RANGE,
 * TILE_SHAPE), then loudnessToGain (10 dB per halving) for the channel's
 * volume, under the engine's 50 % ceiling:
 *
 *   cells        sounds   volume   of full scale
 *   0 (centre)   100 %    1.00      0 dB   0.50
 *   1            70 %     0.55     −5 dB   0.28
 *   1.8 (start)  49 %     0.31    −10 dB   0.15
 *   2            44 %     0.26    −12 dB   0.13
 *   2.5          33 %     0.16    −16 dB   0.08
 *   3 and out    25 %     0.10    −20 dB   0.05 (off screen too)
 *
 * So it's never gone while the wall is a grid: a quiet tenth of the
 * volume far away (audible, as asked, where a tenth of the loudness,
 * −33 dB, was all but silent on laptop speakers), all of it in the middle.
 * The wall starts with the tile 1.8 cells out (engine.ts SPECIAL_CELLS).
 */
const TILE_FLOOR = 0.25
const TILE_RANGE = 3
const TILE_SHAPE = 1.25
/** Loudness steps (a 200th): finer than anyone hears, and no call per sub-pixel. */
const TILE_STEPS = 200

/**
 * Who the About tile shows, picked at random once per visit and kept while
 * the wall comes and goes: back on it, they're still in front (and their
 * music plays even before the tile has been on screen).
 */
let tileFront: CharacterId | null = null

/** Their hop, out of step with each other (seconds into it). */
const HOP_DELAY: Record<SpecialKind, number> = {
  about: 0,
  camp: -1.6,
  teaser: -0.8,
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
  return { bg: rgb('paper'), ink: rgb('ink') }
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
  const ditherRef = useRef<HTMLCanvasElement>(null)
  const engineRef = useRef<GalleryEngine | null>(null)
  const markerRefs = useRef(new Map<number, HTMLButtonElement>())
  const controlsRef = useRef<HTMLDivElement>(null)
  /** The About tile's little select, once it runs. */
  const aboutRef = useRef<AboutLive | null>(null)

  // This component only ever renders in the browser (loaded with ssr: false),
  // so reading storage and the URL in initialisers is safe.
  const [signature] = useState(
    () =>
      `${items.length}:${items[0]?.slug}:${items[featured]?.slug}:${items.at(-1)?.slug}`,
  )
  const [saved] = useState(() => readSaved(signature))
  // Back/forward returns to the wall exactly as the visitor left it (same
  // shuffle, same spot); any other visit, a refresh included, deals a fresh
  // shuffle around the newest flyer.
  const [returning] = useState(returningToWall)
  const [seed] = useState(() =>
    returning && saved ? saved.seed : Math.floor(Math.random() * 2 ** 31),
  )
  // Shuffle / By date lives in the header; both read this shared store.
  const mode: GalleryMode = useGalleryView()
  const [initialMode] = useState(mode)
  const [webgl, setWebgl] = useState(hasWebGL2)
  const [center, setCenter] = useState(featured)
  const [hovered, setHovered] = useState(-1)
  const [announced, setAnnounced] = useState('')
  const [ready, setReady] = useState(false)
  const [backdrop, setBackdrop] = useState(false)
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
  // Back/forward returns to where the visitor was; any other visit starts on
  // the newest flyer, so nobody has to go looking for it.
  const [restore] = useState(() =>
    returning ? (saved?.snapshot ?? null) : null,
  )
  const lastSnapshot = useRef<GallerySnapshot | null>(restore)

  useEffect(() => {
    const stage = stageRef.current
    const canvas = canvasRef.current
    const ditherCanvas = ditherRef.current
    const anchor = document.getElementById('gallery-anchor')
    if (!webgl || !stage || !canvas || !ditherCanvas || !anchor) return
    const all = live.current.items
    // The OS setting when the wall was made: a flatter ball (engine.ts), and
    // the About tile's characters hold a still pose. Pausing motion (and the
    // OS setting changing later) is followed live by each part on its own
    // (src/lib/motion.ts).
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches

    // The About tile is a tiny character select (see aboutLive.ts), loaded
    // the first time the tile is on screen; until its first frame it shows
    // a "Now loading…" window, and if it can't run, the old painted tile.
    const aboutItem = all.findIndex((i) => i.kind === 'about')
    let about: AboutLive | null = null
    let aboutState: 'idle' | 'loading' | 'live' | 'failed' = 'idle'
    let aboutShown = false
    let aboutHovered = false
    /** Who the tile shows (or will, once it runs): whose music it plays. */
    tileFront ??=
      CHARACTER_IDS[Math.floor(Math.random() * CHARACTER_IDS.length)]
    let aboutFront: CharacterId = tileFront
    /** How far the tile is from the middle, in cells (Infinity: in the date row). */
    let aboutCells = Infinity
    let disposed = false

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
        reducedMotion,
        // While the first-visit logo intro covers the page, keep the posters
        // back; they pop in as the purple irises out.
        holdIntro: document.documentElement.dataset.intro === 'play',
        colors: readColors(),
        callbacks: {
          onCenterChange: (item) => setCenter(item),
          onHoverChange: (item) => {
            setHovered(item)
            aboutHovered = item >= 0 && item === aboutItem
            about?.setHovered(aboutHovered)
          },
          onSettle: (item) => {
            const it = live.current.items[item]
            if (it.href.startsWith('/')) live.current.router.prefetch(it.href)
            // One announcement per stop; the focused index link already says it.
            if (!live.current.indexFocused) setAnnounced(captionText(it))
          },
          onActivate: (item, { newTab, rect, src }) => {
            const it = live.current.items[item]
            if (it.kind === 'teaser') {
              // Tapping the eyes makes them spin; the caption has the real link.
              if (newTab) window.open(it.href, '_blank', 'noopener')
              return
            }
            // The About tile opens the about page on whoever it shows.
            const href = it.kind === 'about' ? aboutHref(it.href) : it.href
            if (newTab) {
              window.open(href, '_blank', 'noopener')
              return
            }
            // The event page flies the flyer in from where it was on the wall
            // (with the image the wall already has, so it's in the cache).
            if (it.kind === 'event' && it.href.startsWith('/') && rect && src)
              launchFlight({ slug: it.slug, src, rect, at: performance.now() })
            // Meanwhile the rest of the wall fades, leaving the one opened.
            if (href.startsWith('/')) engine.depart()
            live.current.router.push(href)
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
    markWallShown()

    // The quiet dithered backdrop between the posters. It waits for the logo
    // intro to let go, so the intro has the GPU to itself.
    const dither = Dither.create({
      canvas: ditherCanvas,
      camera: () => engine.drift(),
    })
    dither?.matchTheme()
    const startDither = () => {
      if (!dither || document.documentElement.dataset.intro === 'play') return
      dither.start()
      setBackdrop(true)
    }
    startDither()
    queueMicrotask(() => setFocusRect(engine.centerRect()))

    // The logo intro flashes the posters' outlines in where they will pop
    // in, and its wipe follows their pop-in.
    const host = window as Window & {
      __ecGallery?: unknown
      __tileMusic?: unknown
    }
    const api = {
      quads: () => engine.quads(),
      guides: () => engine.guides(),
    }
    host.__ecGallery = api
    window.dispatchEvent(new Event('ec-gallery-ready'))

    // The about/camp/teaser tiles are painted in the page's fonts and colours.
    let paintRun = 0
    const paintItem = (i: number, run: number) => {
      const item = all[i]
      if (!isSpecial(item)) return
      if (item.kind === 'about' && aboutState !== 'failed') {
        engine.setPainted(
          i,
          about?.hasFrame ? about.canvas : paintAboutLoading(),
        )
        return
      }
      paintSpecial(item.kind, item.image)
        .then(
          (c) =>
            run === paintRun &&
            engineRef.current === engine &&
            engine.setPainted(i, c),
        )
        .catch((err) => console.error(err))
    }
    const paint = () => {
      const run = ++paintRun
      all.forEach((_, i) => paintItem(i, run))
    }
    paint()

    const aboutFailed = () => {
      if (disposed || aboutState === 'failed') return
      aboutState = 'failed'
      const dead = about
      about = null
      aboutRef.current = null
      queueMicrotask(() => dead?.dispose())
      paintItem(aboutItem, paintRun)
    }
    const startAbout = () => {
      aboutState = 'loading'
      import('./aboutLive')
        .then(({ createAboutLive }) => {
          if (disposed) return
          about = createAboutLive({
            reducedMotion,
            initial: aboutFront,
            onFrame: (c) => engine.updatePainted(aboutItem, c),
            onFront: (id) => {
              aboutFront = tileFront = id
              tileMusic()
            },
            onFail: aboutFailed,
          })
          aboutState = 'live'
          aboutRef.current = about
          about.setHovered(aboutHovered)
          about.setShown(aboutShown)
        })
        .catch((err) => {
          console.error(err)
          aboutFailed()
        })
    }
    const aboutHref = (href: string) =>
      about?.hasFrame ? `${href}#${about.front}` : href
    const stopWatching =
      aboutItem >= 0
        ? engine.watchItem(aboutItem, (shown) => {
            aboutShown = shown
            about?.setShown(shown)
            if (shown && aboutState === 'idle') startAbout()
          })
        : null

    // The About tile's music (src/lib/audio.ts, the 'tile' channel): the
    // loop of whoever it shows, louder the nearer the tile is to the middle
    // of the wall (the curve and its table: TILE_FLOOR above), and never
    // quite gone while the wall is a grid: a quiet floor from 3 cells out
    // and off screen, so it's there to be found. It crossfades when the
    // next resident (with another track) turns to the front, and keeps
    // going (the last one's) if the live tile fails. Nothing in the date
    // row or during the first-visit intro; it fades out when the wall is
    // left. The engine reports the distance from its frame loop only while
    // the wall moves (nothing runs at rest), and the audio engine does the
    // rest: waits for the visitor's first gesture (a drag counts), follows
    // the mute and the pause, never goes above 50 %, keeps playing in a
    // background tab like the buddy's loop, and keeps the tile quiet while
    // a buddy plays theirs.
    let tileLoudness = 0
    let tileTrack: TrackId | null = null
    let tileVolume = 0
    const tileMusic = () => {
      const quiet =
        disposed || document.documentElement.dataset.intro === 'play'
      const level = quiet
        ? 0
        : proximityLoudness(aboutCells, TILE_FLOOR, TILE_RANGE, TILE_SHAPE)
      tileLoudness = Math.round(level * TILE_STEPS) / TILE_STEPS
      const volume = loudnessToGain(tileLoudness)
      const track = volume > 0 ? trackFor(aboutFront) : null
      if (track === tileTrack && (!track || volume === tileVolume)) return
      // Coming in from silence: the channel takes the new volume at once
      // (its last one may have been far louder) while the loop fades in.
      if (track && !tileTrack) setChannelVolume('tile', volume, { glide: 0.03 })
      tileTrack = track
      tileVolume = volume
      setTileMusic(track, volume)
    }
    const stopDistance =
      aboutItem >= 0
        ? engine.watchDistance(aboutItem, (cells) => {
            aboutCells = cells
            tileMusic()
          })
        : null
    const tileHook =
      process.env.NODE_ENV === 'production'
        ? undefined
        : {
            /** Development: the About tile's music, for tests. */
            state: () => ({
              cells: aboutCells,
              front: aboutFront,
              loudness: tileLoudness,
              track: tileTrack,
              volume: tileVolume,
            }),
          }
    if (tileHook) host.__tileMusic = tileHook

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

    // Follow light/dark switches, and the logo intro starting to leave.
    const root = document.documentElement
    let theme = root.dataset.theme
    const themeObserver = new MutationObserver(() => {
      if (root.dataset.intro !== 'play') {
        engine.releaseIntro()
        startDither()
      }
      tileMusic()
      if (root.dataset.theme === theme) return
      theme = root.dataset.theme
      const colors = readColors()
      engine.setColors(colors)
      dither?.matchTheme()
      paint()
    })
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-theme', 'style', 'data-intro'],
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
      disposed = true
      stopWatching?.()
      stopDistance?.()
      tileMusic()
      if (host.__tileMusic === tileHook) delete host.__tileMusic
      about?.dispose()
      about = null
      aboutRef.current = null
      window.removeEventListener('pagehide', save)
      themeObserver.disconnect()
      index?.removeEventListener('focusin', onIndexFocus)
      index?.removeEventListener('focusout', onIndexBlur)
      if (host.__ecGallery === api) delete host.__ecGallery
      engine.destroy()
      engineRef.current = null
      dither?.destroy()
      // Leaving the page for real (not a Strict Mode re-run): give the GPU
      // contexts back instead of waiting for garbage collection.
      for (const c of [canvas, ditherCanvas]) {
        if (c.isConnected) continue
        const gl = c.getContext('webgl2')
        c.width = c.height = 1
        gl?.getExtension('WEBGL_lose_context')?.loseContext()
      }
    }
    // The engine lives for the whole visit: only a real change of the item
    // list (signature) or of WebGL support rebuilds it.
  }, [webgl, signature, seed, featured])

  useEffect(() => {
    engineRef.current?.refresh()
  }, [hint, ready])

  // The header switch changed the view: rearrange the wall and keep the URL shareable.
  useEffect(() => {
    engineRef.current?.setMode(mode)
    if (mode !== initialMode) queueMicrotask(() => setHint(false))
    const url = new URL(location.href)
    if (mode === 'row') url.searchParams.set('view', 'date')
    else url.searchParams.delete('view')
    if (url.href !== location.href) history.replaceState(history.state, '', url)
  }, [mode, initialMode])

  // On desktop the caption follows the poster under the mouse.
  const current = items[hovered >= 0 ? hovered : center]
  const specials = items
    .map((item, i) => ({ item, i }))
    .filter(
      (s): s is { item: GalleryItem & { kind: SpecialKind }; i: number } =>
        isSpecial(s.item),
    )

  if (!webgl) {
    return (
      <FallbackGrid items={items} featured={featured} seed={seed} mode={mode} />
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
      <div
        aria-hidden
        className='pointer-events-none absolute inset-0 overflow-hidden'
      >
        <canvas
          ref={ditherRef}
          className={clsx(
            'gallery-dither absolute left-0 top-0 transition-opacity duration-1000 [image-rendering:pixelated]',
            backdrop ? 'opacity-100' : 'opacity-0',
          )}
        />
      </div>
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
              const about = aboutRef.current
              if (state === 'on' && item.kind !== 'teaser')
                router.push(
                  item.kind === 'about' && about?.hasFrame
                    ? `${item.href}#${about.front}`
                    : item.href,
                )
              else engineRef.current?.focusItem(i)
              setHint(false)
            }}
            // A point (zero size): only the icon and its name hanging off it
            // take the pointer (globals.css), not the box round them.
            className='gallery-marker group/marker pointer-events-auto size-0 cursor-pointer overflow-visible transition-opacity duration-300 data-[state=hidden]:pointer-events-none data-[state=hidden]:opacity-0'
          >
            {/* Anchor: above the poster ("on") or centred on the edge point
                ("edge"). An even, fixed width keeps the pixel art on whole pixels
                (globals.css). */}
            <span className='gallery-marker-box pointer-events-none block -translate-x-1/2 -translate-y-[calc(100%+6px)] transition-transform duration-300 group-data-[state=edge]/marker:-translate-y-1/2'>
              <span
                className='gallery-marker-bob gallery-marker-icon'
                style={{ animationDelay: `${HOP_DELAY[item.kind]}s` }}
              >
                <span className='gallery-marker-hit relative'>
                  <PixelIcon
                    name={MARKERS[item.kind].icon}
                    className='gallery-marker-picture'
                  />
                  {/* Which way the tile is: a shortcut arrow, like Windows
                      puts on a shortcut's icon, turned to point at it. */}
                  <span aria-hidden className='gallery-marker-shortcut'>
                    <svg
                      viewBox='0 0 12 12'
                      width={12}
                      height={12}
                      className='gallery-marker-arrow'
                      style={{ transform: 'rotate(var(--angle, 90deg))' }}
                    >
                      <path d='M1 5h4V1l6 5-6 5V7H1z' />
                    </svg>
                  </span>
                </span>
                <span className='gallery-marker-hit gallery-marker-label'>
                  {MARKERS[item.kind].label}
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
