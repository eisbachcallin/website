import type { CSSProperties } from 'react'
import {
  nameDatboi,
  nameDubz,
  nameIrie,
  nameMiso,
  nameNoise,
  nameVisionaer,
  nameWeiky,
} from './nameFonts'
import { CHARACTER_IDS, type CharacterId } from './types'

/**
 * How each resident's name is set, after the 10-10-25 flyer
 * (public/2025-10-10.jpeg), where every name gets its own treatment. One
 * source for the DOM (`NameArt` in `parts.tsx`, via `nameLayers`) and for
 * a 2D canvas (`drawName`), so the two look the same.
 *
 * Units: lengths are in em of the name's font size, so a treatment scales
 * with the name; only a block's hard drop shadow is in px, like the window
 * chrome's.
 *
 * Canvas: `await nameFontsReady()` before drawing, or the fallback face
 * gets drawn (and stays drawn).
 */

/** A colour stop of a vertical gradient: `at` runs 0 (top) to 1 (bottom). */
export interface NameStop {
  at: number
  colour: string
}

/** A copy of the letters behind them: a hard offset (blur 0) or a glow. In em. */
export interface NameShadow {
  x: number
  y: number
  blur: number
  colour: string
}

/** A box behind the name, like the flyer's pink and black blocks. */
export interface NameBlock {
  /** Top to bottom of the block; one stop is a flat colour. */
  fill: NameStop[]
  /** Around the lines' boxes, in em: top, right, bottom, left. */
  padding: [number, number, number, number]
  /** A hard drop shadow, in px. */
  shadow?: { x: number; y: number; colour: string }
  /** Scattered dots in this colour (see `NAME_STARS`). */
  stars?: string
}

export interface NameTreatment {
  /** What on the flyer it riffs on. */
  note: string
  /** next/font class that sets this face as the element's font-family. */
  className: string
  /** next/font class that defines `cssVar` (put it on an ancestor). */
  variableClassName: string
  /** The CSS custom property holding the font-family list. */
  cssVar: string
  /** The font-family list, plain: for CSS `font-family` and a canvas `font`. */
  family: string
  weight: number
  style: 'normal' | 'italic'
  /** Applied to the text itself by `nameText`, for the DOM and canvas alike. */
  case: 'upper' | 'lower' | 'none'
  /** Letter spacing, em (CSS `letter-spacing`, canvas `letterSpacing`). */
  tracking: number
  /** Line box height, em, laid out the CSS way (half-leading above and below). */
  lineHeight: number
  /** May a several-word name break over two lines ("NOISE / COLORS")? */
  twoLines: boolean
  /**
   * How wide the resident's name runs, in em per character of its longest
   * line (tracking included, measured with the real face). For sizing a
   * name to a width without measuring it.
   */
  emPerChar: number
  /**
   * The letters' fill, over each line's box (0 its top, 1 its bottom);
   * beyond the first and last stop the end colours carry on. One stop is
   * flat.
   */
  fill: NameStop[]
  /** An outline outside the letters (em): drawn behind the fill. */
  stroke?: { width: number; colour: string }
  /**
   * Copies of the letters (with the outline) behind them, first one
   * furthest back: extrusions, bevels, glows.
   */
  shadows: NameShadow[]
  block?: NameBlock
}

/** A starfield, as [x, y, radius in em, alpha] over the block (0–1 each way). */
export const NAME_STARS: readonly (readonly [
  number,
  number,
  number,
  number,
])[] = [
  [0.03, 0.2, 0.035, 0.95],
  [0.08, 0.8, 0.022, 0.6],
  [0.15, 0.1, 0.018, 0.5],
  [0.22, 0.92, 0.028, 0.85],
  [0.31, 0.07, 0.02, 0.7],
  [0.4, 0.9, 0.018, 0.5],
  [0.5, 0.08, 0.03, 0.85],
  [0.58, 0.94, 0.02, 0.6],
  [0.67, 0.12, 0.018, 0.5],
  [0.75, 0.88, 0.03, 0.9],
  [0.84, 0.07, 0.022, 0.65],
  [0.91, 0.78, 0.018, 0.5],
  [0.97, 0.28, 0.028, 0.8],
]

