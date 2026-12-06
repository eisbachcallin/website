/**
 * The About tile's live part: the about page's character select, small, in
 * a canvas that isn't on the page, copied into the tile's texture about 14
 * times a second. No stats, no bio: the turntable, whoever is in front,
 * their name in its own style and ◄ ►. Every few seconds it turns to the
 * next resident, who does their move on landing (not while the pointer is
 * on the tile). Whoever is in front is also whose music the wall plays
 * (onFront; see Gallery.tsx).
 *
 * Loaded with a dynamic import the first time the tile is on screen, so
 * three.js and the models stay out of the wall's own code. It only draws
 * while the tile is on screen, the tab is visible and the first-visit
 * intro isn't playing; otherwise the tile keeps its last frame. Reduced
 * or paused motion (followed live): a still frame, no turning, redrawn only
 * when something changes.
 */

import residents from '@/config/residents'
import { motionAllowed, subscribeMotion } from '@/lib/motion'
import { Orbitron } from 'next/font/google'
import {
  drawName,
  fitName,
  measureName,
  nameFontsReady,
  nameStyles,
} from '@/components/select/nameStyles'
import {
  createOffscreenSelectStage,
  type OffscreenSelectStage,
} from '@/components/select/stage'
import { CHARACTER_IDS, type CharacterId } from '@/components/select/types'
import {
  SCENE,
  STATUS_TEXT,
  TILE_H,
  TILE_W,
  paintBackdrop,
  paintChrome,
} from './aboutTile'

export interface AboutLive {
  /** The tile's picture; redrawn in place for every frame. */
  readonly canvas: HTMLCanvasElement
  /** Has drawn its first real frame (until then, keep the placeholder). */
  readonly hasFrame: boolean
  /** The resident in front, for the link (/about#id). */
  readonly front: CharacterId
  /** Is the tile on screen? */
  setShown(shown: boolean): void
  /** Is the pointer on the tile? (Holds the turning.) */
  setHovered(hovered: boolean): void
  dispose(): void
}

export interface AboutLiveOptions {
  /** The OS asked for reduced motion when it was made: the characters hold a still pose. */
  reducedMotion: boolean
  /**
   * Who's in front at first. The wall picks (and remembers) them, since it
   * plays their music before the tile has ever been on screen.
   */
  initial: CharacterId
  /** A new frame is in `canvas`. */
  onFrame(canvas: HTMLCanvasElement): void
  /**
   * Someone else is in front in the picture now (their name just changed),
   * starting with the first frame: whose music the tile plays.
   */
  onFront?(front: CharacterId): void
  /** It can't run (no WebGL, the GPU let go, an error): show the old tile. */
  onFail(): void
}

declare global {
  interface Window {
    /** Development only: the About tile's state, for tests. */
    __aboutTile?: {
      state(): {
        front: CharacterId
        running: boolean
        hasFrame: boolean
        frames: number
        /** Average ms per frame: the 3D, then compositing and the upload. */
        ms3d: number
        ms2d: number
      }
      /** Turn to the next resident now. */
      next(): void
    }
  }
}

const FPS = 14
/** Held still, it only redraws when a character arrives. */
const STILL_POLL_MS = 250
/** How long a resident stays in front (after their move) before the next turn. */
const DWELL = 3.1
/** PS1 pixel size, in tile px: the 3D renders this much smaller. */
const K = 3
const RW = Math.ceil(SCENE.w / K)
const RH = Math.ceil(SCENE.h / K)

/** The name sits on this line (its bottom); "aka …" underneath. */
const NAME_BOTTOM = SCENE.y + SCENE.h - 54
/** Clear of the ◄ ► either side, outlines and drop layers included. */
const NAME_MAX_W = SCENE.w - 2 * 96
const NAME_MAX_H = 104
const AKA_Y = SCENE.y + SCENE.h - 26
/** Where the front character stands (tile px). */
const FRAME = {
  x: SCENE.x + 6,
  y: SCENE.y + 40,
  w: SCENE.w - 12,
  h: NAME_BOTTOM - NAME_MAX_H - 8 - (SCENE.y + 40),
}

/**
 * The select's squared techno labels (Orbitron, like the about page), but
 * not preloaded: this module is part of the homepage's code, and the tile
 * may never come on screen.
 */
