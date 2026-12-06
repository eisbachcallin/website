/**
 * The poster gallery engine: camera, input, springs, the wrap-around grid,
 * the chronological row and the transitions between them. Framework-free;
 * the React component only mounts it and renders the DOM chrome around it.
 */

import { motionAllowed, subscribeMotion } from '@/lib/motion'
import {
  cellCenter,
  cellItem,
  chooseStride,
  clamp,
  copyDistance,
  galleryOrder,
  HORIZON,
  lensAngle,
  lensBounds,
  lensForward,
  lensInverse,
  lensInverseSoft,
  lensScale,
  mod,
  nearestCell,
  nearestCopy,
  rubberClamp,
  rubberUnclamp,
  RIM_FADE_END,
  RIM_FADE_START,
  sinc,
  VelocityTracker,
  type Lattice,
  type Lens,
} from './math'
import { Renderer, type DrawTile, type FrameParams } from './renderer'
import { Spring } from './spring'
import { TextureManager } from './textures'

export type GalleryMode = 'grid' | 'row'
export type GalleryItemKind = 'event' | 'about' | 'camp' | 'teaser'

export interface GalleryItem {
  kind: GalleryItemKind
  slug: string
  title: string
  href: string
  /** ISO date (events) */
  date?: string
  /** Flyer path in /public (events) */
  cover?: string
  /** Photo for painted tiles (about, camp) */
  image?: string
}

/** Where the visitor was, in layout-independent units (cells), for back navigation. */
export interface GallerySnapshot {
  mode: GalleryMode
  gridCells: [number, number]
  rowPos: number
}

export interface EngineCallbacks {
  /** The poster nearest the centre changed. */
  onCenterChange?: (item: number) => void
  /** The mouse moved onto a poster (item) or off all posters (−1). */
  onHoverChange?: (item: number) => void
  /** The centre poster came to rest (good moment to prefetch and announce). */
  onSettle?: (item: number) => void
  /**
   * A poster was clicked/tapped (or Enter pressed on the centre one). `rect`
   * is where it was on screen (viewport px, the bounding box of its
   * lens-bent outline), `src` the sharpest image of it the wall has loaded
   * (so the browser has it cached), if any.
   */
  onActivate?: (item: number, info: ActivateInfo) => void
  /** The first frame with the centre poster's texture was drawn. */
  onFirstFrame?: () => void
  /** The visitor touched, dragged or scrolled the wall for the first time. */
  onFirstInteraction?: () => void
  /** A grid↔row transition finished. */
  onModeSettled?: (mode: GalleryMode) => void
  /** The stage was resized or the pixel ratio changed. */
  onLayout?: () => void
  /** WebGL went away for good. */
  onFatal?: () => void
  /** The GPU context came back: re-send anything uploaded from outside (painted tiles). */
  onContextRestored?: () => void
}

export interface ActivateInfo {
  newTab: boolean
  rect: { x: number; y: number; w: number; h: number } | null
  src: string | null
}

export interface EngineOptions {
  canvas: HTMLCanvasElement
  /** Receives pointer/wheel/keyboard input. */
  stage: HTMLElement
  /** The server-rendered centre poster: defines the lens centre and tile size. */
  anchor: HTMLElement
  /** Seeds the first texture from the anchor image (browser cache hit). */
  anchorImage?: HTMLImageElement | null
  items: GalleryItem[]
  featured: number
  seed: number
  mode: GalleryMode
  restore?: GallerySnapshot | null
  reducedMotion: boolean
  /** Hold the posters' pop-in until releaseIntro() (e.g. while the site intro plays). */
  holdIntro?: boolean
  colors: {
    bg: [number, number, number]
    ink: [number, number, number]
  }
  callbacks: EngineCallbacks
}

/* Feel. Stiffness k and damping ratio ζ (mass 1). */
/**
 * Centre magnification at rest. Posters are sized so the centre one matches
 * the anchor, so at rest this only sets the scale of view space; how strongly
 * the wall bulges is down to the ball's radius (SPHERE_CELLS).
 */
const S0 = 1.27
const S0_REDUCED = 1.17
/**
 * Radius of the ball the wall is wrapped round, in cells (poster + gap): the
 * same curvature on every screen. Big enough that the rim stays past the
 * corners of a laptop or a phone; on huge or ultra-wide screens it shows,
 * with the dithered backdrop around it.
 */
const SPHERE_CELLS = 2.5 // the date row is wrapped round the very same ball
/** Reduced motion: a flatter ball, so posters swell and shrink less as they pass the centre. */
const SPHERE_CELLS_REDUCED = 3.2
const DIN = Math.SQRT2 // poster height / width (A-series)
const GAP = 0.14 // gap between posters, relative to poster width
const ROW_GAP = 0.16
const GLIDE_TAU = 0.34 // s, momentum decay (iOS-like)
const SNAP_K = 200
const SNAP_ZETA = 0.6 // ~10% overshoot: a bouncy landing after a fling
const SOFT_K = 60
const SOFT_ZETA = 0.95 // easing into place after scrolling: no bounce, no hurry
const WHEEL_SNAP_MS = 420
const LENS_FLEX = 0.06 // how much the centre eases off at full speed …
const SPHERE_FLEX = 0.22 // … while the ball grows (flattens) by this much
const JELLY_GAIN = 0.008 // how far the ball lags behind the motion
const JELLY_MAX = 0.035 // … at most, relative to the smaller stage side
const BREATHE = 0.025 // zoom-out at full speed
const TAP_SLOP = 7 // px
/** Posters take the pointer up to this share of the way to the rim (θ / HORIZON). */
const HIT_LIMIT = (RIM_FADE_START + RIM_FADE_END) / 2
const STAGGER_MS = 20
const STAGGER_MAX_MS = 380
const INTRO_MAX_CELLS = 8
const INTRO_ZETA = 0.69 // ~5% overshoot: a quarter of the old bounce
const GLITCH_S = 0.34 // how long a poster glitches while it pops in
/** A clicked flyer's page that never came (a cancelled navigation): fade the wall back. */
const DEPART_UNDO_MS = 8000
const FOIL_TILT = (3.5 * Math.PI) / 180 // hover tilt (the event page uses 9°)
/**
 * Floating things the markers keep clear of: the theme and order toggles
 * (the header's display controls), plus anything that opts in (the buddy).
 */
const OBSTACLES = '[data-display-controls], [data-wall-obstacle]'
const OBSTACLE_GAP = 10 // px of air round them (the pills bob and sway)
const OBSTACLE_RAMP = 56 // px beside them over which a pill eases back down
const OBSTACLE_RESCAN_MS = 1000

interface Box {
  l: number
  r: number
  t: number
  b: number
}

/** Where the non-flyer tiles sit, relative to the centre cell (c, r). */
const SPECIAL_CELLS: Partial<Record<GalleryItemKind, [number, number]>> = {
  teaser: [1, 0], // right next to the latest flyer
  about: [-2, 1],
  camp: [1, -2],
}

type Phase = 'grid' | 'row' | 'toGrid' | 'toRow'

interface Pose {
  x: number
  y: number
  w: number
  h: number
}

interface FlightItem {
  item: number
  from: Pose
  to: Pose
  t: Spring
  delay: number
  arc: number
}

interface Transition {
  target: GalleryMode
  focus: number
  items: FlightItem[]
  /** Copies (and special tiles) that only exist at the start: they pop away. */
  dups: { item: number; pose: Pose }[]
  elapsed: number
  gridCam: [number, number]
  rowX: number
}

interface Hit {
  item: number
  key: string
  /** Pointer position on the poster, 0..1 from its top-left corner. */
  u: number
  v: number
}

interface Drag {
  id: number
  startX: number
  startY: number
  startT: number
  lastX: number
  lastY: number
  moved: boolean
  wasMoving: boolean
  hit: Hit | null
  /** World point grabbed (grid) or world x grabbed (row). */
  grabX: number
  grabY: number
  button: number
  mods: boolean
}

export interface Marker {
  item: number
  el: HTMLElement
}

export class GalleryEngine {
  private renderer: Renderer
  private textures: TextureManager
  private opts: EngineOptions
  private cb: EngineCallbacks
  private items: GalleryItem[]
  private n: number

  // Orders
  private order: number[] // grid slot → item
  private slotOf: number[] // item → grid slot
  private rowItems: number[] // row index (newest first) → event item
  private rowOf: number[] // item → row index (−1: not in the row)
  private teaser: number

  // Layout (CSS px)
  private W = 1
  private H = 1
  private dpr = 1
  private lowEnd: boolean
  private cx = 0
  private cy = 0
  private tileW = 100
  private tileH = 141
  private lat!: Lattice
  private rowW = 200
  private rowH = 283
  private rowCW = 220
  private stride: number

  // Motion state
  private phase: Phase
  private camX: Spring
  private camY: Spring
  private rowX: Spring
  private rowRaw = 0 // un-rubber-banded row position during drags
  private glide: { tx: number; ty: number } | null = null
  /** 0 at rest, 1 at full speed: the ball flattens (and bounces back) with it. */
  private flex: Spring
  /** Ball radius at rest (view px). */
  private sphereR = 1000
  private offX: Spring
  private offY: Spring
  private zoom: Spring
  private intro: Spring[]
  private texMix: Spring[]
  private dupScale: Spring
  private primary: Set<string> | null = null
  private transition: Transition | null = null
  private pendingFocus: number | null = null
  private hoverKey: string | null = null
  // Holographic foil on the hovered poster: where the pointer is on it.
  private foilU = new Spring(0.5, 260, Spring.dampingFor(260, 0.9), 0.0005)
  private foilV = new Spring(0.5, 260, Spring.dampingFor(260, 0.9), 0.0005)
  private prevFoil: [number, number] = [0.5, 0.5]
  /** introClock time each poster started popping in (−1: not yet), for the glitch. */
  private introAt: number[] = []
  private hoverAmt: Spring
  private hoverPrevKey: string | null = null
  private hoverPrevAmt: Spring
  private pressKey: string | null = null
  private pressAmt: Spring
  /** The last poster opened (click, tap, Enter), as a tile key. */
  private activeKey: string | null = null
  /** Leaving for a clicked poster's page: the rest of the wall fades out. */
  private departKey: string | null = null
  private departAmt = new Spring(0, 320, Spring.dampingFor(320, 1), 0.002)
  private departTimer: ReturnType<typeof setTimeout> | null = null
  private smoothV: [number, number] = [0, 0]
  private prevCam: [number, number] = [0, 0]
  private travelled: [number, number] = [0, 0]
  private lastGridCam: [number, number] = [0, 0]
  private introStarted = false
  private introHeld = false
  private introDelays = new Map<number, number>()
  private introClock = 0
  private bornAt = performance.now()

  // Googly eyes on the "what's next" tile
  private pupils = [0, 0, 0, 0].map(
    (_, i) =>
      new Spring(
        0,
        i < 2 ? 150 : 120,
        Spring.dampingFor(i < 2 ? 150 : 120, 0.26),
        0.002,
      ),
  )
  private blink = new Spring(0, 500, Spring.dampingFor(500, 0.9), 0.002)
  private blinkTimer: ReturnType<typeof setTimeout> | null = null
  private spinUntil = 0
  private mouse: [number, number] | null = null
  private teaserScreen: [number, number] | null = null

  // Markers pointing at the special tiles
  private markers: Marker[] = []
  private markerMeta = new WeakMap<
    HTMLElement,
    { hw: number; hh: number; angle: number }
  >()
  private controls: HTMLElement | null = null
  /** Things floating over the wall that markers keep clear of (see OBSTACLES). */
  private obstacles: HTMLElement[] = []
  private obstaclesAt = 0
  /** The flyer the row was centred on when we left the grid. */
  private rowEntryFocus = -1
  private interacted = false

