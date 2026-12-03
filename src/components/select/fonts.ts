import { Chewy, Orbitron } from 'next/font/google'
import {
  nameDatboi,
  nameDubz,
  nameIrie,
  nameMiso,
  nameNoise,
  nameVisionaer,
  nameWeiky,
} from './nameFonts'

/**
 * The select's type, after the 10-10-25 flyer (public/2025-10-10.jpeg),
 * whose names are each set differently: a heavy, wide violet-to-magenta
 * face with a bevel (DUBZLINGER, MISO), squared techno numbers in cyan and
 * violet (10 - 10 - 25), chrome serif on a pink block (moebius), a glowing
 * script on black (Backone) and bubbly glossy pink (I WANT TO RAVE!).
 * Every resident gets a face of their own (`nameFonts.ts`, set by
 * `nameStyles.ts`); the window chrome uses the system's Tahoma/Verdana, no
 * font.
 *
 * Only the about page imports this module, so only it preloads these two.
 * The name faces live apart, not preloaded, because the homepage's About
 * tile imports them too.
 */

/** Numbers, stat labels and menu labels: squared techno. */
export const techno = Orbitron({
  subsets: ['latin'],
  weight: ['600', '800', '900'],
  variable: '--font-techno',
})

/** "I WANT TO RAVE!": bubbly. */
export const bubbly = Chewy({
  subsets: ['latin'],
  weight: '400',
  variable: '--font-bubbly',
})

/** All of the above as CSS variables, for the element that holds the windows. */
export const selectFonts = [
  techno.variable,
  bubbly.variable,
  nameMiso.variable,
  nameDubz.variable,
  nameNoise.variable,
  nameIrie.variable,
  nameWeiky.variable,
  nameVisionaer.variable,
  nameDatboi.variable,
].join(' ')