const BLOCK_SHADOW = { x: 3, y: 3, colour: 'rgb(18 4 40 / 0.55)' }

export const nameStyles: Record<CharacterId, NameTreatment> = {
  miso: {
    note: 'MISO and DUBZLINGER: heavy and wide, violet into magenta, bevelled',
    className: nameMiso.className,
    variableClassName: nameMiso.variable,
    cssVar: '--font-name-miso',
    family: nameMiso.style.fontFamily,
    weight: 400,
    style: 'normal',
    case: 'upper',
    tracking: 0,
    lineHeight: 1,
    twoLines: true,
    emPerChar: 0.795,
    fill: [
      { at: 0.07, colour: '#9a3cff' },
      { at: 0.34, colour: '#b83bfa' },
      { at: 0.61, colour: '#f03ce0' },
      { at: 0.85, colour: '#ff6ae0' },
    ],
    stroke: { width: 0.012, colour: '#ffd6fc' },
    shadows: [
      { x: 0.055, y: 0.055, blur: 0, colour: '#3d0670' },
      { x: 0, y: -0.025, blur: 0, colour: '#ffe2ff' },
    ],
  },
  turdbaby: {
    note: 'I WANT TO RAVE!: bubbly glossy pink on a pale pink block',
    className: nameDubz.className,
    variableClassName: nameDubz.variable,
    cssVar: '--font-name-dubz',
    family: nameDubz.style.fontFamily,
    weight: 400,
    style: 'normal',
    case: 'none',
    tracking: 0.02,
    lineHeight: 1.1,
    twoLines: false,
    emPerChar: 0.546,
    fill: [
      { at: 0.23, colour: '#ffa8ea' },
      { at: 0.39, colour: '#fff2fb' },
      { at: 0.47, colour: '#ff9ce4' },
      { at: 0.62, colour: '#ff4fcf' },
      { at: 0.8, colour: '#ee1db6' },
      { at: 0.9, colour: '#ff7ad9' },
    ],
    stroke: { width: 0.03, colour: '#b5137f' },
    shadows: [{ x: 0.03, y: 0.05, blur: 0, colour: '#8a0b64' }],
    block: {
      fill: [{ at: 0, colour: '#ffcfee' }],
      padding: [0.02, 0.32, 0.18, 0.32],
      shadow: BLOCK_SHADOW,
    },
  },
  noisecolors: {
    note: 'The flyer’s rainbow blob in glitched type, split like a worn VHS',
    className: nameNoise.className,
    variableClassName: nameNoise.variable,
    cssVar: '--font-name-noise',
    family: nameNoise.style.fontFamily,
    weight: 400,
    style: 'normal',
    case: 'upper',
    tracking: 0,
    lineHeight: 0.95,
    twoLines: true,
    emPerChar: 0.709,
    fill: [
      { at: 0.12, colour: '#ff4d6a' },
      { at: 0.3, colour: '#ffb347' },
      { at: 0.45, colour: '#ffef5a' },
      { at: 0.6, colour: '#6dff8f' },
      { at: 0.73, colour: '#5ff8ff' },
      { at: 0.86, colour: '#c46bff' },
    ],
    shadows: [
      { x: 0.05, y: 0.07, blur: 0, colour: '#1c0442' },
      { x: -0.04, y: 0, blur: 0, colour: '#00e5ff' },
      { x: 0.04, y: 0, blur: 0, colour: '#ff2bd6' },
    ],
  },
  treasureirie: {
    note: 'A flying hero’s comic-book logo: gold, with a green, red and violet drop',
    className: nameIrie.className,
    variableClassName: nameIrie.variable,
    cssVar: '--font-name-irie',
    family: nameIrie.style.fontFamily,
    weight: 400,
    style: 'normal',
    case: 'upper',
    tracking: 0.03,
    lineHeight: 1,
    twoLines: false,
    emPerChar: 0.391,
    fill: [
      { at: 0.11, colour: '#fffbd0' },
      { at: 0.33, colour: '#ffe066' },
      { at: 0.55, colour: '#ffc23a' },
      { at: 0.85, colour: '#ff8a1f' },
    ],
    stroke: { width: 0.045, colour: '#2a0657' },
    shadows: [
      { x: 0.1, y: 0.1, blur: 0, colour: '#2a0657' },
      { x: 0.068, y: 0.068, blur: 0, colour: '#e8364f' },
      { x: 0.036, y: 0.036, blur: 0, colour: '#1fae5f' },
    ],
  },
  weiky: {
    note: 'moebius: chrome serif, lowercase and spaced out, on a pink block',
    className: nameWeiky.className,
    variableClassName: nameWeiky.variable,
    cssVar: '--font-name-weiky',
    family: nameWeiky.style.fontFamily,
    weight: 400,
    style: 'normal',
    case: 'lower',
    tracking: 0.2,
    lineHeight: 1.1,
    twoLines: false,
    emPerChar: 0.699,
    fill: [
      { at: 0.18, colour: '#ffffff' },
      { at: 0.4, colour: '#f0f0f0' },
      { at: 0.55, colour: '#b5b5b5' },
      { at: 0.65, colour: '#4a4a4a' },
      { at: 0.69, colour: '#2e2e2e' },
      { at: 0.74, colour: '#d6d6d6' },
      { at: 0.85, colour: '#ffffff' },
      { at: 0.95, colour: '#9d9d9d' },
    ],
    stroke: { width: 0.008, colour: '#3c3c3c' },
    shadows: [{ x: 0.025, y: 0.03, blur: 0, colour: '#2c2c2c' }],
    block: {
      fill: [{ at: 0, colour: '#f7b2c4' }],
      padding: [0.02, 0.42, 0.2, 0.42],
      shadow: BLOCK_SHADOW,
    },
  },
  visionaer: {
    note: 'Backone in orbit: seventies sci-fi in neon, on a black starfield',
    className: nameVisionaer.className,
    variableClassName: nameVisionaer.variable,
    cssVar: '--font-name-visionaer',
    family: nameVisionaer.style.fontFamily,
    weight: 400,
    style: 'normal',
    case: 'none',
    tracking: 0.02,
    lineHeight: 1.1,
    twoLines: false,
    emPerChar: 0.661,
    fill: [
      { at: 0.25, colour: '#ffffff' },
      { at: 0.7, colour: '#effff8' },
      { at: 0.92, colour: '#c4ffe8' },
    ],
    shadows: [
      { x: 0, y: 0, blur: 0.6, colour: '#9b3cff' },
      { x: 0, y: 0, blur: 0.32, colour: '#c35cff' },
      { x: 0, y: 0, blur: 0.14, colour: '#3dffb0' },
      { x: 0, y: 0, blur: 0.04, colour: '#b8ffe6' },
    ],
    block: {
      fill: [
        { at: 0, colour: '#0a0322' },
        { at: 1, colour: '#000000' },
      ],
      padding: [0.12, 0.45, 0.27, 0.45],
      shadow: BLOCK_SHADOW,
      stars: '#ffffff',
    },
  },
  datboi: {
    note: '10 - 10 - 25: squared techno, violet into cyan, violet outline',
    className: nameDatboi.className,
    variableClassName: nameDatboi.variable,
    cssVar: '--font-name-datboi',
    family: nameDatboi.style.fontFamily,
    weight: 900,
    style: 'normal',
    case: 'upper',
    tracking: 0.02,
    lineHeight: 1,
    twoLines: false,
    emPerChar: 0.668,
    fill: [
      { at: 0.15, colour: '#e07dff' },
      { at: 0.43, colour: '#b48cff' },
      { at: 0.57, colour: '#82d6ff' },
      { at: 0.85, colour: '#5ff8ff' },
    ],
    stroke: { width: 0.04, colour: '#7b2dff' },
    shadows: [{ x: 0.065, y: 0.065, blur: 0, colour: '#2a0660' }],
  },
}

