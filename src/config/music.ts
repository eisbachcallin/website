import type { BuddyId } from '@/components/select/types'

/**
 * The site's soundtracks: short loops in public/audio, played by the music
 * engine (src/lib/audio.ts), which fetches and decodes each one only when
 * it's first needed.
 *
 * To add a track: put the file in public/audio (stereo AAC in .m4a plays
 * everywhere), add it here, and give it to someone below. `frames`,
 * `priming` and `remainder` come from macOS `afinfo <file>` ("N valid
 * frames + P priming + R remainder"): with them the loop skips the
 * encoder's silent edges and wraps around without a gap, whether or not a
 * browser trims them while decoding. Leave them out and it loops the whole
 * decoded file.
 */
export interface Track {
  src: string
  /** Shown nowhere yet; handy in the debug hook. */
  title: string
  /** Sample rate of the file. */
  rate: number
  /** The music itself, in frames at `rate`. */
  frames?: number
  /** Encoder delay before the music (frames at `rate`). */
  priming?: number
  /** Padding after the music (frames at `rate`). */
  remainder?: number
  /**
   * Evens out loudness between tracks: 0–1, on top of the engine's 50 %
   * ceiling (never above 1, so nothing can get louder than the ceiling).
   */
  trim: number
}

export const TRACKS = {
  feel2: {
    src: '/audio/feel2.m4a',
    title: 'Feel 2',
    rate: 44100,
    frames: 2107605,
    priming: 1125,
    remainder: 710,
    trim: 1,
  },
  breathe: {
    src: '/audio/breathe.m4a',
    title: 'Breathe',
    rate: 44100,
    frames: 1768023,
    priming: 1803,
    remainder: 670,
    trim: 1,
  },
  boom: {
    src: '/audio/boom.m4a',
    title: 'Boom',
    rate: 44100,
    frames: 1250986,
    priming: 2022,
    remainder: 368,
    trim: 1,
  },
} as const satisfies Record<string, Track>

export type TrackId = keyof typeof TRACKS

export const isTrackId = (id: string): id is TrackId =>
  Object.hasOwn(TRACKS, id)

/**
 * Everyone's own loop: plays while they're the visitor's buddy, and on the
 * homepage's About tile while it shows them. (Most share "Breathe" for now,
 * while we test.)
 */
export const CHARACTER_TRACKS: Record<BuddyId, TrackId> = {
  datboi: 'feel2',
  miso: 'breathe',
  turdbaby: 'breathe',
  noisecolors: 'breathe',
  treasureirie: 'breathe',
  weiky: 'breathe',
  visionaer: 'breathe',
  // The secret 404 clown.
  nobody: 'boom',
}

/** The "I WANT TO RAVE!" window on /about (while hovered; a tap on touch screens). */
export const RAVE_TRACK: TrackId = 'breathe'

/** A character's loop (null for an unknown id). */
export function trackFor(id: string): TrackId | null {
  return Object.hasOwn(CHARACTER_TRACKS, id)
    ? CHARACTER_TRACKS[id as BuddyId]
    : null
}
