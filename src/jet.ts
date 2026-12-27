import * as T from 'three'
import {
  batch,
  box,
  glow,
  loft,
  mesh,
  oval,
  paint,
  random,
  rod,
  sheet,
  stencil,
  surface,
  unitX,
  V,
  wing,
  type Point,
} from './model'
import { planes } from './flight'

const dark = '#132438',
  black = '#0b1420',
  alloy = '#657281',
  light = '#d9e1df'
const metal = paint('#91a0a8', 0.65, 0.31)
const amber = glow('#ff681e', 2.6)

function panels(id: number, side: number, tail = false) {
  const jet = planes[id],
    rnd = random(432)
  const map = surface(1024, 768, (c) => {
    c.fillStyle = tail ? dark : light
    c.fillRect(0, 0, 1024, 768)
    c.fillStyle = jet.paint
    c.fillRect(...((tail ? [0, 0, 1024, 108] : [838, 0, 188, 768]) as [number, number, number, number]))
    if (tail) {
      c.fillStyle = '#eee9d8'
      c.fillRect(0, 115, 1024, 14)
      c.font = 'bold 415px Arial'
      c.fillText(jet.number, 125, 519)
      c.fillStyle = jet.paint
      c.beginPath()
      c.moveTo(0, 680)
      c.lineTo(980, 470)
      c.lineTo(80, 778)
      c.fill()
      c.font = 'bold 48px Arial'
      c.fillStyle = light
      c.fillText('VFA  /  ' + (117 + id), 270, 590)
    } else {
      c.fillStyle = dark
      c.fillRect(766, 0, 61, 768)
      c.fillStyle = '#75838b'
      c.fillRect(0, 0, 1024, 21)
      c.fillStyle = '#b2bec0'
      c.fillRect(0, 550, 751, 218)
      c.save()
      c.translate(465, 329)
      c.scale(1, 1.26)
      c.rotate(side > 0 ? 0.26 : Math.PI + 0.26)
      c.fillStyle = dark
      if (side < 0) {
        c.font = 'bold 144px Arial'
        c.textAlign = 'center'
        c.fillText('NAVY', 0, 49)
      } else {
        c.fillRect(-212, -41, 424, 82)
        c.beginPath()
        c.arc(0, 0, 112, 0, Math.PI * 2)
        c.fill()
        c.fillStyle = 'white'
        c.fillRect(-201, -26, 402, 52)
        c.fillStyle = jet.paint
        c.fillRect(-201, -9, 402, 18)
        c.fillStyle = dark
        c.beginPath()
        c.arc(0, 0, 104, 0, Math.PI * 2)
        c.fill()
        c.fillStyle = 'white'
        c.beginPath()
        for (let i = 0; i < 10; i++) {
          const a = (i * Math.PI) / 5,
            r = i % 2 ? 40 : 94
          c.lineTo(Math.sin(a) * r, -Math.cos(a) * r)
        }
        c.fill()
      }
      c.restore()
    }
    for (const x of [35, 190, 710, 754, 943]) {
      c.fillStyle = 'rgba(5,18,25,.36)'
      c.fillRect(x, 0, 2, 768)
      for (let y = 0; y < 768; y += 18) c.fillRect(x + 7, y, 3, 3)
    }
    for (const y of [80, 537, 551, 728]) {
      c.fillStyle = 'rgba(3,18,27,.55)'
      c.fillRect(0, y, 1024, 4)
      c.fillStyle = 'rgba(254,255,244,.5)'
      c.fillRect(0, y + 4, 1024, 2)
    }
    for (let i = 0; i < 50000; i++) {
      c.fillStyle = 'rgba(5,18,26,.085)'
      c.fillRect(rnd() * 1024, rnd() * 768, 2, 2)
    }
  })
  return new T.MeshStandardMaterial({ map, roughness: 0.52, metalness: 0.21, side: T.DoubleSide })
}

