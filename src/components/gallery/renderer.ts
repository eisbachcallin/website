/**
 * WebGL2 renderer: draws each visible poster as a finely subdivided quad and
 * wraps it round the ball (see Lens in math.ts) in the vertex shader, so
 * poster edges really curve (a true lens, not just scaling).
 */

import { RIM_FADE_END, RIM_FADE_START } from './math'
import type { TextureInfo } from './textures'

export interface DrawTile {
  item: number
  /** Tile centre in view px, relative to the lens centre (before the lens). */
  x: number
  y: number
  w: number
  h: number
  /** Resting width (before intro/hover bounces), used to pick texture sharpness. */
  lodW: number
  alpha: number
  /** 0..1, fades the texture in when it first arrives. */
  texMix: number
  /** Googly eyes: [leftX, leftY, rightX, rightY, blink], pupil offsets in −1..1. */
  eyes?: [number, number, number, number, number]
  /** 0..1: the pop-in glitch (sliced, RGB-split). */
  glitch?: number
  /** Holographic foil on hover: [amount 0..1, pointer u, pointer v] (0..1 across the poster). */
  fx?: [number, number, number]
  /** Hover lift, 0..~1.2: a soft drop shadow under the poster grows with it. */
  shadow?: number
  /** Which copy of the poster this is (the engine's own bookkeeping). */
  key?: string
}

export interface FrameParams {
  /** Lens centre on screen (CSS px). */
  cx: number
  cy: number
  /** Offset of the ball's centre from (cx, cy) — makes it wobble. */
  offX: number
  offY: number
  /** The lens (see Lens in math.ts): centre magnification and ball radius. */
  s: number
  R: number
  /** How strongly posters sink into the paper on the way to the rim (0..1). */
  fog: number
  bg: [number, number, number]
  border: [number, number, number]
  ink: [number, number, number]
  /** Seconds, drives the glitch flicker. */
  time: number
  /** Max hover tilt (radians); 0 for reduced motion. */
  foilTilt: number
}

const SEG_X = 12
const SEG_Y = 16

const glsl = (v: number) => v.toFixed(4)

const VERT = `#version 300 es
precision highp float;
in vec2 aPos;
uniform vec2 uResolution;
uniform vec2 uCenter;
uniform vec2 uLensOff;
uniform float uR;     // ball radius (view px)
uniform float uS;     // magnification at the centre
uniform vec2 uTilePos;
uniform vec2 uTileSize;
uniform vec2 uTilt;  // hover lean: rotateX, rotateY (radians)
out vec2 vUv;
out float vT;
const float HORIZON = 1.5707963;
void main() {
  // Lean toward the pointer (a small perspective tilt), then round the ball:
  // the angle θ = |p| / R, shown at s·R·sin θ in the same direction (lensForward).
  vec2 local = (aPos - 0.5) * uTileSize;
  float depth = local.x * sin(uTilt.y) - local.y * sin(uTilt.x);
  float persp = 2.8 * max(uTileSize.x, 1.0);
  local *= persp / (persp + depth);
  vec2 p = uTilePos + local - uLensOff;
  float th = length(p) / uR;
  // sin(min(θ, π/2)) / θ: past the rim a vertex stays on it, never folds back.
  float k = th < 1e-4 ? 1.0 - th * th / 6.0 : sin(min(th, HORIZON)) / th;
  vec2 sp = uCenter + uLensOff + uS * k * p;
  vec2 clip = sp / uResolution * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
  vUv = aPos;
  vT = th / HORIZON;
}`

const FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
in float vT;        // θ / HORIZON: 0 at the centre, 1 at the rim
uniform sampler2D uTex;
uniform float uTexMix;
uniform vec4 uUvRect;
uniform vec3 uBg;
uniform vec3 uBorder;
uniform vec3 uInk;
uniform float uAlpha;
uniform float uDpr;
uniform float uFog;
uniform float uHW;      // tile height / width
uniform float uEyes;    // 1: draw googly eyes
uniform vec4 uPupils;   // left.xy, right.xy in -1..1
uniform float uBlink;   // 0 open .. 1 shut
uniform float uGlitch;  // 0..1 pop-in glitch
uniform float uSeed;
uniform float uTime;
uniform vec3 uFoil;     // hover foil: amount, pointer u, pointer v
uniform vec2 uTileSize; // this quad's size (view px)
uniform vec4 uShadow;   // drop shadow pass: alpha (0: a poster), blur, corner radius (view px), -
uniform vec2 uShadowHalf; // … and the half-size of the shape casting it (view px)
out vec4 outColor;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