  // Bookkeeping
  /** What the last frame drew (for the on-screen rect of a clicked poster). */
  private lastTiles: DrawTile[] = []
  private watches = new Set<{
    item: number
    onChange: (shown: boolean) => void
    shown: boolean
  }>()
  private distanceWatches = new Set<{
    item: number
    onChange: (cells: number) => void
    cells: number
  }>()
  private drag: Drag | null = null
  private tracker = new VelocityTracker()
  private wheelTimer: ReturnType<typeof setTimeout> | null = null
  private raf = 0
  private lastTime = 0
  private running = false
  private destroyed = false
  private firstFrameDone = false
  private centerItem = -1
  private settledItem = -1
  private colors: EngineOptions['colors']
  private resizeObserver: ResizeObserver
  private dprQuery: MediaQueryList | null = null
  /** OS reduced motion when the wall was made: a flatter ball, too. */
  private reduced: boolean
  /**
   * Nothing moves by itself (motion paused, or reduced): springs jump to
   * where they're heading, nothing pops, glides, wobbles or blinks. Live;
   * the layout stays as it is.
   */
  private still: boolean
  private unsubscribeMotion: () => void

  constructor(opts: EngineOptions) {
    const renderer = Renderer.create(opts.canvas)
    if (!renderer) throw new Error('WebGL2 unavailable')
    this.renderer = renderer
    this.opts = opts
    this.cb = opts.callbacks
    this.colors = opts.colors
    this.reduced = opts.reducedMotion
    this.still = opts.reducedMotion || !motionAllowed()
    this.introHeld = !!opts.holdIntro && !opts.reducedMotion
    this.items = opts.items
    this.n = opts.items.length

    // The lattice shape is fixed (poster ratio + gap), so the stride can be
    // chosen up front, and with it the slots the special tiles are pinned to.
    this.stride = chooseStride(this.n, (DIN + GAP) / (1 + GAP))
    const pinned = new Map<number, number>()
    opts.items.forEach((item, i) => {
      const cell = SPECIAL_CELLS[item.kind]
      if (cell) pinned.set(i, mod(cell[0] + this.stride * cell[1], this.n))
    })
    this.order = galleryOrder(this.n, opts.featured, opts.seed, pinned)
    this.slotOf = new Array(this.n)
    this.order.forEach((item, slot) => (this.slotOf[item] = slot))
    this.rowItems = opts.items
      .map((item, i) => ({ item, i }))
      .filter(({ item }) => item.kind === 'event' && item.date)
      .sort((a, b) => b.item.date!.localeCompare(a.item.date!)) // newest on the left
      .map(({ i }) => i)
    this.rowOf = new Array(this.n).fill(-1)
    this.rowItems.forEach((item, k) => (this.rowOf[item] = k))
    this.teaser = opts.items.findIndex((i) => i.kind === 'teaser')

    this.phase = opts.mode
    this.camX = new Spring(0, SNAP_K, this.snapDamping, 0.05)
    this.camY = new Spring(0, SNAP_K, this.snapDamping, 0.05)
    this.rowX = new Spring(0, SNAP_K, this.snapDamping, 0.05)
    this.flex = new Spring(0, 120, Spring.dampingFor(120, 0.6), 0.003)
    this.offX = new Spring(0, 90, Spring.dampingFor(90, 0.65), 0.05)
    this.offY = new Spring(0, 90, Spring.dampingFor(90, 0.65), 0.05)
    this.zoom = new Spring(1, 160, Spring.dampingFor(160, 0.6), 0.0005)
    this.dupScale = new Spring(1, 260, Spring.dampingFor(260, 0.55), 0.001)
    this.hoverAmt = new Spring(0, 420, Spring.dampingFor(420, 0.5), 0.001)
    this.hoverPrevAmt = new Spring(0, 420, Spring.dampingFor(420, 0.7), 0.001)
    this.pressAmt = new Spring(0, 520, Spring.dampingFor(520, 0.6), 0.001)
    const introK = 230
    this.intro = opts.items.map(
      () =>
        new Spring(
          this.still ? 1 : 0,
          introK,
          Spring.dampingFor(introK, INTRO_ZETA),
          0.001,
        ),
    )
    this.introAt = opts.items.map(() => -1)
    this.texMix = opts.items.map(
      () => new Spring(0, 200, Spring.dampingFor(200, 1), 0.002),
    )
    this.intro[opts.featured].set(1)

    const coarse = matchMedia('(pointer: coarse)').matches
    const nav = navigator as Navigator & { deviceMemory?: number }
    // WebKit always reports 4 cores, so only trust a genuinely tiny count or
    // Chromium's deviceMemory to flag a weak phone.
    this.lowEnd =
      coarse &&
      ((nav.deviceMemory !== undefined && nav.deviceMemory <= 4) ||
        (navigator.hardwareConcurrency ?? 8) < 4)

    this.textures = new TextureManager(
      renderer.gl,
      opts.items.map((i) => i.cover ?? ''),
      {
        hiBudgetBytes: (coarse ? 40 : 120) * 1024 * 1024,
        maxInflight: coarse ? 4 : 6,
        onReady: () => this.wake(),
      },
    )

    this.measure()
    this.restore(opts.restore ?? null)
    if (opts.anchorImage?.currentSrc && !opts.restore) {
      this.textures.seed(opts.featured, opts.anchorImage.currentSrc)
    }

    this.bindInput()
    this.resizeObserver = new ResizeObserver(this.onResize)
    this.resizeObserver.observe(opts.stage)
    this.watchDpr()
    opts.canvas.addEventListener('webglcontextlost', this.onContextLost)
    opts.canvas.addEventListener('webglcontextrestored', this.onContextRestored)
    document.addEventListener('visibilitychange', this.onVisibility)
    this.unsubscribeMotion = subscribeMotion(this.onMotion)
    this.scheduleBlink()
    this.wake()
    if (process.env.NODE_ENV === 'development') {
      ;(window as unknown as { __gallery?: GalleryEngine }).__gallery = this
    }
  }

  /* ───────────────────────────── Public API ───────────────────────────── */

  get mode(): GalleryMode {
    return this.phase === 'row' || this.phase === 'toRow' ? 'row' : 'grid'
  }

  setMode(mode: GalleryMode) {
    if (mode === this.mode) return
    this.startTransition(mode)
  }

  setColors(colors: EngineOptions['colors']) {
    this.colors = colors
    this.wake()
  }

  /** Texture for a painted tile (about, camp, teaser). */
  setPainted(item: number, canvas: HTMLCanvasElement) {
    this.textures.setCustom(item, canvas)
    this.wake()
  }

  /**
   * The next frame of a live painted tile (the About tile's little select):
   * the same canvas, redrawn, copied into the texture it already has.
   */
  updatePainted(item: number, canvas: HTMLCanvasElement) {
    this.textures.updateCustom(item, canvas)
    this.wake()
  }

  /**
   * Tells `onChange` whenever an item comes on screen or leaves it (popped
   * in and bigger than a speck, in any copy), starting with the next frame.
   * Returns the unsubscribe.
   */
  watchItem(item: number, onChange: (shown: boolean) => void): () => void {
    const watch = { item, onChange, shown: false }
    this.watches.add(watch)
    this.wake()
    return () => {
      this.watches.delete(watch)
    }
  }

  /**
   * Tells `onChange` how far an item is from the middle of the wall: from
   * the camera to its nearest copy on the grid, in cells (a poster and its
   * gap across, a row down: the centre poster's neighbours are 1 and 1.12
   * away), on screen or not. On the way back from the date row, where it
   * will land; in the date row and on the way there, Infinity (only flyers
   * are in the row). Reported from the frame loop when it changes: at most
   * once a frame while the wall moves, never while it rests. Starts with
   * the next frame; returns the unsubscribe.
   */
  watchDistance(item: number, onChange: (cells: number) => void): () => void {
    const watch = { item, onChange, cells: Infinity }
    this.distanceWatches.add(watch)
    this.wake()
    return () => {
      this.distanceWatches.delete(watch)
    }
  }

  /**
   * DOM elements that float over the wall and point at items. `controls` is
   * the bottom UI they must stay clear of.
   */
  setMarkers(markers: Marker[], controls?: HTMLElement | null) {
    this.markers = markers
    this.controls = controls ?? null
    this.markerMeta = new WeakMap()
    this.findObstacles()
    this.wake()
  }

  /** Let the posters pop in (if they were held back with holdIntro). */
  releaseIntro() {
    if (!this.introHeld) return
    this.introHeld = false
    this.wake()
  }

  /** Redraw once (e.g. after the DOM around the wall changed size). */
  refresh() {
    this.markerMeta = new WeakMap()
    this.findObstacles()
    this.wake()
  }

  /**
   * The page of the poster just opened is on its way: the rest of the wall
   * (and the markers) fade back into the paper, leaving that one poster, so
   * the page swap doesn't wipe a full wall in one frame, and the event page
   * flies the poster on from where it is. Undone if the page never comes, or
   * as soon as the wall is touched again.
   */
  depart() {
    if (!this.activeKey) return
    this.departKey = this.activeKey
    this.departAmt.target = 1
    // Hold the poster just as it was drawn when opened, which is where the
    // flight sets off from: no rebound from the press, no more hover growth,
    // no settling of the wall.
    this.pressAmt.set(this.pressAmt.value)
    this.hoverAmt.set(this.hoverAmt.value)
    this.stopMotion()
    if (this.departTimer) clearTimeout(this.departTimer)
    this.departTimer = setTimeout(() => {
      this.cancelDepart()
      this.snapNearest(0, 0, 'soft')
    }, DEPART_UNDO_MS)
    this.wake()
  }

  private cancelDepart() {
    if (this.departTimer) {
      clearTimeout(this.departTimer)
      this.departTimer = null
    }
    if (this.departAmt.target === 0) return
    this.departAmt.target = 0
    this.pressAmt.target = 0
    this.hoverAmt.target = this.hoverKey ? 1 : 0
    this.wake()
  }

  /** Move by whole posters (keyboard). */
  step(dx: number, dy: number) {
    if (this.transition) return
    this.clearWheelTimer()
    this.glide = null
    this.setSnapFeel('bouncy')
    if (this.phase === 'row') {
      const k = clamp(
        Math.round(this.rowX.target / this.rowCW) + dx + dy,
        0,
        this.rowCount - 1,
      )
      this.springRowTo(k * this.rowCW)
    } else {
      const [c, r] = nearestCell(this.camX.target, this.camY.target, this.lat)
      let target: [number, number]
      if (dy === 0) {
        target = cellCenter(c + dx, r, this.lat)
      } else {
        // Staggered rows: alternate half-steps so Down then Up returns home
        // and a run of Downs zig-zags around a straight column.
        const odd = r & 1
        target =
          dy > 0
            ? cellCenter(c - odd, r + 1, this.lat)
            : cellCenter(c + 1 - odd, r - 1, this.lat)
      }
      this.camX.target = target[0]
      this.camY.target = target[1]
    }
    this.wake()
  }

  /**
   * Spring the camera to an item (hidden index focus, marker taps).
   * Returns false when the item isn't part of the current layout (the
   * about/camp tiles aren't in the date row).
   */
  focusItem(item: number): boolean {
    if (this.transition) {
      this.pendingFocus = item
      return this.mode === 'grid' || this.rowOf[item] >= 0
    }
    if (this.phase === 'row' && this.rowOf[item] < 0) return false
    this.clearWheelTimer()
    this.glide = null
    this.setSnapFeel('bouncy')
    if (this.phase === 'row') {
      this.springRowTo(this.rowOf[item] * this.rowCW)
    } else {
      const [c, r] = nearestCopy(
        this.slotOf[item],
        this.camX.value,
        this.camY.value,
        this.lat,
      )
      const [x, y] = cellCenter(c, r, this.lat)
      this.camX.target = x
      this.camY.target = y
    }
    this.wake()
    return true
  }

