import type { Group } from 'three'

/** The residents, in the order the ring shows them (the first starts in front). */
export const CHARACTER_IDS = [
  'miso',
  'turdbaby',
  'noisecolors',
  'treasureirie',
  'weiky',
  'visionaer',
  'datboi',
] as const

export type CharacterId = (typeof CHARACTER_IDS)[number]

/**
 * The secret one: not a resident, so never in the ring, the residents list,
 * the stats or the homepage tile. Only a 404 page shows him, and pressing
 * Select there makes him the visitor's buddy.
 */
export const SECRET_ID = 'nobody'
export type SecretId = typeof SECRET_ID
export const SECRET_NAME = 'Nobody'

/** Anyone who can follow the visitor around: a resident or the secret one. */
export type BuddyId = CharacterId | SecretId

export const isSecret = (id: string): id is SecretId => id === SECRET_ID

export interface CharacterContext {
  /** Visitors who prefer less motion: hold a still, characteristic pose. */
  reducedMotion: boolean
}

/**
 * One low-poly character on the select screen.
 *
 * Conventions: one unit is one metre; a person is about 1.8 tall.
 * The character stands (or hovers) centred on the origin with its feet or
 * lowest point at y = 0 (a flyer's lowest point may float above 0; the
 * stage draws a shadow at y = 0), and faces +z, towards the camera. The
 * stage shows everyone at that same scale, so size matters: a small
 * character looks small. Only one that would overflow its slot (about
 * 2.3 wide, 2.25 tall, 2.6 deep, not counting `noSilhouette` parts) is
 * shrunk to fit.
 *
 * Every mesh uses the shared PS1 materials from `../ps1` (vertex wobble,
 * smooth vertex-normal shading). Objects that shouldn't turn into the silhouette (glows,
 * light cones, particles) set `userData.noSilhouette = true`; the stage
 * hides them while a character is shown as a silhouette.
 */
export interface CharacterRig {
  root: Group
  /** Advance the idle loop: `t` seconds since the rig was made, `dt` since the last frame. */
  update(t: number, dt: number): void
  /** Just came to rest in front after a turn: a short (about 1 s) greeting move, then back to idle. */
  select?(): void
  /** Free geometries, materials and textures. */
  dispose(): void
}

export type CharacterFactory = (ctx: CharacterContext) => CharacterRig
