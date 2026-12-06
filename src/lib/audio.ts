import {
  RAVE_TRACK,
  TRACKS,
  isTrackId,
  trackFor,
  type Track,
  type TrackId,
} from '@/config/music'
import { soundAllowed, subscribeMotion } from '@/lib/motion'
import { useSyncExternalStore } from 'react'

/**
 * The site's music: short looping soundtracks (src/config/music.ts) on a
 * few named channels, mixed by one Web Audio graph.
 *
 * Channels (one loop each at a time):
 * - 'buddy': the buddy's own loop, following the visitor around the site
 *   (components/buddy/Buddy.tsx; it has its own mute, see setBuddyMuted).
 * - 'tile':  the homepage's About tile (setTileMusic). Silent while a buddy
 *   is selected: then the buddy's loop plays instead.
 * - 'rave':  the "I WANT TO RAVE!" window on /about (while hovered; a tap
 *   on touch screens).
 * - 'page':  a page's own music, free for one page at a time.
 * 'rave' and 'page' are foreground: while one plays, 'buddy' and 'tile'
 * dip (ducking) and come back after. When the foreground plays the very
 * track already playing underneath (the rave window's Breathe over a
 * Breathe buddy), it starts in step with it and the one underneath goes
 * quiet instead, so the track is never heard twice, out of step.
 *
 * A character select (the /about Resident Select, the 404's Nobody) shows
 * someone: their track takes over the 'buddy' channel for as long as it
 * claims it (claimSelectMusic), so the buddy's own loop is replaced, not
 * mixed underneath. Being one channel, it can't double up or restart: a
 * select showing the buddy (or anyone with the buddy's track) leaves the
 * loop running, picking someone hands their track straight on to the buddy,
 * and letting go crossfades back to the buddy's loop (if any). The buddy's
 * mute doesn't silence a select (it's a preview, not the buddy's loop); the
 * site-wide mute and the pause do. 'rave' and 'page' still come first: the
 * select's music goes quiet under them (not just dips) and comes back.
 *
 * API (all safe to call any time, on the server too, where they do nothing):
 * - play(channel, track, { volume? }): loop `track` there. Another track
 *   already playing crossfades into it once it's loaded; the same track
 *   just keeps going (only the volume follows).
 * - stop(channel): fade it out.
 * - setChannelVolume(channel, volume): 0–1, glides there (~150 ms), cheap
 *   enough to call every frame.
 * - playing(channel): the track asked for there (even while muted), or null.
 * - setBuddyMusic(id | null): the buddy's loop: trackFor(id) on 'buddy'.
 * - setTileMusic(track | null, volume): the About tile's loop on 'tile'.
 * - buddyActive(): is a buddy's loop wanted ('tile' stays quiet if so)?
 * - claimSelectMusic(): { set(track | null), release() }: a character
 *   select's music, on 'buddy' in place of the buddy's loop (see above).
 *   The latest claim with a track wins; release() on unmount.
 * - isMuted / setMuted / useMuted: the site-wide mute (the speaker button
 *   next to pause). Remembered (localStorage 'ec-mute'), synced across
 *   tabs, and shown before the first paint as html[data-mute].
 * - isBuddyMuted / setBuddyMuted / useBuddyMuted: the buddy's own mute
 *   ('ec-buddy-mute'): only the buddy's own loop (not a select's music).
 * - subscribeAudio(cb): mute, buddy mute, a channel's or a select's track changed.
 * - trackFor(characterId), RAVE_TRACK: from src/config/music.ts.
 * - Sound effects (the select's blips) share the context: unlockAudio() in
 *   a gesture, then effectsContext() / effectsOutput(); see select/sound.ts.
 *
 * How it behaves:
 * - Silent and idle until needed. Browsers only allow sound after the
 *   visitor has interacted with the page, so nothing is created before the
 *   first pointer, key or touch (no warnings, nothing thrown); a track
 *   wanted before then (the buddy after a reload) starts on that gesture.
 *   That first gesture also unlocks the context (Safari only allows it
 *   inside one), which sleeps again after 5 s with nothing to play.
 *   A track is fetched and decoded only once something wants to play it,
 *   and only while sound is on; decoded tracks not in use are dropped
 *   (keeping one spare), since each takes ~15 MB.
 * - Loops are gapless (decoded buffers, looped sample-accurately, with the
 *   encoder's silent edges cut off: see src/config/music.ts).
 * - Never louder than 50 %: every soundtrack goes through MAX_VOLUME, and
 *   loops heard at once share it (a loop at full over a dipped one is
 *   scaled so their levels add up to 1 at most; see reconcile).
 * - Mute and pause (src/lib/motion.ts soundAllowed()) fade everything out
 *   and suspend the context, so the loops hold their place; sound back on
 *   (that click is a gesture) resumes whatever should be playing.
 * - A loop that stops and starts again on the same channel within half a
 *   minute picks up where it left off (hovering in and out of a window).
 * - Background tabs keep playing, like any music site; nothing runs on a
 *   timer meanwhile. Leaving the page (pagehide) stops it at once.
 * - Development: window.__audio.state() shows the context, the mute and
 *   pause, and every channel's track, volume, gains and output level.
 */

