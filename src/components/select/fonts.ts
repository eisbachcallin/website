import { Chewy, Orbitron } from 'next/font/google'

/**
 * The select's own type, after the 10-10-25 flyer (public/2025-10-10.jpeg).
 * Resident names have their own faces (`nameFonts.ts`); the window chrome
 * uses the system's Tahoma/Verdana.
 *
 * Not preloaded: other pages prefetch /about, and a preload that comes
 * with a prefetched route goes unused there, which the browser warns about.
 */

/** Numbers, stat labels and menu labels: squared techno. */
const techno = Orbitron({
  subsets: ['latin'],
  weight: ['600', '800', '900'],
  variable: '--font-techno',
  preload: false,
})

/** "I WANT TO RAVE!": bubbly. */
const bubbly = Chewy({
  subsets: ['latin'],
  weight: '400',
  variable: '--font-bubbly',
  preload: false,
})

/** Both as CSS variables, for the element that holds the windows. */
export const selectFonts = [techno.variable, bubbly.variable].join(' ')
