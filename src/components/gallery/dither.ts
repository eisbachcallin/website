/**
 * The wall's backdrop: slow, smoky noise drawn as sparse ordered-dither
 * pixels in the ink colour, a few percent strong. It has its own small
 * low-resolution canvas (one canvas pixel = a couple of CSS pixels, scaled up
 * crisp) and its own unhurried frame loop, so the poster wall can stay idle
 * while this drifts behind it.
 */

import { motionAllowed, subscribeMotion } from '@/lib/motion'

const VERT = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`

const FRAG = `#version 300 es
precision highp float;
uniform float uPx;    // CSS px per canvas px
uniform float uTime;  // seconds
uniform vec2 uOff;    // parallax, CSS px
uniform vec3 uInk;
uniform float uAlpha;
out vec4 outColor;

// 3D simplex noise (Ashima Arts / Stefan Gustavson, MIT).
vec4 permute(vec4 x) { return mod(((x * 34.0) + 1.0) * x, 289.0); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }
float snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + 2.0 * C.xxx;
  vec3 x3 = x0 - 1.0 + 3.0 * C.xxx;
  i = mod(i, 289.0);
  vec4 p = permute(permute(permute(
    i.z + vec4(0.0, i1.z, i2.z, 1.0)) +
    i.y + vec4(0.0, i1.y, i2.y, 1.0)) +
    i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 1.0 / 7.0;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}

float fbm(vec3 p) {
  float sum = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 4; i++) {
    sum += amp * snoise(p);
    p = p * 2.03 + vec3(17.1, 9.2, 3.7);
    amp *= 0.5;
  }
  return sum;
}

