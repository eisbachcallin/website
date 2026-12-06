import type { BuddyId, CharacterFactory } from '../types'

/**
 * One lazily loaded chunk per character. The ring only loads CHARACTER_IDS;
 * the secret `nobody` is loaded by the 404 page and the buddy.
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
