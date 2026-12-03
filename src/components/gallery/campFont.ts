import { Monoton } from 'next/font/google'

/**
 * The Camp tile's word, set like a resident's name (see
 * `select/nameStyles.ts`): its own display face with a gradient fill and a
 * glow, here Monoton, the retro neon-tube letters, lit pink to periwinkle
 * like the alien sign it sits under. One weight, latin only, never
 * preloaded: only the gallery's canvas uses it, and it waits for it.
 */
export const campFont = Monoton({
  subsets: ['latin'],
  display: 'swap',
  preload: false,
  weight: '400',
})

const font = (px: number) => `400 ${px}px ${campFont.style.fontFamily}`

/** Top to bottom of the letters (0 cap top, 1 baseline): hot white into pink and the sign's blue. */
const FILL: [number, string][] = [
  [0.08, '#fff4fd'],
  [0.42, '#ff9cec'],
  [0.7, '#ff5ad9'],
  [1, '#a8b2ff'],
]

/** Glows, widest first, in em: the sign's violet haze, magenta, a white-hot core. */
const GLOWS: [number, string][] = [
  [0.5, '#7a2bff'],
  [0.22, '#ff3cd6'],
  [0.05, '#ffd6f8'],
]

/**
 * Resolves once the face has loaded, so the canvas draws the real thing.
 * Never rejects: after `timeoutMs` it resolves anyway and the fallback has
 * to do.
 */
export function campFontReady(timeoutMs = 4000): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) {
    return Promise.resolve()
  }
  return Promise.race([
    document.fonts
      .load(font(64), 'Camp')
      .then(() => undefined)
      .catch(() => undefined),
    new Promise<void>((resolve) => setTimeout(resolve, timeoutMs)),
  ])
}

/**
 * Draws `text` centred on `x` with its baseline at `y`, at the size that
 * fits `maxW` (at most `px`). `await campFontReady()` first.
 */
export function drawCampWord(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  px: number,
  maxW: number,
) {
  ctx.save()
  ctx.font = font(px)
  const w = ctx.measureText(text).width
  if (w > maxW) {
    px *= maxW / w
    ctx.font = font(px)
  }
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  const m = ctx.measureText(text)
  const top = y - (m.actualBoundingBoxAscent || px * 0.72)
  // Glows of the letters alone (as CSS text-shadow): draw them far off to
  // the side and only their shadow here.
  const far = 10000
  for (const [blur, colour] of GLOWS) {
    ctx.save()
    ctx.shadowColor = colour
    ctx.shadowBlur = blur * px
    ctx.shadowOffsetX = far
    ctx.fillStyle = colour
    ctx.fillText(text, x - far, y)
    ctx.restore()
  }
  const g = ctx.createLinearGradient(0, top, 0, y)
  for (const [at, colour] of FILL) g.addColorStop(at, colour)
  ctx.fillStyle = g
  ctx.fillText(text, x, y)
  ctx.restore()
}
