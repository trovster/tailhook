import * as T from 'three'
import { ships, hookLength, type Flight } from './flight'
import {
  batch,
  box,
  glow,
  mesh,
  occlusion,
  oval,
  random,
  rod,
  sheet,
  stencil,
  surface,
  wing,
  type Point,
  V,
} from './model'
const steel = '#617384',
  edge = '#9cabb4',
  roof = '#374959',
  glass = '#142d40',
  pale = '#c2cdd2'
const gold = glow('#ffad38', 3),
  green = glow('#33ffc0', 3),
  red = glow('#ff3e13', 4)
type Ship = (typeof ships)[number]

function runway(s: Ship) {
  const t = surface(768, 3072, (c) => {
    const rand = random(939),
      w = s.width,
      l = s.length,
      b = s.beam
    // Non-skid coating, tie-down pattern, lift outlines, catapult rails, deck edge hatching.
    c.fillStyle = '#414d57'
    c.fillRect(0, 0, 768, 3072)
    for (let i = 0; i < 165000; i++) {
      c.fillStyle = rand() > 0.5 ? '#030b1821' : '#e8dacb11'
      c.fillRect(rand() * 768, rand() * 3072, 1 + rand() * 2, 1 + rand() * 4)
    }
    c.translate(768 * 0.41, 3072)
    c.scale(768 / b, 3072 / l)
    const line = (
      x: number,
      z: number,
      X: number,
      Z: number,
      color: string,
      width: number,
      dash: number[] = [],
    ) => {
      c.strokeStyle = color
      c.lineWidth = width
      c.setLineDash(dash)
      c.beginPath()
      c.moveTo(x, -z)
      c.lineTo(X, -Z)
      c.stroke()
    }
    const white = '#eeeada',
      yellow = '#ffba32'
    for (let x = -0.4 * b; x < 0.58 * b; x += 3) line(x, 0, x, l, '#1b2c3d99', 0.18, [0.18, 2.82])
    for (let i = 0; i < l; i += 13) line(-b, i, b, i, '#16263859', 0.085)
    for (const sign of [-1, 1]) {
      line(sign * w, 0, sign * w, l, white, 0.35)
      line(sign * (w - 0.79), 0, sign * (w - 0.79), l, white, 0.4, [3, 2])
      line(sign * (w + 2), 0, sign * (w + 2), l, '#e65335', 0.65, [1, 1])
      for (let i = 3; i < 25; i += 3.3) line(sign * 3, i, sign * (w - 2), i, white, 1.48)
      for (let i = 0; i < 190; i++) {
        const x = sign * (1.55 + rand() * 1.25),
          z = rand() * l * 0.34
        line(x, z, x + rand() * 0.6, z + 12 + rand() * 49, '#050f1915', rand() * 0.4)
      }
      for (let j = 0; j < 3; j++) line(sign * 3, j * 4 + 30, sign * (w - 2), j * 4 + 30, white, 0.41)
      const xx = sign * (w + 5)
      for (let i = 40; i < l - 50; i += 50) {
        line(xx, i, xx, i + 24, '#bdc7c3', 0.13)
        line(xx, i + 24, xx + sign * 10, i + 24, '#bdc7c3', 0.13)
      }
    }
    line(0, 0, 0, l, yellow, 0.5)
    line(0, 0, 0, l, white, 0.95, [5, 9])
    for (const x of [-6, 8, w + 6]) {
      line(x, l * 0.62, x, l - 6, '#192731', 1.36)
      line(x, l * 0.62, x, l - 6, '#94a6aa', 0.38)
      line(x, l * 0.57, x, l * 0.62, yellow, 0.28)
    }
    line(w + 4, 14, b * 0.49, l * 0.78, yellow, 0.34)
    line(b * 0.48, l * 0.73, b * 0.38, l, yellow, 0.33)
    c.font = 'bold 15px Arial'
    c.fillStyle = white
    c.textAlign = 'center'
    c.fillText(s.number, -w * 0.54, -l + 19)
    c.font = 'bold 2px Arial'
    c.fillText('KEEP CLEAR', -w - 4, -l * 0.43)
  })
  const rand = random(148)
  const texture = surface(
    256,
    256,
    (c) => {
      for (let i = 0; i < 65536; i++) {
        const h = rand() * 90 + 140
        c.fillStyle = 'rgb(' + h + ',' + h + ',' + h + ')'
        c.fillRect(i % 256, Math.floor(i / 256), 1, 1)
      }
    },
    false,
  )
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.repeat.set(6, 24)

  const normals = surface(
    256,
    256,
    (c) => {
      const img = c.createImageData(256, 256)
      for (let i = 0; i < img.data.length; i += 4) {
        img.data[i] = 128 + rand() * 54 - 27
        img.data[i + 1] = 128 + rand() * 54 - 27
        img.data[i + 2] = 255
        img.data[i + 3] = 255
      }
      c.putImageData(img, 0, 0)
    },
    false,
  )
  normals.wrapS = normals.wrapT = T.RepeatWrapping
  normals.repeat.copy(texture.repeat)
  return new T.MeshStandardMaterial({
    map: t,
    normalMap: normals,
    normalScale: new T.Vector2(0.21, 0.21),
    roughnessMap: texture,
    roughness: 1,
    metalness: 0.06,
    side: T.DoubleSide,
  })
}
// Hull stations from stern to bow. The sides flare above the waterline into deck-edge catwalks.
function hull(g: T.Group, s: Ship) {
  const b = s.beam,
    l = s.length
  const sections = [
    [0, -0.3, 0.41],
    [0.1, -0.4, 0.48],
    [0.29, -0.41, 0.59],
    [0.68, -0.4, 0.59],
    [0.8, -0.33, 0.48],
    [0.93, -0.29, 0.45],
    [1, -0.23, 0.35],
  ]
  const deck = runway(s),
    pos: number[] = [],
    uv: number[] = [],
    idx: number[] = []
  sections.forEach(([z, a, d], i) => {
    for (const x of [a, d]) {
      pos.push(x * b, 0, -z * l)
      uv.push(x + 0.41, z)
    }
    if (i) {
      const k = i * 2
      idx.push(k - 2, k - 1, k, k, k - 1, k + 1)
    }
  })
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  mesh(g, geo, deck)
  for (const side of [1, 2]) {
    let last: Point[] = []
    for (const row of sections) {
      const z = -l * row[0],
        x = b * row[side],
        base = b * (0.07 + (side === 1 ? -1 : 1) * (0.274 - 0.25 * row[0] ** 6))
      const cur: Point[] = [
        [x, 0, z],
        [x, -2.1, z],
        [base, -8, z],
        [base * 0.9, -18, z],
        [base * 0.88, -23, z],
      ]
      if (last.length)
        for (let j = 0; j < 4; j++)
          sheet(g, [edge, roof, steel, '#80352b'][j], last[j], cur[j], cur[j + 1], last[j + 1])
      last = cur
    }
  }
  for (const [z, a, d] of [sections[0], sections.at(-1)!]) {
    const zz = -z * l,
      half = b * (0.274 - 0.25 * z ** 6)
    sheet(g, roof, [a * b, 0, zz], [d * b, 0, zz], [0.07 * b + half, -8, zz], [0.07 * b - half, -8, zz])
    box(g, steel, b * 0.065, -14, zz, half * 1.91, 13, 0.5)
  }
  box(g, glass, b * 0.055, -8, 0.33, b * 0.44, 5, 0.5)
  for (let i = -3; i <= 5; i++) box(g, edge, b * 0.04 * i, -8, 0.75, 0.44, 5, 0.72)

  // Side elevators, hangar doors, portholes, rescue capsules and overhanging safety nets.
  for (const side of [-1, 1]) {
    const base = b * (0.07 + 0.274 * side)
    for (let i = 0; i < 5; i++) {
      const z = -l * (0.12 + i * 0.126)
      const x = base + 0.9 * side
      box(g, roof, x, -10.2, z, 3.1, 5.8, 17.2)
      box(g, glass, x + 1.6 * side, -10.4, z, 0.21, 4.16, 15.7)
      box(g, edge, x + side * 2, -12.42, z, 3.2, 0.5, 18.5)
      for (let a = -1; a <= 1; a++) {
        box(g, steel, x + side * 1.83, -10.4, z + 4 * a, 0.24, 4.1, 0.45)
        box(g, pale, x + side * 1.83, -8.7, z + 4 * a, 0.24, 0.17, 2.8)
      }
      for (let a = 0; a < 5; a++) {
        rod(g, pale, [x + side * 2, -12.94, z - 7.6 + a * 3.16], [x + side * 2, -12.94, z - 5 + a * 3.16], 0.54)
      }
    }
    for (let i = 0; i < 28; i++) {
      const z = -l * (0.01 + i * 0.025)
      box(g, glass, base, -13.54, z, 0.83, 0.51, 1.3)
    }
    for (const z of [0.36, 0.59]) {
      const x = side === 1 ? 0.59 * b : -0.408 * b
      box(g, roof, x, -1.26, -l * z, 4, 2.45, 17.8)
      box(g, steel, x, -0.09, -l * z, 4.5, 0.15, 18.4)
      box(g, edge, x + 2 * side, -1.4, -l * z, 0.52, 0.27, 16.8)
    }
    const x = side === 1 ? 0.59 * b : -0.41 * b
    for (let j = 0; j < 6; j++) {
      const z = -l * (0.31 + j * 0.061)
      box(g, edge, x, -3.15, z, 4.6, 1.31, l * 0.058)
      box(g, glass, x, -2.23, z, 1.94, 0.63, l * 0.053)
      for (let n = 0; n < 5; n++) box(g, steel, x + side * 1.29, -4.15, z + n * 2.64 - 5.3, 1.4, 1.74, 1.37)
      if (j % 2 === 0) {
        rod(g, pale, [x + side * 1.9, -2.88, z], [x + side * 2.8, 3.6, z], 0.12)
        oval(g, red, x + side * 2.8, 3.6, z, 0.2, 0.2, 0.2)
      }
    }
    for (let z = 1; z < l; z += 7)
      box(
        g,
        z < 15 ? green : z < l * 0.72 ? glow('#c4ebff', 2) : gold,
        side * s.width,
        0.085,
        -z,
        0.44,
        0.14,
        0.93,
      )
    for (let x = 1; x <= s.width; x += 2) box(g, green, x * side, -0.18, 0.07, 0.98, 0.3, 0.28)
  }
  for (const x of [s.width + 2, -s.width - 2]) {
    box(g, roof, x, 1, -9, 1.3, 2.4, 2)
    for (let i = 0; i < 5; i++) box(g, gold, x, 0.6 + i * 0.36, -7.94, 0.86, 0.18, 0.11)
  }
}

