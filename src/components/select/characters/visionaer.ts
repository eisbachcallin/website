import {
  AddEquation,
  Box3,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  Color,
  CustomBlending,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  OctahedronGeometry,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  Points,
  PointsMaterial,
  Quaternion,
  Vector2,
  Vector3,
  type Material,
  type Object3D,
} from 'three'
import { disposeTree, ps1Material, ps1Patch, ps1Unlit } from '../ps1'
import type { CharacterFactory } from '../types'

/**
 * Visionaer: a small alien lying on its back, legs crossed, holding a
 * flashlight on its chest and pointing it straight up. The beam reveals a
 * galaxy that hangs, otherwise invisible, overhead: its stars only show
 * where they fall inside the light.
 *
 * The body lies along x (head on the viewer's left), turned a little so
 * the head comes towards the camera; the galaxy faces the camera.
 */

const TAU = Math.PI * 2
const SELECT_TIME = 1.2
const BODY_YAW = 0.22
const BEAM_LEN = 2.05
const BEAM_R0 = 0.045 // beam radius at the lens
const BEAM_HALF = 0.2 // half angle, radians
const APEX_BACK = BEAM_R0 / Math.tan(BEAM_HALF) // virtual cone tip below the lens
const GALAXY_DIST = 1.2 // lens to galaxy centre
const GALAXY_R = 0.36
/** A star's size in metres (each one is a square point of a few pixels). */
const STAR = 0.017
/** The galaxy turns its face to the camera, tipped back a little. */
const GALAXY_FACING = new Vector3(-0.1, 0.42, 0.9).normalize()

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const smooth = (a: number, b: number, x: number) => {
  const k = clamp01((x - a) / (b - a))
  return k * k * (3 - 2 * k)
}

function add(
  parent: Object3D,
  geo: BufferGeometry,
  mat: Material,
  x = 0,
  y = 0,
  z = 0,
) {
  const mesh = new Mesh(geo, mat)
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}

const DOWN = new Vector3(0, -1, 0)
const UP = new Vector3(0, 1, 0)
const Z = new Vector3(0, 0, 1)

/** A limb of length 1 hanging down (-y) from its pivot; `span` stretches it. */
const limbGeo = (r0: number, r1: number) =>
  new CylinderGeometry(r0, r1, 1, 5, 1, true).translate(0, -0.5, 0)

const spanTmp = new Vector3()
/** Places a `limbGeo` mesh from `a` to `b`. */
function span(o: Object3D, a: Vector3, b: Vector3) {
  o.position.copy(a)
  spanTmp.subVectors(b, a)
  const len = Math.max(spanTmp.length(), 1e-4)
  o.quaternion.setFromUnitVectors(DOWN, spanTmp.divideScalar(len))
  o.scale.set(1, len, 1)
}

/**
 * Light that adds to what's behind it, and also on a transparent canvas:
 * the colour adds, and alpha becomes the glow's brightness (so the page
 * shows through as if lit) instead of turning the beam into a dark shape.
 */
function glow<M extends MeshBasicMaterial | PointsMaterial>(
  m: M,
  key: string,
): M {
  const base = m.onBeforeCompile
  m.onBeforeCompile = (shader, renderer) => {
    base.call(m, shader, renderer)
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <premultiplied_alpha_fragment>',
      `gl_FragColor.rgb *= gl_FragColor.a;
      gl_FragColor.a = clamp(max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b)), 0.0, 1.0);
      #include <premultiplied_alpha_fragment>`,
    )
  }
  m.customProgramCacheKey = () => key
  m.transparent = true
  m.depthWrite = false
  m.fog = false
  m.blending = CustomBlending
  m.blendEquation = AddEquation
  m.blendSrc = OneFactor
  m.blendDst = OneFactor
  m.blendSrcAlpha = OneFactor
  m.blendDstAlpha = OneMinusSrcAlphaFactor
  return m
}

