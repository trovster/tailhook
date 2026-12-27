import { test } from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-deterministic-compat'
import { Flight, clamp, idle, planes, ships, winds, step, hookLength } from '../src/flight.ts'

await R.init()

function fly(setup, controls, check) {
  const flight = new Flight(setup)
  try {
    let previous
    while (!flight.verdict && flight.time < 45) {
      // Sample at 30 Hz, like a slower display, with 120 Hz physics.
      const input = controls(flight)
      for (let i = 0; i < 4; i++) {
        previous = flight.wire
        flight.tick(input)
        if (!previous && flight.wire) {
          const cable = flight.ship.wires[flight.wire - 1]
          assert.ok(flight.touchdown)
          assert.ok(flight.run - hookLength >= cable && flight.run - hookLength < cable + step * 100)
        }
      }
    }
    check(flight)
  } finally {
    flight.dispose()
  }
}

// Feedback pilot uses only control inputs. Round out earlier in swell to allow time to level off.
function guide(f) {
  const pitch = -f.deviation * 0.12 + f.carrier.linvel().y * 0.072 + Math.max(0, f.sink - 4.15) * 0.065
  const roll = f.range < 86 ? 0 : -0.036 * f.pos.x - 0.074 * f.v.x - 0.076 * f.cross
  return { pitch: clamp(pitch, -1, 1), roll: clamp(roll, -1, 1), throttle: 0 }
}
for (const [a, plane] of planes.entries())
  for (const [s, ship] of ships.entries())
    for (const [w, wind] of winds.entries()) {
      test([plane.name, ship.name, wind.name].join(' / '), () => {
        fly([a, s, w], guide, (f) => {
          assert.equal(f.verdict, 'Trapped!')
          assert.ok(f.wire >= 1 && f.wire <= ship.wires.length)
          assert.ok(f.run < ship.length && f.run > f.touchdown.run)
          assert.ok(Math.abs(f.v.z + ship.speed) < 0.26)
          assert.ok(Math.abs(f.altitude) < 0.06)
          assert.ok(f.score > 0 && f.score <= 1000)
        })
      })
    }
for (const [label, controls, reason] of [
  ['hands off', () => idle, 'Missed deck'],
  ['dive', () => ({ ...idle, pitch: -1 }), 'Ditched'],
  ['no power', () => ({ ...idle, throttle: -1 }), 'Stall'],
  ['continuous bank', () => ({ ...idle, roll: 1 }), 'Off course'],
  ['below the deck', (f) => ({ ...idle, pitch: f.time < 1.7 ? -1 : 0 }), 'Ramp strike'],
  ['touchdown off line', (f) => ({ ...idle, pitch: f.time < 1.25 ? -1 : 0 }), 'Wide landing'],
  ['late dive', (f) => (f.range > 55 ? guide(f) : { ...idle, pitch: -1 }), 'Hard landing'],
]) {
  test(label + ' ends with ' + reason, () =>
    fly([0, 0, 0], controls, (f) => {
      assert.equal(f.verdict, reason)
      assert.equal(f.wire, 0)
      assert.equal(f.score, 0)
      assert.ok(f.tip)
      const p = f.pos
      f.tick(idle)
      assert.deepEqual(p, f.pos)
    }),
  )
}
