/**
 * The clown's choreography: pure maths, no three.js. A 16-beat loop of four
 * moves (fist pumps, raise the roof, windmill flail, jump) that crossfade into
 * each other. Every move returns a full pose; the rig turns it into joints.
 */

export const BPM = 120

const POSE_KEYS = [
  // Whole body
  'y', // bounce / jump height
  'x', // drift left / right
  'yaw', // turn
  'squash', // + squashes, − stretches
  // Hips and chest
  'hipX',
  'hipRoll',
  'hipTwist',
  'chestPitch',
  'chestRoll',
  'chestTwist',
  // Head
  'headPitch', // + nods down
  'headRoll',
  'headYaw',
  // Arms, mirrored: "out" lifts sideways, "fwd" lifts forwards
  'lOut',
  'lFwd',
  'lElbow',
  'lElbowOut',
  'rOut',
  'rFwd',
  'rElbow',
  'rElbowOut',
  // Feet on the floor (x is outward from the centre)
  'lFootX',
  'lFootZ',
  'lLift',
  'lHeel',
  'rFootX',
  'rFootZ',
  'rLift',
  'rHeel',
  // Face and fluff
  'brow',
  'hair',
] as const

export type PoseKey = (typeof POSE_KEYS)[number]
export type Pose = Record<PoseKey, number>

export function neutralPose(): Pose {
  const p = {} as Pose
  for (const k of POSE_KEYS) p[k] = 0
  p.lOut = p.rOut = 0.22
  p.lFwd = p.rFwd = 0.12
  p.lElbow = p.rElbow = 0.3
  p.lFootX = p.rFootX = 0.2
  return p
}

export function copyPose(out: Pose, p: Pose) {
  for (const k of POSE_KEYS) out[k] = p[k]
}

function addScaled(out: Pose, p: Pose, w: number) {
  for (const k of POSE_KEYS) out[k] += p[k] * w
}

const TAU = Math.PI * 2
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const frac = (v: number) => v - Math.floor(v)
/** Wraps an angle into (centre − π, centre + π]. */
const wrapAround = (a: number, centre: number) =>
  a - TAU * Math.round((a - centre) / TAU)

/** 1 on the beat, easing back to 0 in between: where the knees give. */
export const hit = (beat: number) => {
  const c = 0.5 + 0.5 * Math.cos(TAU * frac(beat))
  return c * Math.sqrt(c)
}

const easeInOut = (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * clamp01(t))

// ───────────── Moves ─────────────

/** Bounce, hip sway and alternating fist pumps. */
function pump(b: number, p: Pose) {
  const h = hit(b)
  const sway = Math.sin(Math.PI * b)
  p.y = -0.085 * h
  p.squash = 0.05 * h
  p.x = 0.05 * Math.sin((Math.PI * b) / 2)
  p.yaw = 0.32 * Math.sin((Math.PI * b) / 4)
  p.hipX = 0.05 * sway
  p.hipRoll = 0.11 * sway
  p.hipTwist = 0.16 * sway
  p.chestRoll = -0.15 * sway
  p.chestTwist = -0.12 * sway
  p.chestPitch = 0.08 * h
  p.headPitch = 0.2 * h - 0.04
  p.headRoll = 0.1 * Math.sin(Math.PI * b + 0.7)

  // Left fist up on even beats, right on odd.
  const c = Math.cos(Math.PI * b)
  const up = 0.5 + 0.5 * Math.sign(c) * Math.pow(Math.abs(c), 0.55)
  p.lOut = lerp(0.3, 0.45, up)
  p.lFwd = lerp(0.85, 2.85, up)
  p.lElbow = lerp(1.9, 0.2, up)
  p.rOut = lerp(0.3, 0.45, 1 - up)
  p.rFwd = lerp(0.85, 2.85, 1 - up)
  p.rElbow = lerp(1.9, 0.2, 1 - up)

  p.lFootX = p.rFootX = 0.21
  p.lHeel = 0.35 * Math.max(0, -sway) * h
  p.rHeel = 0.35 * Math.max(0, sway) * h
  p.hair = h
}

/** Both hands up, pushing the ceiling on every beat. */
function roof(b: number, p: Pose) {
  const h = hit(b)
  const sway = Math.sin(Math.PI * b)
  p.y = -0.095 * h
  p.squash = 0.06 * h
  p.yaw = -0.26 * Math.sin((Math.PI * (b - 8)) / 4)
  p.hipX = 0.06 * sway
  p.hipRoll = 0.13 * sway
  p.hipTwist = -0.1 * sway
  p.chestRoll = -0.12 * sway
  p.chestPitch = -0.06
  p.headPitch = -0.22 + 0.18 * h
  p.headRoll = -0.08 * sway

  p.lOut = p.rOut = 1.6 + 0.55 * h
  p.lFwd = p.rFwd = 0.3
  p.lElbow = p.rElbow = 0.15
  p.lElbowOut = p.rElbowOut = 1.45 - 0.8 * h

  p.lFootX = p.rFootX = 0.25
  p.lHeel = 0.45 * Math.max(0, sway)
  p.rHeel = 0.45 * Math.max(0, -sway)
  p.lLift = 0.02 * Math.max(0, sway)
  p.rLift = 0.02 * Math.max(0, -sway)
  p.brow = 0.5
  p.hair = h
}