// The event page's holographic band: linear-gradient(115deg, transparent 22%,
// pink 36%, cyan 47%, yellow 58%, violet 66%, transparent 78%) at 250% size.
vec4 foilBand(float t) {
  vec3 pink = vec3(1.0, 0.275, 0.824);
  vec3 cyan = vec3(0.275, 0.882, 1.0);
  vec3 yellow = vec3(1.0, 0.925, 0.353);
  vec3 violet = vec3(0.588, 0.431, 1.0);
  if (t < 0.22 || t > 0.78) return vec4(0.0);
  if (t < 0.36) return vec4(pink, 0.6 * (t - 0.22) / 0.14);
  if (t < 0.47) return vec4(mix(pink, cyan, (t - 0.36) / 0.11), 0.6);
  if (t < 0.58) return vec4(mix(cyan, yellow, (t - 0.47) / 0.11), mix(0.6, 0.55, (t - 0.47) / 0.11));
  if (t < 0.66) return vec4(mix(yellow, violet, (t - 0.58) / 0.08), mix(0.55, 0.5, (t - 0.58) / 0.08));
  return vec4(violet, 0.5 * (1.0 - (t - 0.66) / 0.12));
}

const float R = 0.165;  // eye radius, in tile widths
const float PR = 0.078; // pupil radius
const vec3 PUPIL = vec3(0.067, 0.067, 0.078); // dark in both themes: the eyeball is always white

void eye(vec2 p, vec2 c, vec2 look, inout vec3 col) {
  float d = length(p - c);
  float aa = max(fwidth(d), 1e-4);
  float outline = 1.0 - smoothstep(R + 0.014 - aa, R + 0.014 + aa, d);
  float inside = 1.0 - smoothstep(R - aa, R + aa, d);
  col = mix(col, PUPIL, outline);
  float lid = c.y - R + 2.0 * R * uBlink;
  float open = smoothstep(lid - aa, lid + aa, p.y);
  col = mix(col, mix(uBorder, vec3(1.0), open), inside);
  vec2 pc = c + look * (R - PR - 0.018);
  float dp = length(p - pc);
  float pupil = (1.0 - smoothstep(PR - aa, PR + aa, dp)) * inside * open;
  col = mix(col, PUPIL, pupil);
  float shine = 1.0 - smoothstep(0.02 - aa, 0.02 + aa, length(p - pc - vec2(-0.026, -0.026)));
  col = mix(col, vec3(1.0), shine * pupil);
}

