import clsx from 'clsx'

/** A 1-bit bitmap ('#' = ink) as one SVG path of unit squares. */
function bitmap(rows: string[]) {
  let d = ''
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (row[x] === '#') d += `M${x} ${y}h1v1h-1z`
    }
  })
  return { d, w: rows[0].length, h: rows.length }
}

/** The classic caption-button glyphs, drawn pixel by pixel. */
const GLYPHS = {
  close: bitmap([
    '##......##',
    '.##....##.',
    '..##..##..',
    '...####...',
    '....##....',
    '...####...',
    '..##..##..',
    '.##....##.',
    '##......##',
  ]),
  minimize: bitmap([
    '..........',
    '..........',
    '..........',
    '..........',
    '..........',
    '..........',
    '..........',
    '.#######..',
    '.#######..',
  ]),
  maximize: bitmap([
    '##########',
    '##########',
    '#........#',
    '#........#',
    '#........#',
    '#........#',
    '#........#',
    '#........#',
    '##########',
  ]),
  restore: bitmap([
    '...#######',
    '...#######',
    '...#.....#',
    '#######..#',
    '#######..#',
    '#.....####',
    '#.....#...',
    '#.....#...',
    '#######...',
  ]),
  /** A speaker and its sound waves (the buddy's mute button, sound on). */
  speaker: bitmap([
    '....#......',
    '...##...#..',
    '..###.#..#.',
    '#####..#..#',
    '#####..#..#',
    '#####..#..#',
    '..###.#..#.',
    '...##...#..',
    '....#......',
  ]),
  /** The speaker, crossed out (muted). */
  speakerMuted: bitmap([
    '....#......',
    '...##......',
    '..###.#...#',
    '#####..#.#.',
    '#####...#..',
    '#####..#.#.',
    '..###.#...#',
    '...##......',
    '....#......',
  ]),
}

export type GlyphName = keyof typeof GLYPHS

export function Glyph({
  name,
  className,
}: {
  name: GlyphName
  className?: string
}) {
  const g = GLYPHS[name]
  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${g.w} ${g.h}`}
      width={g.w}
      height={g.h}
      shapeRendering='crispEdges'
      className={clsx('block fill-current', className)}
    >
      <path d={g.d} />
    </svg>
  )
}