const techno = Orbitron({
  subsets: ['latin'],
  weight: ['800', '900'],
  preload: false,
})

const VIOLET = '#6b1fd6'
const CYAN = '#5ff2ff'

const byId = new Map(residents.map((r) => [r.id, r]))
const pad2 = (n: number) => String(n).padStart(2, '0')

/** A stepped, pixel-art triangle pointing left (or right), like the about page's ◄ ►. */
const ARROW = [
  [12, 0],
  [9, 0],
  [9, 2],
  [6, 2],
  [6, 4],
  [3, 4],
  [3, 6],
  [0, 6],
  [0, 8],
  [3, 8],
  [3, 10],
  [6, 10],
  [6, 12],
  [9, 12],
  [9, 14],
  [12, 14],
] as const

function arrow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dir: -1 | 1,
  px: number,
) {
  const shape = (ox: number, oy: number) => {
    ctx.beginPath()
    ARROW.forEach(([ax, ay], i) => {
      const gx = dir < 0 ? ax : 12 - ax
      const fn = i ? ctx.lineTo : ctx.moveTo
      fn.call(ctx, x + ox + gx * px, y + oy + ay * px)
    })
    ctx.closePath()
    ctx.fill()
  }
  ctx.fillStyle = VIOLET
  shape(3, 3)
  ctx.fillStyle = CYAN
  shape(0, 0)
}

