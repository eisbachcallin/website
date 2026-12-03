/**
 * WebGL2 renderer: draws each visible poster as a finely subdivided quad and
 * bends it through the fisheye lens in the vertex shader, so poster edges
 * really curve (a true lens, not just scaling).
 */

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
}

export interface FrameParams {
  /** Lens centre on screen (CSS px). */
  cx: number
  cy: number
  /** Offset of the bubble's centre from (cx, cy) — makes it wobble. */
  offX: number
  offY: number
  lx: number
  ly: number
  s: number
  mode: number
  fog: number
  bg: [number, number, number]
  border: [number, number, number]
  ink: [number, number, number]
}

const SEG_X = 12
const SEG_Y = 16

const VERT = `#version 300 es
precision highp float;
in vec2 aPos;
uniform vec2 uResolution;
uniform vec2 uCenter;
uniform vec2 uLensOff;
uniform vec2 uLensL;
uniform float uS;
uniform float uMode;
uniform vec2 uTilePos;
uniform vec2 uTileSize;
out vec2 vUv;
out float vR;
void main() {
  vec2 p = uTilePos + (aPos - 0.5) * uTileSize - uLensOff;
  vec2 q = p / uLensL;
  q.y *= 1.0 - uMode;
  float r2 = dot(q, q);
  float k = uS / sqrt(1.0 + (uS * uS - 1.0) * r2);
  vec2 sp = uCenter + uLensOff + p * k;
  vec2 clip = sp / uResolution * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
  vUv = aPos;
  vR = sqrt(r2);
}`

const FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
in float vR;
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
out vec4 outColor;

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
  vec3 empty = mix(uBg, uBorder, 0.14);
  vec3 col = empty;
  if (uTexMix > 0.0) {
    vec4 t = texture(uTex, uUvRect.xy + vUv * uUvRect.zw);
    vec3 tex = t.rgb + uBg * (1.0 - t.a);
    col = mix(empty, tex, uTexMix);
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
  // Far-out posters sink into the background, which sells the bubble.
  col = mix(col, uBg, smoothstep(0.85, 2.4, vR) * uFog);
  float a = uAlpha * clamp(edge, 0.0, 1.0);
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
  'uLensL',
  'uS',
  'uMode',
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
      alpha: false,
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
    gl.clearColor(frame.bg[0], frame.bg[1], frame.bg[2], 1)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.useProgram(this.program)
    gl.bindVertexArray(this.vao)
    gl.uniform2f(u.uResolution, this.width, this.height)
    gl.uniform2f(u.uCenter, frame.cx, frame.cy)
    gl.uniform2f(u.uLensOff, frame.offX, frame.offY)
    gl.uniform2f(u.uLensL, frame.lx, frame.ly)
    gl.uniform1f(u.uS, Math.max(1, frame.s))
    gl.uniform1f(u.uMode, frame.mode)
    gl.uniform3fv(u.uBg, frame.bg)
    gl.uniform3fv(u.uBorder, frame.border)
    gl.uniform3fv(u.uInk, frame.ink)
    gl.uniform1f(u.uDpr, this.dpr)
    gl.uniform1f(u.uFog, frame.fog)
    gl.uniform1i(u.uTex, 0)
    gl.activeTexture(gl.TEXTURE0)

    let eyesOn = false
    for (const t of tiles) {
      if (t.alpha <= 0.001 || t.w <= 0.5 || t.h <= 0.5) continue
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
      gl.uniform2f(u.uTilePos, t.x, t.y)
      gl.uniform2f(u.uTileSize, t.w, t.h)
      gl.uniform1f(u.uAlpha, t.alpha)
      gl.drawElements(gl.TRIANGLES, this.indexCount, gl.UNSIGNED_SHORT, 0)
    }
    gl.uniform1f(u.uEyes, 0)
    gl.bindVertexArray(null)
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