// Ordered (Bayer) dither threshold for an 8x8 tile, 0..1.
float bayer2(vec2 a) { a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
float bayer8(vec2 a) { return bayer4(0.5 * a) * 0.25 + bayer2(a); }

void main() {
  vec2 cell = floor(gl_FragCoord.xy);
  vec2 p = ((cell + 0.5) * uPx + uOff) / 560.0;
  float t = uTime * 0.045;
  // A slow domain warp turns plain noise into drifting, smoky waves.
  vec2 q = vec2(fbm(vec3(p, t)), fbm(vec3(p + vec2(5.2, 1.3), t + 3.1)));
  float f = 0.5 + 0.5 * fbm(vec3(p + 0.85 * q + vec2(t * 0.6, -t * 0.25), t * 0.55));
  float density = smoothstep(0.4, 0.86, f) * 0.62;
  float on = step(bayer8(cell) + 0.5 / 64.0, density);
  float a = uAlpha * on;
  outColor = vec4(uInk * a, a);
}`

export interface DitherOptions {
  canvas: HTMLCanvasElement
  /** How far the wall has travelled (view px); the backdrop drifts a little with it. */
  camera?: () => [number, number]
}

type Rgb = [number, number, number]

/**
 * How the dots look in each theme, for every page that has the backdrop
 * (the wall, event pages, /about, /camp): the ink colour, this strong. Dark
 * paper swallows faint dots (screens crush their darkest greys), so at
 * night they're stronger to read about as subtly as by day.
 */
const STRENGTH = { light: 0.06, dark: 0.085 }

/** The current theme's dots: ink (0..1 floats) and strength. */
export function ditherTone(): { ink: Rgb; alpha: number } {
  const root = document.documentElement
  const [r = 0, g = 0, b = 0] = getComputedStyle(root)
    .getPropertyValue('--c-ink')
    .trim()
    .split(/\s+/)
    .map(Number)
  return {
    ink: [r / 255, g / 255, b / 255],
    alpha: root.dataset.theme === 'dark' ? STRENGTH.dark : STRENGTH.light,
  }
}

/** CSS pixels per backdrop pixel, nudged so it's a whole number of device pixels. */
const PIXEL = 2
/** How much of the wall's movement the backdrop follows. */
const PARALLAX = 0.12
/** Frames per second while nothing else moves. */
const FPS = 30

export class Dither {
  private gl: WebGL2RenderingContext
  private program: WebGLProgram | null = null
  private vao: WebGLVertexArrayObject | null = null
  private buffer: WebGLBuffer | null = null
  private u: Record<string, WebGLUniformLocation | null> = {}
  private raf = 0
  private px = PIXEL
  private ink: Rgb = [0, 0, 0]
  private alpha = 0.05
  private clock = 0
  private last = -1
  private drawnAt = -Infinity
  private off: [number, number] = [0, 0]
  private cam: [number, number] | null = null
  private running = false
  private dirty = true
  private lost = false
  private resizeObserver: ResizeObserver
  private dprQuery: MediaQueryList | null = null
  /**
   * Motion paused or reduced: one still frame, redrawn only when something
   * changes (colours, size), and it doesn't follow the wall. Live.
   */
  private still = !motionAllowed()
  private unsubscribeMotion: () => void

  static create(opts: DitherOptions): Dither | null {
    const gl = opts.canvas.getContext('webgl2', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'low-power',
    })
    if (!gl) return null
    try {
      return new Dither(gl, opts)
    } catch (err) {
      console.error(err)
      return null
    }
  }

  private opts: DitherOptions

  private constructor(gl: WebGL2RenderingContext, opts: DitherOptions) {
    this.gl = gl
    this.opts = opts
    this.init()
    this.resizeObserver = new ResizeObserver(() => this.resize())
    const parent = opts.canvas.parentElement
    if (parent) this.resizeObserver.observe(parent)
    opts.canvas.addEventListener('webglcontextlost', this.onLost)
    opts.canvas.addEventListener('webglcontextrestored', this.onRestored)
    document.addEventListener('visibilitychange', this.onVisibility)
    this.unsubscribeMotion = subscribeMotion(this.onMotion)
    this.watchDpr()
    this.resize()
  }

  private onMotion = () => {
    const still = !motionAllowed()
    if (still === this.still) return
    this.still = still
    // Picks up where it stopped: no jump in time, nor to wherever the wall
    // was dragged meanwhile.
    this.last = -1
    this.cam = null
    this.kick()
  }

  /** Re-measure when the window moves to a screen with another pixel ratio (or zoom). */
  private watchDpr() {
    this.dprQuery?.removeEventListener('change', this.onDprChange)
    this.dprQuery = matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`)
    this.dprQuery.addEventListener('change', this.onDprChange)
  }

  private onDprChange = () => {
    this.watchDpr()
    this.resize()
  }

  private init() {
    const gl = this.gl
    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type)!
      gl.shaderSource(sh, src)
      gl.compileShader(sh)
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS))
        throw new Error(`Dither shader: ${gl.getShaderInfoLog(sh)}`)
      return sh
    }
    const program = gl.createProgram()!
    const vs = compile(gl.VERTEX_SHADER, VERT)
    const fs = compile(gl.FRAGMENT_SHADER, FRAG)
    gl.attachShader(program, vs)
    gl.attachShader(program, fs)
    gl.bindAttribLocation(program, 0, 'aPos')
    gl.linkProgram(program)
    gl.deleteShader(vs)
    gl.deleteShader(fs)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw new Error(`Dither program: ${gl.getProgramInfoLog(program)}`)
    this.program = program
    for (const name of ['uPx', 'uTime', 'uOff', 'uInk', 'uAlpha'])
      this.u[name] = gl.getUniformLocation(program, name)

    this.vao = gl.createVertexArray()
    gl.bindVertexArray(this.vao)
    this.buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW,
    )
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    gl.bindVertexArray(null)
  }

  /** Take on the current theme's dots (see ditherTone); again on a theme switch. */
  matchTheme() {
    const { ink, alpha } = ditherTone()
    this.ink = ink
    this.alpha = alpha
    this.dirty = true
    this.kick()
  }

  /** Start (or resume) drawing. */
  start() {
    this.running = true
    this.dirty = true
    this.kick()
  }

  stop() {
    this.running = false
    cancelAnimationFrame(this.raf)
    this.raf = 0
  }

  destroy() {
    this.stop()
    this.resizeObserver.disconnect()
    this.opts.canvas.removeEventListener('webglcontextlost', this.onLost)
    this.opts.canvas.removeEventListener(
      'webglcontextrestored',
      this.onRestored,
    )
    document.removeEventListener('visibilitychange', this.onVisibility)
    this.dprQuery?.removeEventListener('change', this.onDprChange)
    this.unsubscribeMotion()
    const gl = this.gl
    if (!gl.isContextLost()) {
      gl.deleteProgram(this.program)
      gl.deleteVertexArray(this.vao)
      gl.deleteBuffer(this.buffer)
    }
  }

  private kick() {
    if (this.running && !this.raf && !this.lost && !document.hidden)
      this.raf = requestAnimationFrame(this.frame)
  }

  private resize() {
    const canvas = this.opts.canvas
    const parent = canvas.parentElement
    if (!parent) return
    const w = parent.clientWidth
    const h = parent.clientHeight
    if (!w || !h) return
    const dpr = window.devicePixelRatio || 1
    this.px = Math.max(1, Math.round(PIXEL * dpr)) / dpr
    const cols = Math.ceil(w / this.px)
    const rows = Math.ceil(h / this.px)
    const changed = canvas.width !== cols || canvas.height !== rows
    if (changed) {
      canvas.width = cols
      canvas.height = rows
    }
    canvas.style.width = `${cols * this.px}px`
    canvas.style.height = `${rows * this.px}px`
    // Resizing clears the canvas: paint it again right away, not a frame
    // later, so the backdrop doesn't blink while the window is dragged.
    if (changed && this.running && !this.lost && !document.hidden) {
      this.draw()
      this.drawnAt = performance.now()
      this.dirty = false
      return
    }
    this.dirty = true
    this.kick()
  }

  private frame = (now: number) => {
    this.raf = 0
    if (!this.running || this.lost || document.hidden) return
    const still = this.still
    if (this.last >= 0 && !still) this.clock += Math.min(now - this.last, 100)
    this.last = now

    // Follow the wall a little; a jump (a mode switch, a resize) isn't motion.
    let moved = false
    const cam = this.opts.camera?.()
    if (cam) {
      if (this.cam && !still) {
        const dx = cam[0] - this.cam[0]
        const dy = cam[1] - this.cam[1]
        if (Math.hypot(dx, dy) < 600 && (dx || dy)) {
          this.off[0] += dx * PARALLAX
          this.off[1] += dy * PARALLAX
          moved = true
        }
      }
      this.cam = cam
    }

    if (
      this.dirty ||
      moved ||
      (!still && now - this.drawnAt >= 1000 / FPS - 2)
    ) {
      this.draw()
      this.drawnAt = now
      this.dirty = false
    }
    // Held still: one frame, redrawn only when something changes.
    if (!still) this.kick()
  }

  private draw() {
    const gl = this.gl
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.useProgram(this.program)
    gl.bindVertexArray(this.vao)
    gl.uniform1f(this.u.uPx, this.px)
    // Wrap the clock (a visible pop, but only every ~5.5 hours) well before
    // float precision suffers.
    gl.uniform1f(this.u.uTime, (this.clock / 1000) % 20000)
    // Canvas y runs up; the wall's camera y runs down.
    gl.uniform2f(this.u.uOff, this.off[0], -this.off[1])
    gl.uniform3fv(this.u.uInk, this.ink)
    gl.uniform1f(this.u.uAlpha, this.alpha)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.bindVertexArray(null)
  }

  private onVisibility = () => {
    if (document.hidden) {
      cancelAnimationFrame(this.raf)
      this.raf = 0
    } else {
      this.last = -1
      this.kick()
    }
  }

  private onLost = (e: Event) => {
    e.preventDefault()
    this.lost = true
    cancelAnimationFrame(this.raf)
    this.raf = 0
  }

  private onRestored = () => {
    this.lost = false
    try {
      this.init()
    } catch (err) {
      console.error(err)
      return
    }
    this.dirty = true
    this.kick()
  }
}
