import { useSyncExternalStore } from 'react'

/**
 * The visitor's pause switch (MotionToggle): stops every animation on the
 * site, remembered across visits. Sound carries on: the mute is its switch
 * (src/lib/audio.ts). The head script (IntroScript) applies a saved pause
 * before the first paint as html[data-motion="paused"], which also freezes
 * CSS animations and transitions (MotionToggle.tsx).
 *
 * Anything that animates in JS asks this module:
 * - motionAllowed(): false when paused or the OS asks for reduced motion
 * - subscribeMotion(cb): called when either changes
 * React components use useMotionAllowed().
 *
 * Loops check it live: paused, they hold their last frame and stop asking
 * for frames; played again, they carry on. Layout never depends on it.
 */

const KEY = 'ec-motion'
const REDUCED = '(prefers-reduced-motion: reduce)'

let paused: boolean | null = null
const listeners = new Set<() => void>()
let watching = false
/** One query object for the OS setting (motionAllowed() runs every frame in places). */
let reducedQuery: MediaQueryList | null = null

function reduced(): MediaQueryList {
  reducedQuery ??= matchMedia(REDUCED)
  return reducedQuery
}

function read(): boolean {
  if (typeof document === 'undefined') return false
  // The head script has already turned the saved choice into the attribute.
  if (paused === null)
    paused = document.documentElement.dataset.motion === 'paused'
  return paused
}

function apply(value: boolean) {
  paused = value
  const root = document.documentElement
  if (value) root.dataset.motion = 'paused'
  else delete root.dataset.motion
  for (const cb of listeners) cb()
}

/** Start listening for the OS setting and other tabs, once. */
function watch() {
  if (watching || typeof window === 'undefined') return
  watching = true
  reduced().addEventListener('change', () => {
    for (const cb of listeners) cb()
  })
  window.addEventListener('storage', (e) => {
    if (e.key === KEY) apply(e.newValue === 'paused')
  })
}

/** Has the visitor pressed pause? */
export function isMotionPaused(): boolean {
  return read()
}

export function setMotionPaused(value: boolean) {
  try {
    if (value) localStorage.setItem(KEY, 'paused')
    else localStorage.removeItem(KEY)
  } catch {}
  apply(value)
}

/** Should anything move? Not when paused, nor when the OS asks for reduced motion. */
export function motionAllowed(): boolean {
  if (typeof window === 'undefined') return true
  return !read() && !reduced().matches
}

/** Called whenever the pause or the OS reduced-motion setting changes. */
export function subscribeMotion(cb: () => void): () => void {
  watch()
  listeners.add(cb)
  return () => {
    listeners.delete(cb)
  }
}

/** motionAllowed(), for React (true while rendering on the server). */
export function useMotionAllowed(): boolean {
  return useSyncExternalStore(subscribeMotion, motionAllowed, () => true)
}