  /**
   * How far the wall has travelled, in view px, counting only real motion
   * (drags, glides, snaps): grid↔row flights switch coordinate systems and
   * are left out, and resizes rescale smoothly. The dither backdrop drifts
   * along with it.
   */
  drift(): [number, number] {
    return [this.travelled[0], this.travelled[1]]
  }

  /** On-screen rectangle of the centre poster at rest (for the focus ring). */
  centerRect() {
    const row = this.mode === 'row'
    const lens = this.restLens()
    const [hw] = lensForward((row ? this.rowW : this.tileW) / 2, 0, lens)
    const [, hh] = lensForward(0, (row ? this.rowH : this.tileH) / 2, lens)
    return { x: this.cx - hw, y: this.cy - hh, w: hw * 2, h: hh * 2 }
  }

  /**
   * Outlines of the posters visible at rest, in viewport pixels, wrapped round
   * the ball (16 points each; past the rim they stay on it), nearest the
   * centre first. The logo intro draws its neon outlines on these, right
   * where the posters are about to pop in.
   */
  quads(): { pts: [number, number][]; d: number }[] {
    return this.outlines().map(({ pts, d }) => ({ pts, d }))
  }

  /** quads(), plus each poster's distance from the centre in cells. */
  private outlines() {
    const row = this.phase === 'row'
    const tiles = row ? this.rowTiles(1) : this.gridTiles(1, true)
    const stage = this.opts.stage.getBoundingClientRect()
    const lens = this.restLens()
    const ox = stage.left + this.cx
    const oy = stage.top + this.cy
    const out: { pts: [number, number][]; d: number; cells: number }[] = []
    // Tiles are (very nearly) A-series; take the real shape.
    const aspect = row ? this.rowH / this.rowW : this.tileH / this.tileW
    for (const t of tiles) {
      const hw = t.lodW / 2
      const hh = (t.lodW * aspect) / 2
      // Skip posters that have all but faded out at the ball's rim (wide
      // screens): only what can be seen (and hovered) gets an outline.
      const nx = clamp(0, t.x - hw, t.x + hw)
      const ny = clamp(0, t.y - hh, t.y + hh)
      if (lensAngle(nx, ny, lens) > HORIZON * HIT_LIMIT) continue
      const pts: [number, number][] = []
      const corners: [number, number][] = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]
      corners.forEach(([ax, ay], i) => {
        const [bx, by] = corners[(i + 1) % 4]
        for (let k = 0; k < 4; k++) {
          const f = k / 4
          const [sx, sy] = lensForward(
            t.x + (ax + (bx - ax) * f) * hw,
            t.y + (ay + (by - ay) * f) * hh,
            lens,
          )
          pts.push([ox + sx, oy + sy])
        }
      })
      out.push({
        pts,
        d: Math.hypot(t.x, t.y),
        cells: row
          ? Math.abs(t.x) / this.rowCW
          : Math.hypot(t.x / this.lat.cw, t.y / this.lat.ch),
      })
    }
    return out.sort((a, b) => a.d - b.d)
  }

  /**
   * What the logo intro draws its poster outlines on: the outlines as
   * quads() gives them, plus when each one starts to pop in after the intro
   * lets go (ms), the lens centre and the on-screen cell size there.
   */
  guides(): {
    quads: { pts: [number, number][]; d: number; delay: number }[]
    origin: [number, number]
    cell: [number, number]
  } {
    const stage = this.opts.stage.getBoundingClientRect()
    const lens = this.restLens()
    const ox = stage.left + this.cx
    const oy = stage.top + this.cy
    const row = this.phase === 'row'

    // Same timing as the pop-in wave (see startIntroWhenReady), in ms.
    const quads = this.outlines().map(({ pts, d, cells }) => ({
      pts,
      d,
      delay: (0.08 + Math.min(cells, INTRO_MAX_CELLS) * 0.07) * 1000,
    }))
    return {
      quads,
      origin: [ox, oy],
      cell: row
        ? [this.rowCW * lens.s, this.rowH * lens.s]
        : [this.lat.cw * lens.s, this.lat.ch * lens.s],
    }
  }

  snapshot(): GallerySnapshot {
    const tr = this.transition
    const gx = tr && tr.target === 'grid' ? tr.gridCam[0] : this.camX.target
    const gy = tr && tr.target === 'grid' ? tr.gridCam[1] : this.camY.target
    const rx = tr && tr.target === 'row' ? tr.rowX : this.rowX.target
    return {
      mode: this.mode,
      gridCells: [gx / this.lat.cw, gy / this.lat.ch],
      rowPos: this.rowCW > 0 ? rx / this.rowCW : 0,
    }
  }

  destroy() {
    this.destroyed = true
    this.watches.clear()
    this.distanceWatches.clear()
    cancelAnimationFrame(this.raf)
    this.clearWheelTimer()
    if (this.blinkTimer) clearTimeout(this.blinkTimer)
    if (this.departTimer) clearTimeout(this.departTimer)
    this.unbindInput()
    this.resizeObserver.disconnect()
    this.dprQuery?.removeEventListener('change', this.onDprChange)
    this.opts.canvas.removeEventListener('webglcontextlost', this.onContextLost)
    this.opts.canvas.removeEventListener(
      'webglcontextrestored',
      this.onContextRestored,
    )
    document.removeEventListener('visibilitychange', this.onVisibility)
    this.unsubscribeMotion()
    this.textures.destroy()
    this.renderer.destroy()
  }

  /* ─────────────────────────────── Layout ─────────────────────────────── */

  private get restS() {
    return this.reduced ? S0_REDUCED : S0
  }

  private get sphereCells() {
    return this.reduced ? SPHERE_CELLS_REDUCED : SPHERE_CELLS
  }

  private get snapDamping() {
    return Spring.dampingFor(SNAP_K, this.reduced ? 1 : SNAP_ZETA)
  }

  private get rowCount() {
    return this.rowItems.length
  }

  private get rowMax() {
    return Math.max(0, this.rowCount - 1) * this.rowCW
  }

  private onResize = () => {
    // Being torn down (a client-side navigation detaches the stage before our
    // cleanup runs): a zero-size measurement would wreck the saved position.
    const r = this.opts.stage.getBoundingClientRect()
    if (!this.opts.stage.isConnected || r.width === 0 || r.height === 0) return
    this.measure()
    this.forgetMarkerSizes()
    this.cb.onLayout?.()
    this.wake()
  }

  /** Re-measure when the window moves to a screen with another pixel ratio (or zoom). */
  private watchDpr() {
    this.dprQuery?.removeEventListener('change', this.onDprChange)
    this.dprQuery = matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`)
    this.dprQuery.addEventListener('change', this.onDprChange)
  }

  private onDprChange = () => {
    this.watchDpr()
    this.onResize()
  }

  private measure() {
    const stage = this.opts.stage.getBoundingClientRect()
    const anchor = this.opts.anchor.getBoundingClientRect()
    const prevCW = this.lat?.cw
    const prevCH = this.lat?.ch
    const prevRowCW = this.rowCW

    this.dpr = Math.min(window.devicePixelRatio || 1, this.lowEnd ? 1.5 : 2)
    this.W = Math.max(1, stage.width)
    this.H = Math.max(1, stage.height)
    this.cx = anchor.left - stage.left + anchor.width / 2
    this.cy = anchor.top - stage.top + anchor.height / 2

    // The ball shrinks things a touch away from its centre: size the posters
    // so the centre one's sides land exactly on the anchor's. (Its half-width
    // sits at the angle 1 / (2·(1 + GAP)·cells) round the ball.)
    const s = this.restS
    const side = sinc(1 / (2 * (1 + GAP) * this.sphereCells))
    this.tileW = Math.max(60, anchor.width / (s * side))
    const cw = this.tileW * (1 + GAP)
    this.sphereR = this.sphereCells * cw
    // Its top and bottom edge sit further round (the poster is taller than
    // wide), where the ball shrinks more: solve s·R·sin(h / 2R) = anchor
    // height / 2 so they land on the anchor's too. That makes the tile a
    // hair (~0.5%) taller than A-series; the cover crop takes it off the sides.
    const half = (anchor.height > 1 ? anchor.height : anchor.width * DIN) / 2
    const sinH = half / (s * this.sphereR)
    this.tileH =
      sinH < 0.99 ? 2 * this.sphereR * Math.asin(sinH) : this.tileW * DIN
    const ch = this.tileH + this.tileW * GAP
    this.lat = { n: this.n, stride: this.stride, cw, ch, shear: cw / 2 }

    // Row: the centre poster takes most of the free height (or width on
    // phones). It is wrapped round the same ball as the grid (it should look
    // like the same ball on screen), so the row's bigger posters curve more.
    // Its width in view px is what it always was; its top and bottom edge
    // are solved onto the ball (as the grid's) so it is centreH tall on screen.
    const freeH = 2 * Math.min(this.cy, this.H - this.cy)
    const centreH = Math.min(freeH * 0.8, this.W * 0.7 * DIN)
    this.rowW = centreH / s / DIN
    const sinRow = centreH / 2 / (s * this.sphereR)
    this.rowH =
      sinRow < 0.99 ? 2 * this.sphereR * Math.asin(sinRow) : centreH / s
    this.rowCW = this.rowW * (1 + ROW_GAP)

    // Keep the same poster centred across resizes and rotations, including
    // mid-glide and mid-drag.
    if (prevCW && prevCH) {
      const fx = cw / prevCW
      const fy = ch / prevCH
      const fr = this.rowCW / prevRowCW
      const scale = (s: Spring, f: number) => {
        s.value *= f
        s.target *= f
        s.velocity *= f
      }
      scale(this.camX, fx)
      scale(this.camY, fy)
      scale(this.rowX, fr)
      this.rowRaw *= fr
      this.lastGridCam = [this.lastGridCam[0] * fx, this.lastGridCam[1] * fy]
      const row = this.phase === 'row'
      this.prevCam = row
        ? [this.prevCam[0] * fr, 0]
        : [this.prevCam[0] * fx, this.prevCam[1] * fy]
      if (this.glide) {
        this.glide = row
          ? { tx: this.glide.tx * fr, ty: 0 }
          : { tx: this.glide.tx * fx, ty: this.glide.ty * fy }
      }
      if (this.drag) {
        this.drag.grabX *= row ? fr : fx
        this.drag.grabY *= row ? 1 : fy
      }
      if (this.transition) this.finishTransition(true)
    }

    this.renderer.resize(this.W, this.H, this.dpr)
  }

  /**
   * The ball right now: while the wall is flung it flattens a little (grows,
   * and the centre eases off), then bounces back. Only its centre depends on
   * the screen; its size is counted in posters. The grid and the date row
   * share it, so a grid↔row flight never bends the lens.
   */
  private lens(): Lens {
    const f = this.flex.value
    return {
      s: Math.max(1, this.restS - LENS_FLEX * f),
      R: this.sphereR * Math.max(0.5, 1 + SPHERE_FLEX * f),
    }
  }

  /** The ball at rest (no jelly). */
  private restLens(): Lens {
    return { s: this.restS, R: this.sphereR }
  }

  private restore(snap: GallerySnapshot | null) {
    let centre = this.opts.featured
    let k = Math.max(0, this.rowOf[this.opts.featured])
    if (snap) {
      const [c, r] = nearestCell(
        snap.gridCells[0] * this.lat.cw,
        snap.gridCells[1] * this.lat.ch,
        this.lat,
      )
      const [x, y] = cellCenter(c, r, this.lat)
      this.camX.set(x)
      this.camY.set(y)
      this.lastGridCam = [x, y]
      if (snap.mode === 'row')
        k = clamp(Math.round(snap.rowPos), 0, this.rowCount - 1)
      if (this.phase === 'grid') centre = this.order[cellItem(c, r, this.lat)]
    }
    this.rowX.set(k * this.rowCW)
    if (this.phase === 'row') centre = this.rowItems[k]
    // The poster we land on is there from the first frame; the rest pop in.
    this.intro[centre].set(1)
    this.rowRaw = this.rowX.value
    this.prevCam = this.camPos()
  }

  /* ───────────────────────────── Hit testing ──────────────────────────── */

  /**
   * Screen point (relative to the stage) → view point (before the lens), or
   * null where no poster shows: past the rim, or where they have faded out
   * just before it.
   */
  private screenToView(sx: number, sy: number): [number, number] | null {
    const ox = this.offX.value
    const oy = this.offY.value
    const lens = this.lens()
    const inv = lensInverse(sx - this.cx - ox, sy - this.cy - oy, lens)
    if (!inv) return null
    if (lensAngle(inv[0], inv[1], lens) > HORIZON * HIT_LIMIT) return null
    return [inv[0] + ox, inv[1] + oy]
  }

  /**
   * screenToView for dragging: anywhere on screen, also off the ball. Near
   * and past the rim it carries on at a steady rate (see lensInverseSoft).
   */
  private dragToView(sx: number, sy: number): [number, number] {
    const ox = this.offX.value
    const oy = this.offY.value
    const inv = lensInverseSoft(
      sx - this.cx - ox,
      sy - this.cy - oy,
      this.lens(),
    )
    return [inv[0] + ox, inv[1] + oy]
  }

  /** View point (before lens) → screen point (relative to the stage). */
  private viewToScreen(vx: number, vy: number): [number, number] {
    const ox = this.offX.value
    const oy = this.offY.value
    const [sx, sy] = lensForward(vx - ox, vy - oy, this.lens())
    return [this.cx + ox + sx, this.cy + oy + sy]
  }

  private hitTest(sx: number, sy: number): Hit | null {
    if (this.transition) return null
    const v = this.screenToView(sx, sy)
    if (!v) return null
    const z = this.zoom.value
    if (this.phase === 'row') {
      const wx = this.rowX.value + v[0] / z
      const k = Math.round(wx / this.rowCW)
      if (k < 0 || k >= this.rowCount) return null
      if (Math.abs(wx - k * this.rowCW) > this.rowW / 2) return null
      if (Math.abs(v[1] / z) > this.rowH / 2) return null
      return {
        item: this.rowItems[k],
        key: `r${k}`,
        u: (wx - k * this.rowCW) / this.rowW + 0.5,
        v: v[1] / z / this.rowH + 0.5,
      }
    }
    const wx = this.camX.value + v[0] / z
    const wy = this.camY.value + v[1] / z
    // Gaps are narrower than half a cell, so a point on a poster is in exactly
    // this row and column (nearest-centre would miss the staggered corners).
    const r = Math.round(wy / this.lat.ch)
    const c = Math.round((wx - r * this.lat.shear) / this.lat.cw)
    const [x, y] = cellCenter(c, r, this.lat)
    if (Math.abs(wx - x) > this.tileW / 2 || Math.abs(wy - y) > this.tileH / 2)
      return null
    return {
      item: this.order[cellItem(c, r, this.lat)],
      key: `${c},${r}`,
      u: (wx - x) / this.tileW + 0.5,
      v: (wy - y) / this.tileH + 0.5,
    }
  }

  /* ──────────────────────────────── Input ─────────────────────────────── */

  private bindInput() {
    const el = this.opts.stage
    el.addEventListener('pointerdown', this.onPointerDown)
    el.addEventListener('pointermove', this.onPointerMove)
    el.addEventListener('pointerup', this.onPointerUp)
    el.addEventListener('pointercancel', this.onPointerCancel)
    el.addEventListener('pointerleave', this.onPointerLeave)
    el.addEventListener('wheel', this.onWheel, { passive: false })
    el.addEventListener('keydown', this.onKeyDown)
    el.addEventListener('contextmenu', this.onContextMenu)
  }

  private unbindInput() {
    const el = this.opts.stage
    el.removeEventListener('pointerdown', this.onPointerDown)
    el.removeEventListener('pointermove', this.onPointerMove)
    el.removeEventListener('pointerup', this.onPointerUp)
    el.removeEventListener('pointercancel', this.onPointerCancel)
    el.removeEventListener('pointerleave', this.onPointerLeave)
    el.removeEventListener('wheel', this.onWheel)
    el.removeEventListener('keydown', this.onKeyDown)
    el.removeEventListener('contextmenu', this.onContextMenu)
  }

  private local(e: { clientX: number; clientY: number }): [number, number] {
    const r = this.opts.stage.getBoundingClientRect()
    return [e.clientX - r.left, e.clientY - r.top]
  }

  private clearWheelTimer() {
    if (this.wheelTimer) {
      clearTimeout(this.wheelTimer)
      this.wheelTimer = null
    }
  }

  private firstInteraction() {
    if (this.interacted) return
    this.interacted = true
    this.cb.onFirstInteraction?.()
  }

  private onContextMenu = (e: Event) => {
    // Long-press on touch would otherwise open the image menu mid-drag.
    if (this.drag) e.preventDefault()
  }

  private onPointerDown = (e: PointerEvent) => {
    if (this.drag || this.transition) return
    if ((e.target as Element | null)?.closest?.('a,button,[data-gallery-ui]'))
      return
    if (e.button !== 0 && e.button !== 1) return
    this.cancelDepart()
    if (e.pointerType === 'mouse' && e.button === 1) e.preventDefault() // no autoscroll
    this.clearWheelTimer()
    this.firstInteraction()
    const [x, y] = this.local(e)
    const speed = Math.hypot(this.smoothV[0], this.smoothV[1])
    const wasMoving = !!this.glide || speed > 120
    this.stopMotion()
    const hit = this.hitTest(x, y)
    const v = this.dragToView(x, y)
    const z = this.zoom.value
    if (this.phase === 'row')
      this.rowRaw = rubberUnclamp(this.rowX.value, 0, this.rowMax, this.W)
    this.drag = {
      id: e.pointerId,
      startX: x,
      startY: y,
      startT: e.timeStamp,
      lastX: x,
      lastY: y,
      moved: false,
      wasMoving,
      hit,
      grabX: (this.phase === 'row' ? this.rowRaw : this.camX.value) + v[0] / z,
      grabY: this.camY.value + v[1] / z,
      button: e.button,
      mods: e.metaKey || e.ctrlKey || e.shiftKey,
    }
    this.tracker.reset()
    this.tracker.add(e.timeStamp, ...this.camPos())
    this.opts.stage.setPointerCapture?.(e.pointerId)
    if (hit && !wasMoving) {
      this.pressKey = hit.key
      this.pressAmt.target = 1
    }
    if (!this.still) this.zoom.target = 0.985
    this.wake()
  }

  private onPointerMove = (e: PointerEvent) => {
    const [x, y] = this.local(e)
    const d = this.drag
    if (e.pointerType === 'mouse') {
      this.mouse = [x, y]
      if (this.teaser >= 0 && this.teaserScreen) this.wake() // the eyes follow you
    }
    if (!d) {
      if (e.pointerType === 'mouse') this.updateHover(x, y)
      return
    }
    if (e.pointerId !== d.id) return
    if (!d.moved && Math.hypot(x - d.startX, y - d.startY) > TAP_SLOP) {
      d.moved = true
      this.pressAmt.target = 0
      this.setHover(null)
    }
    d.lastX = x
    d.lastY = y
    if (d.button !== 0) return
    this.applyDrag(x, y)
    this.tracker.add(e.timeStamp, ...this.camPos())
    this.wake()
  }

  /** Keep the grabbed point under the pointer (also re-applied every frame while the lens wobbles). */
  private applyDrag(x: number, y: number) {
    const d = this.drag!
    const v = this.dragToView(x, y)
    const z = this.zoom.value
    if (this.phase === 'row') {
      this.rowRaw = d.grabX - v[0] / z
      this.rowX.set(rubberClamp(this.rowRaw, 0, this.rowMax, this.W))
    } else if (this.phase === 'grid') {
      this.camX.set(d.grabX - v[0] / z)
      this.camY.set(d.grabY - v[1] / z)
    }
  }

  private onPointerUp = (e: PointerEvent) => {
    const d = this.drag
    if (!d || e.pointerId !== d.id) return
    this.drag = null
    this.opts.stage.releasePointerCapture?.(e.pointerId)
    this.zoom.target = 1
    this.pressAmt.target = 0
    const tap = !d.moved && !d.wasMoving && e.timeStamp - d.startT < 600
    if (tap && d.hit) {
      const newTab = d.button === 1 || d.mods
      if (d.hit.item === this.teaser && !newTab) this.spinEyes()
      this.activate(d.hit.item, d.hit.key, newTab)
      // (Unless leaving for its page: then the wall holds still.)
      if (this.departAmt.target === 0) this.snapNearest(0, 0, 'soft')
    } else {
      const [vx, vy] = this.tracker.velocity(e.timeStamp)
      this.release(vx, vy)
    }
    if (e.pointerType === 'mouse') this.updateHover(...this.local(e))
    this.wake()
  }

  private onPointerCancel = (e: PointerEvent) => {
    const d = this.drag
    if (!d || e.pointerId !== d.id) return
    this.drag = null
    this.zoom.target = 1
    this.pressAmt.target = 0
    this.snapNearest(0, 0, 'soft')
    this.wake()
  }

  private onPointerLeave = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return
    this.mouse = null
    if (!this.drag && this.departAmt.target === 0) this.setHover(null)
    this.wake()
  }

  private onWheel = (e: WheelEvent) => {
    if (e.ctrlKey) return // pinch / ctrl+wheel: leave browser zoom alone
    e.preventDefault()
    if (this.transition || this.drag) return
    this.cancelDepart()
    this.firstInteraction()
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? this.H : 1
    let dx = e.deltaX * unit
    let dy = e.deltaY * unit
    if (e.shiftKey && !dx) {
      dx = dy
      dy = 0
    }
    const k = this.lens().s * this.zoom.value
    this.glide = null
    if (this.phase === 'row') {
      this.rowRaw =
        rubberUnclamp(this.rowX.value, 0, this.rowMax, this.W) + (dx + dy) / k
      this.rowX.set(rubberClamp(this.rowRaw, 0, this.rowMax, this.W))
    } else {
      this.camX.set(this.camX.value + dx / k)
      this.camY.set(this.camY.value + dy / k)
    }
    this.setHover(null)
    // Scrolling is free; only once the scrolling stops do we ease (gently,
    // no bounce) onto the nearest poster.
    this.clearWheelTimer()
    this.wheelTimer = setTimeout(() => {
      this.wheelTimer = null
      if (
        this.phase === 'row' &&
        (this.rowX.value < 0 || this.rowX.value > this.rowMax)
      ) {
        this.snapNearest(0, 0, 'bouncy') // pulled past the end: spring back
      } else {
        this.snapNearest(0, 0, 'soft')
      }
      this.wake()
    }, WHEEL_SNAP_MS)
    this.wake()
  }

  private onKeyDown = (e: KeyboardEvent) => {
    const keys: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    }
    if (keys[e.key]) {
      e.preventDefault()
      this.cancelDepart()
      this.firstInteraction()
      const [dx, dy] = keys[e.key]
      this.step(dx, dy)
    } else if (e.key === 'Enter' || e.key === ' ') {
      if (e.target !== this.opts.stage || this.centerItem < 0) return
      e.preventDefault()
      const newTab = e.metaKey || e.ctrlKey
      if (this.centerItem === this.teaser && !newTab) this.spinEyes()
      this.activate(this.centerItem, this.centerKey(), newTab)
    } else if (this.phase === 'row' && (e.key === 'Home' || e.key === 'End')) {
      e.preventDefault()
      this.clearWheelTimer()
      this.glide = null
      this.setSnapFeel('bouncy')
      this.springRowTo(e.key === 'Home' ? 0 : this.rowMax)
      this.wake()
    }
  }

  private activate(item: number, key: string, newTab: boolean) {
    this.cancelDepart()
    this.activeKey = key
    this.cb.onActivate?.(item, {
      newTab,
      rect: this.tileRect(key),
      src: this.textures.src(item),
    })
  }

  /** Key of the poster in the middle (grid cell or row slot). */
  private centerKey(): string {
    if (this.phase === 'row') {
      const k = Math.round(this.rowX.value / this.rowCW)
      return `r${clamp(k, 0, this.rowCount - 1)}`
    }
    const [c, r] = nearestCell(this.camX.value, this.camY.value, this.lat)
    return `${c},${r}`
  }

  /**
   * Where a poster drawn in the last frame is on screen, in viewport px: the
   * bounding box of its outline bent round the ball (hover lift included).
   */
  private tileRect(key: string): ActivateInfo['rect'] {
    const t = this.lastTiles.find((t) => t.key === key)
    if (!t) return null
    const stage = this.opts.stage.getBoundingClientRect()
    let x0 = Infinity
    let x1 = -Infinity
    let y0 = Infinity
    let y1 = -Infinity
    const N = 16
    for (let i = 0; i < N * 4; i++) {
      const side = i / N
      const f = (i % N) / N
      const u = side < 1 ? f : side < 2 ? 1 : side < 3 ? 1 - f : 0
      const v = side < 1 ? 0 : side < 2 ? f : side < 3 ? 1 : 1 - f
      const [sx, sy] = this.viewToScreen(
        t.x + (u - 0.5) * t.w,
        t.y + (v - 0.5) * t.h,
      )
      x0 = Math.min(x0, sx)
      x1 = Math.max(x1, sx)
      y0 = Math.min(y0, sy)
      y1 = Math.max(y1, sy)
    }
    return { x: stage.left + x0, y: stage.top + y0, w: x1 - x0, h: y1 - y0 }
  }

  private updateHover(x: number, y: number) {
    // Leaving: the opened poster keeps its hover (and the caption its title).
    if (this.departAmt.target > 0) return
    const hit = this.hitTest(x, y)
    this.opts.stage.style.cursor = this.drag
      ? 'grabbing'
      : hit
        ? 'pointer'
        : 'grab'
    // Held still, the foil stays where the pointer came in (setHover).
    if (hit && !this.still) {
      this.foilU.target = hit.u
      this.foilV.target = hit.v
      if (hit.key === this.hoverKey) this.wake()
    }
    this.setHover(hit?.key ?? null, hit?.item ?? -1, hit)
  }

  private setHover(key: string | null, item = -1, hit: Hit | null = null) {
    if (key === this.hoverKey) return
    this.cb.onHoverChange?.(key ? item : -1)
    if (this.hoverKey) {
      this.prevFoil = [this.foilU.value, this.foilV.value]
      this.hoverPrevKey = this.hoverKey
      this.hoverPrevAmt.set(this.hoverAmt.value)
      this.hoverPrevAmt.velocity = this.hoverAmt.velocity
      this.hoverPrevAmt.target = 0
    }
    this.hoverKey = key
    this.hoverAmt.set(0)
    this.hoverAmt.target = key ? 1 : 0
    if (hit) {
      // A new poster: start the foil where the pointer came in.
      this.foilU.set(hit.u)
      this.foilV.set(hit.v)
    }
    this.wake()
  }

  /* ─────────────────────────────── Motion ─────────────────────────────── */

  private camPos(): [number, number] {
    return this.phase === 'row'
      ? [this.rowX.value, 0]
      : [this.camX.value, this.camY.value]
  }

  private stopMotion() {
    this.glide = null
    for (const s of [this.camX, this.camY, this.rowX]) s.set(s.value)
  }

  /** Bouncy landings after flings and key presses; a soft ease after scrolling. */
  private setSnapFeel(feel: 'bouncy' | 'soft') {
    const k = feel === 'soft' ? SOFT_K : SNAP_K
    const c =
      feel === 'soft' ? Spring.dampingFor(SOFT_K, SOFT_ZETA) : this.snapDamping
    for (const s of [this.camX, this.camY, this.rowX]) {
      s.stiffness = k
      s.damping = c
    }
  }

  private springRowTo(x: number) {
    this.rowX.target = clamp(x, 0, this.rowMax)
    this.rowRaw = this.rowX.target
  }

  /** Let go with velocity (world px/s): glide, then land on a poster with a bounce. */
  private release(vx: number, vy: number) {
    // Held still: no glide, just onto the nearest poster.
    if (this.still) return this.snapNearest(0, 0, 'soft')
    const speed = Math.hypot(vx, vy)
    if (this.phase === 'row') {
      const x = this.rowX.value
      if (x < 0 || x > this.rowMax) {
        // Overscrolled: bounce back from the end of the timeline.
        this.setSnapFeel('bouncy')
        this.rowX.velocity = vx
        this.springRowTo(x < 0 ? 0 : this.rowMax)
        return
      }
      if (Math.abs(vx) < 80) return this.snapNearest(vx, 0, 'soft')
      const k = clamp(
        Math.round((x + vx * GLIDE_TAU) / this.rowCW),
        0,
        this.rowCount - 1,
      )
      this.glide = { tx: k * this.rowCW, ty: 0 }
      return
    }
    if (speed < 80) return this.snapNearest(vx, vy, 'soft')
    const [c, r] = nearestCell(
      this.camX.value + vx * GLIDE_TAU,
      this.camY.value + vy * GLIDE_TAU,
      this.lat,
    )
    const [tx, ty] = cellCenter(c, r, this.lat)
    this.glide = { tx, ty }
  }

  private snapNearest(vx: number, vy: number, feel: 'bouncy' | 'soft') {
    this.setSnapFeel(feel)
    if (this.phase === 'row') {
      const k = clamp(
        Math.round(this.rowX.value / this.rowCW),
        0,
        this.rowCount - 1,
      )
      this.rowX.velocity = vx
      this.springRowTo(k * this.rowCW)
    } else if (this.phase === 'grid') {
      const [c, r] = nearestCell(this.camX.value, this.camY.value, this.lat)
      const [x, y] = cellCenter(c, r, this.lat)
      this.camX.velocity = vx
      this.camY.velocity = vy
      this.camX.target = x
      this.camY.target = y
    }
  }

  private stepGlide(dt: number) {
    const g = this.glide
    if (!g) return
    const f = 1 - Math.exp(-dt / GLIDE_TAU)
    const row = this.phase === 'row'
    const x0 = row ? this.rowX.value : this.camX.value
    const y0 = row ? 0 : this.camY.value
    const x = x0 + (g.tx - x0) * f
    const y = y0 + (g.ty - y0) * f
    const remaining = Math.hypot(g.tx - x, g.ty - y)
    const zone = (row ? this.rowCW : this.lat.cw) * 0.32
    if (row) {
      this.rowX.set(x)
      this.rowRaw = x
    } else {
      this.camX.set(x)
      this.camY.set(y)
    }
    if (remaining < zone) {
      // Hand over to the spring for a bouncy landing.
      const vx = (g.tx - x) / GLIDE_TAU
      const vy = (g.ty - y) / GLIDE_TAU
      this.glide = null
      this.setSnapFeel('bouncy')
      if (row) {
        this.rowX.velocity = vx
        this.springRowTo(g.tx)
      } else {
        this.camX.velocity = vx
        this.camY.velocity = vy
        this.camX.target = g.tx
        this.camY.target = g.ty
      }
    }
  }

  /* ───────────────────────────── Googly eyes ──────────────────────────── */

  private spinEyes() {
    if (this.still) return
    this.spinUntil = performance.now() + 900
    this.pressAmt.velocity -= 6 // a little jiggle
    this.wake()
  }

  private scheduleBlink() {
    if (this.teaser < 0 || this.reduced) return
    if (this.blinkTimer) clearTimeout(this.blinkTimer)
    this.blinkTimer = setTimeout(
      () => {
        this.blinkTimer = null
        if (this.teaserScreen && !document.hidden && !this.still) {
          this.blink.target = 1
          this.wake()
        }
        this.scheduleBlink()
      },
      2200 + Math.random() * 4200,
    )
  }

  private stepEyes(dt: number) {
    if (this.teaser < 0) return
    if (this.still) {
      // Eyes open, looking straight ahead.
      this.blink.set(0)
      for (const s of this.pupils) s.set(0)
      this.spinUntil = 0
      return
    }
    if (this.blink.target === 1 && this.blink.value > 0.92)
      this.blink.target = 0
    this.blink.step(dt)
    let tx = 0
    let ty = 0
    const now = performance.now()
    if (now < this.spinUntil) {
      // Round and round they go.
      const a = ((this.spinUntil - now) / 900) * Math.PI * 4
      tx = Math.cos(a)
      ty = Math.sin(a)
    } else if (this.mouse && this.teaserScreen) {
      const dx = this.mouse[0] - this.teaserScreen[0]
      const dy = this.mouse[1] - this.teaserScreen[1]
      const d = Math.hypot(dx, dy) || 1
      const m = Math.min(1, d / 160)
      tx = (dx / d) * m
      ty = (dy / d) * m
    }
    // The pupils lag behind the wall's motion, like real googly eyes.
    tx -= clamp(this.smoothV[0] / 1800, -1, 1)
    ty -= clamp(this.smoothV[1] / 1800, -1, 1)
    const len = Math.hypot(tx, ty)
    if (len > 1) {
      tx /= len
      ty /= len
    }
    const [lx, ly, rx, ry] = this.pupils
    lx.target = tx
    ly.target = ty
    rx.target = tx
    ry.target = ty
    for (const s of this.pupils) s.step(dt)
  }

  private eyesFor(item: number): DrawTile['eyes'] {
    if (item !== this.teaser) return undefined
    const p = this.pupils.map((s) => clamp(s.value, -1, 1))
    const fit = (x: number, y: number): [number, number] => {
      const l = Math.hypot(x, y)
      return l > 1 ? [x / l, y / l] : [x, y]
    }
    const [lx, ly] = fit(p[0], p[1])
    const [rx, ry] = fit(p[2], p[3])
    return [lx, ly, rx, ry, clamp(this.blink.value, 0, 1)]
  }

  /* ───────────────────────────── Transitions ──────────────────────────── */

  /** Pose of every item that exists in the current layout (specials aren't in the row). */
  private currentPoses(): (Pose | undefined)[] {
    const poses: (Pose | undefined)[] = new Array(this.n)
    const t = this.transition
    if (t) {
      for (const f of t.items) poses[f.item] = this.flightPose(f).pose
      return poses
    }
    if (this.phase === 'row') {
      this.rowItems.forEach((item, k) => {
        poses[item] = {
          x: k * this.rowCW - this.rowX.value,
          y: 0,
          w: this.rowW,
          h: this.rowH,
        }
      })
    } else {
      const cx = this.camX.value
      const cy = this.camY.value
      for (let slot = 0; slot < this.n; slot++) {
        const [c, r] = nearestCopy(slot, cx, cy, this.lat)
        const [x, y] = cellCenter(c, r, this.lat)
        poses[this.order[slot]] = {
          x: x - cx,
          y: y - cy,
          w: this.tileW,
          h: this.tileH,
        }
      }
    }
    return poses
  }

  /** Where the camera lands for a target mode, keeping `focus` in the centre. */
  private landing(target: GalleryMode, focus: number) {
    if (target === 'row') {
      return {
        rowX: Math.max(0, this.rowOf[focus]) * this.rowCW,
        gridCam: [this.lastGridCam[0], this.lastGridCam[1]] as [number, number],
      }
    }
    // Back from the row without having moved: land exactly where we left,
    // even if that was an about/camp tile next to this flyer.
    if (focus === this.rowEntryFocus) {
      return {
        rowX: this.rowX.value,
        gridCam: [this.lastGridCam[0], this.lastGridCam[1]] as [number, number],
      }
    }
    const [c, r] = nearestCopy(
      this.slotOf[focus],
      this.lastGridCam[0],
      this.lastGridCam[1],
      this.lat,
    )
    return { rowX: this.rowX.value, gridCam: cellCenter(c, r, this.lat) }
  }

  private startTransition(target: GalleryMode) {
    this.stopMotion()
    this.clearWheelTimer()
    this.drag = null
    this.setHover(null)
    const from = this.currentPoses()

    // The flyer nearest the centre stays put; everything else re-forms around it.
    let focus = this.rowItems[0]
    let best = Infinity
    from.forEach((p, i) => {
      if (!p || this.rowOf[i] < 0) return
      const d = Math.hypot(p.x, p.y)
      if (d < best) {
        best = d
        focus = i
      }
    })

    if (this.phase === 'grid') {
      const [c, r] = nearestCell(this.camX.value, this.camY.value, this.lat)
      this.lastGridCam = cellCenter(c, r, this.lat)
      this.rowEntryFocus = focus
    }
    const { rowX, gridCam } = this.landing(target, focus)
    const to: (Pose | undefined)[] = new Array(this.n)
    if (target === 'row') {
      this.rowItems.forEach((item, k) => {
        to[item] = {
          x: k * this.rowCW - rowX,
          y: 0,
          w: this.rowW,
          h: this.rowH,
        }
      })
    } else {
      for (let slot = 0; slot < this.n; slot++) {
        const [c, r] = nearestCopy(slot, gridCam[0], gridCam[1], this.lat)
        const [x, y] = cellCenter(c, r, this.lat)
        to[this.order[slot]] = {
          x: x - gridCam[0],
          y: y - gridCam[1],
          w: this.tileW,
          h: this.tileH,
        }
      }
    }

    // Duplicate copies and the special tiles pop away (and keep popping if reversed).
    let dups: Transition['dups'] = this.transition?.dups ?? []
    if (!this.transition && this.phase === 'grid') {
      dups = []
      const primaries = new Set<string>()
      from.forEach((p, i) => {
        if (p && to[i]) primaries.add(`${Math.round(p.x)},${Math.round(p.y)}`)
      })
      for (const tile of this.gridTiles(1, true)) {
        if (!primaries.has(`${Math.round(tile.x)},${Math.round(tile.y)}`)) {
          dups.push({
            item: tile.item,
            pose: { x: tile.x, y: tile.y, w: this.tileW, h: this.tileH },
          })
        }
      }
      this.dupScale.set(1)
      this.dupScale.target = 0
    }

    const flying = from
      .map((p, i) => ({ i, p, q: to[i] }))
      .filter((f): f is { i: number; p: Pose; q: Pose } => !!f.p && !!f.q)
    const rank = new Map(
      flying
        .slice()
        .sort((a, b) => Math.hypot(a.p.x, a.p.y) - Math.hypot(b.p.x, b.p.y))
        .map((f, k) => [f.i, k]),
    )

    const k = 170
    const items: FlightItem[] = flying.map(({ i, p, q }) => ({
      item: i,
      from: p,
      to: q,
      t: new Spring(0, k, Spring.dampingFor(k, this.reduced ? 1 : 0.62), 0.001),
      delay: this.reduced
        ? 0
        : Math.min(rank.get(i)! * STAGGER_MS, STAGGER_MAX_MS) / 1000,
      arc: this.reduced ? 0 : (i % 2 ? 1 : -1) * (0.08 + ((i * 37) % 10) / 100),
    }))
    items.forEach((f) => (f.t.target = 1))
    this.transition = { target, focus, items, dups, elapsed: 0, gridCam, rowX }
    this.phase = target === 'row' ? 'toRow' : 'toGrid'
    this.primary = null
    this.wake()
  }

  private flightPose(f: FlightItem): { pose: Pose; scale: number } {
    const t = f.t.value
    const a = f.from
    const b = f.to
    const x = a.x + (b.x - a.x) * t
    const y = a.y + (b.y - a.y) * t
    // A little hop sideways, and a squeeze mid-flight: bubbles, not boxes.
    const dx = b.x - a.x
    const dy = b.y - a.y
    const len = Math.hypot(dx, dy) || 1
    const hop = Math.sin(Math.PI * clamp(t, 0, 1))
    const lift = hop * f.arc * Math.min(len, this.tileH * 2.5)
    return {
      pose: {
        x: x + (-dy / len) * lift,
        y: y + (dx / len) * lift,
        w: a.w + (b.w - a.w) * t,
        h: a.h + (b.h - a.h) * t,
      },
      scale: 1 - (this.reduced ? 0 : 0.12) * hop,
    }
  }

  private stepTransition(dt: number) {
    const tr = this.transition
    if (!tr) return
    // Held still: straight into the new arrangement.
    if (this.still) return this.finishTransition(false)
    tr.elapsed += dt
    let done = true
    for (const f of tr.items) {
      if (tr.elapsed >= f.delay) f.t.step(dt)
      if (!(f.t.atRest && Math.abs(f.t.value - 1) < 0.002)) done = false
    }
    if (done) this.finishTransition(false)
  }

  /** Land the transition. `recompute`: after a resize, re-derive the landing in the new units. */
  private finishTransition(recompute: boolean) {
    const tr = this.transition
    if (!tr) return
    this.transition = null
    const { rowX, gridCam } = recompute ? this.landing(tr.target, tr.focus) : tr
    if (tr.target === 'row') {
      this.phase = 'row'
      this.rowX.set(rowX)
      this.rowRaw = rowX
      this.dupScale.set(0)
    } else {
      this.phase = 'grid'
      this.camX.set(gridCam[0])
      this.camY.set(gridCam[1])
      this.lastGridCam = [gridCam[0], gridCam[1]]
      // Flyers that flew back are in place; copies and special tiles pop in.
      this.primary = new Set()
      for (let slot = 0; slot < this.n; slot++) {
        if (this.rowOf[this.order[slot]] < 0) continue
        const [c, r] = nearestCopy(slot, gridCam[0], gridCam[1], this.lat)
        this.primary.add(`${c},${r}`)
      }
      this.dupScale.set(0)
      this.dupScale.target = 1
    }
    this.prevCam = this.camPos()
    this.cb.onModeSettled?.(tr.target)
    if (this.pendingFocus !== null) {
      const item = this.pendingFocus
      this.pendingFocus = null
      this.focusItem(item)
    }
  }

  /* ───────────────────────────── Frame loop ───────────────────────────── */

  private wake = () => {
    if (this.running || this.destroyed || document.hidden) return
    this.running = true
    this.lastTime = performance.now()
    this.raf = requestAnimationFrame(this.tick)
  }

  private tick = (now: number) => {
    if (this.destroyed) return
    const dt = Math.min(Math.max((now - this.lastTime) / 1000, 0), 1 / 20)
    this.lastTime = now

    this.stepGlide(dt)
    this.advance(this.camX, dt)
    this.advance(this.camY, dt)
    this.advance(this.rowX, dt)
    this.stepTransition(dt)

    // How fast is the wall moving? Drives the jelly: the ball flattens a
    // little and lags behind while flinging, then settles when it lands.
    // (Not during grid↔row flights: the camera switches coordinate systems there.)
    const cam = this.camPos()
    if (dt > 0) {
      const f = 1 - Math.exp(-dt / 0.06)
      let vx = 0
      let vy = 0
      if (!this.transition) {
        const z = this.zoom.value
        vx = ((cam[0] - this.prevCam[0]) / dt) * z
        vy = ((cam[1] - this.prevCam[1]) / dt) * z
      }
      this.smoothV[0] += (vx - this.smoothV[0]) * f
      this.smoothV[1] += (vy - this.smoothV[1]) * f
    }
    // Held still, a jump to a poster isn't speed: no jelly, no pupils lagging.
    if (this.still) this.smoothV[0] = this.smoothV[1] = 0
    const camMoved = cam[0] !== this.prevCam[0] || cam[1] !== this.prevCam[1]
    if (camMoved && !this.transition) {
      this.travelled[0] += cam[0] - this.prevCam[0]
      this.travelled[1] += cam[1] - this.prevCam[1]
    }
    this.prevCam = cam
    const speed = Math.hypot(this.smoothV[0], this.smoothV[1])
    const energy = this.still ? 0 : Math.min(1, speed / 2600)
    this.flex.target = energy
    if (!this.drag) this.zoom.target = 1 - BREATHE * energy
    const maxOff = this.still ? 0 : Math.min(this.W, this.H) * JELLY_MAX
    this.offX.target = clamp(this.smoothV[0] * JELLY_GAIN, -maxOff, maxOff)
    this.offY.target = clamp(this.smoothV[1] * JELLY_GAIN, -maxOff, maxOff)

    const feel = this.feelSprings
    for (const s of feel) this.advance(s, dt)
    if (this.introStarted) {
      this.introClock += dt
      for (const [item, delay] of this.introDelays) {
        if (this.still) {
          // Held still: everyone's simply there, no wave, no glitch.
          this.intro[item].target = 1
          this.introDelays.delete(item)
        } else if (this.introClock >= delay) {
          this.intro[item].target = 1
          this.introAt[item] = this.introClock
          this.introDelays.delete(item)
        }
      }
    }
    for (const s of this.intro) this.advance(s, dt)
    for (const s of this.texMix) this.advance(s, dt)
    if (this.primary && this.dupScale.atRest && this.dupScale.value >= 0.999)
      this.primary = null
    this.stepEyes(dt)

    // The lens just moved under a resting finger: keep the grabbed poster glued to it.
    if (this.drag && this.drag.moved && this.drag.button === 0) {
      this.applyDrag(this.drag.lastX, this.drag.lastY)
    }
    // The wall slid under a still mouse (keys, a glide): hover (and its foil)
    // follows whatever poster is under the pointer now.
    if (camMoved && this.mouse && !this.drag && !this.transition) {
      this.updateHover(this.mouse[0], this.mouse[1])
    }

    // Build and draw this frame.
    this.textures.beginFrame()
    const tiles = this.buildTiles()
    const fade = this.departAmt.value
    if (fade > 0.001) {
      for (const t of tiles)
        if (t.key !== this.departKey) t.alpha *= Math.max(0, 1 - fade)
    }
    this.lastTiles = tiles
    const changed = this.textures.update()
    for (let i = 0; i < this.n; i++) {
      if (this.textures.get(i) && this.texMix[i].target === 0) {
        this.texMix[i].target = 1
        if (this.still || this.intro[i].value >= 1) this.texMix[i].set(1)
      }
    }
    this.startIntroWhenReady()
    this.renderer.draw(this.frameParams(), tiles, (i) => this.textures.get(i))
    this.updateMarkers()
    this.reportWatches(tiles)

    if (!this.firstFrameDone && this.textures.get(this.centerOrFeatured())) {
      this.firstFrameDone = true
      this.cb.onFirstFrame?.()
    }
    this.reportCenter()

    const keepGoing =
      feel.some((s) => !s.atRest) ||
      this.intro.some((s) => !s.atRest) ||
      this.texMix.some((s) => !s.atRest) ||
      (this.teaserScreen !== null &&
        (this.pupils.some((s) => !s.atRest) ||
          !this.blink.atRest ||
          now < this.spinUntil)) ||
      !this.camX.atRest ||
      !this.camY.atRest ||
      !this.rowX.atRest ||
      !!this.glide ||
      !!this.transition ||
      !!this.drag ||
      speed > 1 ||
      changed ||
      this.textures.hasUploads ||
      (!this.introStarted && !this.introHeld) ||
      (!this.still &&
        this.introAt.some(
          (at) => at >= 0 && this.introClock - at < GLITCH_S,
        )) ||
      this.introDelays.size > 0
    if (keepGoing) {
      this.raf = requestAnimationFrame(this.tick)
    } else {
      this.running = false
    }
  }

  /** One frame of a spring, or (held still) straight to where it's heading. */
  private advance(s: Spring, dt: number) {
    if (this.still) s.set(s.target)
    else s.step(dt)
  }

  /** Motion paused or played (or the OS setting changed): live, no rebuild. */
  private onMotion = () => {
    const still = !motionAllowed()
    if (still === this.still) return
    this.still = still
    if (still) {
      // Mid-glide: land on the nearest poster at once.
      if (this.glide) {
        this.glide = null
        if (!this.drag && !this.transition) this.snapNearest(0, 0, 'soft')
      }
      this.spinUntil = 0
      if (this.drag) this.zoom.target = 1
    }
    // One frame settles everything (or, played again, picks up from there).
    this.wake()
  }

  private get feelSprings() {
    return [
      this.flex,
      this.offX,
      this.offY,
      this.zoom,
      this.dupScale,
      this.hoverAmt,
      this.hoverPrevAmt,
      this.pressAmt,
      this.foilU,
      this.foilV,
      this.departAmt,
    ]
  }

  private reportWatches(tiles: DrawTile[]) {
    for (const w of this.watches) {
      // Culled tiles aren't in the list; one still waiting to pop in has no size.
      const shown = tiles.some(
        (t) => t.item === w.item && t.w > 4 && t.h > 4 && t.alpha > 0.01,
      )
      if (shown === w.shown) continue
      w.shown = shown
      w.onChange(shown)
    }
    if (this.distanceWatches.size === 0) return
    // The world plane, not the screen: the lens and the breathing zoom
    // don't change how far a poster is.
    const tr = this.transition
    const grid = tr ? tr.target === 'grid' : this.phase === 'grid'
    const x = tr ? tr.gridCam[0] : this.camX.value
    const y = tr ? tr.gridCam[1] : this.camY.value
    for (const w of this.distanceWatches) {
      const cells = grid
        ? copyDistance(this.slotOf[w.item], x, y, this.lat)
        : Infinity
      if (cells === w.cells || Math.abs(cells - w.cells) < 1e-3) continue
      w.cells = cells
      w.onChange(cells)
    }
  }

  private centerOrFeatured() {
    return this.centerItem >= 0 ? this.centerItem : this.opts.featured
  }

  private startIntroWhenReady() {
    if (this.introStarted || this.introHeld) return
    // Pop the wall in once the centre poster is there (or after a short wait).
    const ready = !!this.textures.get(this.centerOrFeatured())
    const waited = performance.now() - this.bornAt > 900
    if (!ready && !waited) return
    this.introStarted = true
    this.introClock = 0
    const cx = this.camX.value
    const cy = this.camY.value
    for (let slot = 0; slot < this.n; slot++) {
      const item = this.order[slot]
      if (this.intro[item].value >= 1) continue
      let d: number
      if (this.phase === 'row') {
        d =
          Math.abs(
            Math.max(0, this.rowOf[item]) * this.rowCW - this.rowX.value,
          ) / this.rowCW
      } else {
        const [c, r] = nearestCopy(slot, cx, cy, this.lat)
        const [x, y] = cellCenter(c, r, this.lat)
        d = Math.hypot((x - cx) / this.lat.cw, (y - cy) / this.lat.ch)
      }
      this.introDelays.set(item, 0.08 + Math.min(d, INTRO_MAX_CELLS) * 0.07)
    }
  }

  private frameParams(): FrameParams {
    const lens = this.lens()
    return {
      cx: this.cx,
      cy: this.cy,
      offX: this.offX.value,
      offY: this.offY.value,
      s: lens.s,
      R: lens.R,
      fog: this.reduced ? 0.35 : 0.55,
      time: performance.now() / 1000,
      foilTilt: this.still ? 0 : FOIL_TILT,
      bg: this.colors.bg,
      ink: this.colors.ink,
    }
  }

  private reportCenter() {
    if (this.transition) return
    let item: number
    if (this.phase === 'row') {
      item =
        this.rowItems[
          clamp(Math.round(this.rowX.value / this.rowCW), 0, this.rowCount - 1)
        ]
    } else {
      const [c, r] = nearestCell(this.camX.value, this.camY.value, this.lat)
      item = this.order[cellItem(c, r, this.lat)]
    }
    if (item !== this.centerItem) {
      this.centerItem = item
      this.cb.onCenterChange?.(item)
    }
    const settled =
      !this.drag &&
      !this.glide &&
      this.camX.atRest &&
      this.camY.atRest &&
      this.rowX.atRest
    if (settled && this.settledItem !== item) {
      this.settledItem = item
      this.cb.onSettle?.(item)
    } else if (!settled) {
      this.settledItem = -1
    }
  }

  /* ─────────────────────────────── Markers ────────────────────────────── */

  /** They're bigger on big screens (globals.css): measure them again. */
  private forgetMarkerSizes() {
    for (const { el } of this.markers) {
      const meta = this.markerMeta.get(el)
      if (meta) meta.hw = 0
    }
  }

  private findObstacles() {
    this.obstacles = [...document.querySelectorAll<HTMLElement>(OBSTACLES)]
    this.obstaclesAt = performance.now()
  }

  /**
   * Float each marker over its item: on top of the poster when it's on screen,
   * otherwise at the screen edge, pointing the way.
   */
  private updateMarkers() {
    if (!this.markers.length) return
    const show =
      this.phase === 'grid' &&
      !this.transition &&
      this.introStarted &&
      this.departAmt.target === 0
    if (!show) {
      for (const { el } of this.markers) el.dataset.state = 'hidden'
      return
    }
    // Layout reads first (pill sizes are cached), then all writes.
    const stageRect = this.opts.stage.getBoundingClientRect()
    const stageTop = stageRect.top
    const controlsTop = this.controls
      ? this.controls.getBoundingClientRect().top - stageTop
      : this.H - 130
    const top = 76 // below the floating header
    const bottom = Math.min(this.H, controlsTop) - 10
    // Look again now and then: some come and go (the buddy, picked on /about,
    // can be dismissed, and shows up after the wall).
    if (
      performance.now() - this.obstaclesAt > OBSTACLE_RESCAN_MS ||
      this.obstacles.some((el) => !el.isConnected)
    )
      this.findObstacles()
    const obstacles: Box[] = []
    for (const el of this.obstacles) {
      const r = el.getBoundingClientRect()
      if (!r.width || !r.height) continue
      obstacles.push({
        l: r.left - stageRect.left - OBSTACLE_GAP,
        r: r.right - stageRect.left + OBSTACLE_GAP,
        t: r.top - stageTop - OBSTACLE_GAP,
        b: r.bottom - stageTop + OBSTACLE_GAP,
      })
    }
    const z = this.zoom.value
    const lens = this.lens()
    const placed: {
      el: HTMLElement
      x: number
      y: number
      hw: number
      hh: number
      on: boolean
    }[] = []

    for (const { item, el } of this.markers) {
      let meta = this.markerMeta.get(el)
      if (!meta?.hw) {
        // The icon and its name (Gallery.tsx).
        const body = el.querySelector<HTMLElement>('.gallery-marker-bob') ?? el
        meta = {
          hw: body.offsetWidth / 2 || 43,
          hh: body.offsetHeight / 2 || 31,
          angle: meta?.angle ?? Math.PI / 2,
        }
        this.markerMeta.set(el, meta)
      }
      const { hw, hh } = meta
      const [c, r] = nearestCopy(
        this.slotOf[item],
        this.camX.value,
        this.camY.value,
        this.lat,
      )
      const [wx, wy] = cellCenter(c, r, this.lat)
      const vx = (wx - this.camX.value) * z
      const vy = (wy - this.camY.value) * z
      const [mx, my] = this.viewToScreen(vx, vy)
      const [, ty] = this.viewToScreen(vx, vy - (this.tileH * z) / 2)
      const [, by] = this.viewToScreen(vx, vy + (this.tileH * z) / 2)
      // Round the back of the ball (or faded out at its rim, which shows on
      // wide screens): point the way from the screen edge, not from the rim.
      const hidden =
        lensAngle(vx - this.offX.value, vy - this.offY.value, lens) >
        HORIZON * HIT_LIMIT
      const left = 10 + hw
      const right = this.W - 10 - hw
      const inside =
        !hidden && mx > left && mx < right && my > top + 2 * hh && my < bottom
      let x: number
      let y: number
      let target: number
      const on = inside && by - ty > 90
      if (on) {
        // Sit on the poster's top edge (the pill hangs above this point), pointing down.
        x = clamp(mx, left, right)
        y = clamp(ty, top + 2 * hh + 6, bottom)
        target = Math.PI / 2
      } else {
        // Clamp onto the safe box (inset by the pill's size), along the ray from the centre.
        const bt = top + hh
        const bb = bottom - hh
        const dx = mx - this.cx
        const dy = my - this.cy
        let t = Infinity
        if (dx > 0) t = Math.min(t, (right - this.cx) / dx)
        if (dx < 0) t = Math.min(t, (left - this.cx) / dx)
        if (dy > 0) t = Math.min(t, (bb - this.cy) / dy)
        if (dy < 0) t = Math.min(t, (bt - this.cy) / dy)
        if (!isFinite(t)) t = 0
        t = clamp(t, 0, hidden ? Infinity : 1)
        x = clamp(this.cx + dx * t, left, right)
        y = clamp(this.cy + dy * t, bt, bb)
        target = Math.atan2(dy, dx)
      }
      // Turn the arrow the short way round (no full spins when crossing ±180°).
      const d = target - meta.angle
      meta.angle +=
        ((((d + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) -
        Math.PI
      placed.push({ el, x, y, hw, hh, on })
    }

    // Keep clear of the buttons floating over the wall (the theme and order
    // toggles in the bottom-left corner): a pill that would sit under one
    // climbs over it. Beside it the pill eases back down a short ramp, so a
    // marker sliding along the screen edge never jumps.
    const dodge = (p: (typeof placed)[number]) => {
      for (const o of obstacles) {
        const below = o.t + o.b > this.H // in the lower half: go above it
        // Horizontal distance between the pill and the obstacle (0: overlapping).
        const d = Math.max(o.l - (p.x + p.hw), p.x - p.hw - o.r, 0)
        if (d >= OBSTACLE_RAMP) continue
        const k = d / OBSTACLE_RAMP
        // Where the pill's edge may reach, from the obstacle's edge out to the
        // screen's along the ramp. 'on' pills hang 6px above their point.
        const lift = p.on ? -6 : p.hh
        const drop = p.on ? 2 * p.hh + 6 : p.hh
        if (below) {
          const limit = o.t + (this.H - o.t) * k
          p.y = Math.max(Math.min(p.y, limit - lift), top + drop)
        } else {
          const limit = o.b * (1 - k)
          p.y = Math.min(Math.max(p.y, limit + drop), bottom - lift)
        }
      }
    }
    if (obstacles.length) placed.forEach(dodge)

    // Keep markers from stacking on top of each other: nudge later ones aside.
    for (let i = 1; i < placed.length; i++) {
      for (let j = 0; j < i; j++) {
        const a = placed[j]
        const b = placed[i]
        // 'on' pills hang above their point; compare the pills' centres.
        const ay = a.on ? a.y - a.hh - 6 : a.y
        const byc = b.on ? b.y - b.hh - 6 : b.y
        const ox = a.hw + b.hw + 8 - Math.abs(a.x - b.x)
        const oy = a.hh + b.hh + 6 - Math.abs(ay - byc)
        if (ox > 0 && oy > 0) {
          if (oy <= ox) b.y += byc >= ay ? oy : -oy
          else b.x += b.x >= a.x ? ox : -ox
        }
      }
    }
    // A nudge may have pushed one back under the buttons.
    if (obstacles.length) placed.forEach(dodge)

    // On whole device pixels: the markers are pixel art.
    const dpr = window.devicePixelRatio || 1
    const snap = (v: number) => (Math.round(v * dpr) / dpr).toFixed(2)
    for (const p of placed) {
      p.el.dataset.state = p.on ? 'on' : 'edge'
      p.el.style.transform = `translate3d(${snap(p.x)}px, ${snap(p.y)}px, 0)`
      p.el.style.setProperty(
        '--angle',
        `${this.markerMeta.get(p.el)!.angle.toFixed(3)}rad`,
      )
    }
  }

  /* ─────────────────────────────── Tiles ──────────────────────────────── */

  private buildTiles(): DrawTile[] {
    const z = this.zoom.value
    let tiles: DrawTile[]
    if (this.transition) tiles = this.transitionTiles(z)
    else if (this.phase === 'row') tiles = this.rowTiles(z)
    else tiles = this.gridTiles(z, true)

    // Texture requests use the resting size (not intro/hover bounces), so a
    // momentary overshoot doesn't fetch a bigger file for good. Centre first.
    const lens = this.lens()
    const ox = this.offX.value
    const oy = this.offY.value
    this.teaserScreen = null
    let teaserD = Infinity
    for (const t of tiles) {
      const px = t.x - ox
      const py = t.y - oy
      this.textures.want(
        t.item,
        t.lodW * lensScale(px, py, lens) * this.dpr,
        lensAngle(px, py, lens),
      )
      if (t.item === this.teaser && t.w > 2) {
        const d = t.x * t.x + t.y * t.y
        if (d < teaserD) {
          teaserD = d
          this.teaserScreen = this.viewToScreen(t.x, t.y)
        }
        t.eyes = this.eyesFor(t.item)
      }
    }
    // Far tiles first, so nearer (bigger) ones draw on top; a lifted
    // (hovered) poster and its shadow over everything.
    tiles.sort((a, b) => b.x * b.x + b.y * b.y - (a.x * a.x + a.y * a.y))
    if (!tiles.some((t) => t.shadow)) return tiles
    return tiles.filter((t) => !t.shadow).concat(tiles.filter((t) => t.shadow))
  }

  /** The pop-in glitch, the hover foil and the hover shadow for one poster. */
  private tileFx(
    item: number,
    key: string,
  ): Pick<DrawTile, 'glitch' | 'fx' | 'shadow' | 'key'> {
    let glitch = 0
    const at = this.introAt[item]
    if (!this.still && at >= 0) {
      const age = this.introClock - at
      if (age < GLITCH_S) {
        // Fading, flickering: on for a couple of frames, off for one.
        const flick = Math.sin(
          (item + 1) * 91.7 + Math.floor(age / 0.045) * 12.9,
        )
        glitch = (1 - age / GLITCH_S) * (flick > -0.3 ? 1 : 0.2)
      }
    }
    let fx: DrawTile['fx']
    let shadow: number | undefined
    if (key === this.hoverKey && this.hoverAmt.value > 0.001) {
      fx = [
        Math.min(1, this.hoverAmt.value),
        this.foilU.value,
        this.foilV.value,
      ]
      shadow = this.hoverAmt.value
    } else if (key === this.hoverPrevKey && this.hoverPrevAmt.value > 0.001) {
      fx = [Math.min(1, this.hoverPrevAmt.value), ...this.prevFoil]
      shadow = this.hoverPrevAmt.value
    }
    // Pressed down onto the paper: the shadow tightens.
    if (shadow !== undefined && key === this.pressKey)
      shadow *= 1 - 0.5 * clamp(this.pressAmt.value, 0, 1)
    return { glitch, fx, shadow, key }
  }

  private tileScale(item: number, key: string) {
    let s = this.intro[item].value
    if (key === this.hoverKey) s *= 1 + 0.045 * this.hoverAmt.value
    else if (key === this.hoverPrevKey) s *= 1 + 0.045 * this.hoverPrevAmt.value
    if (key === this.pressKey) s *= 1 - 0.05 * this.pressAmt.value
    return s
  }

  private visibleBounds(): { x0: number; x1: number; y0: number; y1: number } {
    // Map the stage's outline back through the lens to find which part of the
    // plane shows; where the ball's rim is on screen (wide screens), the rim
    // bounds it.
    const ox = this.offX.value
    const oy = this.offY.value
    const b = lensBounds(
      this.lens(),
      -this.cx - ox,
      -this.cy - oy,
      this.W - this.cx - ox,
      this.H - this.cy - oy,
    )
    // Never let the corners explode the tile count.
    return {
      x0: Math.max(b.x0 + ox, -this.W * 3),
      x1: Math.min(b.x1 + ox, this.W * 3),
      y0: Math.max(b.y0 + oy, -this.H * 3),
      y1: Math.min(b.y1 + oy, this.H * 3),
    }
  }

  /** Does a view-space rectangle land on screen (and bigger than a speck)? */
  private onScreen(x: number, y: number, w: number, h: number, lens: Lens) {
    const ox = this.offX.value
    const oy = this.offY.value
    // All of it round the back of the ball, or faded out at its rim? (The
    // nearest point of the rectangle to the lens centre is the least far round.)
    const nx = clamp(ox, x - w / 2, x + w / 2) - ox
    const ny = clamp(oy, y - h / 2, y + h / 2) - oy
    if (lensAngle(nx, ny, lens) >= HORIZON * RIM_FADE_END) return false
    // Its outline on screen (edges bow, so sample along them).
    let minX = Infinity
    let maxX = -Infinity
    let minY = Infinity
    let maxY = -Infinity
    for (let i = 0; i <= 4; i++) {
      for (let j = 0; j <= 4; j++) {
        if (i !== 0 && i !== 4 && j !== 0 && j !== 4) continue
        const [sx, sy] = lensForward(
          x + ((i - 2) * w) / 4 - ox,
          y + ((j - 2) * h) / 4 - oy,
          lens,
        )
        if (sx < minX) minX = sx
        if (sx > maxX) maxX = sx
        if (sy < minY) minY = sy
        if (sy > maxY) maxY = sy
      }
    }
    const left = this.cx + ox + minX
    const right = this.cx + ox + maxX
    const top = this.cy + oy + minY
    const bottom = this.cy + oy + maxY
    return (
      right > -2 &&
      left < this.W + 2 &&
      bottom > -2 &&
      top < this.H + 2 &&
      right - left > 0.75
    )
  }

  private gridTiles(z: number, cull: boolean): DrawTile[] {
    const lat = this.lat
    const camX = this.camX.value
    const camY = this.camY.value
    const b = this.visibleBounds()
    const lens = this.lens()
    const baseW = this.tileW * z
    const baseH = this.tileH * z
    const tiles: DrawTile[] = []
    const r0 = Math.floor((camY + b.y0 / z) / lat.ch) - 1
    const r1 = Math.ceil((camY + b.y1 / z) / lat.ch) + 1
    for (let r = r0; r <= r1; r++) {
      const c0 = Math.floor((camX + b.x0 / z - r * lat.shear) / lat.cw) - 1
      const c1 = Math.ceil((camX + b.x1 / z - r * lat.shear) / lat.cw) + 1
      for (let c = c0; c <= c1; c++) {
        const x = (c * lat.cw + r * lat.shear - camX) * z
        const y = (r * lat.ch - camY) * z
        // Cull on the resting size, so posters still waiting to pop in get their textures.
        if (cull && !this.onScreen(x, y, baseW, baseH, lens)) continue
        const item = this.order[cellItem(c, r, lat)]
        const key = `${c},${r}`
        let scale = this.tileScale(item, key)
        if (this.primary && !this.primary.has(key))
          scale *= Math.max(0, this.dupScale.value)
        tiles.push({
          item,
          x,
          y,
          w: baseW * scale,
          h: baseH * scale,
          lodW: baseW,
          alpha: 1,
          texMix: this.texMix[item].value,
          ...this.tileFx(item, key),
        })
        if (tiles.length > 600) return tiles
      }
    }
    return tiles
  }

  private rowTiles(z: number): DrawTile[] {
    const lens = this.lens()
    const tiles: DrawTile[] = []
    const x0 = this.rowX.value
    const baseW = this.rowW * z
    const baseH = this.rowH * z
    this.rowItems.forEach((item, k) => {
      const x = (k * this.rowCW - x0) * z
      if (!this.onScreen(x, 0, baseW, baseH, lens)) return
      const scale = this.tileScale(item, `r${k}`)
      tiles.push({
        item,
        x,
        y: 0,
        w: baseW * scale,
        h: baseH * scale,
        lodW: baseW,
        alpha: 1,
        texMix: this.texMix[item].value,
        ...this.tileFx(item, `r${k}`),
      })
    })
    return tiles
  }

  private transitionTiles(z: number): DrawTile[] {
    const tr = this.transition!
    const lens = this.lens()
    const tiles: DrawTile[] = []
    const dupS = Math.max(0, this.dupScale.value)
    if (dupS > 0.01) {
      for (const d of tr.dups) {
        const { x, y, w, h } = d.pose
        if (!this.onScreen(x * z, y * z, w * z, h * z, lens)) continue
        tiles.push({
          item: d.item,
          x: x * z,
          y: y * z,
          w: w * z * dupS,
          h: h * z * dupS,
          lodW: w * z,
          alpha: 1,
          texMix: this.texMix[d.item].value,
        })
      }
    }
    for (const f of tr.items) {
      const { pose, scale } = this.flightPose(f)
      if (!this.onScreen(pose.x * z, pose.y * z, pose.w * z, pose.h * z, lens))
        continue
      const s = scale * this.intro[f.item].value
      tiles.push({
        item: f.item,
        x: pose.x * z,
        y: pose.y * z,
        w: pose.w * z * s,
        h: pose.h * z * s,
        lodW: f.to.w * z,
        alpha: 1,
        texMix: this.texMix[f.item].value,
      })
    }
    return tiles
  }

  /* ──────────────────────────── Housekeeping ──────────────────────────── */

  private onVisibility = () => {
    if (!document.hidden) this.wake()
  }

  private onContextLost = (e: Event) => {
    e.preventDefault()
    cancelAnimationFrame(this.raf)
    this.running = false
    this.textures.reset()
  }

  private onContextRestored = () => {
    try {
      this.renderer.init()
      this.renderer.resize(this.W, this.H, this.dpr)
      this.cb.onContextRestored?.() // painted tiles have to be uploaded again
      this.wake()
    } catch {
      this.cb.onFatal?.()
    }
  }
}
