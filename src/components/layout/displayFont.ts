import { Inter } from 'next/font/google'

/**
 * Titles (`font-display`): Inter with its optical size axis, so big headlines
 * get the display cut. Only the pages with titles import this module (about,
 * camp, an event's info column in EventStage.tsx); each puts
 * `displayFont.variable` on an element around its titles. The root layout
 * keeps its own copy for the 404.
 */
export const displayFont = Inter({
  subsets: ['latin'],
  axes: ['opsz'],
  display: 'swap',
  variable: '--font-display',
  // Not preloaded: a preload is also emitted for prefetched routes, where it
  // goes unused and the browser warns. Swap plus Next's metric-matched
  // fallback keeps the switch invisible.
  preload: false,
})
