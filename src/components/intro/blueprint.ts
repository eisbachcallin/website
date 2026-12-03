/**
 * The intro's second act, on a plain 2D canvas (so it works without WebGL):
 * the grid's own lines draw in from the screen's edges like a blueprint,
 * crossing each other; then the parts that aren't poster edges fade, leaving
 * the poster outlines right where the gallery's posters will pop in. When the
 * page has shown, the neon glitches out.
 */

import { EDGE_FADE_MS, LINE_DRAW_MS, LINE_SPREAD_MS, NEON } from './logo'
import { hash, type Pt, type Wall } from './wall'

export interface Blueprint {
  /** Sizes the canvas and takes the wall's lines and outlines. */
  setWall(wall: Wall, width: number, height: number): void
  /**
   * Draws `t` ms into the act. `out` (0…1) is how far the neon has glitched
   * out; `clock` is any running time in ms, to step the glitch.
   */
  render(t: number, out: number, clock: number): void
  dispose(): void
}

interface Line {
  /** From the edge it draws in from to the opposite one. */
  pts: Pt[]
  /** Length along the line up to each point. */
  run: number[]
  /** When it starts drawing, ms into the act. */
  start: number
}

const LINE_WIDTH = 2
/** The pen tip, a touch whiter than the lines. */
const TIP = '#d6ffcc'
/** The glitch re-rolls this often. */
const STEP_MS = 35

const clamp01 = (v: number) => Math.min(Math.max(v, 0), 1)
const easeInOutQuad = (t: number) =>
  t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2

/** All lines are down by then; the edge-only fade follows. */
export const LINES_DRAWN_MS = LINE_SPREAD_MS + LINE_DRAW_MS

/** Returns null when the 2D canvas isn't there. */
export function createBlueprint(canvas: HTMLCanvasElement): Blueprint | null {
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  let lines: Line[] = []
  let outlines: Pt[][] = []
  let dpr = 1

  /** Per item: off for a moment as the glitch takes it, and sometimes slipped sideways. */
  const glitch = (i: number, step: number, out: number) => {
    if (out <= 0) return 0
    if (hash(i, step) < out) return null
    return hash(i, step + 5000) < 0.3
      ? (hash(i, step + 9000) * 2 - 1) * (6 + 18 * out)
      : 0
  }

  return {
    setWall(wall, width, height) {
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      const [ox, oy] = wall.origin

      lines = []
      for (const axis of ['h', 'v'] as const) {
        // Where each line crosses the centre's column (h) or row (v).
        const placed = wall.lines
          .filter((l) => l.axis === axis)
          .map((l) => {
            let best = Infinity
            let off = 0
            for (const [x, y] of l.pts) {
              const along = axis === 'h' ? Math.abs(x - ox) : Math.abs(y - oy)
              if (along < best) {
                best = along
                off = axis === 'h' ? y - oy : x - ox
              }
            }
            return { pts: l.pts, off }
          })
          .sort((a, b) => a.off - b.off)
        const far = Math.max(1, ...placed.map((l) => Math.abs(l.off)))
        placed.forEach(({ pts, off }, i) => {
          // Left→right / top→bottom, then every other one from the far side.
          const k = axis === 'h' ? 0 : 1
          let p = pts[0][k] <= pts[pts.length - 1][k] ? pts : [...pts].reverse()
          if (i % 2) p = [...p].reverse()
          const run = [0]
          for (let j = 1; j < p.length; j++) {
            run.push(
              run[j - 1] +
                Math.hypot(p[j][0] - p[j - 1][0], p[j][1] - p[j - 1][1]),
            )
          }
          // Central lines a little first, with some shuffle so they cross.
          const start =
            LINE_SPREAD_MS *
            (0.55 * (Math.abs(off) / far) + 0.45 * hash(i, k ? 23 : 11))
          lines.push({ pts: p, run, start })
        })
      }
      outlines = wall.quads.map((q) => q.pts)
    },

    render(t, out, clock) {
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      if (out >= 1) return
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.lineWidth = LINE_WIDTH
      ctx.lineJoin = 'round'
      ctx.lineCap = 'round'
      ctx.strokeStyle = NEON
      ctx.fillStyle = TIP
      const step = Math.floor(clock / STEP_MS)
      const fade = 1 - 0.4 * out

      // The construction lines: drawn in, then faded where they aren't
      // poster edges (the outlines below stay put on top of them).
      const guide = 1 - clamp01((t - LINES_DRAWN_MS) / EDGE_FADE_MS)
      if (guide > 0) {
        lines.forEach((line, i) => {
          const p = easeInOutQuad(clamp01((t - line.start) / LINE_DRAW_MS))
          const dx = glitch(i, step, out)
          if (p <= 0 || dx === null) return
          const { pts, run } = line
          const target = p * run[run.length - 1]
          ctx.globalAlpha = guide * fade
          ctx.beginPath()
          ctx.moveTo(pts[0][0] + dx, pts[0][1])
          let tip = pts[0]
          for (let j = 1; j < pts.length; j++) {
            if (run[j] >= target) {
              const seg = run[j] - run[j - 1]
              const f = seg > 0 ? (target - run[j - 1]) / seg : 1
              tip = [
                pts[j - 1][0] + (pts[j][0] - pts[j - 1][0]) * f,
                pts[j - 1][1] + (pts[j][1] - pts[j - 1][1]) * f,
              ]
              ctx.lineTo(tip[0] + dx, tip[1])
              break
            }
            ctx.lineTo(pts[j][0] + dx, pts[j][1])
          }
          ctx.stroke()
          if (p < 1 && out <= 0) {
            ctx.beginPath()
            ctx.arc(tip[0], tip[1], 2.6, 0, 2 * Math.PI)
            ctx.fill()
          }
        })
      }

      // The poster outlines: what's left once the lines are down.
      if (t >= LINES_DRAWN_MS) {
        outlines.forEach((pts, i) => {
          const dx = glitch(i + 1000, step, out)
          if (dx === null) return
          ctx.globalAlpha = fade
          ctx.beginPath()
          pts.forEach(([x, y], j) =>
            j ? ctx.lineTo(x + dx, y) : ctx.moveTo(x + dx, y),
          )
          ctx.closePath()
          ctx.stroke()
        })
      }
      ctx.globalAlpha = 1
    },

    dispose() {
      lines = []
      outlines = []
      canvas.width = 0
      canvas.height = 0
    },
  }
}
