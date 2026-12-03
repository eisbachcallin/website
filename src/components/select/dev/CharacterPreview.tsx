'use client'

import { useEffect, useRef } from 'react'
import {
  AmbientLight,
  Box3,
  CircleGeometry,
  Color,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three'
import { CHARACTERS } from '../characters'
import { PS1_UNIFORMS, ps1Unlit } from '../ps1'
import { CHARACTER_IDS, type CharacterId, type CharacterRig } from '../types'

declare global {
  interface Window {
    /** Deterministic control for screenshots. */
    __preview?: {
      ready: boolean
      /** Freeze the idle loop at `t` seconds (NaN = run in real time). */
      setTime(t: number): void
      /** Turn the character (degrees, 0 = facing the camera). */
      setYaw(deg: number): void
      setSilhouette(on: boolean): void
      select(): void
      triangles: number
    }
  }
}

const SIZE = 240 // render size in px, shown at 2x with crisp pixels

/**
 * Query: ?c=<id>&yaw=<deg>&t=<seconds>&sil=1&reduced=1
 * Without ?c it shows a contact grid link list.
 */
export default function CharacterPreview({ id }: { id: CharacterId | null }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas || !id) return
    const q = new URLSearchParams(location.search)
    let yaw = Number(q.get('yaw') ?? 0)
    let frozen = q.has('t') ? Number(q.get('t')) : NaN
    let silhouette = q.get('sil') === '1'
    const reducedMotion = q.get('reduced') === '1'

    const renderer = new WebGLRenderer({ canvas, antialias: false })
    renderer.setPixelRatio(1)
    renderer.setSize(SIZE, SIZE, false)
    PS1_UNIFORMS.uPs1Snap.value.set(SIZE / 2, SIZE / 2)
    const scene = new Scene()
    scene.background = new Color(0x4b1490)
    const camera = new PerspectiveCamera(32, 1, 0.1, 100)
    scene.add(new HemisphereLight(0xe8dcff, 0x2a0b4d, 1.6))
    scene.add(new AmbientLight(0xffffff, 0.25))
    const sun = new DirectionalLight(0xffffff, 2.2)
    sun.position.set(2, 4, 3)
    scene.add(sun)
    const floor = new Mesh(
      new CircleGeometry(1.2, 12),
      ps1Unlit({ color: 0x2a0756 }),
    )
    floor.rotation.x = -Math.PI / 2
    scene.add(floor)
    const silMat = new MeshBasicMaterial({ color: 0x14052b })
    const cutouts = new Map<object, MeshBasicMaterial>()

    let rig: CharacterRig | null = null
    let raf = 0
    let dead = false
    const start = performance.now()
    let last = start

    CHARACTERS[id]().then((factory) => {
      if (dead) return
      rig = factory({ reducedMotion })
      scene.add(rig.root)
      // Frame it: fit the bounding box.
      rig.update(0, 0)
      const box = new Box3().setFromObject(rig.root)
      const size = box.getSize(new Vector3())
      const centre = box.getCenter(new Vector3())
      const fit = Math.max(size.y, size.x * 0.9, size.z * 0.6) * 1.9
      camera.position.set(0, centre.y + fit * 0.18, fit * 1.55)
      camera.lookAt(0, centre.y, 0)
      let tris = 0
      rig.root.traverse((o) => {
        const g = (o as Mesh).geometry
        if (!g) return
        tris += (g.index ? g.index.count : g.attributes.position.count) / 3
      })
      window.__preview = {
        ready: true,
        setTime: (t) => (frozen = t),
        setYaw: (d) => (yaw = d),
        setSilhouette: (on) => (silhouette = on),
        select: () => rig?.select?.(),
        triangles: Math.round(tris),
      }
    })

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      const dt = Math.min((now - last) / 1000, 0.1)
      last = now
      if (rig) {
        const t = Number.isNaN(frozen) ? (now - start) / 1000 : frozen
        rig.update(t, Number.isNaN(frozen) ? dt : 0)
        rig.root.rotation.y = (yaw * Math.PI) / 180
        const hidden: { visible: boolean }[] = []
        const swapped: [Mesh, Mesh['material']][] = []
        if (silhouette) {
          rig.root.traverse((o) => {
            if (o.userData.noSilhouette && o.visible) {
              o.visible = false
              hidden.push(o)
              return
            }
            const mesh = o as Mesh
            if (!mesh.isMesh) return
            // Cut-outs (a sprite on a card) keep their shape: same texture
            // and alpha test, flat dark colour.
            const m = mesh.material as MeshBasicMaterial
            let sil: MeshBasicMaterial = silMat
            if (!Array.isArray(m) && m.map && m.alphaTest > 0) {
              sil = cutouts.get(m) ?? silMat.clone()
              sil.map = m.map
              sil.alphaTest = m.alphaTest
              sil.side = m.side
              cutouts.set(m, sil)
            }
            swapped.push([mesh, mesh.material])
            mesh.material = sil
          })
        }
        renderer.render(scene, camera)
        for (const o of hidden) o.visible = true
        for (const [mesh, mat] of swapped) mesh.material = mat
      } else renderer.render(scene, camera)
    }
    raf = requestAnimationFrame(frame)
    return () => {
      dead = true
      cancelAnimationFrame(raf)
      rig?.dispose()
      renderer.dispose()
      delete window.__preview
    }
  }, [id])

  if (!id) {
    return (
      <main className='p-24'>
        <ul>
          {CHARACTER_IDS.map((c) => (
            <li key={c}>
              <a className='underline' href={`?c=${c}`}>
                {c}
              </a>
            </li>
          ))}
        </ul>
      </main>
    )
  }
  return (
    <main className='grid min-h-dvh place-items-center bg-[#4b1490] pt-16'>
      <canvas
        ref={ref}
        width={SIZE}
        height={SIZE}
        style={{
          width: SIZE * 2,
          height: SIZE * 2,
          imageRendering: 'pixelated',
        }}
      />
    </main>
  )
}
