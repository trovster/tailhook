import R from '@dimforge/rapier3d-deterministic-compat'

export const planes = [
  {
    name: 'F-27 Kestrel',
    detail: 'Stable twin jet',
    speed: 68,
    mass: 12100,
    agility: 1,
    power: 1,
    limit: 6.6,
    span: 13.8,
    paint: '#ff5617',
    number: '07',
  },
  {
    name: 'A-12 Manta',
    detail: 'Heavy delta wing',
    speed: 73,
    mass: 17300,
    agility: 0.76,
    power: 0.75,
    limit: 5.8,
    span: 15,
    paint: '#ffb817',
    number: '32',
  },
  {
    name: 'F-9 Shrike',
    detail: 'Agile interceptor',
    speed: 81,
    mass: 9100,
    agility: 1.38,
    power: 1.24,
    limit: 5.2,
    span: 11.6,
    paint: '#27cbdb',
    number: '19',
  },
]
export const ships = [
  { name: 'USS Atlas', length: 336, beam: 80, speed: 10, width: 16, wires: [50, 70, 90, 110], number: '68' },
  { name: 'HMS Resolute', length: 265, beam: 66, speed: 12, width: 13, wires: [42, 60, 78], number: '42' },
  { name: 'FS Éclipse', length: 218, beam: 55, speed: 14, width: 10, wires: [37, 54], number: '15' },
]
export const winds = [
  { name: 'Calm', detail: 'Light headwind', head: 2, cross: 0, gust: 0 },
  { name: 'Crosswind', detail: 'From port', head: 4, cross: 4, gust: 1.35 },
  { name: 'Gale', detail: 'Gusts from starboard', head: 6, cross: -7, gust: 4.5 },
]
export const step = 1 / 120
export const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(max, x))
export const knots = (speed: number) => Math.round(speed * 1.94384)
export const groundClearance = 2.05
export const hookLength = 6.7
export const slope = 0.061
export const idle = { pitch: 0, roll: 0, throttle: 0 }
export type Input = typeof idle
export type Setup = [number, number, number]
export const approachPoint = (s: (typeof ships)[number]) => (s.wires[0] + s.wires[s.wires.length - 1]) / 2 - 6