/** The name as it's set: upper- or lowercased per treatment. */
export function nameText(id: CharacterId, name: string) {
  const t = nameStyles[id]
  if (t.case === 'upper') return name.toUpperCase()
  if (t.case === 'lower') return name.toLowerCase()
  return name
}

/**
 * The name's lines, cased: one, or for a treatment that allows it, a
 * several-word name split where the two lines come out most even
 * ("NOISE" / "COLORS").
 */
export function nameLines(id: CharacterId, name: string): string[] {
  const text = nameText(id, name)
  const words = text.split(' ')
  if (!nameStyles[id].twoLines || words.length < 2) return [text]
  let best = [text]
  let longest = text.length
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' ')
    const b = words.slice(i).join(' ')
    const chars = Math.max(a.length, b.length)
    if (chars < longest) {
      best = [a, b]
      longest = chars
    }
  }
  return best
}

/** A canvas `font` string for the name at `px`. */
export function nameFont(id: CharacterId, px: number) {
  const t = nameStyles[id]
  return `${t.style} ${t.weight} ${px}px ${t.family}`
}

/**
 * Resolves once the given residents' faces have loaded (all by default),
 * so a canvas draws the real thing. Never rejects: after `timeoutMs` it
 * resolves anyway and the fallback has to do.
 */