export type Channel = 'buddy' | 'tile' | 'rave' | 'page'
export const CHANNELS: readonly Channel[] = ['buddy', 'tile', 'rave', 'page']
export type { TrackId }
export { RAVE_TRACK, trackFor }

/** No soundtrack ever plays louder than this (of full scale). */
export const MAX_VOLUME = 0.5
/** Seconds: start, stop, crossfade, mute and duck fades. */
const FADE = 0.45
/** Seconds: setChannelVolume's glide. */
const GLIDE = 0.15
/** 'buddy' and 'tile' while 'rave' or 'page' plays. */
const DUCK = 0.2
/**
 * The same, while 'buddy' carries a character select's music (it gives
 * way), or while it plays the very track playing over it (the buddy's
 * Breathe under the rave window's): one copy, never two out of step.
 */
const DUCK_SELECT = 0
/**
 * Seconds: a loop starts this far ahead, so it starts exactly where it's
 * told to (in step with the same track on another channel, see start()).
 */
const LEAD = 0.05
/**
 * Seconds: the fades one change sets off all start together, this far
 * ahead (less than LEAD), so a loop fading out and the one coming back up
 * under it stay in step and never add up past the ceiling.
 */
const SYNC = 0.02
const BACKGROUND: Record<Channel, boolean> = {
  buddy: true,
  tile: true,
  rave: false,
  page: false,
}
const MUTE_KEY = 'ec-mute'
const BUDDY_MUTE_KEY = 'ec-buddy-mute'
/** Decoded tracks kept around while nothing plays them. */
const SPARE = 1
/** Nothing playing for this long: the context sleeps (ms). */
const IDLE = 5000
/** Where a stopped loop was, remembered this long (s, context time). */
const RESUME_WITHIN = 30
const GESTURES = ['pointerdown', 'pointerup', 'keydown', 'touchend', 'click']

/** A gain that glides linearly, and knows its own value at any time. */
class Ramp {
  private from: number
  private to: number
  private t0 = 0
  private t1 = 0

  constructor(
    private param: AudioParam,
    value: number,
  ) {
    this.from = this.to = value
    param.value = value
  }

  get target() {
    return this.to
  }

  at(t: number) {
    if (t >= this.t1 || this.t1 <= this.t0) return this.to
    if (t <= this.t0) return this.from
    return (
      this.from + ((this.to - this.from) * (t - this.t0)) / (this.t1 - this.t0)
    )
  }

  /** Glide to `to` over `seconds`, from now (or from `at`, a moment ahead). */
  set(c: BaseAudioContext, to: number, seconds: number, at = c.currentTime) {
    const t = Math.max(at, c.currentTime)
    if (to === this.to && (seconds > 0 || t >= this.t1)) return
    const v = this.at(t)
    this.param.cancelScheduledValues(t)
    this.param.setValueAtTime(v, t)
    if (seconds > 0) this.param.linearRampToValueAtTime(to, t + seconds)
    else this.param.setValueAtTime(to, t)
    this.from = v
    this.to = to
    this.t0 = t
    this.t1 = t + Math.max(0, seconds)
  }
}

interface Voice {
  /** Counts up with every voice started (the debug hook shows restarts). */
  id: number
  track: TrackId
  source: AudioBufferSourceNode
  gain: GainNode
  fade: Ramp
  loopStart: number
  loopEnd: number
  /** Context time it started, and where in the file. */
  startedAt: number
  offset: number
  /** Fading out; stopped for good after the fade. */
  dying: boolean
  timer: number
}

interface ChannelState {
  /** What the caller asked for. */
  want: TrackId | null
  volume: number
  /** The glide for the next volume change (s). */
  glide: number
  /** Its share while ducked (1: not ducked). */
  duck: number
  /** Its share of the ceiling, with other channels heard at once (1: alone). */
  share: number
  node: GainNode | null
  level: Ramp | null
  voice: Voice | null
  dying: Set<Voice>
  /** Where each track stopped here: [position s, context time]. */
  resume: Map<TrackId, [number, number]>
}