function tower(g: T.Group, x: number, z: number, id: number) {
  const radar = new T.Group()
  const level = (x: number, z: number, y: number, w: number, d: number, h: number) => {
    box(g, steel, x, y, z, w, h, d)
    box(g, edge, x, y + h / 2, z, w + 1, 0.61, d + 1)
    box(g, glass, x, y + h / 2 - 1.51, z, w + 0.41, 1.71, d + 0.41)
    for (let n = 0; n < w; n += 1.7) box(g, edge, x - w / 2 + n, y + h / 2 - 1.51, z, 0.17, 1.82, d + 0.62)
    for (let n = 0; n < d; n += 1.94) box(g, edge, x, y + h / 2 - 1.51, z - d / 2 + n, w + 0.67, 1.82, 0.16)
  }
  box(g, steel, x, 5, z, 11, 10, 33)
  box(g, roof, x, 6, z, 11.3, 0.48, 33.4)
  level(x, z, 12, 13.4, 30, 5)
  level(x - 0.94, z - 2, 16.5, 15.7, 19, 4)
  level(x, z + 2, 20, 10, 15, 3.5)
  if (id === 1) level(x, z - 34, 7.8, 10, 17, 15.6)
  if (id !== 2) level(x - 0.32, z + 12, 14, 8.8, 7.6, 7)
  const mark = stencil(ships[id].number, '#ffffff')
  sheet(g, mark, [x - 4, 9, z + 16.54], [x + 4, 9, z + 16.54], [x + 4, 1, z + 16.54], [x - 4, 1, z + 16.54])
  sheet(g, mark, [x + 5.7, 8, z - 6], [x + 5.7, 8, z + 4], [x + 5.7, 1, z + 4], [x + 5.7, 1, z - 6])
  for (const side of [-1, 1]) {
    rod(g, pale, [x + 3 * side, 21, z], [x, 35, z], 0.39)
    for (let n = 0; n < 5; n++) {
      const zz = z + side * (n * 4 - 9)
      rod(g, edge, [x + side * 4, 17, zz], [x + side * 4, 23 + n * 1.5, zz], 0.088)
    }
    oval(g, pale, x + side * 4, 22, z + 6, 2.46, 2.6, 2.46)
    box(g, edge, x, 25, z + side * 3, 10, 0.57, 2)
  }
  rod(g, roof, [x, 21, z], [x, 44, z], 0.78, 0.12)
  for (let i = 0; i < 4; i++) box(g, steel, x, 29 + i * 3, z, 12 - i * 2, 0.29, 1.28)
  oval(g, red, x, 44, z, 0.28, 0.34, 0.28)
  radar.position.set(x, 35, z)
  box(radar, roof, 0, 0.85, 0, 9, 2, 0.71)
  for (let n = -4; n < 5; n++) box(radar, edge, n, 0.84, 0, 0.12, 2, 0.88)
  batch(radar)
  g.add(radar)
  occlusion(g, x, 0.09, z, 26, 67)
  return radar
}

