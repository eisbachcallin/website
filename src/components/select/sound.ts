/**
 * Menu blips for the character select, synthesised with WebAudio (no files),
 * on the site's one audio context (src/lib/audio.ts). Silent until
 * `unlock()` runs inside a user gesture: browsers only let a page make sound
 * after someone has interacted with it. Silent, too, while the site is
 * muted (the speaker button, here or next to pause) or paused
 * (src/lib/motion.ts): the engine fades its output and suspends, which also
 * cuts off anything still ringing.
 */

import { effectsContext, effectsOutput, unlockAudio } from '@/lib/audio'

export interface Blips {
  /** Call from a pointer or key handler: lets the audio context start. */
  unlock(): void
  /** The cursor moved to another resident. */
  cursor(): void
  /** A resident was picked: a short rising jingle. */
  select(): void
  dispose(): void
}

export function createBlips(): Blips {
  let ctx: AudioContext | null = null
  let out: GainNode | null = null
  let filter: BiquadFilterNode | null = null

  /** The shared context and this select's own little chain into it. */
  function ready() {
    const audio = effectsContext()
    const into = effectsOutput()
    if (!audio || !into) return null
    if (ctx !== audio || !out) {
      // A gentle low-pass takes the fizz off the square waves.
      filter?.disconnect()
      filter = audio.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = 5200
      out = audio.createGain()
      out.gain.value = 0.5
      out.connect(filter).connect(into)
      ctx = audio
    }
    return audio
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
      unlockAudio()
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
    dispose() {
      out?.disconnect()
      filter?.disconnect()
      out = null
      filter = null
      ctx = null
    },
  }
}
