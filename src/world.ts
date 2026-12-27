import { atmosphere } from './atmosphere'
import * as T from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { environment, sunshine } from './environment'
import { carrier, escort } from './fleet'
import { makeJet } from './jet'
import { type Flight, ships, type Setup, clamp } from './flight'
import { V } from './model'
import { Trails, path, wheelEffects } from './effects'

const rad = Math.PI / 180
export class World {
  scene = new T.Scene()
  camera = new T.PerspectiveCamera(38, 1, 0.28, 26000)
  renderer: T.WebGLRenderer
  composer: EffectComposer
  atmosphere: ReturnType<typeof atmosphere>
  env: ReturnType<typeof environment>
  jets = [makeJet(0), makeJet(1), makeJet(2)]
  carriers = [carrier(0), carrier(1), carrier(2)]
  escorts = [escort(), escort(), escort()]
  guide = path(this.scene)
  wheels = wheelEffects(this.scene)
  needsFrame = true
  trails = new Trails(this.scene)
  view = 0
  time = 0
  reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  private previous = -1
  constructor(canvas: HTMLCanvasElement) {
    const r = (this.renderer = new T.WebGLRenderer({ canvas, alpha: false, powerPreference: 'high-performance' }))
    r.shadowMap.enabled = true
    r.shadowMap.type = T.PCFShadowMap
    r.toneMapping = T.ACESFilmicToneMapping
    r.toneMappingExposure = 0.84
    this.env = environment(r, this.scene)
    for (const group of [...this.jets, ...this.carriers]) this.scene.add(group.root)
    this.scene.add(...this.escorts)
    // A grazing-angle highlight helps the metal skin read against the dark water.
    for (const jet of this.jets)
      jet.root.traverse((o) => {
        if (!(o instanceof T.Mesh) || !o.material.isMeshStandardMaterial) return
        o.material.onBeforeCompile = (shader: T.WebGLProgramParametersWithUniforms) => {
          shader.fragmentShader = shader.fragmentShader.replace(
            '#include <opaque_fragment>',
            'outgoingLight+=vec3(.18,.28,.38)*pow(1.0-max(dot(normal,normalize(vViewPosition)),0.),4.);\n#include <opaque_fragment>',
          )
        }
      })
    const target = new T.WebGLRenderTarget(8, 8, { type: T.HalfFloatType, samples: 0 })
    target.depthTexture = new T.DepthTexture(8, 8)
    this.composer = new EffectComposer(r, target)
    this.composer.addPass(new RenderPass(this.scene, this.camera))
    this.atmosphere = atmosphere(this.camera, this.env.uniforms.normalSampler.value)
    this.composer.addPass(this.atmosphere)
    this.composer.addPass(new UnrealBloomPass(new T.Vector2(1, 1), 0.16, 0.28, 1.06))
    this.composer.addPass(new OutputPass())
    const fit = () => {
      const w = canvas.clientWidth,
        h = canvas.clientHeight
      if (!w || !h) return
      this.camera.aspect = w / h
      this.needsFrame = true
      this.trails.reset()
      const scale = Math.min(
        devicePixelRatio,
        2,
        Math.sqrt((matchMedia('(pointer:coarse)').matches ? 1200000 : 2100000) / (w * h)),
      )
      if (
        r.getPixelRatio() === scale &&
        canvas.width === Math.floor(w * scale) &&
        canvas.height === Math.floor(h * scale)
      )
        return
      r.setPixelRatio(scale)
      r.setSize(w, h, false)
      this.composer.setSize(Math.round(w * scale), Math.round(h * scale))
    }
    new ResizeObserver(fit).observe(canvas)
    fit()
  }
  private titlePose(plane: T.Group, ship: T.Group, t: number) {
    const c = this.camera,
      a = c.aspect,
      portrait = a < 1
    const wobble = this.reduced ? 0 : Math.sin(t * 0.58)
    // Choose positions in the camera basis so the jet and the ship stay clear of the type.
    c.fov = portrait ? 43 : 34
    const half = Math.tan((c.fov * rad) / 2),
      pitch = Math.atan(half * (portrait ? 0.23 : 0.59))
    const heading = portrait ? 0.67 : 0.71 + 0.012 * wobble
    const ahead = new V(-Math.sin(heading), 0, -Math.cos(heading))
    const right = new V(Math.cos(heading), 0, -Math.sin(heading))
    c.position.set(0, portrait ? 59 : 46, 0)
    c.rotation.set(-pitch, heading, 0, 'YXZ')
    const shipDepth = portrait ? 626 : Math.max(438, 650 / Math.max(1, a))
    const shipOffset = portrait ? 0.12 : 0.53
    ship.position
      .copy(ahead)
      .multiplyScalar(shipDepth)
      .addScaledVector(right, shipOffset * half * a * shipDepth)
    ship.position.y = 19 + Math.sin(1.2 * t) * 0.21
    // Centre of the angled flight deck is ahead of the stern.
    ship.position.z += 126
    const distance = portrait ? 15 / (half * a * 1.59) : Math.max(32, 16.5 / (half * a * 1.01))
    const targetX = portrait ? 0.074 : 0.213
    plane.position
      .copy(c.position)
      .addScaledVector(ahead, distance)
      .addScaledVector(right, distance * half * a * targetX)
    plane.position.y -= distance * (Math.tan(pitch) + half * (portrait ? 0.356 : 0.202))
    plane.rotation.set((1.9 + wobble) * rad, -0.23, -0.127 + wobble * 0.06, 'YXZ')
  }
  private chase(f: Flight, plane: T.Group) {
    const c = this.camera,
      portrait = c.aspect < 1
    const yaw = -f.yaw
    plane.position.copy(f.pos)
    plane.rotation.set(f.pitch, yaw, -f.bank, 'YXZ')
    const dist = portrait ? Math.max(23, 17.3 / c.aspect) : clamp(37 / c.aspect, 22.4, 30)
    const aim = new V(0, 0, -1)
    if (this.view === 0) {
      c.fov = portrait ? 62 : 51
      c.position
        .set(0, dist * 0.217 + 1, dist)
        .applyAxisAngle(new V(0, 1, 0), yaw * 0.56)
        .add(plane.position)
      aim.set(Math.sin(-yaw * 0.62), -0.093, -Math.cos(yaw * 0.62))
    } else if (this.view === 1) {
      c.fov = 62
      c.position.copy(plane.position).add(new V(0, 1.2, -6.6))
      aim.set(-Math.sin(yaw), -0.083 + f.pitch * 0.26, -Math.cos(yaw))
    } else {
      c.fov = portrait ? 58 : 40
      c.position.set(dist * 0.95, dist * 0.32, dist * 0.86).add(plane.position)
      aim.set(-dist * 0.88, -dist * 0.23, -dist)
    }
    c.lookAt(aim.add(c.position))
    if (!this.reduced) c.rotateZ(-f.bank * (this.view === 1 ? 0.84 : 0.105))
  }
  draw(setup: Setup, dt: number, f?: Flight) {
    const [i, j, k] = setup,
      c = this.camera
    const { sun, uniforms } = this.env
    const jet = this.jets[i],
      ship = this.carriers[j]
    const model = jet.root,
      deck = ship.root
    const t = f ? f.time : (this.time += this.reduced ? 0 : dt)
    this.jets.forEach((v, id) => (v.root.visible = i === id && (!f || this.view !== 1)))
    this.carriers.forEach((v, id) => (v.root.visible = j === id))
    jet.gear.visible = !!f
    if (f) {
      deck.position.copy(f.deck)
      this.chase(f, model)
    } else this.titlePose(model, deck, t)
    c.updateProjectionMatrix()
    c.updateMatrixWorld()
    ship.animate(t, f)
    this.escorts.forEach((g, index) => {
      const [x, z] = [
        [-465, -120],
        [412, -363],
        [-654, -730],
      ][index]
      g.position.set(deck.position.x + x, 0, deck.position.z + z)
      uniforms.escorts.value[index].copy(g.position)
    })
    this.guide(f)
    this.wheels(f)
    uniforms.time.value = t
    uniforms.ship.value.set(
      deck.position.x + ships[j].beam * 0.062,
      deck.position.z,
      ships[j].length,
      ships[j].beam,
    )
    uniforms.swell.value = 1 + k * 0.36
    const size = f && f.range < 90 ? 47 : 17
    sun.target.position.copy(model.position)
    sun.position.copy(model.position).addScaledVector(sunshine, 135)
    Object.assign(sun.shadow.camera, { left: -size, right: size, top: size, bottom: -size, near: 3, far: 356 })
    sun.shadow.camera.updateProjectionMatrix()
    if (this.previous !== i) {
      this.trails.reset()
      this.previous = i
    }
    this.trails.draw(model, jet.tips, c, dt, f)
    this.atmosphere.uniforms.depth.value = this.composer.readBuffer.depthTexture
    this.atmosphere.uniforms.weather.value = k
    this.atmosphere.uniforms.time.value = t
    this.composer.render(dt)
    this.needsFrame = false
  }
}
