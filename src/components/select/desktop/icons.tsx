import { useId } from 'react'

/**
 * The about desktop's icons, also used by the wall's markers
 * (gallery/Gallery.tsx): 24×24 pixel art drawn at 48px, so two CSS pixels
 * per dot stay crisp at any whole device pixel ratio. Each picture is rows
 * of palette letters ('.' is clear), turned into one SVG path per colour.
 */

const PALETTE: Record<string, string> = {
  k: '#0a0a0a',
  w: '#ffffff',
  l: '#dfdfdf',
  g: '#c0c0c0',
  d: '#808080',
  e: '#3b3b46',
  n: '#000080',
  b: '#1084d0',
  p: '#2a0761',
  L: '#4b1c9e',
  u: '#3a1080',
  m: '#ff4fd8',
  M: '#c64bff',
  c: '#5ff2ff',
  s: '#ffd8a8',
  y: '#ffe14d',
  o: '#ff8a1f',
  R: '#d9481a',
  Y: '#ffc07a',
  G: '#3fae4a',
  D: '#1d6b2a',
  B: '#2f5bff',
  N: '#1a36c4',
  P: '#ffc6e6',
  W: '#e8eeff',
}

const ART = {
  /** Residents.exe: a little window on the select's purple stage, a figure in the spotlight. */
  residents: [
    '........................',
    'wwwwwwwwwwwwwwwwwwwwwwwk',
    'wgggggggggggggggggggggdk',
    'wgnnnnnnnnnbbbbbbbwwdgdk',
    'wgnwwwwwnnnbbbbbbbwgdgdk',
    'wgnnnnnnnnnbbbbbbbdddgdk',
    'wgggggggggggggggggggggdk',
    'wgpppppppLLLLLpppppppgdk',
    'wgppppppLLLLLLLppppppgdk',
    'wgppppppLLsssLLppppppgdk',
    'wgpppppLLLsssLLLpppppgdk',
    'wgppppLLLmmmmmLLLppppgdk',
    'wgppppLLmLmmmLmLLppppgdk',
    'wgpppLLLmLmmmLmLLLpppgdk',
    'wgpppLLLsLmmmLsLLLpppgdk',
    'wgppLLLLLLcLcLLLLLLppgdk',
    'wgppLLLLLLcLcLLLLLLppgdk',
    'wguuuuuuukkukkuuuuuuugdk',
    'wguuuummmmmmmmmmmuuuugdk',
    'wguuuuuuuuuuuuuuuuuuugdk',
    'wguuuuuuuuuuuuuuuuuuugdk',
    'wgggggggggggggggggggggdk',
    'wddddddddddddddddddddddk',
    'kkkkkkkkkkkkkkkkkkkkkkkk',
  ],
  /** Rave.exe: a speaker and its sound waves. */
  rave: [
    '........................',
    '........................',
    '.kkkkkkkkkkkkk..........',
    '.kdddddddddddk..........',
    '.kdeeeekeeeeek....cc....',
    '.kdeekkdkkeeek.....c....',
    '.kdeekdwdkeeek..MM.cc...',
    '.kdeekdwdkeeekm..M..c...',
    '.kdeekkdkkeeekmm.MM.c...',
    '.kdeeeekeeeeek.m..M.cc..',
    '.kdeeekkkeeeek.m..M..c..',
    '.kdekkgggkkeek.m..M..c..',
    '.kdkggdddggkek.m..M..c..',
    '.kdkglddddgkek.m..M..c..',
    '.kkgddwkkddgkk.m..M.cc..',
    '.kkgddkkkddgkkmm.MM.c...',
    '.kkgddkkkddgkkm..M..c...',
    '.kdkgdddddgkek..MM.cc...',
    '.kdkggdddggkek.....c....',
    '.kdekkgggkkeek....cc....',
    '.kdeeekkkeeeek..........',
    '.kdeeeeeeeeeek..........',
    '.kkkkkkkkkkkkk..........',
    '........................',
  ],
  /** Gallery: a stack of flyers. */
  gallery: [
    '........................',
    '..........kkkkkkkkkkkkk.',
    '..........kBBBBBBBBBBBk.',
    '......kkkkkkkkkkkkkBBBk.',
    '......kPPPPPPPPPPPkwBBk.',
    '......kPPPPPPPPPPPkBBBk.',
    '.kkkkkkkkkkkkkkmPPkBBBk.',
    '.kwwwwwwwwwwwwkmPPkBBBk.',
    '.kwppppppyyppwkPPPkBBBk.',
    '.kwwppppyyyypwkPPPkBBBk.',
    '.kwpppppyyyypwkPPPkBBBk.',
    '.kwpppwppyyppwkPPPkBBBk.',
    '.kwpppmmpppppwkPPPkBBBk.',
    '.kwpcmmmmpmmpwkPPPkBBBk.',
    '.kwpmmmmmmmmmwkPPPkBBBk.',
    '.kwmmmmmmmmmmwkPPPkBBBk.',
    '.kwwwwwwwwwwwwkPPPkBBBk.',
    '.kwkkkkkkkkkkwkPPPkkkkk.',
    '.kwkkkkkkkkkkwkPPPk.....',
    '.kwwwwwwwwwwwwkPPPk.....',
    '.kwdddddddwwwwkkkkk.....',
    '.kwdddddddddwwk.........',
    '.kwwwwwwwwwwwwk.........',
    '.kkkkkkkkkkkkkk.........',
  ],
  /** Camp: a tent under the moon, a flag on top. */
  camp: [
    '............kmmmm.......',
    '........c...kmmm........',
    '..y.........kmm.........',
    '.yy.........k.......c...',
    '.yy.........k...........',
    '.yyy.......kk...........',
    '..yyyy....kYRk..........',
    '..........kYRk..........',
    '.........koYRRk.........',
    '........kooYRRRk.....c..',
    '.......koooYRRRRk.......',
    '.......koooonRRRk.......',
    '......koooonnRRRRk......',
    '.....kooooYnnRRRRRk.....',
    '.....koooYnnnnRRRRk.....',
    '....kooooYnnnnRRRRRk....',
    '...kooooYnnnnnnRRRRRk...',
    '..koooooYnnnnnnRRRRRRk..',
    '..kooooYnnnnnnnnRRRRRk..',
    '.kGooooYnnnnnnnnRRRRGRk.',
    'kGooGoYkkkkkkkkkkRRGRRGk',
    'GGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGG',
    'DDDDDDDDDDDDDDDDDDDDDDDD',
  ],
  /** What's next: a pot on the boil, someone peeking out under the lid. */
  pot: [
    '...........d............',
    '.......d....d.....d.....',
    '........d...d....d......',
    '........d..d.....d......',
    '..........kkkk..........',
    '..........kwgk..........',
    '.......kkkkkkkkkk.......',
    '....kkwwllllllllggkk....',
    '.kggggggggggggggggggggk.',
    '..kkkkkkkkkkkkkkkkkkkk..',
    '..keeewwwweeeewwwweeek..',
    '..keewwwwwweewwwwwweek..',
    '..keewwkkwweewwkkwweek..',
    '..keewwkkwweewwkkwweek..',
    '.kWWWWWWWWWWWWWWWWWWWWk.',
    'kkkBwwBBBBBBBBBBBBBBNkkk',
    'k.kBwBBBBBBBBBBBBBBNNk.k',
    'kkkBwBBBBBBBBBBBBBBNNkkk',
    '..kBBBBBBBBBBBBBBBBNNk..',
    '..kBBBBBBBBBBBBBBBBNNk..',
    '...kBBBBBBBBBBBBBBNNk...',
    '....kkkkkkkkkkkkkkkk....',
    '.....R.o..oRRo..o.R.....',
    '....oyyo.oyyyyo.oyyo....',
  ],
} satisfies Record<string, readonly string[]>