export function nameFontsReady(
  ids: readonly CharacterId[] = CHARACTER_IDS,
  timeoutMs = 4000,
): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) {
    return Promise.resolve()
  }
  const loads = Promise.all(
    ids.map((id) =>
      document.fonts.load(nameFont(id, 32), 'AZaz09.').catch(() => []),
    ),
  ).then(() => undefined)
  return Promise.race([
    loads,
    new Promise<void>((resolve) => setTimeout(resolve, timeoutMs)),
  ])
}

/**
 * The name's size in em: the longest line's width and the lines' height,
 * block included, from `emPerChar` (no measuring).
 */
export function nameSizeEm(id: CharacterId, name: string) {
  const t = nameStyles[id]
  const lines = nameLines(id, name)
  const chars = Math.max(...lines.map((l) => l.length))
  const [pt, pr, pb, pl] = t.block?.padding ?? [0, 0, 0, 0]
  return {
    width: chars * t.emPerChar + pl + pr,
    height: lines.length * t.lineHeight + pt + pb,
  }
}

/* ───────────── DOM ───────────── */

const em = (n: number) => `${+n.toFixed(4)}em`

/** Room around each line for its fill layer: italic overhangs, descenders. */
const BLEED = 0.5

const cssStops = (stops: NameStop[], map = (at: number) => at) =>
  stops.map((s) => `${s.colour} ${+(map(s.at) * 100).toFixed(2)}%`).join(', ')

const cssStars = (colour: string) =>
  NAME_STARS.map(
    ([x, y, r, a]) =>
      `radial-gradient(circle at ${x * 100}% ${y * 100}%, color-mix(in srgb, ${colour} ${a * 100}%, transparent) ${em(r)}, transparent ${em(r * 1.6)})`,
  ).join(', ')

/**
 * Inline styles for the DOM, outermost first: `outer` (the block, if any;
 * the font size goes here), `text` (font, centred lines), then per line a
 * `line` box holding copies of the line, back to front: one per hard
 * shadow (`copies`, outlined like the letters), `under` (the outline, and
 * glows as text-shadow) and `over` (the fill).
 */
