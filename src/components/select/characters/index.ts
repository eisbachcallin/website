import type { CharacterFactory, CharacterId } from '../types'

/** Each character's code loads on its own, when the select screen needs it. */
export const CHARACTERS: Record<CharacterId, () => Promise<CharacterFactory>> =
  {
    miso: () => import('./miso').then((m) => m.default),
    turdbaby: () => import('./turdbaby').then((m) => m.default),
    noisecolors: () => import('./noisecolors').then((m) => m.default),
    treasureirie: () => import('./treasureirie').then((m) => m.default),
    weiky: () => import('./weiky').then((m) => m.default),
    visionaer: () => import('./visionaer').then((m) => m.default),
    datboi: () => import('./datboi').then((m) => m.default),
  }
