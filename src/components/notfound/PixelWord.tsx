import clsx from 'clsx'

/**
 * A word in chunky pixel letters, as one crisp SVG: a circus-poster riff on
 * the select's flyer names, and no font to load (the 404 ships with every
 * page). Each row of pixels takes the next colour of `rows`, under a one-
 * pixel dark outline and a hard drop shadow. Only the letters it needs.
 */

/** 7 rows each; '#' is ink. Two-pixel strokes. */
// prettier-ignore
const FONT: Record<string, string[]> = {
  N: [
    '##..##',
    '###.##',
    '######',
    '##.###',
    '##..##',
    '##..##',
    '##..##',
  ],
  O: [
    '.####.',
    '##..##',
    '##..##',
    '##..##',
    '##..##',
    '##..##',
    '.####.',
  ],
  B: [
    '#####.',
    '##..##',
    '##..##',
    '#####.',
    '##..##',
    '##..##',
    '#####.',
  ],
  D: [
    '####..',
    '##.##.',
    '##..##',
    '##..##',
    '##..##',
    '##.##.',
    '####..',
  ],
  Y: [
    '##..##',
    '##..##',
    '##..##',
    '.####.',
    '..##..',
    '..##..',
    '..##..',
  ],
  S: [
    '.#####',
    '##....',
    '##....',
    '.####.',
    '....##',
    '....##',
    '#####.',
  ],
  E: [
    '######',
    '##....',
    '##....',
    '#####.',
    '##....',
    '##....',
    '######',
  ],
  L: [
    '##....',
    '##....',
    '##....',
    '##....',
    '##....',
    '##....',
    '######',
  ],
  C: [
    '.#####',
    '##....',
    '##....',
    '##....',
    '##....',
    '##....',
    '.#####',
  ],
  T: [
    '######',
    '..##..',
    '..##..',
    '..##..',
    '..##..',
    '..##..',
    '..##..',
  ],
  '!': [
    '##',
    '##',
    '##',
    '##',
    '##',
    '..',
    '##',
  ],
}

const H = 7

/** The ink cells of `text`, and how wide it runs. */
function cells(text: string) {
  const on = new Set<string>()
  let x = 0
  for (const ch of text) {
    const glyph = FONT[ch]
    if (!glyph) continue
    glyph.forEach((row, y) => {
      for (let i = 0; i < row.length; i++)
        if (row[i] === '#') on.add(`${x + i},${y}`)
    })
    x += glyph[0].length + 1
  }
  return { on, w: Math.max(0, x - 1) }
}

const square = (x: number, y: number) => `M${x} ${y}h1v1h-1z`

/** The rainbow, top to bottom: the clown's stripes. */
export const RAINBOW_ROWS = [
  '#ff3b47',
  '#ff8c1a',
  '#ffd91a',
  '#4fd13d',
  '#27bdf5',
  '#3d63f0',
  '#a44cf0',
]

/** The select's "SELECTED!": cyan up into violet (select.module.css `.num`). */
export const TECHNO_ROWS = [
  '#e3a4ff',
  '#c99cff',
  '#b2a6ff',
  '#9cc4ff',
  '#82dcff',
  '#6cecff',
  '#5ff8ff',
]

export default function PixelWord({
  text,
  rows = RAINBOW_ROWS,
  outline = '#12042a',
  shadow = '#ff3dd2',
  className,
}: {
  text: string
  /** One colour per pixel row, top to bottom (7). */
  rows?: string[]
  outline?: string
  shadow?: string
  className?: string
}) {
  const { on, w } = cells(text)
  // The outline: every cell next to (or on) an ink cell.
  const ring = new Set<string>()
  for (const key of on) {
    const [x, y] = key.split(',').map(Number)
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) ring.add(`${x + dx},${y + dy}`)
  }
  let edge = ''
  for (const key of ring) {
    const [x, y] = key.split(',').map(Number)
    edge += square(x, y)
  }
  const fill = rows.map(() => '')
  for (const key of on) {
    const [x, y] = key.split(',').map(Number)
    fill[y] += square(x, y)
  }
  return (
    <svg
      aria-hidden
      viewBox={`-1 -1 ${w + 3} ${H + 3}`}
      shapeRendering='crispEdges'
      className={clsx('block h-auto overflow-visible', className)}
    >
      <path d={edge} fill={shadow} transform='translate(1 1)' />
      <path d={edge} fill={outline} />
      {fill.map((d, y) => d && <path key={y} d={d} fill={rows[y]} />)}
    </svg>
  )
}
