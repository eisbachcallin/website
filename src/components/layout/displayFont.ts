import { Inter } from 'next/font/google'

/**
 * Titles (`font-display`): Inter, set tight. With its optical size axis,
 * big headlines get Inter's display cut on their own (font-optical-sizing).
 *
 * The preloaded copy, for the pages with titles: only they import this
 * module (the about and camp pages, an event's info column in
 * EventStage.tsx), so only they preload it, and each puts
 * `displayFont.variable` on an element around its titles. The root layout
 * keeps a copy that isn't preloaded for anywhere else (the 404: Next
 * preloads the root not-found's fonts on every route, the wall included).
 */
export const displayFont = Inter({
  subsets: ['latin'],
  axes: ['opsz'],
  display: 'swap',
  variable: '--font-display',
})
