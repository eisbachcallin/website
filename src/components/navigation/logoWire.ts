/**
 * The header logo's turn as a 3D wireframe: the logo extruded a little and
 * drawn as neon edge lines, the intro's look at 40px. A depth-only copy of
 * the solid hides the lines behind it; those come back very faintly. Only
 * ever loaded with a dynamic import (on the first turn), so three stays out
 * of the page bundles.
 */

import {
  DoubleSide,
  ExtrudeGeometry,
  GreaterDepth,
  Group,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Scene,
  type Shape,
  type Vector2,
  WebGLRenderer,
} from 'three'
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js'
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js'
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js'
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js'
import { DEPTH, LOGO_PATHS, LOGO_SIZE, NEON } from '../intro/logo'

/** Points per curve: round enough at this size, and few lines to draw. */
const CURVE_SEGMENTS = 10
/**
 * Roughly how far apart (in logo units) the ribs along the sides sit: far
 * sparser than the intro's, or the 3px-wide rings fill in solid at 40px.
 */
const RIB_SPACING = 40
/** A turn sharper than this always gets a rib, so corners read crisply. */
const CORNER_COS = Math.cos(MathUtils.degToRad(28))
/** Camera distance in logo sizes: the CSS coin's gentle perspective. */
const DISTANCE = 5.5 * LOGO_SIZE
/** Line widths in CSS px: the visible edges, and the hidden ones behind. */
const LINE = 1
const HIDDEN_LINE = 0.75
const HIDDEN_OPACITY = 0.22

export interface LogoWire {
  /**
   * Draws one frame: the logo turned `angle` radians about its vertical
   * axis, that axis tipped `tilt` radians towards the viewer (so you look
   * down on it a little), all scaled by `scale`.
   */
  render(angle: number, tilt: number, scale: number): void
  /** The canvas's size in CSS px and the pixel ratio to draw it at. */
  setSize(size: number, pixelRatio: number): void
  /** The lines' colour (any CSS colour three understands, e.g. '#39ff14'). */
  setColor(color: string): void
  /** The browser took the WebGL context away: this one can't draw any more. */
  readonly lost: boolean
  dispose(): void
}

/** The logo's outlines and wireframe, worked out once and kept. */
let parts: { shapes: Shape[]; lines: Float32Array } | null = null

function logoShapes(): Shape[] {
  const paths = LOGO_PATHS.map(
    (p) => `<path d="${p.d}"${p.evenOdd ? ' fill-rule="evenodd"' : ''}/>`,
  ).join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${LOGO_SIZE} ${LOGO_SIZE}">${paths}</svg>`
  return new SVGLoader().parse(svg).paths.flatMap((p) => p.toShapes())
}

/** Every outline (outer edges and holes) as a closed loop of points. */
function outlines(shapes: Shape[]): Vector2[][] {
  const loops: Vector2[][] = []
  for (const shape of shapes) {
    const { shape: outer, holes } = shape.extractPoints(CURVE_SEGMENTS)
    for (const loop of [outer, ...holes]) {
      const pts = loop.filter(
        (p, i) => i === 0 || p.distanceToSquared(loop[i - 1]) > 1e-6,
      )
      if (pts.length > 2 && pts[0].distanceToSquared(pts.at(-1)!) < 1e-6) {
        pts.pop()
      }
      if (pts.length > 2) loops.push(pts)
    }
  }
  return loops
}

/**
 * Line segments for the wireframe: each outline on the front and the back
 * face, plus ribs joining them along the sides (at corners and every few
 * units), centred on the origin with y pointing up.
 */
function wireframe(loops: Vector2[][]): Float32Array {
  const c = LOGO_SIZE / 2
  const z = DEPTH / 2
  const out: number[] = []
  const seg = (a: Vector2, za: number, b: Vector2, zb: number) =>
    out.push(a.x - c, c - a.y, za, b.x - c, c - b.y, zb)

  for (const pts of loops) {
    const n = pts.length
    let run = RIB_SPACING
    for (let i = 0; i < n; i++) {
      const prev = pts[(i - 1 + n) % n]
      const p = pts[i]
      const next = pts[(i + 1) % n]
      seg(p, z, next, z)
      seg(p, -z, next, -z)

      const inX = p.x - prev.x
      const inY = p.y - prev.y
      const outX = next.x - p.x
      const outY = next.y - p.y
      const cos =
        (inX * outX + inY * outY) /
        (Math.hypot(inX, inY) * Math.hypot(outX, outY) || 1)
      if (cos < CORNER_COS || run >= RIB_SPACING) {
        seg(p, z, p, -z)
        run = 0
      }
      run += Math.hypot(outX, outY)
    }
  }
  return new Float32Array(out)
}