/** Uniforms shared by everything the beam reveals, in that object's own frame. */
interface Reveal {
  uApex: { value: Vector3 }
  uDir: { value: Vector3 }
  /** x: half angle (radians), y: length from the apex. */
  uCone: { value: Vector2 }
  uTime: { value: number }
  uGain: { value: number }
}

const makeReveal = (): Reveal => ({
  uApex: { value: new Vector3() },
  uDir: { value: new Vector3(0, 1, 0) },
  uCone: { value: new Vector2(BEAM_HALF, BEAM_LEN + APEX_BACK) },
  uTime: { value: 0 },
  uGain: { value: 1 },
})

const REVEAL_VERT = /* glsl */ `
uniform vec3 uApex;
uniform vec3 uDir;
uniform vec2 uCone;
uniform float uTime;
uniform float uGain;
varying float vReveal;
varying float vTw;
float coneReveal(vec3 p) {
  vec3 d = p - uApex;
  float along = dot(d, uDir);
  float ang = acos(clamp(along / max(length(d), 1e-4), -1.0, 1.0));
  return smoothstep(uCone.x + 0.03, uCone.x - 0.035, ang)
    * smoothstep(uCone.y, uCone.y * 0.78, along)
    * step(0.0, along);
}
`

/**
 * The PS1 vertex snap plus a cone test: fragments outside the beam fade
 * out, so the object only exists where the light falls. Points get a size
 * in metres (from the material's `size`), worked out from the PS1 pixel
 * grid so they're the same few pixels whatever the canvas size.
 */
function revealPatch<M extends MeshBasicMaterial | PointsMaterial>(
  material: M,
  reveal: Reveal,
  points: boolean,
): M {
  ps1Patch(material)
  const base = material.onBeforeCompile
  material.onBeforeCompile = (shader, renderer) => {
    base.call(material, shader, renderer)
    Object.assign(shader.uniforms, reveal)
    shader.vertexShader = shader.vertexShader
      .replace(
        'void main() {',
        `${REVEAL_VERT}${points ? 'attribute float aSeed;\nattribute float aSize;\n' : ''}void main() {`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vReveal = coneReveal(transformed);
        vTw = ${points ? '0.6 + 0.4 * sin(uTime * (1.2 + 2.8 * fract(aSeed * 7.31)) + aSeed * 6.2832)' : '1.0'};`,
      )
    if (points) {
      shader.vertexShader = shader.vertexShader.replace(
        'gl_PointSize = size;',
        `gl_PointSize = max(1.0, size * aSize * (0.7 + 0.3 * vTw) * (0.8 + 0.2 * uGain)
          * projectionMatrix[1][1] * uPs1Snap.y / max(-mvPosition.z, 0.01));`,
      )
    }
    shader.fragmentShader = shader.fragmentShader
      .replace(
        'void main() {',
        'uniform float uGain;\nvarying float vReveal;\nvarying float vTw;\nvoid main() {',
      )
      .replace(
        '#include <premultiplied_alpha_fragment>',
        `if (vReveal < 0.003) discard;
        gl_FragColor.rgb *= vTw * uGain;
        gl_FragColor.a *= vReveal;
        #include <premultiplied_alpha_fragment>`,
      )
  }
  return material
}

/** A tiny deterministic random source, so the galaxy is the same every time. */
function rng(seed: number) {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

interface StarSet {
  pos: number[]
  col: number[]
  seed: number[]
  size: number[]
}

function starGeometry(set: StarSet) {
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(set.pos), 3))
  g.setAttribute('color', new BufferAttribute(new Float32Array(set.col), 3))
  g.setAttribute('aSeed', new BufferAttribute(new Float32Array(set.seed), 1))
  g.setAttribute('aSize', new BufferAttribute(new Float32Array(set.size), 1))
  return g
}

