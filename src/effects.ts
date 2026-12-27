import * as T from 'three'
import { V, surface } from './model'
import { type Flight, clamp, slope } from './flight'

// Store the history of each moving wing tip in world space. Each shed element is
// advected with the wind, sinks, and winds around the core of the trailing vortex.
type Sample = { p: T.Vector3; strength: number; age: number }
class Vortex {
  history: Sample[] = []
  root = new T.Group()
  bands: T.Mesh<T.BufferGeometry, T.ShaderMaterial>[] = []
  constructor() {
    for (let strand = 0; strand < 3; strand++) {
      const g = new T.BufferGeometry(),
        indices: number[] = []
      for (let i = 0; i < 94; i++) {
        const k = i * 2
        indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
      }
      g.setIndex(indices)
      g.setAttribute('position', new T.BufferAttribute(new Float32Array(95 * 6), 3))
      g.setAttribute('weight', new T.BufferAttribute(new Float32Array(95 * 2), 1))
      const mat = new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        vertexShader: `attribute float weight; varying float alpha,edge;
          void main(){alpha=weight;edge=mod(float(gl_VertexID),2.)*2.-1.;
          gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
        fragmentShader: `varying float alpha,edge;
          void main(){gl_FragColor=vec4(.85,.951,1.,alpha*pow(max(1.-abs(edge),0.),1.6));}`,
      })
      const m = new T.Mesh(g, mat)
      m.frustumCulled = false
      this.bands.push(m)
      this.root.add(m)
    }
  }
  reset() {
    this.history = []
    this.root.visible = false
  }
  update(tip: T.Vector3, side: number, camera: T.Camera, dt: number, f?: Flight) {
    const strength = f
      ? f.touchdown
        ? 0
        : clamp(Math.abs(f.bank) * 2.6 + Math.max(f.stick, 0) * 0.58 - 0.06, 0, 1)
      : 0.49
    const points = this.history
    if (dt > 0) {
      for (const p of points) {
        p.age += dt
        p.p.x += (f?.cross ?? 0) * dt
        p.p.y -= dt * 0.8
        p.p.z += (f?.wind.head ?? 65) * dt
      }
      points.unshift({ p: tip.clone(), strength, age: 0 })
      while (points.length > 95 || points.at(-1)!.age > 1.68) points.pop()
    }
    this.root.visible = points.some((p) => p.strength > 0.01)
    if (!this.root.visible) return
    this.bands.forEach((band, n) => {
      const g = band.geometry,
        pos = g.attributes.position,
        weight = g.attributes.weight
      const dir = new V(),
        width = new V(),
        offset = new V()
      points.forEach(({ p, age, strength }, i) => {
        const a = age * 13 * side + n * Math.PI
        const radius = n === 0 ? 0 : 0.42 * (1 - Math.exp(-age * 2))
        offset.set(Math.cos(a) * radius, Math.sin(a) * radius, 0).add(p)
        dir.subVectors(points[Math.max(0, i - 1)].p, points[Math.min(points.length - 1, i + 1)].p)
        width
          .subVectors(camera.position, p)
          .cross(dir)
          .normalize()
          .multiplyScalar((0.065 + 0.52 * age) * (n === 0 ? 1 : 0.42))
        for (let k = 0; k < 2; k++) {
          const sign = k ? 1 : -1
          pos.setXYZ(2 * i + k, offset.x + sign * width.x, offset.y + sign * width.y, offset.z + sign * width.z)
          weight.setX(
            2 * i + k,
            strength * (1 - age / 1.68) * (n === 0 ? 0.71 : 0.39) * Math.min(1, (points.length - i - 1) / 5),
          )
        }
      })
      g.setDrawRange(0, Math.max(0, points.length - 1) * 6)
      pos.needsUpdate = weight.needsUpdate = true
    })
  }
}
export class Trails {
  sides = [new Vortex(), new Vortex()]
  constructor(scene: T.Scene) {
    for (const v of this.sides) scene.add(v.root)
  }
  reset() {
    for (const v of this.sides) v.reset()
  }
  draw(plane: T.Group, tips: T.Vector3[], camera: T.Camera, dt: number, f?: Flight) {
    this.sides.forEach((v, i) => v.update(plane.localToWorld(tips[i].clone()), i ? 1 : -1, camera, dt, f))
  }
}

export function path(scene: T.Scene) {
  const root = new T.Group()
  scene.add(root)
  const gates = Array.from({ length: 9 }, (_, i) => {
    const group = new T.Group()
    const mat = new T.MeshBasicMaterial({
      color: new T.Color(0.13, 1.34, 0.78),
      transparent: true,
      depthWrite: false,
    })
    for (const x of [-1, 1])
      for (const y of [-1, 1]) {
        const h = new T.Mesh(new T.BoxGeometry(6, 0.52, 0.32), mat)
        const v = new T.Mesh(new T.BoxGeometry(0.52, 3.05, 0.32), mat)
        h.position.set(15 * x, 9 * y, 0)
        v.position.set(18 * x, 7.73 * y, 0)
        group.add(h, v)
      }
    root.add(group)
    return { group, mat, range: 158 + i * 175 }
  })
  return (f?: Flight) => {
    root.visible = !!f && !f.touchdown
    if (!f) return
    for (const { group, mat, range } of gates) {
      const d = f.range - range
      group.visible = d > 0 && d < 970
      group.position.set(0, f.deck.y + 2 + range * slope, f.pos.z - d)
      mat.opacity = clamp((d - 4) / 62, 0, 1) * clamp((970 - d) / 640, 0, 1) * 0.79
    }
  }
}

// Tyre smoke expands in the airstream. Rubber tracks stay in deck space as the ship advances.
export function wheelEffects(scene: T.Scene) {
  const root = new T.Group()
  scene.add(root)
  const rubber = new T.MeshBasicMaterial({ color: 0x0c1420, transparent: true, opacity: 0.49, depthWrite: false })
  const mist = surface(128, 128, (c) => {
    const gradient = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    gradient.addColorStop(0, 'white')
    gradient.addColorStop(0.4, 'rgba(242,248,255,.57)')
    gradient.addColorStop(1, 'rgba(204,219,236,0)')
    c.fillStyle = gradient
    c.fillRect(0, 0, 128, 128)
  })
  const wheels = [-1, 1].map((side) => {
    const track = new T.Mesh(new T.PlaneGeometry(0.27, 1), rubber)
    track.rotation.x = -Math.PI / 2
    root.add(track)
    const cloud = Array.from({ length: 10 }, () => {
      const puff = new T.Sprite(new T.SpriteMaterial({ map: mist, depthWrite: false }))
      root.add(puff)
      return puff
    })
    return { side, track, cloud }
  })
  return (f?: Flight) => {
    root.visible = !!f?.touchdown
    if (!f?.touchdown) return
    const hit = f.touchdown
    const t = f.time - hit.time,
      distance = clamp(f.run - hit.run, 0, 22)
    root.position.set(hit.x, f.deck.y + 0.032, f.deck.z - hit.run + 0.91)
    for (const { side, track, cloud } of wheels) {
      track.scale.y = distance
      track.position.set(side * 1.63, 0, -distance * 0.5)
      cloud.forEach((puff, i) => {
        const age = t - i * 0.011
        puff.visible = age >= 0 && age < 1.5
        if (!puff.visible) return
        puff.material.opacity = 0.43 * (1 - age / 1.5) ** 2
        puff.position.set(
          side * (1.63 + age * 0.67) + f.cross * age,
          0.2 + age * (0.82 + Math.sin(i) * 0.31),
          -i * 0.74 + age * 2,
        )
        puff.scale.setScalar(1.19 + 5 * age)
      })
    }
  }
}
