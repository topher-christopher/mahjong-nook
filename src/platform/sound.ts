/** Small synthesized stand-ins until real tile recordings are added. */
let ctx: AudioContext | null = null
function tick(freq: number, length: number, gain: number, delay = 0) {
  ctx ??= new AudioContext()
  if (ctx.state === 'suspended') void ctx.resume()
  const at = ctx.currentTime + delay
  const n = Math.floor(ctx.sampleRate * length)
  const buffer = ctx.createBuffer(1, n, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 5)
  const src = ctx.createBufferSource(); src.buffer = buffer
  const band = ctx.createBiquadFilter(); band.type = 'bandpass'; band.frequency.value = freq; band.Q.value = 3.5
  const vol = ctx.createGain(); vol.gain.value = gain
  src.connect(band).connect(vol).connect(ctx.destination); src.start(at)
}
export function play(name: 'clack' | 'slide' | 'chime', on: boolean) {
  if (!on || typeof AudioContext === 'undefined') return
  try {
    if (name === 'clack') { tick(2400, 0.05, 0.7); tick(1500, 0.07, 0.4, 0.012) }
    else if (name === 'slide') [0, 0.05, 0.1].forEach((d) => tick(1900 + d * 3000, 0.04, 0.3, d))
    else [0, 0.12, 0.24].forEach((d, i) => tick([1600, 2100, 2800][i], 0.12, 0.5, d))
  } catch { /* sound is optional */ }
}