void main() {
  // Round the back of the ball (only reached between vertices that straddle
  // the rim): nothing to draw.
  if (vT >= ${glsl(RIM_FADE_END)}) discard;
  float rim = smoothstep(${glsl(RIM_FADE_START)}, ${glsl(RIM_FADE_END)}, vT);
  float fog = mix(smoothstep(0.42, ${glsl(RIM_FADE_END)}, vT) * uFog, 1.0, rim);
  if (uShadow.x > 0.0) {
    // The hovered poster's drop shadow: a blurred rounded box on the paper
    // (premultiplied black, so it darkens whatever is behind the canvas).
    vec2 q = (vUv - 0.5) * uTileSize;
    vec2 d = abs(q) - (uShadowHalf - uShadow.z);
    float sd = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - uShadow.z;
    float a = uShadow.x * (1.0 - smoothstep(-uShadow.y, uShadow.y, sd));
    a *= (1.0 - fog) * (1.0 - rim);
    outColor = vec4(0.0, 0.0, 0.0, a);
    return;
  }
  vec3 empty = mix(uBg, uBorder, 0.14);
  vec3 col = empty;
  // Pop-in glitch: a few horizontal slices jump sideways, colours split.
  vec2 uv = vUv;
  float split = 0.0;
  if (uGlitch > 0.0) {
    float frame = floor(uTime * 30.0);
    float band = floor(vUv.y * 18.0);
    float on = step(0.6, hash(vec2(band + uSeed * 3.1, frame)));
    uv.x += (hash(vec2(band * 1.7, frame + uSeed)) - 0.5) * 0.18 * uGlitch * on;
    split = 0.02 * uGlitch;
  }
  if (uTexMix > 0.0) {
    vec2 tuv = uUvRect.xy + uv * uUvRect.zw;
    vec4 t = texture(uTex, tuv);
    if (split > 0.0) {
      vec2 d = vec2(split * uUvRect.z, 0.0);
      t.r = texture(uTex, tuv + d).r;
      t.b = texture(uTex, tuv - d).b;
    }
    vec3 tex = t.rgb + uBg * (1.0 - t.a);
    col = mix(empty, tex, uTexMix);
  }
  if (uGlitch > 0.0) {
    float scan = hash(vec2(floor(vUv.y * 140.0), floor(uTime * 30.0) + uSeed));
    col += (scan - 0.5) * 0.12 * uGlitch;
  }
  // Holographic foil + glare under the pointer, like the event page's flyer.
  if (uFoil.x > 0.0) {
    vec2 g = uFoil.yz;
    float px = vUv.x + 1.5 * (1.0 - g.x);
    float py = (vUv.y + 1.5 * (1.0 - g.y)) * uHW;
    float L = 2.5 * (0.9063 + uHW * 0.4226);
    float t = 0.5 + ((px - 1.25) * 0.9063 + (py - 1.25 * uHW) * 0.4226) / L;
    vec4 band = foilBand(t);
    vec3 dodge = min(col / max(vec3(1.0) - band.rgb, vec3(0.04)), vec3(1.0));
    col = mix(col, dodge, band.a * 0.4 * uFoil.x);
    vec2 q = vec2(vUv.x, vUv.y * uHW);
    vec2 c = vec2(g.x, g.y * uHW);
    float far = max(max(length(c), length(c - vec2(1.0, 0.0))),
                    max(length(c - vec2(0.0, uHW)), length(c - vec2(1.0, uHW))));
    float r = length(q - c) / far;
    float glare = r < 0.28 ? mix(0.7, 0.15, r / 0.28) : mix(0.15, 0.0, clamp((r - 0.28) / 0.3, 0.0, 1.0));
    vec3 over = mix(2.0 * col, vec3(1.0), step(0.5, col));
    col = mix(col, over, glare * uFoil.x);
  }
  if (uEyes > 0.5) {
    vec2 p = vec2(vUv.x, vUv.y * uHW);
    float y = 0.4 * uHW;
    eye(p, vec2(0.31, y), uPupils.xy, col);
    eye(p, vec2(0.69, y), uPupils.zw, col);
  }
  // 1 CSS px border that stays crisp however the lens stretches the tile.
  vec2 fw = max(fwidth(vUv), vec2(1e-6));
  vec2 dpx = min(vUv, 1.0 - vUv) / fw;
  float edge = min(dpx.x, dpx.y);
  float bw = max(1.0, uDpr);
  col = mix(col, uBorder, 1.0 - smoothstep(bw - 0.5, bw + 0.5, edge));
  // On the way round the ball posters sink into the paper, which sells the
  // curve, and thin out so the dithered backdrop shows through; just before
  // the rim they are gone, so it never shows a hard edge.
  col = mix(col, uBg, fog);
  float a = uAlpha * clamp(edge, 0.0, 1.0) * (1.0 - 0.45 * fog) * (1.0 - rim);
  outColor = vec4(col * a, a);
}`

function compile(gl: WebGL2RenderingContext, type: number, src: string) {
  const sh = gl.createShader(type)!
  gl.shaderSource(sh, src)
  gl.compileShader(sh)
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh)
    gl.deleteShader(sh)
    throw new Error(`Shader compile failed: ${log}`)
  }
  return sh
}

const UNIFORMS = [
  'uResolution',
  'uCenter',
  'uLensOff',
  'uR',
  'uS',
  'uTilePos',
  'uTileSize',
  'uTex',
  'uTexMix',
  'uUvRect',
  'uBg',
  'uBorder',
  'uInk',
  'uAlpha',
  'uDpr',
  'uFog',
  'uHW',
  'uEyes',
  'uPupils',
  'uBlink',
  'uTilt',
  'uGlitch',
  'uSeed',
  'uTime',
  'uFoil',
  'uShadow',
  'uShadowHalf',
] as const
type UniformName = (typeof UNIFORMS)[number]

export class Renderer {
  readonly gl: WebGL2RenderingContext
  private program!: WebGLProgram
  private vao!: WebGLVertexArrayObject
  private buffers: WebGLBuffer[] = []
  private indexCount = 0
  private u = {} as Record<UniformName, WebGLUniformLocation | null>
  private width = 1
  private height = 1
  private dpr = 1

  static create(canvas: HTMLCanvasElement): Renderer | null {
    const gl = canvas.getContext('webgl2', {
      antialias: false, // the fragment shader anti-aliases tile edges itself
      alpha: true, // the dithered backdrop shows between the posters
      depth: false,
      stencil: false,
      premultipliedAlpha: true,
      powerPreference: 'default',
    })
    if (!gl) return null
    try {
      return new Renderer(gl)
    } catch (err) {
      console.error(err)
      return null
    }
  }

  private constructor(gl: WebGL2RenderingContext) {
    this.gl = gl
    this.init()
  }

  /** (Re)create GPU objects — also used after a lost context is restored. */
  init() {
    const gl = this.gl
    const program = gl.createProgram()!
    gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERT))
    gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAG))
    gl.bindAttribLocation(program, 0, 'aPos')
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(`Program link failed: ${gl.getProgramInfoLog(program)}`)
    }
    this.program = program
    for (const name of UNIFORMS)
      this.u[name] = gl.getUniformLocation(program, name)

    const verts: number[] = []
    for (let y = 0; y <= SEG_Y; y++) {
      for (let x = 0; x <= SEG_X; x++) verts.push(x / SEG_X, y / SEG_Y)
    }
    const idx: number[] = []
    for (let y = 0; y < SEG_Y; y++) {
      for (let x = 0; x < SEG_X; x++) {
        const a = y * (SEG_X + 1) + x
        const b = a + 1
        const c = a + SEG_X + 1
        const d = c + 1
        idx.push(a, c, b, b, c, d)
      }
    }
    this.indexCount = idx.length
    const vao = gl.createVertexArray()!
    gl.bindVertexArray(vao)
    const vbo = gl.createBuffer()!
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    const ibo = gl.createBuffer()!
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo)
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW)
    gl.bindVertexArray(null)
    this.vao = vao
    this.buffers = [vbo, ibo]
  }

  resize(width: number, height: number, dpr: number) {
    this.width = width
    this.height = height
    this.dpr = dpr
    const canvas = this.gl.canvas as HTMLCanvasElement
    const w = Math.max(1, Math.round(width * dpr))
    const h = Math.max(1, Math.round(height * dpr))
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
  }

  draw(
    frame: FrameParams,
    tiles: DrawTile[],
    texture: (item: number) => TextureInfo | null,
  ) {
    const gl = this.gl
    const u = this.u
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.useProgram(this.program)
    gl.bindVertexArray(this.vao)
    gl.uniform2f(u.uResolution, this.width, this.height)
    gl.uniform2f(u.uCenter, frame.cx, frame.cy)
    gl.uniform2f(u.uLensOff, frame.offX, frame.offY)
    gl.uniform1f(u.uR, Math.max(1, frame.R))
    gl.uniform1f(u.uS, Math.max(1, frame.s))
    gl.uniform3fv(u.uBg, frame.bg)
    gl.uniform3fv(u.uBorder, frame.border)
    gl.uniform3fv(u.uInk, frame.ink)
    gl.uniform1f(u.uDpr, this.dpr)
    gl.uniform1f(u.uFog, frame.fog)
    gl.uniform1f(u.uTime, frame.time % 1000)
    gl.uniform1i(u.uTex, 0)
    gl.activeTexture(gl.TEXTURE0)

    gl.uniform4f(u.uShadow, 0, 0, 0, 0)
    // Shadows read on light paper at a quarter strength; dark paper needs
    // more to show at all.
    const [br, bgG, bb] = frame.bg
    const shadowAlpha =
      0.2126 * br + 0.7152 * bgG + 0.0722 * bb < 0.4 ? 0.5 : 0.24
    let eyesOn = false
    for (const t of tiles) {
      if (t.alpha <= 0.001 || t.w <= 0.5 || t.h <= 0.5) continue
      if (t.shadow && t.shadow > 0.002) {
        this.drawShadow(t, frame.s, shadowAlpha * t.alpha)
        gl.uniform4f(u.uShadow, 0, 0, 0, 0)
      }
      const info = texture(t.item)
      if (info) {
        gl.bindTexture(gl.TEXTURE_2D, info.tex)
        // Cover-crop the image into the tile.
        const tileAspect = t.w / t.h
        if (info.aspect > tileAspect) {
          const w = tileAspect / info.aspect
          gl.uniform4f(u.uUvRect, (1 - w) / 2, 0, w, 1)
        } else {
          const h = info.aspect / tileAspect
          gl.uniform4f(u.uUvRect, 0, (1 - h) / 2, 1, h)
        }
        gl.uniform1f(u.uTexMix, t.texMix)
      } else {
        gl.uniform1f(u.uTexMix, 0)
      }
      if (t.eyes) {
        gl.uniform1f(u.uEyes, 1)
        gl.uniform4f(u.uPupils, t.eyes[0], t.eyes[1], t.eyes[2], t.eyes[3])
        gl.uniform1f(u.uBlink, t.eyes[4])
        eyesOn = true
      } else if (eyesOn) {
        gl.uniform1f(u.uEyes, 0)
        eyesOn = false
      }
      gl.uniform1f(u.uHW, t.h / t.w)
      gl.uniform1f(u.uGlitch, t.glitch ?? 0)
      gl.uniform1f(u.uSeed, t.item % 97)
      const fx = t.fx
      if (fx) {
        // Lean toward the pointer: the side under it dips away.
        const k = frame.foilTilt * fx[0] * 2
        gl.uniform2f(u.uTilt, (0.5 - fx[2]) * k, (fx[1] - 0.5) * k)
        gl.uniform3f(u.uFoil, fx[0], fx[1], fx[2])
      } else {
        gl.uniform2f(u.uTilt, 0, 0)
        gl.uniform3f(u.uFoil, 0, 0.5, 0.5)
      }
      gl.uniform2f(u.uTilePos, t.x, t.y)
      gl.uniform2f(u.uTileSize, t.w, t.h)
      gl.uniform1f(u.uAlpha, t.alpha)
      gl.drawElements(gl.TRIANGLES, this.indexCount, gl.UNSIGNED_SHORT, 0)
    }
    gl.uniform1f(u.uEyes, 0)
    gl.bindVertexArray(null)
  }

  /**
   * A small, soft drop shadow under a lifted (hovered) poster: a blurred
   * rounded box a touch bigger than the tile, a few px further down, drawn
   * round the ball like the poster itself. Its size, drop and strength grow
   * with the lift.
   */
  private drawShadow(t: DrawTile, s: number, alpha: number) {
    const gl = this.gl
    const u = this.u
    const lift = Math.max(0, t.shadow ?? 0)
    // In screen px at the centre of the ball (view px × s there).
    const px = 1 / Math.max(1, s)
    const blur = (5 + 9 * lift) * px
    const spread = (1 + 2 * lift) * px
    const drop = (2 + 6 * lift) * px
    const hw = t.w / 2 + spread
    const hh = t.h / 2 + spread
    const pad = blur * 1.2
    gl.uniform4f(u.uShadow, alpha * Math.min(1, lift), blur, 4 * px, 0)
    gl.uniform2f(u.uShadowHalf, hw, hh)
    gl.uniform2f(u.uTilt, 0, 0)
    gl.uniform2f(u.uTilePos, t.x, t.y + drop)
    gl.uniform2f(u.uTileSize, 2 * (hw + pad), 2 * (hh + pad))
    gl.uniform1f(u.uAlpha, 1)
    gl.drawElements(gl.TRIANGLES, this.indexCount, gl.UNSIGNED_SHORT, 0)
  }

  /**
   * Free GPU objects but keep the context: React may mount the same canvas
   * again (Strict Mode, fast refresh), and getContext() returns this one.
   */
  destroy() {
    const gl = this.gl
    if (gl.isContextLost()) return
    gl.deleteProgram(this.program)
    gl.deleteVertexArray(this.vao)
    for (const b of this.buffers) gl.deleteBuffer(b)
    this.buffers = []
  }
}
