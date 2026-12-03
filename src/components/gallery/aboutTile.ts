/**
 * The wall's About tile: a tiny "Residents.exe" window like the about
 * page's, with the character select running in it. This part is plain 2D
 * and ships with the wall: the window chrome, the purple scene's backdrop
 * and the "Now loading…" placeholder shown until the 3D (`aboutLive.ts`,
 * loaded once the tile is on screen) has its first frame.
 *
 * Fixed colours, the same in light and dark mode, like the about page's
 * windows: it's a period piece.
 */

export const TILE_W = 640
export const TILE_H = 905

/** The purple scene inside the window, in tile px. */
export const SCENE = { x: 12, y: 68, w: 616, h: 766 } as const
/** The status bar's sunken field. */
const STATUS = { x: 8, y: 842, w: 624, h: 51 } as const
const TITLE = { x: 8, y: 8, w: 624, h: 50 } as const

/** The window chrome's type: the system's Tahoma (Verdana where it's missing). */
export const CHROME_FONT = 'Tahoma, Verdana, "Segoe UI", Geneva, sans-serif'

const FACE = '#c0c0c0'
const HI = '#ffffff'
const LIGHT = '#dfdfdf'
const SHADOW = '#808080'
const DARK = '#0a0a0a'

type Ctx = CanvasRenderingContext2D

/** Two-tone edges, `t` px thick: top/left in one colour, bottom/right in the other. */
function edge(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  topLeft: string,
  bottomRight: string,
  t = 2,
) {
  ctx.fillStyle = bottomRight
  ctx.fillRect(x, y + h - t, w, t)
  ctx.fillRect(x + w - t, y, t, h)
  ctx.fillStyle = topLeft
  ctx.fillRect(x, y, w - t, t)
  ctx.fillRect(x, y, t, h - t)
}

/** A classic 3D bevel: an outer and an inner pair of edges. */
function bevel(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  [outerTL, outerBR, innerTL, innerBR]: [string, string, string, string],
) {
  edge(ctx, x, y, w, h, outerTL, outerBR)
  edge(ctx, x + 2, y + 2, w - 4, h - 4, innerTL, innerBR)
}

const RAISED: [string, string, string, string] = [LIGHT, DARK, HI, SHADOW]
const BUTTON: [string, string, string, string] = [HI, DARK, LIGHT, SHADOW]
const SUNKEN: [string, string, string, string] = [SHADOW, HI, DARK, LIGHT]

/** The caption buttons' glyphs, pixel by pixel (as on the about page). */
const GLYPHS = {
  minimize: [
    '..........',
    '..........',
    '..........',
    '..........',
    '..........',
    '..........',
    '..........',
    '.#######..',
    '.#######..',
  ],
  maximize: [
    '##########',
    '##########',
    '#........#',
    '#........#',
    '#........#',
    '#........#',
    '#........#',
    '#........#',
    '##########',
  ],
  close: [
    '##......##',
    '.##....##.',
    '..##..##..',
    '...####...',
    '....##....',
    '...####...',
    '..##..##..',
    '.##....##.',
    '##......##',
  ],
}

function bitmap(ctx: Ctx, rows: string[], x: number, y: number, px: number) {
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      if (row[i] === '#') ctx.fillRect(x + i * px, y + j * px, px, px)
    }
  })
}

/** A radial gradient stretched into an ellipse (CSS `ellipse rx ry at cx cy`). */
function ellipse(
  ctx: Ctx,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  stops: [number, string][],
  box: { x: number; y: number; w: number; h: number },
) {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.scale(rx, ry)
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
  for (const [at, colour] of stops) g.addColorStop(at, colour)
  ctx.fillStyle = g
  ctx.fillRect((box.x - cx) / rx, (box.y - cy) / ry, box.w / rx, box.h / ry)
  ctx.restore()
}