export function nameLayers(id: CharacterId) {
  const t = nameStyles[id]
  const outer: CSSProperties = { display: 'inline-flex' }
  const block: CSSProperties | undefined = t.block && {
    ...outer,
    padding: t.block.padding.map(em).join(' '),
    backgroundColor: t.block.fill[t.block.fill.length - 1].colour,
    backgroundImage:
      [
        t.block.stars ? cssStars(t.block.stars) : null,
        t.block.fill.length > 1
          ? `linear-gradient(180deg, ${cssStops(t.block.fill)})`
          : null,
      ]
        .filter(Boolean)
        .join(', ') || undefined,
    boxShadow: t.block.shadow
      ? `${t.block.shadow.x}px ${t.block.shadow.y}px 0 ${t.block.shadow.colour}`
      : undefined,
  }
  const text: CSSProperties = {
    display: 'inline-block',
    fontFamily: t.family,
    fontWeight: t.weight,
    fontStyle: t.style,
    letterSpacing: em(t.tracking),
    // The last letter's spacing would push the name off-centre.
    marginRight: em(-t.tracking),
    lineHeight: t.lineHeight,
    textAlign: 'center',
    whiteSpace: 'pre',
  }
  const line: CSSProperties = { display: 'block', position: 'relative' }
  const outline = (colour: string) =>
    t.stroke ? `${em(t.stroke.width * 2)} ${colour}` : undefined
  // Hard shadows are outlined copies (text-shadow leaves the outline out).
  const copies: CSSProperties[] = t.shadows
    .filter((s) => s.blur === 0)
    .map((s) => ({
      position: 'absolute',
      inset: 0,
      transform: `translate(${em(s.x)}, ${em(s.y)})`,
      color: s.colour,
      WebkitTextStroke: outline(s.colour),
    }))
  const glows = t.shadows.filter((s) => s.blur > 0)
  const under: CSSProperties = {
    display: 'block',
    position: 'relative',
    color: t.stroke?.colour ?? t.fill[t.fill.length - 1].colour,
    WebkitTextStroke: outline(t.stroke?.colour ?? ''),
    // CSS paints the first shadow on top; ours lists the back one first.
    textShadow: glows.length
      ? glows
          .slice()
          .reverse()
          .map((s) => `${em(s.x)} ${em(s.y)} ${em(s.blur)} ${s.colour}`)
          .join(', ')
      : undefined,
  }
  // The fill layer reaches BLEED em past the line box, so descenders and
  // overhangs get the end colours, as on a canvas.
  const span = t.lineHeight + 2 * BLEED
  const fill =
    t.fill.length === 1
      ? `linear-gradient(${t.fill[0].colour}, ${t.fill[0].colour})`
      : `linear-gradient(180deg, ${cssStops(t.fill, (at) => (BLEED + at * t.lineHeight) / span)})`
  const over: CSSProperties = {
    position: 'absolute',
    inset: em(-BLEED),
    padding: em(BLEED),
    color: 'transparent',
    WebkitTextFillColor: 'transparent',
    backgroundImage: fill,
    WebkitBackgroundClip: 'text',
    backgroundClip: 'text',
  }
  return { outer: block ?? outer, text, line, copies, under, over }
}

/* ───────────── Canvas ───────────── */

export interface NameBox {
  /** The whole thing, block included, in canvas units. */
  width: number
  height: number
  /** The font size used. */
  px: number
  lines: string[]
}

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D

/** Canvas `letterSpacing` (not in older Safari): else letters are placed one by one. */
const canSpace = (ctx: Ctx) => 'letterSpacing' in (ctx as object)

function setFont(ctx: Ctx, id: CharacterId, px: number) {
  const t = nameStyles[id]
  ctx.font = nameFont(id, px)
  if (canSpace(ctx)) ctx.letterSpacing = `${t.tracking * px}px`
}

function lineWidth(ctx: Ctx, id: CharacterId, line: string, px: number) {
  const t = nameStyles[id]
  const w = ctx.measureText(line).width
  // Without canvas letter spacing, `drawLine` spaces the letters itself.
  const extra = canSpace(ctx) ? 0 : t.tracking * px * line.length
  return w + extra - t.tracking * px
}

/** Measures the name as `drawName` would draw it, block included. */
export function measureName(
  ctx: Ctx,
  id: CharacterId,
  name: string,
  px: number,
): NameBox {
  const t = nameStyles[id]
  const lines = nameLines(id, name)
  ctx.save()
  setFont(ctx, id, px)
  const textW = Math.max(...lines.map((l) => lineWidth(ctx, id, l, px)))
  ctx.restore()
  const textH = lines.length * t.lineHeight * px
  const [pt, pr, pb, pl] = t.block?.padding ?? [0, 0, 0, 0]
  return {
    width: textW + (pl + pr) * px,
    height: textH + (pt + pb) * px,
    px,
    lines,
  }
}

/** The largest font size (px) at which the name fits `maxW` × `maxH`. */
export function fitName(
  ctx: Ctx,
  id: CharacterId,
  name: string,
  maxW: number,
  maxH: number,
) {
  const at100 = measureName(ctx, id, name, 100)
  return Math.max(
    1,
    Math.min((maxW / at100.width) * 100, (maxH / at100.height) * 100),
  )
}

function drawLine(
  ctx: Ctx,
  id: CharacterId,
  line: string,
  x: number,
  y: number,
  px: number,
  paint: 'fill' | 'stroke',
) {
  const t = nameStyles[id]
  if (canSpace(ctx) || !t.tracking) {
    if (paint === 'fill') ctx.fillText(line, x, y)
    else ctx.strokeText(line, x, y)
    return
  }
  let cx = x
  for (const ch of line) {
    if (paint === 'fill') ctx.fillText(ch, cx, y)
    else ctx.strokeText(ch, cx, y)
    cx += ctx.measureText(ch).width + t.tracking * px
  }
}

