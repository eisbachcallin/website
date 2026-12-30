import { Chewy, Orbitron } from 'next/font/google'
import localFont from 'next/font/local'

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

/**
 * Visionaer's alien bio: Noto Sans Cuneiform (OFL), cut down to the 26 signs
 * that `parts.tsx` maps a–z onto, so it weighs 6 KB.
 */
const cuneiform = localFont({
  src: './cuneiform.woff2',
  variable: '--font-cuneiform',
  display: 'block',
  fallback: ['Noto Sans Cuneiform', 'Segoe UI Historic'],
  preload: false,
})

/** All as CSS variables, for the element that holds the windows. */
export const selectFonts = [
  techno.variable,
  bubbly.variable,
  cuneiform.variable,
].join(' ')
