import type { Flight } from './flight'

// Continuous filtered jet wash, spool harmonics and a short cable/tyre transient.
// All sources start inside the user's first button press.
export class JetAudio {
  muted = false
  private context?: AudioContext
  private volume?: GainNode
  private air?: BiquadFilterNode
  private turbine: OscillatorNode[] = []
  private noise?: AudioBuffer
  start() {
    if (!window.AudioContext || this.muted) return
    if (this.context) {
      void this.context.resume()
      return
    }
    const ctx = (this.context = new AudioContext())
    const main = (this.volume = ctx.createGain())
    main.gain.value = 0
    main.connect(ctx.destination)
    const noise = (this.noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate))
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    const wash = ctx.createBufferSource()
    wash.buffer = noise
    wash.loop = true
    const air = (this.air = ctx.createBiquadFilter())
    air.type = 'lowpass'
    air.frequency.value = 600
    wash.connect(air).connect(main)
    wash.start()
    for (const [hz, level] of [
      [63, 0.054],
      [119, 0.022],
      [714, 0.007],
      [1087, 0.004],
    ]) {
      const source = ctx.createOscillator(),
        vol = ctx.createGain()
      source.frequency.value = hz
      vol.gain.value = level
      source.connect(vol).connect(main)
      source.start()
      this.turbine.push(source)
    }
  }
  update(f?: Flight) {
    if (!this.context || !this.volume) return
    const time = this.context.currentTime
    this.volume.gain.setTargetAtTime(f && !this.muted ? 0.32 + f.power * 0.29 : 0, time, 0.09)
    if (!f) return
    this.air!.frequency.setTargetAtTime(130 + f.speed * 8 + f.power * 610 + Math.abs(f.bank) * 385, time, 0.1)
    this.turbine.forEach((s, i) =>
      s.frequency.setTargetAtTime([63, 119, 714, 1087][i] * (0.67 + f.power * 0.58), time, 0.34),
    )
  }
  hit(wire: boolean) {
    if (!this.context || this.muted) return
    const ctx = this.context,
      t = ctx.currentTime
    const source = ctx.createBufferSource(),
      filter = ctx.createBiquadFilter(),
      v = ctx.createGain()
    source.buffer = this.noise!
    filter.type = wire ? 'bandpass' : 'lowpass'
    filter.frequency.setValueAtTime(wire ? 3200 : 700, t)
    filter.frequency.exponentialRampToValueAtTime(wire ? 330 : 71, t + 0.39)
    v.gain.setValueAtTime(0.56, t)
    v.gain.exponentialRampToValueAtTime(0.001, t + 0.91)
    source.connect(filter).connect(v).connect(ctx.destination)
    source.start()
    source.stop(t + 1)
  }
}