function parked(g: T.Group, x: number, z: number, s: number) {
  const part = new T.Group()
  part.position.set(x, 1.19, z)
  part.rotation.y = -s * 1.23
  rod(part, edge, [0, 0, 5.62], [0, 0, -3.4], 1, 0.77)
  rod(part, edge, [0, 0, -3.4], [0, 0, -7.54], 0.77, 0.06)
  oval(part, glass, 0, 0.65, -2.55, 0.62, 0.72, 1.96)
  for (const side of [-1, 1]) {
    wing(
      part,
      edge,
      [
        [0, 0, -3],
        [side * 4.6, 0, 0.7],
        [side * 4.6, 0, 3],
        [0, 0, 2.5],
      ],
      0.21,
    )
    wing(
      part,
      steel,
      [
        [side * 4.6, 0, 0.7],
        [side * 4.8, 1.8, 1.5],
        [side * 4.8, 1.8, 3],
        [side * 4.6, 0, 3],
      ],
      0.13,
    )
    box(part, roof, side, 1.1, 4.4, 0.22, 2.85, 1.83).rotation.x = 0.42
    box(part, glass, side * 0.94, -0.68, 1, 0.35, 1.12, 0.73)
  }
  part.updateMatrix()
  for (const m of [...part.children]) {
    g.add(m)
    m.applyMatrix4(part.matrix)
  }
  occlusion(g, x, 0.061, z, 16, 9)
}
export function carrier(id: number) {
  const ship = ships[id],
    { beam: b, length: l, width } = ship
  const root = new T.Group()
  hull(root, ship)
  const radar = tower(root, 0.47 * b, -l * 0.54, id)
  for (let j = 0; j < 4; j++) parked(root, -b * 0.301, -l * (0.22 + 0.055 * j), -1)
  for (let j = 0; j < 3; j++) parked(root, b * 0.348, -l * (0.2 + 0.063 * j), 1)
  for (let j = 0; j < 3; j++) parked(root, b * 0.31, -l * (0.76 + 0.063 * j), 1)
  for (let j = 0; j < 4; j++) {
    const x = b * 0.34,
      z = -l * 0.45 - j * 6
    box(root, j % 2 ? '#efa723' : pale, x, 0.76, z, 2.9, 1.42, 4.49)
    box(root, glass, x, 1.65, z - 1.2, 2.42, 1, 1.72)
    for (const side of [-1, 1]) box(root, roof, x + side * 1.46, 0.5, z, 0.37, 0.82, 3.97)
  }
  batch(root)
  const wires = ship.wires.map((z) => {
    const left = rod(root, '#161e22', [-width, 0.112, -z], [0, 0.112, -z], 0.094)
    const right = rod(root, '#161e22', [width, 0.112, -z], [0, 0.112, -z], 0.094)
    return [left, right]
  })
  const animate = (t: number, f?: Flight) => {
    radar.rotation.y = t * 1.4
    wires.forEach((pair, i) => {
      const z = -ship.wires[i]
      const target = f?.wire === i + 1 ? new V(f.pos.x, 0.18, hookLength - f.run) : new V(0, 0.112, z)
      pair.forEach((half, j) => {
        const pivot = new V(j ? width : -width, 0.112, z)
        half.position.copy(pivot).lerp(target, 0.5)
        half.scale.y = pivot.distanceTo(target) / width
        half.quaternion.setFromUnitVectors(new V(0, 1, 0), target.clone().sub(pivot).normalize())
      })
    })
  }
  return { root, animate }
}
export function escort() {
  const g = new T.Group()
  box(g, steel, 0, 1, 6, 15, 11, 104)
  for (const s of [-1, 1]) {
    sheet(g, steel, [s * 7.5, 6, -46], [0, 8, -78], [0, -2, -74], [s * 7.5, -2, -46])
    box(g, glass, s * 6.98, 11, -9, 0.5, 2, 14)
    for (let i = 0; i < 7; i++) box(g, roof, s * 5, 7, -i * 4 + 29, 2, 2, 3.5)
  }
  box(g, edge, 0, 10, -6, 13.5, 9, 33)
  box(g, edge, 0, 14, -11, 11, 7, 13)
  box(g, glass, 0, 16, -11, 11.2, 1.21, 13.5)
  rod(g, steel, [0, 12, -10], [0, 32, -10], 1.6, 0.28)
  oval(g, pale, 0, 22, -11, 2, 2, 2)
  box(g, roof, 0, 26, -10, 11, 0.55, 1)
  box(g, steel, 0, 11, 19, 9, 11, 10)
  box(g, roof, 0, 16, 19, 9.5, 1, 10.5)
  batch(g)
  return g
}
