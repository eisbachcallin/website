/**
 * A damped spring (damping ratio 0.78) sampled into a CSS linear() easing:
 * quick off the mark, a ~2% overshoot, settled by the end. The same curve is
 * written out in EventStage.module.css for the CSS transitions.
 */
const DAMPING = 0.78
/** Decay over the whole animation (envelope e^-7.5 ≈ 0.0006 at the end). */
const DECAY = 7.5
const SAMPLES = 40

function sample() {
  const omega = DECAY / DAMPING
  const damped = omega * Math.sqrt(1 - DAMPING ** 2)
  const points: number[] = []
  for (let i = 0; i <= SAMPLES; i++) {
    const t = i / SAMPLES
    const x =
      1 -
      Math.exp(-DECAY * t) *
        (Math.cos(damped * t) + (DECAY / damped) * Math.sin(damped * t))
    points.push(i === SAMPLES ? 1 : Math.round(x * 1000) / 1000)
  }
  return `linear(${points.join(', ')})`
}

/** For older browsers without linear(): close enough, a little bouncier. */
const FALLBACK = 'cubic-bezier(0.34, 1.3, 0.64, 1)'

let easing: string | undefined

/** The spring as an easing string for the Web Animations API. */
export function springEasing() {
  if (easing === undefined) {
    const spring = sample()
    easing =
      typeof CSS !== 'undefined' &&
      CSS.supports('animation-timing-function', spring)
        ? spring
        : FALLBACK
  }
  return easing
}
