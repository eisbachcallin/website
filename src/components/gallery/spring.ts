/**
 * A damped spring (mass 1): a = −k·(x − target) − c·v.
 * Semi-implicit Euler with fixed substeps, so it behaves the same at 30, 60
 * or 120 fps. Retargeting keeps the current velocity, so motion is always
 * interruptible.
 *
 * Damping ratio ζ = c / (2√k). ζ < 1 bounces; ζ ≈ 0.5 overshoots ~16%.
 */
export class Spring {
  value: number
  target: number
  velocity = 0
  stiffness: number
  damping: number
  /** Below this distance (and 10× this speed) the spring counts as settled. */
  precision: number

  constructor(value: number, stiffness = 170, damping = 20, precision = 0.01) {
    this.value = value
    this.target = value
    this.stiffness = stiffness
    this.damping = damping
    this.precision = precision
  }

  step(dt: number) {
    if (this.atRest) {
      this.value = this.target
      this.velocity = 0
      return
    }
    const steps = Math.max(1, Math.ceil(dt / (1 / 240)))
    const h = dt / steps
    for (let i = 0; i < steps; i++) {
      const a =
        -this.stiffness * (this.value - this.target) -
        this.damping * this.velocity
      this.velocity += a * h
      this.value += this.velocity * h
    }
  }

  get atRest() {
    return (
      Math.abs(this.value - this.target) < this.precision &&
      Math.abs(this.velocity) < this.precision * 10
    )
  }

  /** Jump to a value with no motion. */
  set(value: number) {
    this.value = value
    this.target = value
    this.velocity = 0
  }

  /** Damping that gives the requested damping ratio for this stiffness. */
  static dampingFor(stiffness: number, ratio: number) {
    return 2 * ratio * Math.sqrt(stiffness)
  }
}
