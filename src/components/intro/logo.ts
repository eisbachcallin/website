/**
 * Shared numbers for the first-load intro: the logo outline (same paths as
 * src/assets/Logo.tsx, viewBox 0 0 256 256) and the 3D set-up, so the flat
 * CSS logo and the three.js model line up exactly when one hands over to the
 * other, and the timeline of its three acts.
 */

export const LOGO_PATHS: { d: string; evenOdd?: boolean }[] = [
  {
    d: 'M167.458 127.229L163.724 128.669C161.568 129.7 159.208 130.236 156.818 130.236C154.427 130.236 152.067 129.7 149.911 128.669C146.173 125.986 143.122 122.46 141.004 118.375C137.732 112.501 133.106 107.491 127.511 103.762C122.188 101.081 116.222 99.9408 110.285 100.468C104.349 100.996 98.6777 103.171 93.9109 106.749L92.1509 108.029L96.4709 128.829L100.151 127.442C102.291 126.388 104.645 125.84 107.031 125.84C109.417 125.84 111.771 126.388 113.911 127.442C117.635 130.066 120.701 133.516 122.871 137.522C126.185 143.403 130.869 148.397 136.524 152.082C140.672 154.478 145.388 155.712 150.178 155.655C157.343 155.678 164.336 153.459 170.178 149.309L171.938 148.029L167.458 127.229Z',
  },
  {
    d: 'M188.151 67.4719C172.724 52.1403 151.468 42.6667 128 42.6667C80.8717 42.6667 42.6667 80.8717 42.6667 128C42.6667 175.039 80.7276 213.189 127.733 213.333V181.333C98.4008 181.189 74.6667 157.366 74.6667 128C74.6667 98.5448 98.5448 74.6667 128 74.6667C142.632 74.6667 155.887 80.5587 165.523 90.0995L188.151 67.4719Z',
  },
  {
    d: 'M128 234.667C186.91 234.667 234.667 186.91 234.667 128C234.667 69.0896 186.91 21.3333 128 21.3333C69.0896 21.3333 21.3333 69.0896 21.3333 128C21.3333 186.91 69.0896 234.667 128 234.667ZM128 256C198.692 256 256 198.692 256 128C256 57.3076 198.692 0 128 0C57.3076 0 0 57.3076 0 128C0 198.692 57.3076 256 128 256Z',
    evenOdd: true,
  },
]

/** Logo size in its own units (the SVG viewBox). */
export const LOGO_SIZE = 256
/** Extrusion depth in logo units: about a tenth of the logo, just enough to read as solid. */
export const DEPTH = 24
/** Camera elevation in degrees: looking down on the logo, almost isometric. */
export const TILT = 26
/** The stage (canvas) is this many logo units wide, leaving room for the spin. */
export const STAGE_UNITS = 290
/** Wireframe colour. */
export const NEON = '#39ff14'

/** Act 1, the spin: one full turn at a constant speed. */
export const SPIN_MS = 1000
/**
 * On the homepage, if the gallery isn't ready when the spin ends, the logo
 * rests on its last pose for up to this long so the outlines can land on the
 * real posters; everything after shifts back by the wait.
 */
export const GALLERY_WAIT_MS = 500
/**
 * Act 2: the logo glitches out. On the homepage the poster outlines flash in
 * meanwhile, all at once and glitching, then hold solid until act 3; other
 * pages go to act 3 as soon as the logo is gone.
 */
export const LOGO_OUT_MS = 180
export const FLASH_MS = 170
export const FLASH_HOLD_MS = 170
/**
 * Act 3 then starts: 'leave' lets the gallery pop in while the purple is
 * wiped away from the centre, pinned to the posters' pop-in (so it has no
 * fixed length; without the gallery it has its own, see wipe.ts); once it's
 * through, the outlines glitch out.
 */
export const OUTLINE_OUT_MS = 150
/** Skipping: the wipe runs this much faster and the neon glitches out at once. */
export const SKIP_RATE = 2.5
export const SKIP_OUT_MS = 150