function canvasGradient(ctx: Ctx, stops: NameStop[], top: number, h: number) {
  if (stops.length === 1) return stops[0].colour
  const g = ctx.createLinearGradient(0, top, 0, top + h)
  for (const s of stops) {
    g.addColorStop(Math.min(1, Math.max(0, s.at)), s.colour)
  }
  return g
}

/**
 * Draws a resident's name, treatment and all, with the top-left corner of
 * its box (block included) at `x`, `y`; lines are centred in it. Returns
 * the box. `await nameFontsReady()` first.
 */
export function drawName(
  ctx: Ctx,
  id: CharacterId,
  name: string,
  x: number,
  y: number,
  px: number,
): NameBox {
  const t = nameStyles[id]
  const box = measureName(ctx, id, name, px)
  const [pt, pr, , pl] = t.block?.padding ?? [0, 0, 0, 0]

  ctx.save()
  if (t.block) {
    const b = t.block
    if (b.shadow) {
      ctx.fillStyle = b.shadow.colour
      ctx.fillRect(x + b.shadow.x, y + b.shadow.y, box.width, box.height)
    }
    ctx.fillStyle = canvasGradient(ctx, b.fill, y, box.height)
    ctx.fillRect(x, y, box.width, box.height)
    if (b.stars) {
      ctx.fillStyle = b.stars
      for (const [sx, sy, r, a] of NAME_STARS) {
        ctx.globalAlpha = a
        ctx.beginPath()
        ctx.arc(
          x + sx * box.width,
          y + sy * box.height,
          r * 1.2 * px,
          0,
          Math.PI * 2,
        )
        ctx.fill()
      }
      ctx.globalAlpha = 1
    }
  }

  setFont(ctx, id, px)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.lineJoin = 'round'
  const textW = box.width - (pl + pr) * px
  const lineH = t.lineHeight * px
  const m = ctx.measureText('Hg')
  const ascent = m.fontBoundingBoxAscent ?? px * 0.8
  const descent = m.fontBoundingBoxDescent ?? px * 0.2
  // Where CSS puts the baseline in a line box `lineH` tall.
  const baseline = (lineH - (ascent + descent)) / 2 + ascent
  // Shadows ignore the transform, so they're scaled by hand.
  const tf = ctx.getTransform()
  const k = Math.hypot(tf.a, tf.b) || 1

  box.lines.forEach((line, i) => {
    const top = y + pt * px + i * lineH
    const lx = x + pl * px + (textW - lineWidth(ctx, id, line, px)) / 2
    const ly = top + baseline

    for (const s of t.shadows) {
      ctx.save()
      ctx.fillStyle = s.colour
      ctx.strokeStyle = s.colour
      if (t.stroke) ctx.lineWidth = t.stroke.width * 2 * px
      if (s.blur > 0) {
        // A glow, of the letters alone (as CSS text-shadow): draw them far
        // off to the side and only their shadow here.
        const far = 10000
        ctx.shadowColor = s.colour
        ctx.shadowBlur = s.blur * px * k
        ctx.shadowOffsetX = (s.x * px + far) * k
        ctx.shadowOffsetY = s.y * px * k
        drawLine(ctx, id, line, lx - far, ly, px, 'fill')
      } else {
        const sx = lx + s.x * px
        const sy = ly + s.y * px
        if (t.stroke) drawLine(ctx, id, line, sx, sy, px, 'stroke')
        drawLine(ctx, id, line, sx, sy, px, 'fill')
      }
      ctx.restore()
    }

    if (t.stroke) {
      ctx.strokeStyle = t.stroke.colour
      ctx.lineWidth = t.stroke.width * 2 * px
      drawLine(ctx, id, line, lx, ly, px, 'stroke')
    }
    ctx.fillStyle = canvasGradient(ctx, t.fill, top, lineH)
    drawLine(ctx, id, line, lx, ly, px, 'fill')
  })
  ctx.restore()
  return box
}
