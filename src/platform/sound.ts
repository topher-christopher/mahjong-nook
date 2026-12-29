/**
 * Soft piano, made in code: nothing to download or license, and it works offline.
 *
 * Every pitch comes from one five-note scale (C D E G A). No two of those notes clash, so
 * sounds can overlap in any order, however fast the table moves, and still be in harmony.
 */
export const SCALE = [60, 62, 64, 67, 69, 72, 74, 76, 79, 81] // MIDI: C4 to A5
export const ROLL = [67, 72, 76]
export const CHORD = [48, 55, 64, 69, 74, 79]
/** Right answers: two light notes that climb a step each time you get another one right. */
export const RISE: [number, number][] = [[60, 67], [62, 69], [64, 72], [67, 74], [69, 76], [72, 79], [74, 81]]
/** Finishing a lesson: a slow wave up the keys that settles on a warm chord. */
export const CHIME = [48, 55, 60, 64, 67, 72, 76, 79, 84]
const SETTLE = [48, 60, 67, 76]
/** The day streak: steps that build, then `CHIME` lands with the new number. */
export const BUILD = [60, 62, 64, 67, 69, 72]
const hertz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)

/** One felt-piano note. Each overtone is a pair of slightly detuned strings; higher ones fade sooner. */
export function pianoNote(midi: number, rate: number): Float32Array {
  const f = hertz(midi)
  const n = Math.floor(rate * 3.2)
  const out = new Float32Array(n)
  const ring = 1.5 * 2 ** ((60 - midi) / 24) // low strings ring longer
  for (let h = 1; h <= 7; h++) {
    const pitch = f * h * Math.sqrt(1 + 0.0004 * h * h) // real strings run a touch sharp up high
    if (pitch > rate * 0.4) break
    const level = 0.5 * Math.exp(-0.95 * (h - 1))
    for (const [tune, share, fade] of [[0.9997, 0.65, 0.45], [1.0003, 0.35, 1]]) {
      const w = (2 * Math.PI * pitch * tune) / rate
      const r = Math.exp(-1 / (rate * ring * fade / (1 + 0.45 * (h - 1))))
      // A decaying sine by recurrence, so a phone can build a note without a hitch.
      const a = 2 * r * Math.cos(w), b = r * r
      let y1 = 0, y2 = (-level * share * Math.sin(w)) / r
      for (let i = 0; i < n; i++) { out[i] += y1; const y = a * y1 - b * y2; y2 = y1; y1 = y }
    }
  }
  const rise = rate * 0.006, fall = rate * 0.4
  for (let i = 0; i < n; i++) out[i] *= Math.min(1, i / rise, (n - 1 - i) / fall)
  return out
}

let ctx: AudioContext | null = null
let out: AudioNode
const notes = new Map<number, AudioBuffer>()

function start(): AudioContext {
  if (ctx) return ctx
  const c = new AudioContext()
  const soft = c.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 3200; soft.Q.value = 0.3
  const level = c.createDynamicsCompressor(); level.threshold.value = -14; level.ratio.value = 4
  const quiet = c.createGain(); quiet.gain.value = 0.55
  // A small warm room, so notes melt into each other.
  const n = Math.floor(c.sampleRate * 1.8)
  const air = c.createBuffer(2, n, c.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const d = air.getChannelData(ch)
    let last = 0
    for (let i = 0; i < n; i++) { last += 0.25 * ((Math.random() * 2 - 1) - last); d[i] = last * (1 - i / n) ** 3 }
  }
  const room = c.createConvolver(); room.buffer = air
  const wet = c.createGain(); wet.gain.value = 0.35
  soft.connect(level); soft.connect(room).connect(wet).connect(level); level.connect(quiet).connect(c.destination)
  out = soft
  return (ctx = c)
}
function strike(midi: number, gain: number, delay = 0) {
  const c = start()
  if (c.state !== 'running') void c.resume()
  let buffer = notes.get(midi)
  if (!buffer) {
    const data = pianoNote(midi, c.sampleRate)
    buffer = c.createBuffer(1, data.length, c.sampleRate)
    buffer.getChannelData(0).set(data)
    notes.set(midi, buffer)
  }
  const src = c.createBufferSource(); src.buffer = buffer
  const vol = c.createGain(); vol.gain.value = gain
  // A real piano gets mellower, not just quieter, when you press gently.
  const felt = c.createBiquadFilter(); felt.type = 'lowpass'; felt.frequency.value = 700 + 5200 * gain; felt.Q.value = 0.2
  src.connect(felt).connect(vol).connect(out); src.start(c.currentTime + delay)
}

let at = 4
/** Wanders up and down the scale in small steps, so a hand sounds like a slow tune. */
export function nextNote(random = Math.random()): number {
  const step = [-2, -1, 1, 2][Math.floor(random * 4)]
  at = at + step < 0 || at + step >= SCALE.length ? at - step : at + step
  return SCALE[at]
}

/**
 * `note`: your tap or move. `soft`: an opponent's discard, or choosing a tile. `roll`: tiles passed or dealt. `chord`: something went well.
 * `right` and `wrong`: answers (step = right answers in a row). `tick`: a count going up. `chime`: a lesson finished. `build`: the streak rising.
 */
export type Sound = 'note' | 'soft' | 'roll' | 'chord' | 'right' | 'wrong' | 'tick' | 'chime' | 'build'
export function play(name: Sound, on: boolean, step = 0) {
  if (!on || typeof AudioContext === 'undefined') return
  try {
    if (name === 'note') strike(nextNote(), 0.42)
    else if (name === 'soft') strike(nextNote(), 0.2)
    else if (name === 'roll') ROLL.forEach((m, i) => strike(m, 0.3, i * 0.13))
    else if (name === 'chord') CHORD.forEach((m, i) => strike(m, 0.3, i * 0.11))
    else if (name === 'right') { const [low, high] = RISE[Math.min(step, RISE.length - 1)]; strike(low, 0.24); strike(high, 0.28, 0.1) }
    else if (name === 'wrong') { strike(55, 0.2); strike(52, 0.16, 0.16) }
    else if (name === 'tick') strike(BUILD[step % BUILD.length] + 12, 0.09)
    else if (name === 'build') BUILD.forEach((m, i) => strike(m, 0.14 + i * 0.03, i * 0.15))
    else { CHIME.forEach((m, i) => strike(m, 0.2 + i * 0.015, i * 0.085)); SETTLE.forEach((m) => strike(m, 0.26, CHIME.length * 0.085 + 0.12)) }
  } catch { /* sound is optional */ }
}