/** The select's deep purple, lit from the middle (the about page's backdrop). */
export function paintBackdrop(ctx: Ctx) {
  const { x, y, w, h } = SCENE
  const cx = x + w / 2
  const cy = y + h * 0.42
  ellipse(
    ctx,
    cx,
    cy,
    w * 1.2,
    h * 0.95,
    [
      [0, '#6a22cf'],
      [0.34, '#4c14a0'],
      [0.62, '#300a6e'],
      [1, '#16033a'],
    ],
    SCENE,
  )
  ellipse(
    ctx,
    cx,
    cy,
    w * 0.7,
    h * 0.58,
    [
      [0, 'rgba(150, 70, 255, 0.55)'],
      [0.4, 'rgba(110, 40, 220, 0.25)'],
      [0.7, 'rgba(110, 40, 220, 0)'],
    ],
    SCENE,
  )
}

/**
 * The window around the scene: the grey frame, the navy title bar with
 * "Residents.exe" and _ □ ×, the sunken well and the status bar. Leaves
 * the scene itself to the caller.
 */
export function paintChrome(ctx: Ctx, status: string) {
  ctx.fillStyle = FACE
  ctx.fillRect(0, 0, TILE_W, TILE_H)
  bevel(ctx, 0, 0, TILE_W, TILE_H, RAISED)

  // Title bar.
  const bar = ctx.createLinearGradient(TITLE.x, 0, TITLE.x + TITLE.w, 0)
  bar.addColorStop(0, '#000080')
  bar.addColorStop(1, '#1084d0')
  ctx.fillStyle = bar
  ctx.fillRect(TITLE.x, TITLE.y, TITLE.w, TITLE.h)
  ctx.fillStyle = '#ffffff'
  ctx.font = `400 29px ${CHROME_FONT}`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText('Residents.exe', TITLE.x + 13, TITLE.y + TITLE.h / 2 + 1)

  // _ □ ×
  const bw = 40
  const bh = 34
  const by = TITLE.y + (TITLE.h - bh) / 2
  const close = TITLE.x + TITLE.w - 5 - bw
  const buttons: [keyof typeof GLYPHS, number][] = [
    ['minimize', close - 5 - 2 * bw - 3],
    ['maximize', close - 5 - bw],
    ['close', close],
  ]
  for (const [glyph, bx] of buttons) {
    ctx.fillStyle = FACE
    ctx.fillRect(bx, by, bw, bh)
    bevel(ctx, bx, by, bw, bh, BUTTON)
    ctx.fillStyle = '#000000'
    bitmap(ctx, GLYPHS[glyph], bx + (bw - 20) / 2, by + (bh - 18) / 2, 2)
  }

  // The scene's sunken well.
  bevel(ctx, SCENE.x - 4, SCENE.y - 4, SCENE.w + 8, SCENE.h + 8, SUNKEN)

  // Status bar: one sunken field.
  edge(ctx, STATUS.x, STATUS.y, STATUS.w, STATUS.h, SHADOW, HI)
  ctx.fillStyle = '#000000'
  ctx.font = `400 27px ${CHROME_FONT}`
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  ctx.fillText(status, STATUS.x + 16, STATUS.y + STATUS.h / 2 + 1)
  ctx.textAlign = 'right'
  ctx.font = `700 27px ${CHROME_FONT}`
  ctx.fillText('→', STATUS.x + STATUS.w - 16, STATUS.y + STATUS.h / 2 + 1)
  ctx.textAlign = 'left'
}

export const STATUS_TEXT = 'Press to meet the crew'

/**
 * The tile until the 3D has its first frame: the window, the empty purple
 * scene and "Now loading…", like the about page while it loads.
 */
export function paintAboutLoading(): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = TILE_W
  canvas.height = TILE_H
  const ctx = canvas.getContext('2d')!
  paintChrome(ctx, STATUS_TEXT)
  paintBackdrop(ctx)
  ctx.fillStyle = '#b9f9ff'
  ctx.font = `700 26px ${CHROME_FONT}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('Now loading…', SCENE.x + SCENE.w / 2, SCENE.y + SCENE.h * 0.42)
  return canvas
}