const channels = Object.fromEntries(
  CHANNELS.map((name) => [
    name,
    {
      want: null,
      volume: 1,
      glide: FADE,
      duck: 1,
      share: 1,
      node: null,
      level: null,
      voice: null,
      dying: new Set(),
      resume: new Map(),
    } satisfies ChannelState,
  ]),
) as Record<Channel, ChannelState>

let ctx: AudioContext | null = null
/** Mute/pause gate: 1 or 0; everything goes through it. */
let out: GainNode | null = null
let outRamp: Ramp | null = null
/** The soundtracks' ceiling: MAX_VOLUME. */
let music: GainNode | null = null
/** Sound effects (the select's blips). */
let effects: GainNode | null = null
/** Development: measures what actually comes out. */
let meter: AnalyserNode | null = null

/** Decoded tracks, least recently used first. */
const buffers = new Map<TrackId, AudioBuffer>()
/** The files as fetched (small), so a dropped track decodes again without a fetch. */
const files = new Map<TrackId, ArrayBuffer>()
const loading = new Set<TrackId>()
const failed = new Set<TrackId>()

/** Character selects showing someone (claimSelectMusic), oldest first. */
const claims: { track: TrackId | null }[] = []
let voices = 0

let muted: boolean | null = null
let buddyMuted: boolean | null = null
/** A trusted gesture has happened (for browsers without navigator.userActivation). */
let gestured = false
/** The page is being left (or sits in the back/forward cache). */
let leaving = false
/** Was sound on (not muted, not paused) at the last check? */
let wasAudible: boolean | null = null
let scheduled = false
let idleTimer = 0
let sleepTimer = 0
let started = false
const listeners = new Set<() => void>()

const browser = () => typeof window !== 'undefined'

function readFlag(key: string): boolean {
  try {
    return localStorage.getItem(key) === '1'
  } catch {
    return false
  }
}

function writeFlag(key: string, value: boolean) {
  try {
    if (value) localStorage.setItem(key, '1')
    else localStorage.removeItem(key)
  } catch {}
}

function notify() {
  for (const cb of listeners) cb()
}

/** Not muted, not paused, not leaving. */
function audible() {
  return !isMuted() && soundAllowed() && !leaving
}

/** navigator.userActivation, where the browser has it. */
const activation = (): UserActivation | undefined =>
  (navigator as { userActivation?: UserActivation }).userActivation

/** Has the visitor interacted with the page, so audio may start? */
function mayStart() {
  return activation()?.hasBeenActive ?? gestured
}

/** The track a character select shows (the latest claim with one), or null. */
function selectTrack(): TrackId | null {
  for (let i = claims.length - 1; i >= 0; i--) {
    const track = claims[i].track
    if (track && !failed.has(track)) return track
  }
  return null
}

/** What actually plays on a channel, given the mutes and the rules. */
function effective(name: Channel): TrackId | null {
  const ch = channels[name]
  // A select's music stands in for the buddy's loop (whatever its mute).
  if (name === 'buddy') {
    const shown = selectTrack()
    if (shown) return shown
  }
  if (!ch.want || failed.has(ch.want)) return null
  if (name === 'buddy' && isBuddyMuted()) return null
  if (name === 'tile' && (channels.buddy.want || selectTrack())) return null
  return ch.want
}

/**
 * A channel's track, once it can sound (decoded, or playing already): one
 * still loading dips nothing yet, so what's under it carries on meanwhile.
 */
function ready(name: Channel): TrackId | null {
  const eff = effective(name)
  if (!eff) return null
  return buffers.has(eff) || channels[name].voice?.track === eff ? eff : null
}

/** The tracks heard on the foreground channels ('rave', 'page'). */
function foreground(): TrackId[] {
  const tracks: TrackId[] = []
  for (const name of CHANNELS) {
    if (BACKGROUND[name] || channels[name].volume <= 0) continue
    const eff = ready(name)
    if (eff) tracks.push(eff)
  }
  return tracks
}

function wanted() {
  return CHANNELS.some((name) => effective(name))
}

/** The one AudioContext, created on demand once the visitor has interacted. */
function context(): AudioContext | null {
  if (ctx) return ctx
  if (!browser() || !mayStart()) return null
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext
  if (!Ctor) return null
  try {
    const c = new Ctor({ latencyHint: 'balanced' })
    out = c.createGain()
    outRamp = new Ramp(out.gain, audible() ? 1 : 0)
    out.connect(c.destination)
    music = c.createGain()
    music.gain.value = MAX_VOLUME
    music.connect(out)
    effects = c.createGain()
    effects.connect(out)
    if (process.env.NODE_ENV !== 'production') {
      meter = c.createAnalyser()
      meter.fftSize = 2048
      out.connect(meter)
    }
    for (const name of CHANNELS) {
      const ch = channels[name]
      ch.node = c.createGain()
      ch.level = new Ramp(ch.node.gain, 0)
      ch.node.connect(music)
    }
    ctx = c
  } catch {
    ctx = null
  }
  return ctx
}