/**
 * The wireframe on `canvas`, the logo `logoPx` CSS px wide at rest and
 * centred. Throws when WebGL isn't available; the caller turns the CSS coin
 * then.
 */
export function createLogoWire(
  canvas: HTMLCanvasElement,
  logoPx: number,
): LogoWire {
  // The context is asked for here, so no WebGL is a quiet throw (three would
  // log an error for it first).
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    antialias: true,
    depth: true,
    stencil: false,
    premultipliedAlpha: true,
    powerPreference: 'low-power',
  })
  if (!gl) throw new Error('No WebGL 2')
  const renderer = new WebGLRenderer({ canvas, context: gl })
  renderer.setClearColor(0x000000, 0)

  let lost = false
  const onLost = () => {
    lost = true
  }
  canvas.addEventListener('webglcontextlost', onLost)

  parts ??= (() => {
    const shapes = logoShapes()
    return { shapes, lines: wireframe(outlines(shapes)) }
  })()

  const scene = new Scene()
  const tilt = new Group()
  const spin = new Group()
  tilt.add(spin)
  scene.add(tilt)

  // The solid only writes depth: it hides what's behind it but stays clear,
  // so the page shows through and the CSS glow only catches the lines.
  const solid = new ExtrudeGeometry(parts.shapes, {
    depth: DEPTH,
    bevelEnabled: false,
    curveSegments: CURVE_SEGMENTS,
  })
  solid.translate(-LOGO_SIZE / 2, -LOGO_SIZE / 2, -DEPTH / 2)
  solid.scale(1, -1, 1) // SVG y points down
  const solidMaterial = new MeshBasicMaterial({
    colorWrite: false,
    side: DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  })
  const occluder = new Mesh(solid, solidMaterial)
  occluder.renderOrder = 0

  const lines = new LineSegmentsGeometry().setPositions(parts.lines)
  const frontMaterial = new LineMaterial({
    color: NEON,
    linewidth: LINE,
    depthWrite: false,
  })
  const hiddenMaterial = new LineMaterial({
    color: NEON,
    linewidth: HIDDEN_LINE,
    transparent: true,
    opacity: HIDDEN_OPACITY,
    depthWrite: false,
    depthFunc: GreaterDepth, // only where the solid is in front
  })
  const front = new LineSegments2(lines, frontMaterial)
  front.renderOrder = 1
  const hidden = new LineSegments2(lines, hiddenMaterial)
  hidden.renderOrder = 2
  spin.add(occluder, front, hidden)

  const camera = new PerspectiveCamera(30, 1, DISTANCE / 4, DISTANCE * 2)
  camera.position.set(0, 0, DISTANCE)
  let size = 0
  let ratio = 0

  return {
    get lost() {
      return lost
    },
    render(angle, tiltBy, scale) {
      if (lost) return
      spin.rotation.y = angle
      tilt.rotation.x = tiltBy
      tilt.scale.setScalar(scale)
      renderer.render(scene, camera)
    },
    setColor(color) {
      frontMaterial.color.set(color)
      hiddenMaterial.color.set(color)
    },
    setSize(next, pixelRatio) {
      if (next <= 0 || (next === size && pixelRatio === ratio)) return
      size = next
      ratio = pixelRatio
      renderer.setPixelRatio(pixelRatio)
      renderer.setSize(next, next, false)
      // The logo, `logoPx` wide in a `next` px canvas, at its resting depth.
      const half = (LOGO_SIZE / 2) * (next / logoPx)
      camera.fov = MathUtils.radToDeg(2 * Math.atan(half / DISTANCE))
      camera.updateProjectionMatrix()
    },
    dispose() {
      canvas.removeEventListener('webglcontextlost', onLost)
      solid.dispose()
      lines.dispose()
      solidMaterial.dispose()
      frontMaterial.dispose()
      hiddenMaterial.dispose()
      renderer.dispose()
      // (A lost context has nothing left to give back.)
      if (!lost) renderer.forceContextLoss()
    },
  }
}