export type IconName = keyof typeof ART

interface Picture {
  layers: { fill: string; d: string }[]
  /** Every dot, for the selection's dither. */
  all: string
}

function paint(rows: readonly string[]): Picture {
  const byColour = new Map<string, string>()
  let all = ''
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length;) {
      const c = row[x]
      let end = x + 1
      while (end < row.length && row[end] === c) end++
      if (c !== '.') {
        const run = `M${x} ${y}h${end - x}v1h${x - end}z`
        byColour.set(c, (byColour.get(c) ?? '') + run)
        all += run
      }
      x = end
    }
  })
  return {
    layers: [...byColour].map(([c, d]) => ({ fill: PALETTE[c], d })),
    all,
  }
}

const PICTURES = Object.fromEntries(
  Object.entries(ART).map(([name, rows]) => [name, paint(rows)]),
) as Record<IconName, Picture>

/**
 * One desktop icon picture. Selected (the parent's `data-selected`), it
 * gets the classic navy dither over it (win98.module.css shows it).
 */
export function PixelIcon({
  name,
  className,
}: {
  name: IconName
  className?: string
}) {
  // A valid url(#…) reference whatever React's id looks like.
  const dither = `dither-${useId().replace(/[^\w-]/g, '')}`
  const picture = PICTURES[name]
  return (
    <svg
      aria-hidden
      viewBox='0 0 24 24'
      width={48}
      height={48}
      shapeRendering='crispEdges'
      className={className}
    >
      <defs>
        <pattern id={dither} width='2' height='2' patternUnits='userSpaceOnUse'>
          <rect width='1' height='1' fill='#000080' />
          <rect x='1' y='1' width='1' height='1' fill='#000080' />
        </pattern>
      </defs>
      {picture.layers.map((layer) => (
        <path key={layer.fill} d={layer.d} fill={layer.fill} />
      ))}
      <path d={picture.all} fill={`url(#${dither})`} data-dither='' />
    </svg>
  )
}