/** Windmill arms, knees up, head shaking: the clown loses it. */
function flail(b: number, p: Pose) {
  const v = b - 12
  const run = Math.sin(TAU * v)
  p.y = -0.06 * hit(b * 2)
  p.squash = 0.03 * hit(b * 2)
  p.yaw = 0.18 * Math.sin(Math.PI * v)
  p.hipTwist = -0.18 * run
  p.chestTwist = 0.26 * run
  p.chestPitch = 0.08
  p.headYaw = 0.32 * Math.sin(TAU * v + 0.5)
  p.headRoll = 0.14 * Math.sin(Math.PI * v * 2 + 1)
  p.headPitch = -0.08

  // One turn per beat, arms half a turn apart. The angle wraps half a turn
  // from where it starts, i.e. mid-move, never during a crossfade.
  const startL = 0.7
  const startR = startL + Math.PI
  p.lFwd = wrapAround(startL + TAU * v, startL)
  p.rFwd = wrapAround(startR + TAU * v, startR)
  p.lOut = p.rOut = 0.32
  p.lElbow = 0.45 + 0.35 * Math.sin(TAU * v * 2)
  p.rElbow = 0.45 + 0.35 * Math.sin(TAU * v * 2 + Math.PI)

  p.lFootX = p.rFootX = 0.19
  p.lLift = 0.17 * Math.max(0, run)
  p.rLift = 0.17 * Math.max(0, -run)
  p.brow = 1
  p.hair = 0.5 + 0.5 * run
}

/** Crouch, launch, spin (or star jump on alternate loops), land with a squash. */
function jump(b: number, p: Pose, loop: number) {
  const u = b - 14
  const spin = loop % 2 === 0
  const dir = loop % 4 < 2 ? 1 : -1

  // Crouch: 0 → 0.5
  const crouch = smooth(0, 0.5, u) * (1 - smooth(0.5, 0.62, u))
  // Air: 0.5 → 1.5
  const a = clamp01((u - 0.5) / 1)
  const air = u > 0.5 && u < 1.5 ? 4 * a * (1 - a) : 0
  // Landing: 1.5 → 2
  const l = clamp01((u - 1.5) / 0.5)
  const land = u >= 1.5 ? Math.sin(Math.PI * clamp01(l * 1.3)) : 0

  p.y = -0.2 * crouch + 0.42 * air - 0.16 * land
  p.squash = 0.1 * crouch - 0.04 * air + 0.11 * land
  p.yaw = spin && u > 0.5 && u < 1.5 ? dir * TAU * easeInOut(a) : 0
  p.chestPitch = 0.28 * crouch - 0.1 * air + 0.12 * land
  p.headPitch = 0.12 * crouch - 0.2 * air
  p.brow = air

  // Arms: swing back, shoot up into a V, "ta-da" on landing.
  const up = smooth(0.35, 0.7, u)
  const tada = smooth(1.35, 1.75, u)
  const armOut = lerp(lerp(0.4, spin ? 2.55 : 2.25, up), 1.35, tada)
  const armFwd = lerp(lerp(-0.75 * crouch, 0.25, up), 0.35, tada)
  p.lOut = p.rOut = armOut
  p.lFwd = p.rFwd = armFwd
  p.lElbow = p.rElbow = lerp(0.4, 0.12, up)
  p.lElbowOut = p.rElbowOut = lerp(0, 0.35, tada) - 0.2 * up * (1 - tada)

  // Legs: tuck for the spin, spread for the star.
  p.lFootX = p.rFootX = 0.2 + (spin ? 0.02 : 0.24) * air
  p.lLift = p.rLift = p.y > 0 ? p.y + (spin ? 0.16 : 0.03) * air : 0
  p.hair = air
}

interface Move {
  start: number
  end: number
  run: (b: number, p: Pose, loop: number) => void
}

const LOOP = 16
const FADE = 0.3
const MOVES: Move[] = [
  { start: 0, end: 8, run: pump },
  { start: 8, end: 12, run: roof },
  { start: 12, end: 14, run: flail },
  { start: 14, end: 16, run: jump },
]

const scratch = neutralPose()
const base = neutralPose()

/** The dance at a given (fractional) beat. */
export function dance(beat: number, out: Pose) {
  const loop = Math.floor(beat / LOOP)
  const b = beat - loop * LOOP
  for (const k of POSE_KEYS) out[k] = 0
  let total = 0
  for (const m of MOVES) {
    // The loop wraps, so also look one loop back and ahead.
    for (const shift of [-LOOP, 0, LOOP]) {
      const lb = b + shift
      const w =
        smooth(m.start - FADE, m.start + FADE, lb) *
        (1 - smooth(m.end - FADE, m.end + FADE, lb))
      if (w <= 0) continue
      copyPose(scratch, base)
      m.run(lb, scratch, loop - shift / LOOP)
      addScaled(out, scratch, w)
      total += w
    }
  }
  if (total > 0) for (const k of POSE_KEYS) out[k] /= total
}

/** Standing still for reduced motion: just breathing. */
export function idle(time: number, out: Pose) {
  copyPose(out, base)
  const breath = Math.sin(time * 1.5)
  out.y = -0.006 * (0.5 + 0.5 * breath)
  out.chestPitch = -0.015 * breath
  out.hipRoll = 0.02 * Math.sin(time * 0.6)
  out.chestRoll = -0.02 * Math.sin(time * 0.6)
  out.lOut += 0.02 * breath
  out.rOut += 0.02 * breath
  out.headRoll = 0.04 * Math.sin(time * 0.6 + 1)
}
