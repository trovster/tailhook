import './style.css'
import R from '@dimforge/rapier3d-deterministic-compat'
import { Flight, step, planes, ships, winds, knots, clamp, type Setup } from './flight'
import { World } from './world'
import { JetAudio } from './audio'
import { Haptics } from './Haptics'

if ((navigator as Navigator & { standalone?: boolean }).standalone) {
  const root = document.documentElement
  root.classList.add('standalone')
  const fit = () => {
    const short = Math.min(screen.width, screen.height),
      long = Math.max(screen.width, screen.height),
      w = root.clientWidth
    root.style.setProperty('--app-h', w === short ? `${long}px` : w === long ? `${short}px` : '100%')
  }
  new ResizeObserver(fit).observe(root)
  addEventListener('load', fit)
}
const el = (id: string) => document.getElementById(id)!
const show = (id: string, text: string) => {
  const node = el(id)
  if (node.textContent !== text) node.textContent = text
}
const app = el('app'),
  overlay = el('overlay'),
  canvas = el('scene') as HTMLCanvasElement
const stick = el('stick'),
  knob = stick.querySelector('i')!,
  audio = new JetAudio()
const haptics = new Haptics(stick, el('more'), el('less'))
const setup: Setup = [0, 0, 0]
const flightOptions = [planes, ships, winds]
const selectors = [...document.querySelectorAll<HTMLButtonElement>('[data-option]')]
const touch = () => app.classList.add('touch')
if (matchMedia('(pointer:coarse)').matches || new URLSearchParams(location.search).has('touch')) touch()
addEventListener('touchstart', touch, { passive: true, once: true })
for (const gesture of ['gesturestart', 'gesturechange'])
  addEventListener(gesture, (e) => e.preventDefault(), { passive: false })

type Mode = 'title' | 'flying' | 'paused' | 'help' | 'choose' | 'report'
let mode: Mode = 'title',
  world: World,
  flight: Flight | undefined,
  accumulator = 0
let prevFocus: HTMLElement | null = null
const held = new Set<string>()
const toggles = new Map<number, string>()
let drag = -1,
  roll = 0,
  pitch = 0
function centre() {
  drag = -1
  pitch = roll = 0
  knob.style.transform = ''
}
function release() {
  held.clear()
  toggles.clear()
  centre()
  for (const id of ['more', 'less']) el(id).classList.remove('pressed')
}
function moveStick(e: PointerEvent) {
  if (e.pointerId !== drag) return
  const { x, y, width } = stick.getBoundingClientRect()
  const extent = width * 0.32
  roll = clamp((e.clientX - x - width / 2) / extent, -1, 1)
  pitch = clamp((y + width / 2 - e.clientY) / extent, -1, 1)
  const radius = Math.max(1, Math.hypot(roll, pitch))
  knob.style.transform = 'translate(' + (roll * extent) / radius + 'px,' + (-pitch * extent) / radius + 'px)'
}
stick.onpointerdown = (e) => {
  drag = e.pointerId
  stick.setPointerCapture(drag)
  moveStick(e)
}
stick.onpointermove = moveStick
for (const id of ['more', 'less']) {
  const button = el(id)
  button.onpointerdown = (e) => {
    button.setPointerCapture(e.pointerId)
    toggles.set(e.pointerId, id)
    button.classList.add('pressed')
  }
}
for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
  addEventListener(name, (e) => {
    if (e.pointerId === drag) centre()
    const id = toggles.get(e.pointerId)
    if (id) {
      toggles.delete(e.pointerId)
      el(id).classList.remove('pressed')
    }
  })
const pressed = (...keys: string[]) =>
  Number(keys.some((key) => held.has(key) || [...toggles.values()].includes(key)))
