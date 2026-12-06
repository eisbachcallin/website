import { useSyncExternalStore } from 'react'

/**
 * The visitor's "pause" switch (the button next to the theme icon): stops
 * every animation on the site and keeps it silent. It's remembered across
 * visits. The inline head script (IntroScript) already applies a saved pause
 * before the first paint as html[data-motion="paused"], which also freezes
 * CSS animations and transitions (see MotionToggle.module.css).
 *
 * Anything that animates or makes sound in JS asks this module:
 * - motionAllowed(): false when paused OR the OS asks for reduced motion
 * - soundAllowed(): false when paused (music and blips stay quiet)
 * - subscribeMotion(cb): called when either changes
 * React components use useMotionPaused() / useMotionAllowed().
 *
 * Loops check it live (no reload): paused, they hold their last frame (or
 * a still pose) and stop asking for frames; played again, they carry on.
 * Layout never depends on it (the wall keeps its size, windows their place).
 *
 * Sound goes through the music engine (src/lib/audio.ts), which does this
 * for everyone: as soon as soundAllowed() turns false it fades everything
 * out and suspends its one AudioContext, so the loops hold their place;
 * pressing play (a gesture, as browsers require) resumes whatever should be
 * playing (the buddy's loop, say), and nothing else starts by itself. The
 * site's mute (audio.ts setMuted) is the sound-only version of the same.
 * Anything that makes sound must use the engine (play() for loops, its
 * effects context for blips like select/sound.ts), never a context or
 * <audio> of its own.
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

/** May anything make a sound? Pausing also silences music and blips. */
export function soundAllowed(): boolean {
  return !read()
}

/** Called whenever the pause or the OS reduced-motion setting changes. */
export function subscribeMotion(cb: () => void): () => void {
  watch()
  listeners.add(cb)
  return () => {
    listeners.delete(cb)
  }
}

/** The pause switch, for React (false while rendering on the server). */
export function useMotionPaused(): boolean {
  return useSyncExternalStore(subscribeMotion, isMotionPaused, () => false)
}

/** motionAllowed(), for React (true while rendering on the server). */
export function useMotionAllowed(): boolean {
  return useSyncExternalStore(subscribeMotion, motionAllowed, () => true)
}
