/**
 * The intro's three.js scene: the logo extruded a little and drawn as a neon
 * wireframe. A depth-only copy of the solid hides the lines behind it, and
 * those hidden lines come back very faintly, like an old CAD screen. Only
 * ever loaded with a dynamic import, so three stays out of the page bundles.
 */

import {
  DoubleSide,
  ExtrudeGeometry,
  GreaterDepth,
  Group,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  Scene,
  type Shape,
  type Vector2,
  WebGLRenderer,
} from 'three'
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js'
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js'
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js'
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js'
import { DEPTH, LOGO_PATHS, LOGO_SIZE, NEON, STAGE_UNITS, TILT } from './logo'

/** Points per curve: smooth circles without a heavy mesh. */
const CURVE_SEGMENTS = 16
/** Roughly how far apart (in logo units) the ribs along the sides sit. */
const RIB_SPACING = 14
/** A turn sharper than this always gets a rib, so corners read crisply. */
const CORNER_COS = Math.cos(MathUtils.degToRad(28))

export interface IntroScene {
  /** Draws one frame with the logo turned `angle` radians about the vertical. */
  render(angle: number): void
  /** Canvas size in CSS px. */
  setSize(width: number, height: number): void
  dispose(): void
}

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

/** Throws when WebGL isn't available; the caller keeps the CSS logo then. */
export function createIntroScene(canvas: HTMLCanvasElement): IntroScene {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.setClearColor(0x000000, 0)

  const scene = new Scene()
  const spin = new Group()
  scene.add(spin)

  const shapes = logoShapes()

  // The solid only writes depth: it hides what's behind it but stays clear,
  // so the purple shows through and the CSS glow only catches the lines.
  const solid = new ExtrudeGeometry(shapes, {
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

  const lines = new LineSegmentsGeometry().setPositions(
    wireframe(outlines(shapes)),
  )
  const frontMaterial = new LineMaterial({
    color: NEON,
    linewidth: 2,
    depthWrite: false,
  })
  const hiddenMaterial = new LineMaterial({
    color: NEON,
    linewidth: 1.25,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
    depthFunc: GreaterDepth, // only where the solid is in front
  })
  const front = new LineSegments2(lines, frontMaterial)
  front.renderOrder = 1
  const hidden = new LineSegments2(lines, hiddenMaterial)
  hidden.renderOrder = 2
  spin.add(occluder, front, hidden)

  // Orthographic and looking down a little: the near-isometric view.
  const half = STAGE_UNITS / 2
  const camera = new OrthographicCamera(-half, half, half, -half, 1, 4000)
  const tilt = MathUtils.degToRad(TILT)
  camera.position.set(0, Math.sin(tilt) * 1000, Math.cos(tilt) * 1000)
  camera.lookAt(0, 0, 0)

  return {
    render(angle) {
      spin.rotation.y = angle
      renderer.render(scene, camera)
    },
    setSize(width, height) {
      if (width <= 0 || height <= 0) return
      renderer.setSize(width, height, false)
      const aspect = width / height
      camera.left = -half * Math.max(aspect, 1)
      camera.right = half * Math.max(aspect, 1)
      camera.top = half / Math.min(aspect, 1)
      camera.bottom = -half / Math.min(aspect, 1)
      camera.updateProjectionMatrix()
    },
    dispose() {
      solid.dispose()
      lines.dispose()
      solidMaterial.dispose()
      frontMaterial.dispose()
      hiddenMaterial.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}