export function makeJet(id: number) {
  const spec = planes[id],
    trim = spec.paint,
    tip = spec.span / 2
  const root = new T.Group(),
    body = new T.Group(),
    gear = new T.Group()
  root.add(body, gear)
  const nose = id === 2 ? -9 : -8.6
  const tipZ = id === 1 ? 4.98 : id === 2 ? 3.16 : 2.95
  const back = id === 1 ? 5.6 : 3.65
  const finTip = id === 2 ? 4.05 : 3.54
  const nacelle = id === 2 ? 0 : 1.01
  loft(
    body,
    light,
    [
      [nose, 0.06, 0.04, 0.04],
      [-7, 0.09, 0.48, 0.42],
      [-5.3, 0.13, 0.76, 0.74],
      [-3, 0.12, 0.99, 0.96],
      [-1, 0.1, 1.54, 1.02],
      [2, 0.09, 1.73, 0.8],
      [4, 0.09, 1.37, 0.57],
      [6.4, 0.14, 0.49, 0.3],
      [7, 0.14, 0.04, 0.055],
    ],
    0,
    0.79,
  )
  loft(body, dark, [
    [nose - 0.04, 0.06, 0.02, 0.02],
    [nose + 0.85, 0.06, 0.31, 0.29],
    [nose + 1.1, 0.07, 0.357, 0.34],
  ])
  rod(body, metal, [0, 0.06, nose - 0.55], [0, 0.06, nose], 0.023)
  // Dorsal spine, windscreen, coaming, helmet and segmented canopy rails.
  loft(body, dark, [
    [-6.1, 0.66, 0.08, 0.08],
    [-4.2, 0.82, 0.72, 0.18],
    [-1, 0.94, 0.72, 0.35],
    [4.8, 0.6, 0.18, 0.07],
  ])
  loft(body, trim, [
    [-2, 1.27, 0.28, 0.04],
    [0.4, 1.2, 0.23, 0.045],
    [4.5, 0.669, 0.085, 0.045],
  ])
  oval(body, black, 0, 1.1, -3.36, 0.64, 0.61, 1.92)
  oval(body, light, 0, 1.63, -3.41, 0.29, 0.32, 0.31)
  oval(body, black, 0, 1.63, -3.55, 0.3, 0.19, 0.23)
  const glass = new T.MeshPhysicalMaterial({
    color: '#226688',
    transparent: true,
    opacity: 0.78,
    roughness: 0.1,
    metalness: 0.38,
    clearcoat: 1,
  })
  const bubble = oval(body, glass, 0, 1, -3.45, 0.73, 1.06, 2.22)
  bubble.rotation.x = -0.08
  for (const z of [-4.5, -2.29]) {
    const band = mesh(body, new T.TorusGeometry(0.639, 0.047, 6, 36, Math.PI), dark, 0, 1, z)
    band.scale.y = 1.4
  }
  const number = stencil(spec.number)
  const label = stencil('NAVY')
  const vent = paint('#425363')
  for (const s of [-1, 1]) {
    const x = nacelle * s
    const end = s * tip
    // Swept panels, flaps, stabilators, leading edge extensions, tip rails.
    const corners: Point[] = [
      [s * 1.18, 0.17, -3.18],
      [end, 0.035, tipZ - 1.72],
      [end, 0.035, tipZ],
      [s * 1.31, 0.17, back],
    ]
    wing(body, '#9aa7af', corners, 0.16)
    sheet(body, panels(id, s), ...corners.map(([x, y, z]): Point => [x, y + 0.084, z]))
    sheet(
      body,
      light,
      [s * 0.78, 0.36, -5.16],
      [s * 2.29, 0.251, -2.64],
      [s * 3, 0.241, -0.95],
      [s * 1.23, 0.52, 0.2],
    )
    for (const a of [0.51, 0.69]) {
      const xx = s * (1.27 + a * (tip - 1.27)),
        zz = back + (tipZ - back) * a
      rod(body, alloy, [xx, 0.09, zz - 1.1], [xx, 0.09, zz + 0.17], 0.102, 0.035)
    }
    rod(body, dark, [end, 0.045, tipZ - 2.65], [end, 0.045, tipZ + 0.34], 0.096, 0.081)
    rod(body, trim, [end, 0.045, tipZ - 2.71], [end, 0.045, tipZ - 2], 0.106, 0.12)
    oval(body, glow(s > 0 ? '#55ffe0' : '#ff3120', 4), end, 0.079, tipZ - 0.23, 0.121, 0.106, 0.21)
    if (id !== 1) {
      const stab: Point[] = [
        [s * 0.8, 0.23, 3.15],
        [s * 4.47, 0.04, 5.88],
        [s * 4.28, 0.02, 7.18],
        [s * 0.77, 0.22, 6.27],
      ]
      wing(body, light, stab, 0.12)
      sheet(
        body,
        trim,
        [s * 3.64, 0.15, 5.29],
        [s * 4.47, 0.11, 5.88],
        [s * 4.28, 0.09, 7.18],
        [s * 3.5, 0.15, 6.985],
      )
      rod(body, alloy, [s * 1, 0.3, 5.62], [s * 4.31, 0.095, 6.78], 0.021)
    }
    // Vertical tails have a separate livery on each face.
    if (id !== 2 || s === 1) {
      const fx = id === 2 ? 0 : 1.16 * s,
        lean = id === 2 ? 0 : s * 0.97
      const fin: Point[] = [
        [fx + lean, finTip, 4.53],
        [fx + lean, finTip, 6.39],
        [fx, 0.53, 6.27],
        [fx, 0.53, 1.36],
      ]
      wing(body, dark, fin, 0.112, unitX)
      for (const d of [-1, 1]) {
        const pts = fin.map(([x, y, z]): Point => [x + d * 0.07, y, z])
        sheet(body, panels(id, s, true), ...(d === -1 ? pts : [pts[1], pts[0], pts[3], pts[2]]))
      }
      rod(body, light, fin[0], fin[1], 0.055)
      oval(body, glow('#fff0b4'), ...fin[1], 0.066, 0.065, 0.085)
    }
    sheet(
      body,
      number,
      [s * 0.95, 0.61, -4.43],
      [s * 0.83, 0.61, -5.6],
      [s * 0.83, 0.11, -5.6],
      [s * 0.95, 0.11, -4.43],
    )
    if (s > 0)
      sheet(body, label, [1.969, 0.578, -0.37], [1.891, 0.578, -2.45], [1.891, 0.31, -2.45], [1.969, 0.31, -0.37])
    else
      sheet(
        body,
        label,
        [-1.891, 0.578, -2.45],
        [-1.969, 0.578, -0.37],
        [-1.969, 0.31, -0.37],
        [-1.891, 0.31, -2.45],
      )
    loft(
      body,
      light,
      [
        [-3.22, 0.02, 0.58, 0.48],
        [-2.68, -0.08, 0.71, 0.67],
        [-0.4, -0.12, 0.84, 0.81],
        [2, -0.1, 0.81, 0.85],
        [4.99, -0.06, 0.76, 0.72],
      ],
      s * 1.106,
      0.69,
    )

    // Intake lip and ducts sit proud of the fuselage.
    box(body, black, 1.106 * s, 0.02, -3.213, 1.08, 0.81, 0.032)
    rod(body, alloy, [s * 1.763, -0.28, -2.89], [s * 1.94, -0.3, -0.42], 0.034)
    for (const z of [-2.49, -1.79, -1.1, -0.41, 1.62, 2.51, 3.42]) {
      const arc = mesh(body, new T.TorusGeometry(0.803, 0.012, 4, 30), vent, s * 1.106, -0.12, z)
      arc.scale.y = 1.06
      if (z < 0) arc.scale.set(0.89 + 0.043 * (z + 2.5), 0.91 + 0.053 * (z + 2.49), 1)
    }
    for (let j = 0; j < 4; j++) {
      const offset = 1.1 * j
      const stripe = box(body, j % 2 ? alloy : vent, s * 1.86, -0.24, offset, 0.04, 0.08, 0.74)
      stripe.rotation.z = -s * 0.07
    }
    for (let i = 0; i < 10; i++) box(body, vent, 1.38 * s, 0.693, i * 0.09 + 0.1, 0.45, 0.03, 0.039)
    for (const z of [1.38, 3.62, 4.55]) {
      const seam = mesh(body, new T.TorusGeometry(0.762, 0.015, 4, 32), alloy, s * 1.106, -0.06, z)
      seam.scale.y = z < 2 ? 1.11 : 0.984
    }
    if (nacelle || s === 1) {
      const size = id === 2 ? 1.22 : 1
      loft(
        body,
        alloy,
        [
          [3.9, 0, 0.77 * size, 0.76 * size],
          [5.1, 0, 0.771 * size, 0.74 * size],
          [5.98, 0, 0.704 * size, 0.705 * size],
        ],
        x,
      )
      for (let i = 0; i < 24; i++) {
        const a = (i * Math.PI) / 12
        const panel = box(
          body,
          i % 2 ? metal : vent,
          x + 0.696 * size * Math.sin(a),
          0.696 * size * Math.cos(a),
          6.09,
          0.178 * size,
          0.07,
          1.26,
        )
        panel.rotation.order = 'ZXY'
        panel.rotation.z = -a
        panel.rotation.x = 0.106
      }
      for (const z of [4.98, 5.12, 5.43])
        mesh(body, new T.TorusGeometry(0.744 * size, 0.045, 6, 32), dark, x, 0, z)
      rod(body, black, [x, 0, 6.1], [x, 0, 6.7], 0.62 * size, 0.602 * size, 32)
      for (const r of [0.26, 0.47, 0.54])
        mesh(body, new T.TorusGeometry(r * size, 0.024, 6, 36), amber, x, 0, 6.715)
      oval(body, glow('#ffad39'), x, 0, 6.718, 0.24, 0.24, 0.015)
    }
    const hub: Point = [s * 1.63, -1.68, 0.91]
    rod(gear, metal, [s * 1, -0.4, 0.25], hub, 0.099)
    rod(gear, light, [s * 1.76, 0, 1.47], hub, 0.079)
    box(gear, light, s * 1.94, -0.81, 0.83, 0.065, 1.12, 1.11).rotation.z = -s * 0.25
    rod(gear, black, [hub[0] - 0.146, hub[1], hub[2]], [hub[0] + 0.146, hub[1], hub[2]], 0.37, 0.37, 18)
    rod(gear, metal, [hub[0] - 0.153, hub[1], hub[2]], [hub[0] + 0.153, hub[1], hub[2]], 0.188, 0.188, 16)
    rod(gear, black, [s * 0.18, -1.755, -4.14], [s * 0.03, -1.755, -4.14], 0.29, 0.29, 18)
  }
  rod(gear, light, [0, 0, -4.46], [0, -1.75, -4.14], 0.093)
  rod(gear, alloy, [0, -0.62, 3.12], [0, -2.03, 6.7], 0.067)
  for (let i = 0; i < 7; i++)
    rod(gear, light, [0, -0.62 - i * 0.201, 3.12 + i * 0.51], [0, -0.72 - i * 0.201, 3.37 + i * 0.51], 0.071)
  rod(gear, black, [0, -2.03, 6.7], [0, -1.94, 7], 0.11)
  batch(body)
  batch(gear)
  return { root, gear, tips: [new V(-tip, 0.06, tipZ + 0.34), new V(tip, 0.06, tipZ + 0.34)] }
}