/** Make sure the context runs (inside a gesture, the first time). */
function wake() {
  if (!audible()) return
  const c = context()
  if (!c) return
  window.clearTimeout(sleepTimer)
  if (c.state !== 'running') void c.resume().catch(() => {})
  armIdle()
}

/** Nothing has played for a while: let the context (and the audio device) sleep. */
function armIdle() {
  window.clearTimeout(idleTimer)
  idleTimer = window.setTimeout(() => {
    if (!ctx || ctx.state !== 'running') return
    const busy =
      loading.size > 0 ||
      CHANNELS.some((n) => channels[n].voice || channels[n].dying.size)
    if (busy) return
    void ctx.suspend().catch(() => {})
  }, IDLE)
}

/** Batch changes made in one go (stop + play is a crossfade, not a gap). */
function schedule() {
  if (scheduled || !browser()) return
  scheduled = true
  queueMicrotask(reconcile)
}

/** Where to loop: the music itself, without the encoder's silent edges. */
function loopPoints(track: Track, buffer: AudioBuffer): [number, number] {
  const whole: [number, number] = [0, buffer.duration]
  if (!track.frames) return whole
  const scale = buffer.sampleRate / track.rate
  const valid = track.frames * scale
  const priming = (track.priming ?? 0) * scale
  const remainder = (track.remainder ?? 0) * scale
  const extra = buffer.length - valid
  const near = (a: number, b: number) => Math.abs(a - b) <= 96 * scale
  const s = (frames: number) => frames / buffer.sampleRate
  // Already trimmed, or trimmed in part: cut whatever is left.
  if (near(extra, 0)) return whole
  if (near(extra, priming + remainder)) return [s(priming), s(priming + valid)]
  if (near(extra, remainder)) return [0, s(valid)]
  if (near(extra, priming)) return [s(priming), buffer.duration]
  return whole
}

function decode(c: BaseAudioContext, data: ArrayBuffer): Promise<AudioBuffer> {
  return new Promise((resolve, reject) => {
    // The callbacks for older Safari; newer browsers also return a promise,
    // which must not reject unhandled.
    const p = c.decodeAudioData(data, resolve, reject) as
      Promise<AudioBuffer> | undefined
    p?.catch?.(() => {})
  })
}

function load(id: TrackId) {
  const c = ctx
  if (!c || loading.has(id) || buffers.has(id) || failed.has(id)) return
  loading.add(id)
  void (async () => {
    let data = files.get(id)
    if (!data) {
      const res = await fetch(TRACKS[id].src)
      if (!res.ok) throw new Error(`${res.status}`)
      data = await res.arrayBuffer()
      files.set(id, data)
    }
    // Decoding takes the bytes over: hand it a copy.
    buffers.set(id, await decode(c, data.slice(0)))
  })()
    .catch(() => {
      failed.add(id)
    })
    .finally(() => {
      loading.delete(id)
      schedule()
    })
}

function position(v: Voice, now: number) {
  const len = v.loopEnd - v.loopStart
  if (len <= 0) return v.loopStart
  // (Not started yet, a moment ahead: where it will.)
  const p = v.offset + Math.max(0, now - v.startedAt)
  return p < v.loopEnd ? p : v.loopStart + ((p - v.loopStart) % len)
}

/** The same track, playing (or fading) on another channel. */
function twinOf(ch: ChannelState, id: TrackId): Voice | null {
  for (const name of CHANNELS) {
    const other = channels[name]
    if (other === ch) continue
    if (other.voice?.track === id) return other.voice
    for (const v of other.dying) if (v.track === id) return v
  }
  return null
}