function input() {
  return {
    pitch: pitch || pressed('ArrowUp', 'KeyW') - pressed('ArrowDown', 'KeyS'),
    roll: roll || pressed('ArrowRight', 'KeyD') - pressed('ArrowLeft', 'KeyA'),
    throttle: pressed('KeyE', 'more') - pressed('KeyQ', 'less'),
  }
}
function save(key: string, value: string) {
  try {
    localStorage.setItem('tailhook-' + key, value)
  } catch {
    /* Private storage can be disabled. */
  }
}
function read(key: string) {
  try {
    return localStorage.getItem('tailhook-' + key)
  } catch {
    return null
  }
}
function sync() {
  selectors.forEach((button, i) => (button.querySelector('b')!.textContent = flightOptions[i][setup[i]].name))
  save('setup', setup.join(''))
  el('volume')
    .querySelector('use')!
    .setAttribute('href', audio.muted ? '#silent' : '#sound')
  el('volume').setAttribute('aria-label', audio.muted ? 'Enable sound' : 'Mute sound')
}
function state(next: Mode) {
  release()
  const dialog = next !== 'title' && next !== 'flying'
  if (dialog && overlay.hidden) prevFocus = document.activeElement as HTMLElement
  world.needsFrame = true
  mode = next
  app.dataset.mode = next === 'choose' || next === 'help' ? 'title' : next
  overlay.hidden = !dialog
  for (const item of document.querySelectorAll<HTMLElement>('main,nav,.config,#hud')) item.inert = dialog
  el('close').hidden = next === 'report'
  el('options').hidden = next !== 'choose'
  overlay.querySelector('.panel')!.scrollTop = 0
  el('choices').hidden = next === 'choose'
  el('instructions').hidden = next !== 'help' && next !== 'paused'
  el('report').hidden = next !== 'report'
  el('menu').hidden = next === 'help'
  if (next === 'help' || next === 'paused') {
    const jet = planes[setup[0]]
    show('eyebrow', next === 'help' ? 'Flight manual' : jet.name)
    show('heading', next === 'help' ? 'How to fly' : 'Paused')
    show(
      'target',
      'Aim for ' +
        knots(jet.speed) +
        ' kt at 50% power. Level the wings and touch down below ' +
        jet.limit +
        ' m/s of descent. The gear and hook are already down.',
    )
    show('continue', next === 'help' ? 'Start approach' : 'Resume')
  }
  if (dialog) (next === 'report' ? el('continue') : el('close')).focus({ preventScroll: true })
  else if (next === 'title') prevFocus?.focus({ preventScroll: true })
  else (document.activeElement as HTMLElement)?.blur()
  if (next !== 'flying') {
    audio.update()
    haptics.stop()
  }
}
function choose(i: number) {
  show('eyebrow', 'Flight setup')
  show('heading', ['Aircraft', 'Carrier', 'Wind'][i])
  el('options').replaceChildren(
    ...flightOptions[i].map((option, n) => {
      const b = document.createElement('button'),
        desc = document.createElement('span')
      b.textContent = option.name
      desc.textContent =
        'wires' in option
          ? option.length + ' m deck · ' + option.wires.length + ' wires · ' + knots(option.speed) + ' kt'
          : 'cross' in option
            ? option.detail +
              ' · ' +
              knots(Math.hypot(option.head, option.cross)) +
              ' kt' +
              (option.gust ? ' + gusts' : '')
            : option.detail + ' · ' + knots(option.speed) + ' kt approach'
      b.append(desc)
      b.setAttribute('aria-pressed', String(setup[i] === n))
      b.onclick = () => {
        setup[i] = n
        sync()
        state('title')
        selectors[i].focus({ preventScroll: true })
      }
      return b
    }),
  )
  state('choose')
}
function start() {
  flight?.dispose()
  flight = new Flight(setup)
  show('shipName', flight.ship.name)
  world.trails.reset()
  world.view = 0
  accumulator = 0
  state('flying')
  audio.start()
  hud(flight)
}
function menu() {
  flight?.dispose()
  flight = undefined
  world.trails.reset()
  state('title')
  el('start').focus({ preventScroll: true })
}
function pause() {
  if (mode === 'flying') state('paused')
}
function close() {
  if (mode === 'paused') {
    audio.start()
    state('flying')
  } else if (mode === 'help' || mode === 'choose') state('title')
  else if (mode === 'report') menu()
  else pause()
}
function report(f: Flight) {
  const landed = f.score > 0,
    t = f.touchdown
  show('eyebrow', landed ? 'Landing complete' : 'Approach failed')
  show('heading', f.verdict)
  show('feedback', f.tip)
  const key = 'score-' + setup.join(''),
    record = Number(read(key))
  if (f.score > record) save(key, String(f.score))
  const rows = [
    ['Airspeed', knots(t?.speed ?? f.speed) + ' kt'],
    ['Descent', (t?.sink ?? f.sink).toFixed(1) + ' m/s'],
    ['Off centre', (t?.offset ?? Math.abs(f.pos.x)).toFixed(1) + ' m'],
    ['Bank', Math.round(((t?.bank ?? Math.abs(f.bank)) * 180) / Math.PI) + '°'],
  ]
  if (landed)
    rows.push(
      ['Score', f.score + ' / 1000'],
      [f.score > record ? 'New best' : 'Best', String(Math.max(f.score, record))],
    )
  el('stats').replaceChildren(
    ...rows.map(([name, value]) => {
      const div = document.createElement('div'),
        b = document.createElement('b')
      b.textContent = value
      div.append(name, b)
      return div
    }),
  )
  show('continue', 'Fly again')
  state('report')
  haptics.play(landed ? [36, 80, 36] : [100, 50, 74])
  if (!landed) audio.hit(false)
}
function hud(f: Flight) {
  const { range, sink, speed, pos, deviation } = f
  show('range', f.wire ? 'Wire ' + f.wire : Math.round(Math.max(range, 0)) + ' m')
  show(
    'breeze',
    (f.cross > 0 ? '→ ' : f.cross < 0 ? '← ' : '↓ ') + knots(Math.hypot(f.cross, f.wind.head)) + ' kt',
  )
  show('speed', String(knots(speed)))
  show('height', String(Math.round(f.altitude)))
  show('sink', (sink < 0 ? '↑ ' : '↓ ') + Math.abs(sink).toFixed(1) + ' m/s')
  show('power', Math.round(f.power * 100) + '%')
  const colour = (id: string, ok: boolean) => (el(id).style.color = ok ? 'var(--mint)' : '#ffb466')
  const guide = (id: string, value: number, tolerance: number, positive: string, negative: string, ok: string) => {
    const aligned = Math.abs(value) < tolerance || !!f.touchdown
    show(id, aligned ? ok : (value > 0 ? positive : negative) + ' ' + Math.abs(value).toFixed(0) + ' m')
    colour(id, aligned)
  }
  guide('lateral', pos.x, f.ship.width * 0.32, '← Left', 'Right →', 'On line')
  guide('vertical', deviation, range > 250 ? 3 : 1.4, '↓ Lower', '↑ Raise', 'On path')
  colour('sink', sink < f.jet.limit)
  colour('speed', speed / f.jet.speed > 0.82 && speed / f.jet.speed < 1.14)
  show(
    'callout',
    f.wire
      ? 'Wire ' + f.wire + ' caught'
      : f.touchdown
        ? 'Touchdown'
        : speed < f.jet.speed * 0.82
          ? 'Add power'
          : speed > f.jet.speed * 1.14
            ? 'Reduce power'
            : range < 105 && Math.abs(f.bank) > 0.18
              ? 'Level wings'
              : range < 165 && sink > f.jet.limit
                ? 'Pull up'
                : '',
  )
}
function mute() {
  audio.muted = !audio.muted
  if (!audio.muted && mode === 'flying') audio.start()
  save('sound', audio.muted ? 'off' : 'on')
  sync()
}
async function fullscreen() {
  if (!document.fullscreenEnabled) return
  if (document.fullscreenElement) await document.exitFullscreen()
  else await document.documentElement.requestFullscreen()
}
function camera() {
  world.view = (world.view + 1) % 3
}
function bind() {
  const saved = read('setup')
  if (saved && /^[0-2]{3}$/.test(saved)) saved.split('').forEach((v, i) => (setup[i] = Number(v)))
  audio.muted = read('sound') === 'off'
  sync()
  selectors.forEach((b, i) => (b.onclick = () => choose(i)))
  el('start').onclick = el('restart').onclick = start
  el('help').onclick = () => state('help')
  el('view').onclick = camera
  el('stop').onclick = pause
  el('menu').onclick = menu
  el('close').onclick = close
  el('continue').onclick = () => (mode === 'paused' ? close() : start())
  el('volume').onclick = mute
  el('screen').hidden = !document.fullscreenEnabled
  el('screen').onclick = fullscreen
  document.onfullscreenchange = () => {
    el('screen')
      .querySelector('use')!
      .setAttribute('href', document.fullscreenElement ? '#restore' : '#full')
    el('screen').setAttribute('aria-label', document.fullscreenElement ? 'Exit full screen' : 'Full screen')
  }
  overlay.onclick = (e) => {
    if (e.target === overlay && mode !== 'report') close()
  }
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return
    const key = e.code
    if (key.startsWith('Arrow')) e.preventDefault()
    if (e.repeat) return
    if (key === 'Escape' || key === 'KeyP') close()
    else if (key === 'KeyM') mute()
    else if (key === 'KeyF') void fullscreen()
    else if (key === 'KeyR' && flight) start()
    else if (key === 'KeyC' && mode === 'flying') camera()
    else if ((key === 'Enter' || key === 'Space') && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault()
      if (mode === 'title' || mode === 'report') start()
      else if (mode === 'paused') close()
    } else if (mode === 'flying') held.add(key)
  })
  addEventListener('keyup', (e) => held.delete(e.code))
  addEventListener('blur', () => {
    release()
    pause()
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause()
  })
}
let last = 0
function frame(now: number) {
  const dt = Math.min(0.1, Math.max(0, (now - last) * 0.001))
  last = now
  const f = flight
  if (f && mode === 'flying') {
    const controls = input(),
      wire = f.wire,
      ground = f.touchdown
    accumulator += dt
    while (accumulator >= step) {
      f.tick(controls)
      accumulator -= step
    }
    if (f.touchdown && !ground) {
      audio.hit(false)
      haptics.play([45])
    }
    if (f.wire && !wire) {
      audio.hit(true)
      haptics.play([75, 45, 35])
    }
    hud(f)
    audio.update(f)
    if (f.verdict) report(f)
  }

  const animate = mode === 'flying' || (mode === 'title' && !world.reduced)
  if (animate || world.needsFrame) world.draw(setup, animate ? dt : 0, f)
  requestAnimationFrame(frame)
}
async function boot() {
  try {
    await R.init()
    world = new World(canvas)
    bind()
    frame(performance.now())
    el('splash').classList.add('done')
    if (import.meta.env.PROD && 'serviceWorker' in navigator) {
      navigator.serviceWorker
        .register(import.meta.env.BASE_URL + 'sw.js')
        .catch((error) => console.warn('Offline play unavailable', error))
    }
  } catch (error) {
    console.error(error)
    show('splash', 'Tailhook needs WebGL 2. Enable hardware acceleration and reload to fly.')
  }
}
void boot()
