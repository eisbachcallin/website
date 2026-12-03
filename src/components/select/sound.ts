/**
 * Menu blips for the character select, synthesised with WebAudio (no files).
 * Silent until `unlock()` runs inside a user gesture: browsers only let a
 * page make sound after someone has interacted with it. Silent, too, while
 * the visitor has paused motion and sound (src/lib/motion.ts): pausing cuts
 * off anything still ringing.
 */

import { soundAllowed, subscribeMotion } from '@/lib/motion'

export interface Blips {
  /** Call from a pointer or key handler: starts the audio context. */
  unlock(): void
  /** The cursor moved to another resident. */
  cursor(): void
  /** A resident was picked: a short rising jingle. */
  select(): void
  setMuted(muted: boolean): void
  dispose(): void
}

type AudioContextClass = typeof AudioContext

export function createBlips(muted: boolean): Blips {
  let ctx: AudioContext | null = null
  let out: GainNode | null = null
  let isMuted = muted

  // Paused: stop at once (a held note rings for almost half a second).
  const unsubscribe = subscribeMotion(() => {
    if (!soundAllowed() && ctx?.state === 'running')
      void ctx.suspend().catch(() => {})
  })

  function ready() {
    if (!ctx || !out || isMuted || !soundAllowed()) return null
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
    return ctx
  }

  /** One square-wave note with a fast pitch drop: the PS1 menu tick. */
  function note(
    at: number,
    freq: number,
    length: number,
    level: number,
    type: OscillatorType = 'square',
    slide = 1,
  ) {
    const audio = ctx!
    const osc = audio.createOscillator()
    const gain = audio.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, at)
    if (slide !== 1)
      osc.frequency.exponentialRampToValueAtTime(freq * slide, at + length)
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.exponentialRampToValueAtTime(level, at + 0.006)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length)
    osc.connect(gain).connect(out!)
    osc.start(at)
    osc.stop(at + length + 0.02)
  }

  return {
    unlock() {
      if (ctx) {
        if (ctx.state === 'suspended' && soundAllowed())
          void ctx.resume().catch(() => {})
        return
      }
      try {
        const Ctor =
          window.AudioContext ??
          (window as unknown as { webkitAudioContext?: AudioContextClass })
            .webkitAudioContext
        if (!Ctor) return
        ctx = new Ctor()
        // A gentle low-pass takes the fizz off the square waves.
        const filter = ctx.createBiquadFilter()
        filter.type = 'lowpass'
        filter.frequency.value = 5200
        out = ctx.createGain()
        out.gain.value = 0.5
        out.connect(filter).connect(ctx.destination)
      } catch {
        ctx = null
        out = null
      }
    },
    cursor() {
      const audio = ready()
      if (!audio) return
      const t = audio.currentTime + 0.005
      note(t, 1046, 0.05, 0.09, 'square', 1.5)
      note(t + 0.035, 1568, 0.045, 0.05, 'square')
    },
    select() {
      const audio = ready()
      if (!audio) return
      const t = audio.currentTime + 0.005
      // C major, up and over: C5 E5 G5 C6, then a held C6 + G6.
      ;[523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
        note(t + i * 0.065, f, 0.09, 0.08),
      )
      note(t + 0.26, 1046.5, 0.42, 0.07, 'square')
      note(t + 0.26, 1567.98, 0.42, 0.045, 'triangle')
      note(t, 130.81, 0.3, 0.1, 'triangle', 0.5)
    },
    setMuted(next) {
      isMuted = next
    },
    dispose() {
      unsubscribe()
      void ctx?.close().catch(() => {})
      ctx = null
      out = null
    },
  }
}