function start(
  ch: ChannelState,
  id: TrackId,
  buffer: AudioBuffer,
  fade: boolean,
) {
  const c = ctx!
  const now = c.currentTime
  const at = now + LEAD
  const [loopStart, loopEnd] = loopPoints(TRACKS[id], buffer)
  // The same track already playing on another channel (the buddy's, as
  // the rave window starts the same one): in step with it, so the two
  // hand over without a seam (and the other one goes quiet, see
  // reconcile). Otherwise, back within half a minute: carry on from there.
  const twin = twinOf(ch, id)
  const saved = ch.resume.get(id)
  const offset = twin
    ? position(twin, at)
    : saved && now - saved[1] < RESUME_WITHIN && saved[0] < loopEnd
      ? Math.max(saved[0], loopStart)
      : loopStart
  const source = c.createBufferSource()
  source.buffer = buffer
  source.loop = true
  source.loopStart = loopStart
  source.loopEnd = loopEnd
  const gain = c.createGain()
  const voice: Voice = {
    id: ++voices,
    track: id,
    source,
    gain,
    fade: new Ramp(gain.gain, 0),
    loopStart,
    loopEnd,
    startedAt: at,
    offset,
    dying: false,
    timer: 0,
  }
  source.connect(gain).connect(ch.node!)
  source.start(at, offset)
  voice.fade.set(c, TRACKS[id].trim, fade ? FADE : 0, at)
  // Used now: the last to be dropped.
  buffers.delete(id)
  buffers.set(id, buffer)
  ch.voice = voice
}

/** Stop a voice for good, now. */
function kill(ch: ChannelState, v: Voice) {
  window.clearTimeout(v.timer)
  // (A faded one already noted where its fade began.)
  if (ctx && !v.dying)
    ch.resume.set(v.track, [position(v, ctx.currentTime), ctx.currentTime])
  // Just played: the last one to be dropped.
  const buffer = buffers.get(v.track)
  if (buffer) {
    buffers.delete(v.track)
    buffers.set(v.track, buffer)
  }
  try {
    v.source.stop()
  } catch {}
  v.source.disconnect()
  v.gain.disconnect()
  ch.dying.delete(v)
  if (ch.voice === v) ch.voice = null
}

/** Fade a voice out (or stop it at once when nobody would hear the fade). */
function retire(
  ch: ChannelState,
  v: Voice,
  fade: boolean,
  at = ctx?.currentTime ?? 0,
) {
  if (ch.voice === v) ch.voice = null
  if (!fade || !ctx) {
    kill(ch, v)
    return
  }
  v.dying = true
  ch.dying.add(v)
  // Remember the spot from where the fade starts.
  ch.resume.set(v.track, [position(v, ctx.currentTime), ctx.currentTime])
  v.fade.set(ctx, 0, FADE, at)
  window.clearTimeout(v.timer)
  v.timer = window.setTimeout(
    () => {
      if (v.dying) {
        kill(ch, v)
        schedule()
      }
    },
    (Math.max(0, at - ctx.currentTime) + FADE) * 1000 + 120,
  )
}

/** A voice on its way out comes back (hovered again mid-fade). */
function revive(ch: ChannelState, v: Voice, at = ctx!.currentTime) {
  window.clearTimeout(v.timer)
  v.dying = false
  ch.dying.delete(v)
  ch.voice = v
  v.fade.set(ctx!, TRACKS[v.track].trim, FADE, at)
}

/** Drop decoded tracks nothing plays (keeping the most recent spare). */
function evict() {
  const used = new Set<TrackId>()
  for (const name of CHANNELS) {
    const ch = channels[name]
    const eff = effective(name)
    if (eff) used.add(eff)
    if (ch.voice) used.add(ch.voice.track)
    for (const v of ch.dying) used.add(v.track)
  }
  const idle = [...buffers.keys()].filter((id) => !used.has(id))
  for (const id of idle.slice(0, Math.max(0, idle.length - SPARE)))
    buffers.delete(id)
}

/** Bring the graph in line with what's wanted. */
function reconcile() {
  scheduled = false
  if (!browser()) return
  const on = audible()
  if (on && wanted()) wake()
  const c = ctx
  if (!c) return
  // Fades only where someone can hear them.
  const live = on && c.state !== 'closed'
  const at = c.currentTime + SYNC
  const fg = foreground()
  const dip = selectTrack() ? DUCK_SELECT : DUCK
  // Under 'rave' or 'page': a dip, or quiet for the same track (in step).
  const duckOf = (name: Channel, eff: TrackId) =>
    !BACKGROUND[name] || !fg.length ? 1 : fg.includes(eff) ? DUCK_SELECT : dip
  // Loops heard at once share the ceiling: the rave window's at full over
  // the buddy's dipped one would add up to more than MAX_VOLUME, so their
  // levels are scaled to add up to 1 at most.
  let total = 0
  for (const name of CHANNELS) {
    const eff = ready(name)
    if (eff) total += channels[name].volume * duckOf(name, eff)
  }
  const share = total > 1 ? 1 / total : 1
  for (const name of CHANNELS) {
    const ch = channels[name]
    const eff = effective(name)
    // A channel going quiet keeps its level while its loop fades out, so
    // that fade and the one coming back up under it never add up past 1.
    // One with nothing playing takes its level at once (its loop fades in).
    if (eff) {
      const duck = duckOf(name, eff)
      const silent = !ch.voice && !ch.dying.size
      const shift = duck !== ch.duck || share !== ch.share
      const glide = silent ? 0 : shift ? FADE : ch.glide
      ch.level!.set(c, ch.volume * duck * share, glide, at)
      ch.duck = duck
      ch.share = share
      ch.glide = GLIDE
    }
    const cur = ch.voice
    if (cur?.track === eff) continue
    if (!eff) {
      if (cur) retire(ch, cur, live, at)
      continue
    }
    const back = [...ch.dying].find((v) => v.track === eff)
    if (back && on) {
      if (cur) retire(ch, cur, live, at)
      revive(ch, back, at)
      continue
    }
    if (!on) {
      // Starts when sound is back on.
      if (cur) retire(ch, cur, false)
      continue
    }
    const buffer = buffers.get(eff)
    if (!buffer) {
      // The old loop keeps going until the new one is ready: a crossfade.
      load(eff)
      continue
    }
    if (cur) retire(ch, cur, true, at)
    start(ch, eff, buffer, true)
  }
  evict()
  armIdle()
}