// World axes in metres. Forward is -Z. The ship origin is the centreline at the stern.
const vertical = { x: 0, y: -9.81, z: 0 }
export class Flight {
  world = new R.World(vertical)
  body: R.RigidBody
  carrier: R.RigidBody
  jet: (typeof planes)[number]
  ship: (typeof ships)[number]
  wind: (typeof winds)[number]
  time = 0
  power = 0.5
  bank = 0
  pitch = 0.035
  yaw = 0
  rollRate = 0
  stick = 0
  wire = 0
  touchdown?: { time: number; x: number; run: number; offset: number; sink: number; speed: number; bank: number }
  verdict = ''
  tip = ''
  score = 0
  startDistance: number
  get pos() {
    return this.body.translation()
  }
  get v() {
    return this.body.linvel()
  }
  get deck() {
    return this.carrier.translation()
  }
  get run() {
    return this.deck.z - this.pos.z
  }
  get range() {
    return approachPoint(this.ship) - this.run
  }
  get altitude() {
    return this.pos.y - this.deck.y - groundClearance
  }
  get deviation() {
    return this.altitude - Math.max(0, this.range * slope)
  }
  get speed() {
    return this.wind.head - this.v.z
  }
  get sink() {
    return this.carrier.linvel().y - this.v.y
  }
  get cross() {
    const t = this.time
    return this.wind.cross + this.wind.gust * (0.62 * Math.sin(t * 1.27) + 0.38 * Math.sin(t * 2.71))
  }
  private heave(t: number) {
    return 19 + (0.16 + this.wind.gust * 0.34) * Math.sin(t * 0.84)
  }
  constructor([plane, ship, wind]: Setup) {
    this.jet = planes[plane]
    this.ship = ships[ship]
    this.wind = winds[wind]
    this.world.timestep = step
    this.startDistance = 1460 + wind * 170
    const height = this.heave(0)
    this.carrier = this.world.createRigidBody(
      R.RigidBodyDesc.kinematicPositionBased().setTranslation(0, height, 0),
    )
    this.world.createCollider(
      R.ColliderDesc.cuboid(this.ship.beam * 0.5, 9.5, this.ship.length * 0.5)
        .setTranslation(this.ship.beam * 0.09, -9.5, -this.ship.length * 0.5)
        .setFriction(0.12),
      this.carrier,
    )
    this.body = this.world.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setTranslation(
          22 + 8 * wind,
          height + groundClearance + this.startDistance * slope + 10,
          this.startDistance - approachPoint(this.ship),
        )
        .setLinvel(0, -this.trimSink(), -this.jet.speed + this.wind.head)
        .lockRotations()
        .setCcdEnabled(true),
    )
    // The wheel contact patch has zero restitution. Attitude is driven by the flight controller.
    this.world.createCollider(
      R.ColliderDesc.ball(0.4)
        .setTranslation(0, 0.4 - groundClearance, 0)
        .setFriction(0.08)
        .setMass(this.jet.mass),
      this.body,
    )
  }
  private trimSink() {
    return (this.jet.speed - this.wind.head - this.ship.speed) * slope
  }
  private finish(reason: string, tip: string) {
    this.verdict = reason
    this.tip = tip
  }
  private air(input: Input) {
    const { jet, v, wind } = this
    const speed = this.speed
    this.power = clamp(this.power + input.throttle * step * 0.35, 0, 1)
    this.rollRate +=
      ((input.roll * 0.83 - this.bank) * 14 * jet.agility ** 2 - this.rollRate * 6 * jet.agility) * step
    this.bank += this.rollRate * step
    this.stick += (input.pitch - this.stick) * step * 4.6 * jet.agility
    // A stability augmentation loop trims lift at approach speed and damps yaw back to the runway heading.
    const q = (speed / jet.speed) ** 2
    const stall = clamp((speed / jet.speed - 0.56) / 0.23, 0, 1)
    const trim = -this.trimSink() + this.stick * 13 + 0.19 * (speed - jet.speed)
    const gust = wind.gust * (Math.sin(1.44 * this.time) + 0.45 * Math.sin(3.84 * this.time)) * 0.42
    const lift =
      clamp((9.81 + (trim - v.y) * 1.62 + gust) / Math.max(0.8, Math.cos(this.bank)), 0.3, 23 * q) * stall
    const drag = 5.2 * q + 0.32 * this.bank ** 2 + 0.075 * (v.y + this.trimSink())
    const thrust = 10.4 * this.power
    const side = lift * Math.sin(this.bank) - (v.x - this.cross) * 0.77
    this.yaw += (Math.atan2(v.x - this.cross, speed) - this.yaw) * step * 3.9
    this.pitch += (0.092 + Math.atan2(v.y, speed) + 0.06 * this.stick - this.pitch) * step * 5
    this.body.addForce(
      { x: side * jet.mass, y: lift * Math.cos(this.bank) * jet.mass, z: (drag - thrust) * jet.power * jet.mass },
      true,
    )
  }
  private surface() {
    const v = this.v,
      m = this.jet.mass
    this.bank *= 0.94
    this.pitch *= 0.976
    this.yaw *= 0.97
    const closing = -v.z - this.ship.speed
    const braking = this.wire
      ? clamp(closing / step, 0, Math.max(18, this.touchdown!.speed ** 2 / (this.ship.length * 0.72)))
      : 1.2
    this.body.addForce({ x: -v.x * 4 * m, y: 0, z: m * braking }, true)
  }
  tick(input: Input) {
    if (this.verdict) return
    this.time += step
    const { ship, jet } = this
    this.carrier.setNextKinematicTranslation({ x: 0, y: this.heave(this.time), z: -this.time * ship.speed })
    this.body.resetForces(true)
    if (this.touchdown) this.surface()
    else this.air(input)
    const sink = this.sink
    const before = this.run - hookLength
    this.world.step()
    const { run, altitude, pos } = this
    const x = Math.abs(pos.x)
    if (!this.touchdown) {
      if (pos.y < groundClearance)
        return this.finish(
          'Ditched',
          'You touched the sea. Raise the nose sooner and keep the approach lights in sight.',
        )
      if (this.speed < jet.speed * 0.72)
        return this.finish('Stall', 'Increase power to keep the airspeed above ' + knots(jet.speed * 0.8) + ' kt.')
      if (x > 240)
        return this.finish('Off course', 'Use short turns to bring the centreline back under the aircraft.')
      if (
        run >= -0.5 &&
        run < ship.length &&
        pos.x > -ship.beam * 0.41 &&
        pos.x < ship.beam * 0.59 &&
        altitude < -0.3
      )
        return this.finish('Ramp strike', 'Too low at the stern. Cross the deck edge a few metres above it.')
      if (
        run >= 0 &&
        run < ship.length &&
        pos.x > ship.beam * 0.37 &&
        pos.x < ship.beam * 0.58 &&
        altitude < 26 &&
        run > ship.length * 0.42 &&
        run < ship.length * 0.68
      )
        return this.finish('Tower strike', 'Keep the island to your right. Aim between the runway lights.')
      if (
        run >= 0 &&
        run < ship.length &&
        altitude <= 0.025 &&
        pos.x > -ship.beam * 0.41 &&
        pos.x < ship.beam * 0.59
      ) {
        this.touchdown = {
          time: this.time,
          x: pos.x,
          run,
          offset: x,
          sink: Math.max(0, sink),
          speed: this.speed,
          bank: Math.abs(this.bank),
        }
        if (x > ship.width)
          return this.finish(
            'Wide landing',
            'Keep the fuselage between the illuminated edges of the landing strip.',
          )
        if (Math.abs(this.bank) > 0.21 || Math.abs(this.v.x) > 6.8)
          return this.finish(
            'Wing strike',
            'Level out before touchdown. Start your last turn further from the ship.',
          )
        if (sink > jet.limit)
          return this.finish(
            'Hard landing',
            'Ease the nose up before touchdown. Aim for less than ' + jet.limit + ' m/s down.',
          )
        if (this.speed > jet.speed * 1.18)
          return this.finish('Too fast', 'Reduce power earlier. Aim for ' + knots(jet.speed) + ' kt.')
      }
    }
    if (this.touchdown && !this.wire) {
      const caught = ship.wires.findIndex((z) => before <= z && run - hookLength >= z)
      if (caught >= 0) this.wire = caught + 1
    }
    if (!this.wire && run > ship.wires[ship.wires.length - 1] + hookLength + 1)
      return this.finish(
        this.touchdown ? 'Bolter' : 'Missed deck',
        this.touchdown
          ? 'The hook missed every cable. Touch down closer to the stern.'
          : 'Descend sooner. Follow the guide through the centre of each gate.',
      )
    if (this.wire && run > ship.length) return this.finish('Overrun', 'Reduce airspeed earlier in the approach.')
    if (this.wire && -this.v.z - ship.speed < 0.25) {
      const t = this.touchdown!
      this.score = Math.round(
        clamp(
          1000 -
            (230 * t.offset) / ship.width -
            24 * Math.abs(t.sink - this.trimSink()) -
            12 * Math.abs(t.speed - jet.speed) -
            4 * Math.abs(t.run - approachPoint(ship)) -
            400 * t.bank,
          100,
          1000,
        ),
      )
      this.finish('Trapped!', 'Wire ' + this.wire + ' caught on ' + ship.name + '.')
    }
  }
  dispose() {
    this.world.free()
  }
}
