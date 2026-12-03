import {
  Abril_Fatface,
  Bagel_Fat_One,
  Bangers,
  Michroma,
  Rammetto_One,
  Rubik_Glitch,
  Tektur,
} from 'next/font/google'

/**
 * One face per resident, for their name on the select, the banner and the
 * homepage's About tile (see `nameStyles.ts`). One weight each, latin only,
 * and never preloaded: the select shows one name at a time, and the tile
 * waits for them. Kept apart from `fonts.ts` so that importing the names
 * (the homepage does, via the tile) doesn't preload the select's own
 * faces on pages that don't show them.
 */

/** Miso: heavy and wide, the flyer's MISO. */
export const nameMiso = Rammetto_One({
  subsets: ['latin'],
  display: 'swap',
  preload: false,
  weight: '400',
  variable: '--font-name-miso',
})

/** Dubz.you: bubbly glossy pink, like "I WANT TO RAVE!". */
export const nameDubz = Bagel_Fat_One({
  subsets: ['latin'],
  display: 'swap',
  preload: false,
  weight: '400',
  variable: '--font-name-dubz',
})

/** Noise Colors: heavy with glitch cuts, in the flyer's rainbow. */
export const nameNoise = Rubik_Glitch({
  subsets: ['latin'],
  display: 'swap',
  preload: false,
  weight: '400',
  variable: '--font-name-noise',
})

/** MC Treasure Irie: a flying superhero's comic-book logo. */
export const nameIrie = Bangers({
  subsets: ['latin'],
  display: 'swap',
  preload: false,
  weight: '400',
  variable: '--font-name-irie',
})

/** Weiky: chrome serif on a pink block, like "moebius". */
export const nameWeiky = Abril_Fatface({
  subsets: ['latin'],
  display: 'swap',
  preload: false,
  weight: '400',
  variable: '--font-name-weiky',
})

/** Visionaer: seventies sci-fi in neon on black, like "Backone" in orbit. */
export const nameVisionaer = Michroma({
  subsets: ['latin'],
  display: 'swap',
  preload: false,
  weight: '400',
  variable: '--font-name-visionaer',
})

/** 6099x: squared techno numerals, like 10 - 10 - 25. */
export const nameDatboi = Tektur({
  subsets: ['latin'],
  display: 'swap',
  preload: false,
  weight: '900',
  variable: '--font-name-datboi',
})