/** Mute or pause changed (or the page is being left). */
function onAudibleChange() {
  const on = audible()
  if (on === wasAudible) return
  wasAudible = on
  const c = ctx
  if (on) {
    wake()
    if (c && outRamp) outRamp.set(c, 1, FADE)
    schedule()
    return
  }
  if (!c || !outRamp) return
  // Fade out, then hold everything where it is.
  outRamp.set(c, 0, leaving ? 0 : FADE)
  window.clearTimeout(sleepTimer)
  const sleep = () => {
    if (audible() || !ctx) return
    for (const name of CHANNELS)
      for (const v of [...channels[name].dying]) kill(channels[name], v)
    void ctx.suspend().catch(() => {})
  }
  if (leaving) sleep()
  else sleepTimer = window.setTimeout(sleep, FADE * 1000 + 80)
}

/** Would this event let a page start audio (where navigator.userActivation can't say)? */
function activates(e: Event) {
  if (e.type === 'keydown') return (e as KeyboardEvent).key !== 'Escape'
  if (e.type === 'pointerdown')
    return (e as PointerEvent).pointerType === 'mouse'
  if (e.type === 'pointerup') return (e as PointerEvent).pointerType !== 'mouse'
  return true
}

function onGesture(e: Event) {
  if (!e.isTrusted) return
  // Not every event counts (a touch's pointerdown, Escape): wait for one that does.
  const ua = activation()
  if (ua ? !ua.isActive : !activates(e)) return
  gestured = true
  if (!audible() || ctx?.state === 'running') return
  // The first one unlocks the context (Safari only allows that inside a
  // gesture), even with nothing to play yet: it sleeps again when idle.
  // After that it only wakes for something to play.
  if (ctx && !wanted()) return
  wake()
  schedule()
}

function setMuteAttribute() {
  document.documentElement.toggleAttribute('data-mute', isMuted())
}

function onStorage(e: StorageEvent) {
  if (e.key === MUTE_KEY || e.key === null) {
    muted = readFlag(MUTE_KEY)
    setMuteAttribute()
    onAudibleChange()
    notify()
  }
  if (e.key === BUDDY_MUTE_KEY || e.key === null) {
    buddyMuted = readFlag(BUDDY_MUTE_KEY)
    schedule()
    notify()
  }
}

function onPageHide() {
  leaving = true
  onAudibleChange()
}

function onPageShow(e: PageTransitionEvent) {
  if (!e.persisted) return
  leaving = false
  onAudibleChange()
}

/** Back to the tab: a context the system interrupted (iOS) picks up again. */
function onVisible() {
  if (document.visibilityState === 'visible' && ctx?.state !== 'running')
    schedule()
}

/** Once, in the browser: listen for gestures, the pause, other tabs, leaving. */
function init() {
  if (started || !browser()) return
  started = true
  const opts = { capture: true, passive: true }
  for (const type of GESTURES) window.addEventListener(type, onGesture, opts)
  const unsubscribe = subscribeMotion(onAudibleChange)
  window.addEventListener('storage', onStorage)
  window.addEventListener('pagehide', onPageHide)
  window.addEventListener('pageshow', onPageShow)
  document.addEventListener('visibilitychange', onVisible)
  wasAudible = audible()
  setMuteAttribute()

  // Development: an edit to this file runs it again (Fast Refresh); the
  // old copy must go quiet and let go of the page.
  if (process.env.NODE_ENV !== 'production') {
    const dev = window as { __ecAudioDispose?: () => void }
    dev.__ecAudioDispose?.()
    dev.__ecAudioDispose = () => {
      for (const type of GESTURES)
        window.removeEventListener(type, onGesture, opts)
      unsubscribe()
      window.removeEventListener('storage', onStorage)
      window.removeEventListener('pagehide', onPageHide)
      window.removeEventListener('pageshow', onPageShow)
      document.removeEventListener('visibilitychange', onVisible)
      window.clearTimeout(idleTimer)
      window.clearTimeout(sleepTimer)
      listeners.clear()
      void ctx?.close().catch(() => {})
      ctx = null
    }
  }
}

