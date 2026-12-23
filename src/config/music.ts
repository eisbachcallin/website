import type { BuddyId } from '@/components/select/types'

/**
 * A loop in public/audio, played by src/lib/audio.ts (fetched and decoded on
 * first use). Stereo AAC in .m4a plays in every browser.
 *
 * `frames`, `priming` and `remainder` come from macOS `afinfo <file>`
 * ("N valid frames + P priming + R remainder"). They let the loop skip the
 * encoder's silent edges and wrap without a gap, whether or not the browser
 * trims them while decoding. Without them the whole decoded file loops.
 */
export interface Track {
  src: string
  /** Sample rate of the file. */
  rate: number
  /** The music itself, in frames at `rate`. */
  frames?: number
  /** Encoder delay before the music (frames at `rate`). */
  priming?: number
  /** Padding after the music (frames at `rate`). */
  remainder?: number
  /** Loudness trim between tracks, 0–1, applied under the engine's 50 % ceiling. */
  trim: number
}

export const TRACKS = {
  feel2: {
    src: '/audio/feel2.m4a',
    rate: 44100,
    frames: 2107605,
    priming: 1125,
    remainder: 710,
    trim: 1,
  },
  breathe: {
    src: '/audio/breathe.m4a',
    rate: 44100,
    frames: 1768023,
    priming: 1803,
    remainder: 670,
    trim: 1,
  },
  boom: {
    src: '/audio/boom.m4a',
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
 * Each character's loop: plays while they're the visitor's buddy, and while
 * they're in front in a character select.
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

/** The "I WANT TO RAVE!" window on /about (on hover, or a tap on touch screens). */
export const RAVE_TRACK: TrackId = 'breathe'

/**
 * The homepage's About tile: one steady loop, whoever it shows, so the music
 * doesn't switch each time the tile turns.
 */
export const TILE_TRACK: TrackId = 'breathe'

/** A character's loop (null for an unknown id). */
export function trackFor(id: string): TrackId | null {
  return Object.hasOwn(CHARACTER_TRACKS, id)
    ? CHARACTER_TRACKS[id as BuddyId]
    : null
}
