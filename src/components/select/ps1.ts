import {
  Color,
  type ColorRepresentation,
  DoubleSide,
  FrontSide,
  type Material,
  MeshBasicMaterial,
  MeshLambertMaterial,
  type Object3D,
  type Texture,
  Vector2,
} from 'three'

/**
 * Shared bits of the PS1/N64 look. The PlayStation had no sub-pixel
 * precision, so vertices snap to the (low) screen resolution and polygons
 * wobble a little as they move. Lighting is simple and smooth across the
 * faces (Gouraud-style, from the vertex normals), on flat colours or small
 * textures. The stage draws at about 320 lines and sets `uPs1Snap` to half
 * its size in pixels, so the snap is one pixel.
 */
export const PS1_UNIFORMS = {
  uPs1Snap: { value: new Vector2(160, 120) },
}

/** Patches any built-in material so its vertices snap to the low-res pixel grid. */
export function ps1Patch<M extends Material>(material: M): M {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uPs1Snap = PS1_UNIFORMS.uPs1Snap
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'uniform vec2 uPs1Snap;\nvoid main() {')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        {
          vec4 p = gl_Position;
          p.xy = floor(p.xy / p.w * uPs1Snap + 0.5) / uPs1Snap * p.w;
          gl_Position = p;
        }`,
      )
  }
  material.customProgramCacheKey = () => 'ps1'
  return material
}

export interface Ps1MaterialOptions {
  color?: ColorRepresentation
  /** Use the geometry's `color` attribute (multiplied by `color`). */
  vertexColors?: boolean
  /** Glows a little (or fully) regardless of the lights. */
  emissive?: ColorRepresentation
  map?: Texture | null
  transparent?: boolean
  opacity?: number
  doubleSided?: boolean
}

/**
 * The standard lit PS1 material, smooth-shaded from the vertex normals:
 * a sphere or cylinder reads round, a box keeps its hard edges. Textures
 * should use NearestFilter.
 */
export function ps1Material(opts: Ps1MaterialOptions = {}) {
  return ps1Patch(
    new MeshLambertMaterial({
      color: new Color(opts.color ?? 0xffffff),
      vertexColors: opts.vertexColors ?? false,
      emissive: new Color(opts.emissive ?? 0x000000),
      map: opts.map ?? null,
      transparent: opts.transparent ?? false,
      opacity: opts.opacity ?? 1,
      side: opts.doubleSided ? DoubleSide : FrontSide,
    }),
  )
}

/** Unlit (for glows, screens, light cones, stars). */
export function ps1Unlit(opts: Omit<Ps1MaterialOptions, 'emissive'> = {}) {
  return ps1Patch(
    new MeshBasicMaterial({
      color: new Color(opts.color ?? 0xffffff),
      vertexColors: opts.vertexColors ?? false,
      map: opts.map ?? null,
      transparent: opts.transparent ?? false,
      opacity: opts.opacity ?? 1,
      side: opts.doubleSided ? DoubleSide : FrontSide,
    }),
  )
}

/** Disposes every geometry, material and texture under `root`. */
export function disposeTree(root: Object3D) {
  root.traverse((o) => {
    const mesh = o as Object3D & {
      geometry?: { dispose(): void }
      material?: Material | Material[]
    }
    mesh.geometry?.dispose()
    const mats = Array.isArray(mesh.material)
      ? mesh.material
      : mesh.material
        ? [mesh.material]
        : []
    for (const m of mats) {
      for (const v of Object.values(m)) {
        if (v && typeof v === 'object' && 'isTexture' in v)
          (v as Texture).dispose()
      }
      m.dispose()
    }
  })
}