if (browser()) init()

// ——— The API ———

export function play(
  channel: Channel,
  track: TrackId,
  { volume }: { volume?: number } = {},
) {
  const ch = channels[channel]
  if (!isTrackId(track)) return
  if (volume !== undefined) setChannelVolume(channel, volume)
  if (ch.want === track) return
  ch.want = track
  // Asked for again: give a failed fetch another go.
  failed.delete(track)
  schedule()
  notify()
}

export function stop(channel: Channel) {
  const ch = channels[channel]
  if (ch.want === null) return
  ch.want = null
  schedule()
  notify()
}

/** 0–1 of the channel's share (itself under the 50 % ceiling). */
export function setChannelVolume(
  channel: Channel,
  volume: number,
  { glide = GLIDE }: { glide?: number } = {},
) {
  const ch = channels[channel]
  const v = Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : 0
  if (v === ch.volume) return
  ch.volume = v
  ch.glide = glide
  schedule()
}

/** The track asked for on a channel (even while muted), or null. */
export function playing(channel: Channel): TrackId | null {
  return channels[channel].want
}

/** The buddy's loop: their track on 'buddy', or silence for null. */
export function setBuddyMusic(id: string | null) {
  const track = id ? trackFor(id) : null
  if (track) play('buddy', track, { volume: 1 })
  else stop('buddy')
}

/** Is a buddy's loop wanted? Then 'tile' stays quiet. */
export function buddyActive(): boolean {
  return channels.buddy.want !== null
}

export interface SelectMusic {
  /** The track of whoever the select shows now (null: none, e.g. rolled up). */
  set(track: TrackId | null): void
  /** The select is gone: back to the buddy's loop (if any). */
  release(): void
  /** What it was last set to. */
  readonly track: TrackId | null
}

/**
 * A character select's music: while set to a track, it plays on 'buddy' in
 * place of the buddy's own loop, so the two never sound together, the same
 * track never restarts or doubles, and picking someone hands their track on
 * to the buddy without a seam. Another track crossfades (once loaded);
 * release() (or set(null)) crossfades back to the buddy's loop, or fades
 * out. The latest claim with a track wins, so mount and unmount order
 * doesn't matter. Not silenced by the buddy's mute, only by the site's mute
 * and the pause; 'rave' and 'page' still go over it.
 */
export function claimSelectMusic(): SelectMusic {
  const claim: { track: TrackId | null } = { track: null }
  claims.push(claim)
  const changed = () => {
    schedule()
    notify()
  }
  return {
    set(track) {
      const next = track && isTrackId(track) ? track : null
      if (next === claim.track || !claims.includes(claim)) return
      claim.track = next
      // Asked for again: give a failed fetch another go.
      if (next) failed.delete(next)
      changed()
    },
    release() {
      const i = claims.indexOf(claim)
      if (i < 0) return
      claims.splice(i, 1)
      if (claim.track) changed()
    },
    get track() {
      return claim.track
    },
  }
}

/**
 * The homepage's About tile: the shown character's loop at `volume` (0–1,
 * e.g. by how close the tile is to the middle of the screen). Call as often
 * as you like: the same track glides to the new volume, another crossfades,
 * null fades out. Quiet while a buddy is selected.
 */
export function setTileMusic(track: TrackId | null, volume = 1) {
  if (!track) {
    stop('tile')
    return
  }
  play('tile', track, { volume })
}

export function isMuted(): boolean {
  if (muted === null) muted = browser() && readFlag(MUTE_KEY)
  return muted
}

export function setMuted(value: boolean) {
  if (!browser()) return
  init()
  writeFlag(MUTE_KEY, value)
  if (value === isMuted()) return
  muted = value
  setMuteAttribute()
  onAudibleChange()
  notify()
}

export function isBuddyMuted(): boolean {
  if (buddyMuted === null) buddyMuted = browser() && readFlag(BUDDY_MUTE_KEY)
  return buddyMuted
}

export function setBuddyMuted(value: boolean) {
  if (!browser()) return
  writeFlag(BUDDY_MUTE_KEY, value)
  if (value === isBuddyMuted()) return
  buddyMuted = value
  schedule()
  notify()
}