/** A two-armed spiral in the xz plane (normal +y), plus a core. */
function galaxyStars(): StarSet {
  const r = rng(20240917)
  const g = () => (r() + r() + r() - 1.5) / 1.5
  const set: StarSet = { pos: [], col: [], seed: [], size: [] }
  const c = new Color()
  const white = new Color(1, 1, 1)
  const warm = new Color(1, 0.8, 0.5)
  const pink = new Color(1, 0.22, 0.7)
  const blue = new Color(0.25, 0.55, 1)
  const push = (x: number, y: number, z: number, col: Color, s: number) => {
    set.pos.push(x, y, z)
    set.col.push(col.r, col.g, col.b)
    set.seed.push(r())
    set.size.push(s)
  }
  // Core.
  for (let i = 0; i < 34; i++) {
    const rad = Math.abs(g()) * 0.065
    const a = r() * TAU
    c.copy(warm).lerp(white, r() * 0.5)
    push(Math.cos(a) * rad, g() * 0.02, Math.sin(a) * rad, c, 1.4 + r() * 0.7)
  }
  // Arms.
  for (let arm = 0; arm < 2; arm++) {
    for (let i = 0; i < 96; i++) {
      const f = Math.pow(r(), 0.75)
      const rad = 0.045 + f * (GALAXY_R - 0.045)
      const a = arm * Math.PI + f * 4.4 + g() * 0.32 * (1 - f * 0.5)
      const jx = g() * 0.026
      const jz = g() * 0.026
      if (f < 0.45) c.copy(warm).lerp(pink, f / 0.45)
      else c.copy(pink).lerp(blue, (f - 0.45) / 0.55)
      if (r() < 0.12) c.lerp(white, 0.55)
      else c.multiplyScalar(0.85)
      push(
        Math.cos(a) * rad + jx,
        g() * 0.016,
        Math.sin(a) * rad + jz,
        c,
        0.8 + r() * 0.8,
      )
    }
  }
  // Faint haze between the arms.
  for (let i = 0; i < 26; i++) {
    const rad = Math.sqrt(r()) * GALAXY_R
    const a = r() * TAU
    c.set(0.42, 0.26, 0.62)
    push(Math.cos(a) * rad, g() * 0.02, Math.sin(a) * rad, c, 0.9)
  }
  return set
}

/**
 * Loose stars scattered through (and a little beyond) the resting beam,
 * given in beam space (+y along the beam) and mapped by `toLocal`.
 */
function fieldStars(toLocal: Matrix4): StarSet {
  const r = rng(77)
  const p = new Vector3()
  const set: StarSet = { pos: [], col: [], seed: [], size: [] }
  const tints = [
    new Color(1, 1, 1),
    new Color(0.7, 0.85, 1),
    new Color(1, 0.9, 0.6),
    new Color(1, 0.6, 0.9),
  ]
  for (let i = 0; i < 52; i++) {
    const along = (0.18 + 0.8 * r()) * BEAM_LEN
    const rad = Math.sqrt(r()) * 1.3 * (BEAM_R0 + along * Math.tan(BEAM_HALF))
    const a = r() * TAU
    p.set(Math.cos(a) * rad, along, Math.sin(a) * rad).applyMatrix4(toLocal)
    set.pos.push(p.x, p.y, p.z)
    const t = tints[Math.floor(r() * tints.length)]
    set.col.push(t.r, t.g, t.b)
    set.seed.push(r())
    set.size.push(0.7 + r() * 0.9)
  }
  return set
}

