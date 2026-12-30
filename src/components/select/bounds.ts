import { Box3, type InstancedMesh, type Mesh, type Object3D } from 'three'

/**
 * A character's bounds in world space, leaving out hidden bits and the
 * glows, beams and particles it marks `userData.noSilhouette`. With
 * `everything`, those count too. Updates the world matrices under `root`.
 */
export function solidBox(root: Object3D, everything = false) {
  const box = new Box3()
  const part = new Box3()
  root.updateWorldMatrix(true, true)
  const visit = (o: Object3D) => {
    if (!o.visible || (!everything && o.userData.noSilhouette)) return
    const mesh = o as Mesh & { isInstancedMesh?: boolean }
    if (mesh.isMesh && mesh.geometry) {
      if (mesh.isInstancedMesh) {
        const inst = o as InstancedMesh
        if (!inst.boundingBox) inst.computeBoundingBox()
        if (inst.boundingBox) part.copy(inst.boundingBox)
      } else {
        if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
        if (mesh.geometry.boundingBox) part.copy(mesh.geometry.boundingBox)
      }
      box.union(part.applyMatrix4(o.matrixWorld))
    }
    for (const child of o.children) visit(child)
  }
  visit(root)
  return box
}
