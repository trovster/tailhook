import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export function random(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
export function surface(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, colour = true) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d')!)
  const t = new T.CanvasTexture(canvas)
  if (colour) t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}
const materials = new Map<string, T.MeshStandardMaterial>()
type Paint = T.Material | string
export function paint(color: string, metalness = 0.23, roughness = 0.55) {
  const key = color + metalness + '/' + roughness
  if (!materials.has(key))
    materials.set(key, new T.MeshStandardMaterial({ color, metalness, roughness, side: T.DoubleSide }))
  return materials.get(key)!
}
export function glow(color: string, power = 3) {
  const key = color + 'light' + power
  if (!materials.has(key))
    materials.set(key, new T.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: power }))
  return materials.get(key)!
}
export type Point = [number, number, number]
export const V = T.Vector3
const unitX = new V(1, 0, 0),
  unitY = new V(0, 1, 0)
export function mesh(parent: T.Object3D, geo: T.BufferGeometry, p: Paint, x = 0, y = 0, z = 0) {
  const item = new T.Mesh(geo, typeof p === 'string' ? paint(p) : p)
  item.position.set(x, y, z)
  item.castShadow = true
  item.receiveShadow = true
  parent.add(item)
  return item
}
export const box = (
  parent: T.Object3D,
  p: Paint,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  l: number,
) => mesh(parent, new T.BoxGeometry(w, h, l), p, x, y, z)
export function oval(
  parent: T.Object3D,
  p: Paint,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  l: number,
) {
  return mesh(parent, new T.SphereGeometry(1, 24, 14).scale(w, h, l), p, x, y, z)
}
export function rod(parent: T.Object3D, p: Paint, a: Point, b: Point, r: number, end = r, n = 10) {
  const v = new V(...b).sub(new V(...a))
  const item = mesh(parent, new T.CylinderGeometry(end, r, v.length(), n), p)
  item.position.copy(v.multiplyScalar(0.5)).add(new V(...a))
  item.quaternion.setFromUnitVectors(unitY, v.normalize())
  return item
}
// Cross sections along Z, described by station, height, half-width and vertical radius.
export function loft(parent: T.Object3D, p: Paint, sections: number[][], x = 0, squareness = 1) {
  const points: number[] = [],
    uv: number[] = [],
    indices: number[] = [],
    n = 32
  const power = (x: number) => Math.sign(x) * Math.pow(Math.abs(x), squareness)
  for (let i = 0; i < sections.length; i++) {
    const [z, y, w, h] = sections[i]
    for (let j = 0; j <= n; j++) {
      const a = (j * Math.PI * 2) / n
      points.push(x + w * power(Math.sin(a)), y + h * power(Math.cos(a)), z)
      uv.push(j / n, i / (sections.length - 1))
      const k = i * (n + 1) + j
      if (i && j) indices.push(k - n - 2, k - 1, k, k - n - 2, k, k - n - 1)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(indices)
  g.computeVertexNormals()
  return mesh(parent, g, p)
}
// Bilinear patch. Four corners correspond to the top left, top right, bottom right and bottom left of the texture.
export function sheet(parent: T.Object3D, p: Paint, ...corners: Point[]) {
  // Subdivide texture-bearing trapezoids so lettering follows both tapers across the diagonal.
  if (p instanceof T.MeshStandardMaterial && p.map) {
    const g = new T.PlaneGeometry(1, 1, 12, 12)
    const { uv, position } = g.attributes
    const [a, b, c, d] = corners.map((pt) => new V(...pt))
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i),
        v = uv.getY(i)
      const pt = d.clone().lerp(c, u).lerp(a.clone().lerp(b, u), v)
      position.setXYZ(i, pt.x, pt.y, pt.z)
    }
    g.computeVertexNormals()
    return mesh(parent, g, p)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(corners.flat(), 3))
  g.setAttribute('uv', new T.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2))
  g.setIndex([0, 1, 2, 0, 2, 3])
  g.computeVertexNormals()
  return mesh(parent, g, p)
}
export function wing(parent: T.Object3D, p: Paint, corners: Point[], thickness: number, axis = unitY) {
  const offset = (sign: number) =>
    corners.map((c) => new V(...c).addScaledVector(axis, (sign * thickness) / 2).toArray() as Point)
  const top = offset(1),
    base = offset(-1)
  sheet(parent, p, ...top)
  sheet(parent, p, ...base)
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4
    sheet(parent, p, top[i], top[j], base[j], base[i])
  }
}
export { unitX }
// Bake static parts by material. Only moving assemblies and distinct finishes need their own draw call.
export function batch(group: T.Group) {
  const batches = new Map<T.Material, T.BufferGeometry[]>()
  for (const item of [...group.children]) {
    if (!(item instanceof T.Mesh)) continue
    item.updateMatrix()
    const g = item.geometry.index ? item.geometry.toNonIndexed() : item.geometry
    g.applyMatrix4(item.matrix)
    if (!batches.has(item.material)) batches.set(item.material, [])
    batches.get(item.material)!.push(g)
    group.remove(item)
  }
  for (const [p, parts] of batches) mesh(group, mergeGeometries(parts), p)
}
export function stencil(text: string, color = '#162b3d', bg = 'transparent') {
  const map = surface(512, 192, (c) => {
    c.fillStyle = bg
    c.fillRect(0, 0, 512, 192)
    c.textAlign = 'center'
    c.fillStyle = color
    c.font = '900 174px Arial'
    c.fillText(text, 256, 157, 495)
  })
  return new T.MeshStandardMaterial({
    map,
    side: T.DoubleSide,
    alphaTest: 0.4,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  })
}
export function occlusion(parent: T.Object3D, x: number, y: number, z: number, w: number, l: number) {
  const item = mesh(parent, new T.PlaneGeometry(w, l), shade, x, y, z)
  item.rotation.x = -Math.PI / 2
  item.castShadow = false
}
const shade = new T.MeshBasicMaterial({
  transparent: true,
  depthWrite: false,
  map: surface(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    g.addColorStop(0, 'rgba(1,10,18,.83)')
    g.addColorStop(0.48, 'rgba(1,10,18,.48)')
    g.addColorStop(1, 'rgba(1,10,18,0)')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  }),
})
