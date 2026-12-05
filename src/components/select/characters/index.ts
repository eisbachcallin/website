import type { BuddyId, CharacterFactory } from '../types'

/**
 * Each character's code loads on its own, when the select screen (or the
 * buddy, or the 404 page) needs it. `nobody` is the secret one (types.ts):
 * the ring only ever asks for CHARACTER_IDS, so only the 404 page and the
 * buddy load him.
 */
export const CHARACTERS: Record<BuddyId, () => Promise<CharacterFactory>> = {
  miso: () => import('./miso').then((m) => m.default),
  turdbaby: () => import('./turdbaby').then((m) => m.default),
  noisecolors: () => import('./noisecolors').then((m) => m.default),
  treasureirie: () => import('./treasureirie').then((m) => m.default),
  weiky: () => import('./weiky').then((m) => m.default),
  visionaer: () => import('./visionaer').then((m) => m.default),
  datboi: () => import('./datboi').then((m) => m.default),
  nobody: () => import('./nobody').then((m) => m.default),
}