const factory: CharacterFactory = ({ reducedMotion }) => {
  const root = new Group()

  const mat = {
    skin: ps1Material({ color: 0xa2dc8a }),
    skinDark: ps1Material({ color: 0x74b267 }),
    eye: ps1Material({ color: 0x07060c }),
    glint: ps1Unlit({ color: 0xffffff }),
    mouth: ps1Material({ color: 0x3d6a3a }),
    torch: ps1Material({ color: 0xf6c22a }),
    rubber: ps1Material({ color: 0x24242c }),
    chrome: ps1Material({ color: 0xd2d8e2, emissive: 0x1c2030 }),
    switch: ps1Material({ color: 0xe0302a }),
    lens: ps1Unlit({ color: 0xfff6d8 }),
  }

  // Everything solid lives in `alien`, which lies along x and turns a
  // little so the head comes towards the camera.
  const alien = new Group()
  root.add(alien)

  // ---- torso: lying on its back, hips at +x, shoulders at -x ------------------
  const torso = add(
    alien,
    new LatheGeometry(
      [
        new Vector2(0, -0.012),
        new Vector2(0.066, 0),
        new Vector2(0.094, 0.045),
        new Vector2(0.086, 0.13),
        new Vector2(0.076, 0.19),
        new Vector2(0.1, 0.27),
        new Vector2(0.104, 0.32),
        new Vector2(0.05, 0.365),
        new Vector2(0, 0.37),
      ],
      6,
    ),
    mat.skin,
    0.16,
    0.08,
    0,
  )
  torso.rotation.z = Math.PI / 2 // the lathe's +y runs towards the head (-x)
  torso.scale.set(0.76, 1, 1) // flat chest: its depth is now vertical

  // ---- head: resting on the back of the skull, face turned to the camera ------
  const NECK = new Vector3(-0.22, 0.085, 0)
  const head = new Group()
  head.scale.setScalar(0.76)
  alien.add(head)
  const skull = add(
    head,
    new LatheGeometry(
      [
        new Vector2(0, 0),
        new Vector2(0.05, 0.015),
        new Vector2(0.1, 0.065),
        new Vector2(0.155, 0.14),
        new Vector2(0.205, 0.24),
        new Vector2(0.226, 0.33),
        new Vector2(0.205, 0.42),
        new Vector2(0.145, 0.49),
        new Vector2(0, 0.525),
      ],
      8,
      Math.PI / 8,
    ),
    mat.skin,
  )
  skull.scale.z = 0.88
  const eyeGeo = new IcosahedronGeometry(1, 0)
  const glintGeo = new PlaneGeometry(0.024, 0.024)
  for (const s of [-1, 1]) {
    const eye = add(head, eyeGeo, mat.eye, s * 0.09, 0.215, 0.14)
    eye.scale.set(0.088, 0.046, 0.04)
    eye.rotation.set(0, s * 0.55, s * 0.5)
    const glint = add(head, glintGeo, mat.glint, s * 0.09 - 0.02, 0.232, 0.178)
    glint.rotation.y = s * 0.55
  }
  add(head, new BoxGeometry(0.036, 0.007, 0.01), mat.mouth, 0, 0.075, 0.09)

  // The skull's axis (chin to crown) runs to -x, tipped up a touch; its
  // face turns from straight up most of the way towards the camera.
  const headRest = new Quaternion()
  {
    const crown = new Vector3(-1, 0.14, 0).normalize()
    const face = new Vector3(0, Math.cos(0.92), Math.sin(0.92))
    face.addScaledVector(crown, -face.dot(crown)).normalize()
    const side = new Vector3().crossVectors(crown, face)
    headRest.setFromRotationMatrix(new Matrix4().makeBasis(side, crown, face))
  }
  head.quaternion.copy(headRest)
  head.position.copy(NECK)
  head.updateMatrixWorld(true)
  {
    // Rest the back of the skull on the ground.
    const box = new Box3().setFromObject(skull)
    head.position.y -= box.min.y - 0.004
  }
  const neck = add(alien, limbGeo(0.03, 0.026), mat.skin)
  span(neck, new Vector3(-0.185, 0.08, 0), head.position)

  // ---- torch on the chest, pointing straight up ---------------------------------
  const TORCH_AT = new Vector3(-0.085, 0.15, 0)
  const torch = new Group()
  torch.position.copy(TORCH_AT)
  alien.add(torch)
  add(
    torch,
    new CylinderGeometry(0.031, 0.031, 0.026, 7),
    mat.rubber,
    0,
    0.013,
    0,
  )
  add(
    torch,
    new CylinderGeometry(0.028, 0.028, 0.16, 7, 1, true),
    mat.torch,
    0,
    0.105,
    0,
  )
  add(
    torch,
    new CylinderGeometry(0.052, 0.03, 0.06, 7, 1, true),
    mat.torch,
    0,
    0.215,
    0,
  )
  add(
    torch,
    new CylinderGeometry(0.056, 0.056, 0.016, 7, 1, true),
    mat.chrome,
    0,
    0.253,
    0,
  )
  add(torch, new BoxGeometry(0.018, 0.03, 0.016), mat.switch, 0, 0.16, 0.029)
  const LENS_Y = 0.26
  add(torch, new CircleGeometry(0.05, 7), mat.lens, 0, LENS_Y, 0).rotation.x =
    -Math.PI / 2
  // Both hands round the grip, one above the other.
  const GRIPS = [new Vector3(0, 0.07, -0.03), new Vector3(0, 0.125, 0.03)]
  const fistGeo = new OctahedronGeometry(0.032, 0)
  for (const g of GRIPS) add(torch, fistGeo, mat.skin, g.x, g.y, g.z)

  // ---- arms: elbows on the ground, hands on the torch -------------------------
  const jointGeo = new OctahedronGeometry(0.024, 0)
  const upperGeo = limbGeo(0.022, 0.019)
  const foreGeo = limbGeo(0.019, 0.016)
  const arms = [-1, 1].map((s) => {
    // The far arm is a shade darker, so the limbs read apart.
    const m = s < 0 ? mat.skinDark : mat.skin
    const shoulder = new Vector3(-0.185, 0.1, s * 0.09)
    const elbow = new Vector3(-0.04, 0.028, s * 0.16)
    const upper = add(alien, upperGeo, m)
    span(upper, shoulder, elbow)
    add(alien, jointGeo, m, elbow.x, elbow.y, elbow.z)
    const fore = add(alien, foreGeo, m)
    return { elbow, fore, grip: GRIPS[s < 0 ? 0 : 1] }
  })
  const hand = new Vector3()

  // ---- legs: one knee up, the other crossed over it -----------------------------
  const thighGeo = limbGeo(0.036, 0.028)
  const shinGeo = limbGeo(0.028, 0.02)
  const footGeo = new BoxGeometry(0.055, 0.026, 0.115).translate(0, 0, 0.045)
  const legParts = (m: Material) => ({
    thigh: add(alien, thighGeo, m),
    knee: add(alien, jointGeo, m),
    shin: add(alien, shinGeo, m),
    foot: (() => {
      const pivot = new Group()
      alien.add(pivot)
      add(pivot, footGeo, m)
      return pivot
    })(),
  })
  // Far leg: knee up, foot flat on the ground pointing away from the head.
  const up = legParts(mat.skinDark)
  {
    const hip = new Vector3(0.15, 0.06, -0.05)
    const knee = new Vector3(0.335, 0.275, -0.07)
    const ankle = new Vector3(0.47, 0.04, -0.075)
    span(up.thigh, hip, knee)
    span(up.shin, knee, ankle)
    up.knee.position.copy(knee)
    up.foot.position.copy(ankle)
  }
  const upFootRest = new Quaternion().setFromUnitVectors(
    Z,
    new Vector3(1, -0.08, 0).normalize(),
  )
  // Near leg: knee dropped out towards the camera, ankle across the other
  // knee, foot sticking up in the air (it bobs to a tune only it hears).
  const crossed = legParts(mat.skin)
  {
    const hip = new Vector3(0.15, 0.06, 0.05)
    const knee = new Vector3(0.29, 0.16, 0.255)
    const ankle = new Vector3(0.355, 0.315, 0.0)
    span(crossed.thigh, hip, knee)
    span(crossed.shin, knee, ankle)
    crossed.knee.position.copy(knee)
    crossed.foot.position.copy(ankle)
  }
  const crossedFootRest = new Quaternion().setFromUnitVectors(
    Z,
    new Vector3(0.55, 0.82, -0.12).normalize(),
  )

  // ---- beam ----------------------------------------------------------------------
  const beam = new Group()
  beam.position.y = LENS_Y + 0.004
  torch.add(beam)
  function beamCone(
    half: number,
    len: number,
    power: number,
    intensity: number,
  ) {
    const rEnd = BEAM_R0 + len * Math.tan(half)
    const g = new CylinderGeometry(rEnd, BEAM_R0, len, 10, 4, true).translate(
      0,
      len / 2,
      0,
    )
    const pos = g.getAttribute('position')
    const col = new Float32Array(pos.count * 3)
    for (let i = 0; i < pos.count; i++) {
      const k = Math.pow(1 - pos.getY(i) / len, power) * intensity
      col[i * 3] = k
      col[i * 3 + 1] = k * 0.95
      col[i * 3 + 2] = k * 0.8
    }
    g.setAttribute('color', new BufferAttribute(col, 3))
    const m = glow(
      ps1Unlit({ vertexColors: true, doubleSided: true }),
      'ps1-glow',
    )
    const mesh = add(beam, g, m)
    mesh.userData.noSilhouette = true
    return mesh
  }
  const outerCone = beamCone(BEAM_HALF, BEAM_LEN, 1.15, 0.044)
  const innerCone = beamCone(BEAM_HALF * 0.42, BEAM_LEN * 0.55, 2.4, 0.04)
  const cones = [outerCone, innerCone]
  const lensGlow = add(
    beam,
    new IcosahedronGeometry(0.06, 0),
    glow(ps1Unlit({ color: 0x4a3e26 }), 'ps1-glow'),
  )
  lensGlow.userData.noSilhouette = true

  // Centre the solid parts on the origin, then turn the body.
  alien.rotation.y = BODY_YAW
  root.updateMatrixWorld(true)
  {
    const box = new Box3()
    alien.traverse((o) => {
      if ((o as Mesh).isMesh && !o.userData.noSilhouette) box.expandByObject(o)
    })
    const c = box.getCenter(new Vector3())
    alien.position.set(-c.x, 0, -c.z)
  }

  // ---- galaxy -------------------------------------------------------------------
  const galaxyReveal = makeReveal()
  const fieldReveal = makeReveal()
  const anchor = new Group()
  root.add(anchor)
  const spin = new Group()
  anchor.add(spin)
  const starMat = (reveal: Reveal) =>
    glow(
      revealPatch(
        new PointsMaterial({
          size: STAR,
          vertexColors: true,
          sizeAttenuation: false,
        }),
        reveal,
        true,
      ),
      'ps1-reveal-pts',
    )
  const galaxy = new Points(starGeometry(galaxyStars()), starMat(galaxyReveal))
  spin.add(galaxy)
  const coreMat = (color: number) =>
    glow(revealPatch(ps1Unlit({ color }), galaxyReveal, false), 'ps1-reveal')
  const core = add(spin, new IcosahedronGeometry(0.07, 0), coreMat(0xc8a060))
  core.scale.set(1, 0.45, 1)
  const halo = add(spin, new IcosahedronGeometry(0.17, 0), coreMat(0x3a2250))
  halo.scale.set(1, 0.25, 1)

  // Hang the galaxy in the resting beam, facing the camera, and scatter
  // loose stars through the beam around it.
  root.updateMatrixWorld(true)
  const beamRest = new Matrix4()
    .copy(root.matrixWorld)
    .invert()
    .multiply(beam.matrixWorld)
  const lensRest = new Vector3().setFromMatrixPosition(beamRest)
  const dirRest = new Vector3(0, 1, 0).transformDirection(beamRest)
  anchor.position.copy(lensRest).addScaledVector(dirRest, GALAXY_DIST)
  anchor.quaternion.setFromUnitVectors(UP, GALAXY_FACING)
  anchor.updateMatrix()
  const field = new Points(
    starGeometry(
      fieldStars(new Matrix4().copy(anchor.matrix).invert().multiply(beamRest)),
    ),
    starMat(fieldReveal),
  )
  anchor.add(field)
  for (const o of [anchor, galaxy, core, halo, field])
    o.userData.noSilhouette = true

  // ---- animation ------------------------------------------------------------------
  const tmpM = new Matrix4()
  const qTmp = new Quaternion()
  const X = new Vector3(1, 0, 0)
  function aimReveal(target: Object3D, reveal: Reveal, half: number) {
    tmpM.copy(target.matrixWorld).invert().multiply(beam.matrixWorld)
    reveal.uApex.value.set(0, -APEX_BACK, 0).applyMatrix4(tmpM)
    reveal.uDir.value.set(0, 1, 0).transformDirection(tmpM)
    reveal.uCone.value.set(half, BEAM_LEN + APEX_BACK)
  }

  let pendingSelect = false
  let selectStart = -Infinity
  let spinBase = 0
  const SPIN_KICK = 2.4

  function update(t: number) {
    const time = reducedMotion ? 0 : t
    if (pendingSelect) {
      const prev = t - selectStart
      if (prev >= 0 && prev < SELECT_TIME)
        spinBase += SPIN_KICK * smooth(0, SELECT_TIME, prev)
      selectStart = t
      pendingSelect = false
    }
    let u = t - selectStart
    if (u >= SELECT_TIME) {
      spinBase += SPIN_KICK
      selectStart = -Infinity
      u = -1
    }
    const on = u >= 0 && u < SELECT_TIME
    const flare = on
      ? smooth(0, 0.16, u) * (1 - smooth(0.35, SELECT_TIME, u))
      : 0
    // The torch is pushed up towards the sky, then settles.
    const lift = on ? Math.sin(Math.PI * clamp01(u / 0.6)) : 0

    // The torch sways slowly; the hands (and so the forearms) follow it.
    const sway = 0.12 * Math.sin((time * TAU) / 7)
    const tip = 0.05 * Math.sin((time * TAU) / 4.9 + 0.7)
    torch.position.set(TORCH_AT.x, TORCH_AT.y + 0.05 * lift, TORCH_AT.z)
    torch.rotation.set(tip, 0, sway)
    torch.updateMatrix()
    for (const a of arms) {
      hand.copy(a.grip).applyMatrix4(torch.matrix)
      span(a.fore, a.elbow, hand)
    }

    // Head: rolls a little between the sky and the camera.
    const roll = 0.12 * Math.sin((time * TAU) / 6.3) + sway * 0.6 - 0.35 * flare
    head.quaternion.copy(headRest).multiply(qTmp.setFromAxisAngle(UP, roll))

    // Feet: the crossed one bobs, the other taps its toes now and then.
    const bob = Math.sin((time * TAU) / 1.6)
    const kick = on ? Math.sin(TAU * 2.5 * clamp01(u / 0.8)) : 0
    crossed.foot.quaternion
      .copy(crossedFootRest)
      .multiply(qTmp.setFromAxisAngle(X, 0.22 * bob + 0.5 * kick))
    const tap = Math.max(0, Math.sin((time * TAU) / 3.2)) ** 3
    up.foot.quaternion
      .copy(upFootRest)
      .multiply(qTmp.setFromAxisAngle(X, -0.35 * tap))

    // Beam: flare brighter and wider on select.
    const widen = 1 + 0.6 * flare
    const gain = 1 + 0.8 * flare
    for (const c of cones) {
      c.scale.set(widen, 1, widen)
      ;(c.material as MeshBasicMaterial).color.setScalar(gain)
    }
    lensGlow.scale.setScalar(1 + 0.35 * flare)
    const half = Math.atan(widen * Math.tan(BEAM_HALF))

    // Galaxy: slow turn, twinkle, and only where the light falls.
    spin.rotation.y = -(
      time * 0.3 +
      spinBase +
      (on ? SPIN_KICK * smooth(0, SELECT_TIME, u) : 0)
    )
    root.updateMatrixWorld(true)
    aimReveal(spin, galaxyReveal, half)
    aimReveal(field, fieldReveal, half)
    for (const r of [galaxyReveal, fieldReveal]) {
      r.uTime.value = time
      r.uGain.value = 1 + 1.1 * flare
    }
  }

  update(0)

  return {
    root,
    update,
    select() {
      if (!reducedMotion) pendingSelect = true
    },
    dispose() {
      disposeTree(root)
    },
  }
}

export default factory
