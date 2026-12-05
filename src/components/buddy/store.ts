import {
  CHARACTER_IDS,
  isSecret,
  type BuddyId,
  type CharacterId,
} from '@/components/select/types'

/**
 * The resident picked on /about (or the secret one, picked on a 404 page),
 * who then follows the visitor around the site as a small figure.
 * Remembered in localStorage (in memory when storage is blocked), shared
 * between tabs.
 */
export interface BuddyState {
  id: BuddyId
  name: string
  /** Top-left corner in CSS px once dragged; until then the default spot. */
  x?: number
  y?: number
}

const KEY = 'ec-buddy'

/** The buddy was clicked on /about itself: the select window opens and turns to them. */
export const OPEN_RESIDENTS = 'ec:open-residents'

/** Any made-up address will do: it shows the 404 page, where Nobody lives. */
export const NOBODY_HOME = '/nobody-home'

/** The 404 page marks its clown with this attribute (notfound/SecretClown.tsx). */
export const NOT_FOUND_MARK = 'data-nobody-home'

let memory: string | null = null
let raw: string | null | undefined
let cache: BuddyState | null = null
/** When the current one was picked during this page load: it pops in. */
let pickedAt = -Infinity
const listeners = new Set<() => void>()

function parse(value: string | null): BuddyState | null {
  if (!value) return null
  try {
    const o = JSON.parse(value) as Partial<BuddyState>
    if (!o || typeof o.id !== 'string') return null
    if (!CHARACTER_IDS.includes(o.id as CharacterId) && !isSecret(o.id))
      return null
    if (typeof o.name !== 'string' || !o.name) return null
    const at =
      Number.isFinite(o.x) && Number.isFinite(o.y)
        ? { x: o.x as number, y: o.y as number }
        : {}
    return { id: o.id as BuddyId, name: o.name, ...at }
  } catch {
    return null
  }
}

export function readBuddy(): BuddyState | null {
  let value = memory
  try {
    value = localStorage.getItem(KEY)
  } catch {}
  if (value !== raw) {
    raw = value
    cache = parse(value)
  }
  return cache
}

function write(next: BuddyState | null) {
  const value = next ? JSON.stringify(next) : null
  memory = value
  try {
    if (value) localStorage.setItem(KEY, value)
    else localStorage.removeItem(KEY)
  } catch {}
  raw = value
  cache = next
  for (const listener of listeners) listener()
}

export function subscribeBuddy(onChange: () => void) {
  listeners.add(onChange)
  // Another tab picked, moved or dismissed one.
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY || e.key === null) onChange()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(onChange)
    window.removeEventListener('storage', onStorage)
  }
}

/** A resident (or the secret one) was selected: they follow from now on (where the last one stood). */
export function chooseBuddy(id: BuddyId, name: string) {
  const current = readBuddy()
  pickedAt = performance.now()
  write({
    id,
    name,
    ...(current?.x !== undefined ? { x: current.x, y: current.y } : {}),
  })
}

export function moveBuddy(x: number, y: number) {
  const current = readBuddy()
  if (current) write({ ...current, x: Math.round(x), y: Math.round(y) })
}

export function dismissBuddy() {
  write(null)
}

/** Just picked (not restored from an earlier visit): the buddy pops in. */
export function pickedJustNow() {
  return performance.now() - pickedAt < 2500
}