/** Mute, the buddy's mute, a channel's or a select's track changed. */
export function subscribeAudio(cb: () => void): () => void {
  init()
  listeners.add(cb)
  return () => {
    listeners.delete(cb)
  }
}

/** The site-wide mute, for React (false while rendering on the server). */
export function useMuted(): boolean {
  return useSyncExternalStore(subscribeAudio, isMuted, () => false)
}

/** The buddy's own mute, for React. */
export function useBuddyMuted(): boolean {
  return useSyncExternalStore(subscribeAudio, isBuddyMuted, () => false)
}

/** Call from a pointer or key handler: lets sound start (on Safari, it must). */
export function unlockAudio() {
  if (!browser()) return
  gestured = true
  wake()
}

/** The shared context for sound effects, once unlocked and while sound is on. */
export function effectsContext(): AudioContext | null {
  if (!ctx || !effects || !audible()) return null
  wake()
  return ctx
}

/** Where sound effects go: under the mute and the pause, not the music's ceiling. */
export function effectsOutput(): AudioNode | null {
  return effects
}

// ——— Development: window.__audio ———

function snapshot() {
  const now = ctx?.currentTime ?? 0
  const gate = outRamp?.at(now) ?? 0
  let peak = 0
  if (meter) {
    const data = new Float32Array(meter.fftSize)
    meter.getFloatTimeDomainData(data)
    for (const x of data) peak = Math.max(peak, Math.abs(x))
  }
  // Everything playing now, fading voices included, of full scale.
  let mix = 0
  for (const name of CHANNELS) {
    const ch = channels[name]
    const level = ch.level?.at(now) ?? 0
    let heard = ch.voice?.fade.at(now) ?? 0
    for (const v of ch.dying) heard += v.fade.at(now)
    mix += gate * MAX_VOLUME * level * heard
  }
  return {
    context: ctx?.state ?? 'none',
    time: Number(now.toFixed(3)),
    gestured: browser() && mayStart(),
    muted: isMuted(),
    paused: !soundAllowed(),
    buddyMuted: isBuddyMuted(),
    audible: audible(),
    max: MAX_VOLUME,
    gate: Number(gate.toFixed(4)),
    /** Measured: the loudest sample in the last ~43 ms of output. */
    peak: Number(peak.toFixed(4)),
    /** Computed: every voice's gain added up (never above `max`). */
    mix: Number(mix.toFixed(4)),
    /** A character select's track, standing in for the buddy's on 'buddy'. */
    select: selectTrack(),
    claims: claims.map((cl) => cl.track),
    channels: Object.fromEntries(
      CHANNELS.map((name) => {
        const ch = channels[name]
        const v = ch.voice
        const level = ch.level?.at(now) ?? 0
        const voice = v?.fade.at(now) ?? 0
        return [
          name,
          {
            want: ch.want,
            effective: effective(name),
            track: v?.track ?? null,
            /** The playing voice's number: a new one means it (re)started. */
            id: v?.id ?? null,
            volume: ch.volume,
            ducked: ch.duck < 1,
            duck: ch.duck,
            /** Its share of the ceiling with other channels playing. */
            share: ch.share,
            level: Number(level.toFixed(4)),
            voice: Number(voice.toFixed(4)),
            /** What reaches the speakers, of full scale: gate × 0.5 × level × voice. */
            gain: Number((gate * MAX_VOLUME * level * voice).toFixed(4)),
            target: Number(
              (
                (outRamp?.target ?? 0) *
                MAX_VOLUME *
                (ch.level?.target ?? 0) *
                (v?.fade.target ?? 0)
              ).toFixed(4),
            ),
            position: v ? Number(position(v, now).toFixed(2)) : null,
            loop: v
              ? [Number(v.loopStart.toFixed(4)), Number(v.loopEnd.toFixed(4))]
              : null,
            /** Voices fading out: [track, voice gain]. */
            fading: [...ch.dying].map((d) => [
              d.track,
              Number(d.fade.at(now).toFixed(4)),
            ]),
          },
        ]
      }),
    ),
    decoded: [...buffers.entries()].map(([id, b]) => ({
      id,
      seconds: Number(b.duration.toFixed(3)),
      frames: b.length,
      rate: b.sampleRate,
    })),
    loading: [...loading],
    failed: [...failed],
  }
}

if (process.env.NODE_ENV !== 'production' && browser()) {
  ;(window as unknown as { __audio: unknown }).__audio = {
    state: snapshot,
    play,
    stop,
    setChannelVolume,
    setBuddyMusic,
    setTileMusic,
    setMuted,
    setBuddyMuted,
    buddyActive,
  }
}