/** Text in the select's techno face with a vertical gradient and a hard violet shadow. */
function techText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
  weight: number,
  stops: [number, string][],
  align: CanvasTextAlign,
) {
  ctx.save()
  ctx.font = `${weight} ${size}px ${techno.style.fontFamily}`
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${size * 0.08}px`
  ctx.textAlign = align
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = VIOLET
  ctx.fillText(text, x + 2, y + 2)
  const g = ctx.createLinearGradient(0, y - size * 0.75, 0, y)
  for (const [at, colour] of stops) g.addColorStop(at, colour)
  ctx.fillStyle = g
  ctx.fillText(text, x, y)
  ctx.restore()
}

const EYEBROW: [number, string][] = [
  [0, '#ffffff'],
  [0.5, '#9ff6ff'],
  [1, '#e0a4ff'],
]
const TECH: [number, string][] = [
  [0, '#ffffff'],
  [0.45, '#b9f9ff'],
  [1, '#74ecff'],
]
const NUM: [number, string][] = [
  [0, '#d47cff'],
  [0.36, '#b48cff'],
  [0.6, '#82d6ff'],
  [1, '#5ff8ff'],
]

export function createAboutLive(options: AboutLiveOptions): AboutLive {
  const { reducedMotion } = options
  const canvas = document.createElement('canvas')
  canvas.width = TILE_W
  canvas.height = TILE_H
  const ctx = canvas.getContext('2d', { alpha: false })
  if (!ctx) throw new Error('No 2D canvas')

  let dead = false
  let failed = false
  let shown = false
  let hovered = false
  let fontsReady = false
  let stageReady = false
  let hasFrame = false
  let timer = 0
  let last = 0
  let dwell = 0
  let wasTurning = false
  let frames = 0
  let spent3d = 0
  let spent2d = 0
  /** When the name changed (for its little pop), in seconds of tile time. */
  let clock = 0
  let nameAt = -1
  let shownName = -1
  /** Who onFront last told about. */
  let toldFront = -1
  /** Motion paused or reduced: nothing moves by itself. */
  let still = !motionAllowed()

  const initial = Math.max(0, CHARACTER_IDS.indexOf(options.initial))
  const stage: OffscreenSelectStage = createOffscreenSelectStage({
    width: RW,
    height: RH,
    frame: {
      x: (FRAME.x - SCENE.x) / K,
      y: (FRAME.y - SCENE.y) / K,
      w: FRAME.w / K,
      h: FRAME.h / K,
    },
    initial,
    reducedMotion,
    onReady: () => {
      stageReady = true
    },
    onLost: () => fail(),
  })
  stage.setStill(still)

  // The window and the scene's backdrop don't change: drawn once.
  const base = document.createElement('canvas')
  base.width = TILE_W
  base.height = TILE_H
  const names = new Map<number, HTMLCanvasElement>()
  const counters = new Map<number, HTMLCanvasElement>()

  function paintBase() {
    const b = base.getContext('2d')!
    paintChrome(b, STATUS_TEXT)
    paintBackdrop(b)
    techText(
      b,
      '▶ 1P · PLAYER SELECT',
      SCENE.x + 18,
      SCENE.y + 34,
      19,
      800,
      EYEBROW,
      'left',
    )
  }

  /** One resident's name and "aka …", drawn once. */
  function nameLayer(index: number) {
    let layer = names.get(index)
    if (layer) return layer
    layer = document.createElement('canvas')
    layer.width = TILE_W
    layer.height = SCENE.h
    const l = layer.getContext('2d')!
    const id = CHARACTER_IDS[index]
    const r = byId.get(id)
    const name = r?.name ?? id
    const top = -SCENE.y // layer y = tile y - SCENE.y
    const twoLines = measureName(l, id, name, 100).lines.length > 1
    const px = Math.min(
      fitName(
        l,
        id,
        name,
        NAME_MAX_W,
        twoLines ? NAME_MAX_H * 1.45 : NAME_MAX_H,
      ),
      twoLines ? 66 : 92,
    )
    const box = measureName(l, id, name, px)
    // Hard drop layers hang off one side (MC Treasure Irie's, to the
    // right): centre the whole thing, not just the letters.
    const drop = Math.max(
      0,
      ...nameStyles[id].shadows.filter((sh) => !sh.blur).map((sh) => sh.x),
    )
    drawName(
      l,
      id,
      name,
      TILE_W / 2 - box.width / 2 - (drop * px) / 2,
      top + NAME_BOTTOM - box.height,
      px,
    )
    if (r?.aka) {
      techText(
        l,
        `AKA ${r.aka.toUpperCase()}`,
        TILE_W / 2,
        top + AKA_Y,
        17,
        800,
        TECH,
        'center',
      )
    }
    names.set(index, layer)
    return layer
  }

  /** "01 - 07" in the corner, drawn once per resident. */
  function counterLayer(index: number) {
    let layer = counters.get(index)
    if (layer) return layer
    layer = document.createElement('canvas')
    layer.width = 150
    layer.height = 40
    techText(
      layer.getContext('2d')!,
      `${pad2(index + 1)} - ${pad2(CHARACTER_IDS.length)}`,
      layer.width - 4,
      30,
      22,
      900,
      NUM,
      'right',
    )
    counters.set(index, layer)
    return layer
  }

  function compose() {
    ctx!.drawImage(base, 0, 0)

    // The 3D, scaled up by whole pixels with crisp edges.
    ctx!.save()
    ctx!.beginPath()
    ctx!.rect(SCENE.x, SCENE.y, SCENE.w, SCENE.h)
    ctx!.clip()
    ctx!.imageSmoothingEnabled = false
    ctx!.drawImage(stage.canvas, SCENE.x, SCENE.y, RW * K, RH * K)
    ctx!.restore()

    const front = stage.front
    ctx!.drawImage(
      counterLayer(front),
      SCENE.x + SCENE.w - 14 - 150,
      SCENE.y + 6,
    )

    // The name pops in sideways in a few steps, like on the about page
    // (never quite invisible: at this frame rate that would read as a flicker).
    if (front !== shownName) {
      shownName = front
      nameAt = hasFrame && !still ? clock : -1
    }
    const layer = nameLayer(front)
    const age = nameAt < 0 ? 1 : (clock - nameAt) / 0.22
    if (age >= 1) {
      ctx!.drawImage(layer, 0, SCENE.y)
    } else {
      const step = (Math.floor(age * 3) + 1) / 4
      ctx!.save()
      ctx!.globalAlpha = step
      ctx!.translate(TILE_W / 2, 0)
      ctx!.scale(1.25 - 0.25 * step, 1)
      ctx!.drawImage(layer, -TILE_W / 2, SCENE.y)
      ctx!.restore()
    }

    // ◄ ►, blinking like the about page's.
    const blink = !still && clock % 1.05 > 0.63
    ctx!.globalAlpha = blink ? 0.5 : 1
    const ay = NAME_BOTTOM - NAME_MAX_H / 2 - 21
    arrow(ctx!, SCENE.x + 16, ay, -1, 3)
    arrow(ctx!, SCENE.x + SCENE.w - 16 - 39, ay, 1, 3)
    ctx!.globalAlpha = 1
  }

  function runnable() {
    return (
      shown &&
      !dead &&
      !failed &&
      document.visibilityState === 'visible' &&
      document.documentElement.dataset.intro !== 'play'
    )
  }

  /** Turn now and then; the one who lands does their move. */
  function autoTurn(dt: number) {
    if (stage.turning) {
      wasTurning = true
    } else if (wasTurning) {
      wasTurning = false
      dwell = 0
      stage.select()
    } else if (!hovered) {
      dwell += dt
      if (dwell >= DWELL) {
        dwell = 0
        stage.step(1)
      }
    }
  }

  function frame() {
    timer = 0
    if (!runnable()) return
    const started = performance.now()
    const dt = still
      ? 0
      : last
        ? Math.min((started - last) / 1000, 0.25)
        : 1 / FPS
    last = started
    // Held still: a still frame, redrawn only when a character arrives.
    const draw = !still || stage.dirty || !hasFrame
    try {
      if (draw) {
        clock += dt
        if (!still && hasFrame) autoTurn(dt)
        stage.render(dt)
        const rendered = performance.now()
        if (fontsReady && stageReady) {
          compose()
          hasFrame = true
          options.onFrame(canvas)
          if (shownName !== toldFront) {
            toldFront = shownName
            options.onFront?.(CHARACTER_IDS[shownName])
          }
          frames++
          spent3d += rendered - started
          spent2d += performance.now() - rendered
        }
      }
    } catch (err) {
      console.error(err)
      fail()
      return
    }
    const every = still ? STILL_POLL_MS : 1000 / FPS
    timer = window.setTimeout(
      frame,
      Math.max(4, every - (performance.now() - started)),
    )
  }

  function sync() {
    if (dead) return
    const run = runnable()
    if (run && !timer) {
      last = 0
      timer = window.setTimeout(frame, 0)
    } else if (!run && timer) {
      clearTimeout(timer)
      timer = 0
    }
  }

  function fail() {
    if (failed || dead) return
    failed = true
    sync()
    options.onFail()
  }

  const onVisibility = () => sync()
  document.addEventListener('visibilitychange', onVisibility)
  // Paused: land any turn, show the name and arrows steady, hold the pose
  // (the stage redraws once). Played again: carry on from there.
  const unsubscribeMotion = subscribeMotion(() => {
    const now = !motionAllowed()
    if (now === still) return
    still = now
    stage.setStill(still)
    if (still) nameAt = -1
    dwell = 0
    wasTurning = false
    last = 0
  })
  const introObserver = new MutationObserver(sync)
  introObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-intro'],
  })

  // The faces first, or the fallback font gets drawn (and stays drawn).
  Promise.all([
    nameFontsReady(),
    ...[800, 900].map((weight) =>
      document.fonts
        .load(`${weight} 20px ${techno.style.fontFamily}`, '1P 07')
        .catch(() => []),
    ),
  ]).then(() => {
    if (dead) return
    fontsReady = true
    paintBase()
    sync()
  })

  const devHook: Window['__aboutTile'] =
    process.env.NODE_ENV === 'production'
      ? undefined
      : {
          state: () => ({
            front: CHARACTER_IDS[stage.front],
            running: !!timer,
            hasFrame,
            frames,
            ms3d: frames ? +(spent3d / frames).toFixed(2) : 0,
            ms2d: frames ? +(spent2d / frames).toFixed(2) : 0,
          }),
          next: () => {
            dwell = 0
            stage.step(1)
          },
        }
  if (devHook) window.__aboutTile = devHook

  return {
    canvas,
    get hasFrame() {
      return hasFrame
    },
    get front() {
      return CHARACTER_IDS[stage.front]
    },
    setShown(value) {
      shown = value
      sync()
    },
    setHovered(value) {
      hovered = value
    },
    dispose() {
      if (dead) return
      dead = true
      clearTimeout(timer)
      timer = 0
      document.removeEventListener('visibilitychange', onVisibility)
      unsubscribeMotion()
      introObserver.disconnect()
      stage.dispose()
      names.clear()
      counters.clear()
      for (const c of [canvas, base]) c.width = c.height = 1
      if (devHook && window.__aboutTile === devHook) delete window.__aboutTile
    },
  }
}
