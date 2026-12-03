/**
 * The non-flyer tiles on the wall (about, camp, "what's next"), painted on a
 * canvas in the site's CI so they can live in the WebGL gallery like posters.
 */

import { optimizedUrl } from './textures'

export type SpecialKind = 'about' | 'camp' | 'teaser'

interface Palette {
  paper: string
  surface: string
  ink: string
  muted: string
  accent: string
  onAccent: string
  frame: string
}

const W = 640
const H = Math.round(W * Math.SQRT2)

function readPalette(): Palette {
  const css = getComputedStyle(document.documentElement)
  const c = (name: string) =>
    `rgb(${css.getPropertyValue(`--c-${name}`).trim() || '0 0 0'})`
  return {
    paper: c('paper'),
    surface: c('surface'),
    ink: c('ink'),
    muted: c('muted'),
    accent: c('accent'),
    onAccent: c('on-accent'),
    frame: c('frame'),
  }
}

async function loadImage(src: string, width: number) {
  const img = new Image()
  img.decoding = 'async'
  img.src = optimizedUrl(src, width)
  await img.decode()
  return img
}

function cover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight)
  const sw = w / scale
  const sh = h / scale
  const sx = (img.naturalWidth - sw) / 2
  const sy = (img.naturalHeight - sh) / 2
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h)
}

function sticker(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  angle: number,
  bg: string,
  fg: string,
  font: string,
) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.font = `600 30px ${font}`
  const w = ctx.measureText(text).width + 44
  const h = 56
  ctx.fillStyle = bg
  ctx.beginPath()
  ctx.roundRect(-w / 2, -h / 2, w, h, h / 2)
  ctx.fill()
  ctx.fillStyle = fg
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, 0, 2)
  ctx.restore()
}

function lines(
  ctx: CanvasRenderingContext2D,
  text: string[],
  x: number,
  y: number,
  lineHeight: number,
) {
  text.forEach((line, i) => ctx.fillText(line, x, y + i * lineHeight))
}

/** Paint one special tile. Fonts and theme colours are read from the page. */
export async function paintSpecial(
  kind: SpecialKind,
  image?: string,
): Promise<HTMLCanvasElement> {
  const font = getComputedStyle(document.body).fontFamily
  await Promise.all([
    document.fonts.load(`800 80px ${font}`),
    document.fonts.load(`500 30px ${font}`),
  ]).catch(() => {})
  const p = readPalette()
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!
  ctx.textBaseline = 'alphabetic'
  const photo = image ? await loadImage(image, 640).catch(() => null) : null
  const photoH = Math.round(H * 0.6)

  if (kind === 'about') {
    ctx.fillStyle = p.surface
    ctx.fillRect(0, 0, W, H)
    if (photo) cover(ctx, photo, 0, 0, W, photoH)
    sticker(
      ctx,
      'since 2010',
      170,
      photoH - 4,
      -0.1,
      p.accent,
      p.onAccent,
      font,
    )
    ctx.fillStyle = p.ink
    ctx.font = `800 104px ${font}`
    ctx.fillText('About us', 44, photoH + 150)
    ctx.fillStyle = p.muted
    ctx.font = `500 32px ${font}`
    lines(
      ctx,
      [
        'The crew, the residents',
        `and ${new Date().getFullYear() - 2010} years of bass.`,
      ],
      46,
      photoH + 210,
      42,
    )
    ctx.fillStyle = p.accent
    ctx.font = `700 64px ${font}`
    ctx.textAlign = 'right'
    ctx.fillText('→', W - 40, H - 44)
  } else if (kind === 'camp') {
    ctx.fillStyle = p.ink
    ctx.fillRect(0, 0, W, H)
    if (photo) cover(ctx, photo, 0, 0, W, photoH)
    sticker(
      ctx,
      'invite only',
      W - 170,
      photoH - 4,
      0.09,
      p.accent,
      p.onAccent,
      font,
    )
    ctx.fillStyle = p.paper
    ctx.font = `800 120px ${font}`
    ctx.fillText('Camp', 44, photoH + 156)
    ctx.globalAlpha = 0.7
    ctx.font = `500 32px ${font}`
    lines(
      ctx,
      ['A weekend in the woods', 'with our favourite people.'],
      46,
      photoH + 216,
      42,
    )
    ctx.globalAlpha = 1
    ctx.fillStyle = p.accent
    ctx.font = `700 64px ${font}`
    ctx.textAlign = 'right'
    ctx.fillText('→', W - 40, H - 44)
  } else {
    // "What's next": the googly eyes are drawn on top by the shader.
    ctx.fillStyle = p.accent
    ctx.fillRect(0, 0, W, H)
    ctx.fillStyle = p.onAccent
    ctx.globalAlpha = 0.85
    ctx.font = `600 30px ${font}`
    ctx.fillText('next party', 44, 74)
    ctx.textAlign = 'right'
    ctx.fillText('✦ ✦', W - 44, 74)
    ctx.textAlign = 'left'
    ctx.globalAlpha = 1
    ctx.font = `800 92px ${font}`
    lines(ctx, ['We’re cooking', 'something'], 44, H - 210, 96)
    ctx.globalAlpha = 0.85
    ctx.font = `500 30px ${font}`
    ctx.fillText('stay tuned · @eisbachcallin', 46, H - 54)
    ctx.globalAlpha = 1
  }
  return canvas
}
