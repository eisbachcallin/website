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
type SecretId = typeof SECRET_ID
export const SECRET_NAME = 'Nobody'

/** Anyone who can follow the visitor around: a resident or the secret one. */
export type BuddyId = CharacterId | SecretId

export const isSecret = (id: string): id is SecretId => id === SECRET_ID

interface CharacterContext {
  /** Visitors who prefer less motion: hold a still, characteristic pose. */
  reducedMotion: boolean
}

/**
 * One low-poly character on the select screen.
 *
 * One unit is one metre; a person is about 1.8 tall. The character is
 * centred on the origin, faces +z (the camera) and has its feet or lowest
 * point at y = 0 (something that flies may float above it; the stage draws
 * its shadow at y = 0). Everyone is shown at the same scale; only a
 * character that overflows its slot (about 2.3 wide, 2.25 tall, 2.6 deep,
 * not counting `noSilhouette` parts) is shrunk to fit.
 *
 * Meshes use the shared PS1 materials from `../ps1`. Glows, light cones and
 * particles set `userData.noSilhouette = true`, so the stage hides them
 * while the character is drawn as a silhouette.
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
