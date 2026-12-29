// Removes the pale paper fringe left around the coach cutouts. Run it after `python3 tools/slice_art.py <coach>`:
//   node tools/clean_edges.mjs        then open http://localhost:5199 once in Chrome or Edge
// The browser reads and writes the WebP files, so there is nothing to install. Running it twice does no harm.
import { createServer } from 'node:http'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const coaches = resolve(root, 'public/assets/coach'), sources = resolve(root, 'art/source')
const files = readdirSync(coaches).filter((f) => f.endsWith('.webp'))

/** Runs in the page. */
async function clean(files) {
  const load = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src })
  const pixels = (img) => { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0); return { c, x, d: x.getImageData(0, 0, c.width, c.height) } }
  const papers = {}
  const paperOf = async (coach) => {
    if (papers[coach]) return papers[coach]
    const { d } = pixels(await load(`/source/${coach}_expressions.jpg`))
    const top = [0, 1, 2].map((ch) => { const v = []; for (let i = ch; i < d.width * 40 * 4; i += 4) v.push(d.data[i]); return v.sort((a, b) => a - b)[v.length >> 1] })
    return (papers[coach] = top)
  }
  const REACH = 4, DEPTH = 7
  for (const file of files) {
    const paper = await paperOf(file.split('_')[0])
    const { c, x, d } = pixels(await load(`/coach/${file}`))
    const { width: w, height: h, data } = d, src = data.slice()
    const far = (i) => Math.hypot(src[i] - paper[0], src[i + 1] - paper[1], src[i + 2] - paper[2])
    // Start outside and walk inwards for as long as pixels are mostly paper.
    const seen = new Uint8Array(w * h)
    let ring = []
    for (let p = 0; p < w * h; p++) if (src[p * 4 + 3] < 12) { seen[p] = 1; ring.push(p) }
    for (let depth = 0; depth < DEPTH && ring.length; depth++) {
      const next = []
      for (const p of ring) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const px = (p % w) + dx, py = Math.floor(p / w) + dy, q = py * w + px
        if (px < 0 || py < 0 || px >= w || py >= h || seen[q]) continue
        seen[q] = 1
        // The painted colour this edge pixel was blended from: whatever nearby is least like paper.
        let ink = q * 4, most = far(ink)
        for (let yy = Math.max(0, py - REACH); yy <= Math.min(h - 1, py + REACH); yy++) for (let xx = Math.max(0, px - REACH); xx <= Math.min(w - 1, px + REACH); xx++) {
          const i = (yy * w + xx) * 4
          if (src[i + 3] > 200 && far(i) > most) { most = far(i); ink = i }
        }
        if (most < 70) continue // cream fur: nothing darker to compare with, so leave it
        const i = q * 4
        let dot = 0
        for (let ch = 0; ch < 3; ch++) dot += (src[i + ch] - paper[ch]) * (src[ink + ch] - paper[ch])
        const t = Math.min(1, Math.max(0, dot / (most * most)))
        const solid = Math.min(1, t / 0.75)
        data[i + 3] = Math.min(src[i + 3], Math.round(255 * solid * solid))
        for (let ch = 0; ch < 3; ch++) data[i + ch] = t > 0.15 ? Math.min(255, Math.max(0, (src[i + ch] - (1 - t) * paper[ch]) / t)) : src[ink + ch]
        if (t < 0.7) next.push(q)
      }
      ring = next
    }
    // Loose crumbs of paper that touch nothing painted.
    const met = new Uint8Array(w * h)
    for (let p = 0; p < w * h; p++) {
      if (met[p] || data[p * 4 + 3] < 24) continue
      const part = [p]; met[p] = 1
      let ink = 0
      for (let n = 0; n < part.length; n++) {
        const q = part[n], qx = q % w
        ink = Math.max(ink, Math.hypot(data[q * 4] - paper[0], data[q * 4 + 1] - paper[1], data[q * 4 + 2] - paper[2]) * (data[q * 4 + 3] / 255))
        for (const r of [qx ? q - 1 : -1, qx < w - 1 ? q + 1 : -1, q - w, q + w]) if (r >= 0 && r < w * h && !met[r] && data[r * 4 + 3] >= 24) { met[r] = 1; part.push(r) }
      }
      if (part.length < 14 || ink < 75) for (const q of part) data[q * 4 + 3] = 0
    }
    x.putImageData(d, 0, 0)
    const blob = await new Promise((ok) => c.toBlob(ok, 'image/webp', 0.92))
    await fetch(`/coach/${file}`, { method: 'PUT', body: blob })
    c.style.cssText = 'width:280px;background:#23432f'
    document.body.append(c)
  }
  document.title = 'Done'
}

createServer((req, res) => {
  const [, kind, name] = req.url.split('/')
  if (kind === 'coach' && files.includes(name)) {
    if (req.method === 'PUT') {
      const parts = []
      req.on('data', (b) => parts.push(b)).on('end', () => { writeFileSync(resolve(coaches, name), Buffer.concat(parts)); console.log('cleaned', name); res.end() })
    } else res.end(readFileSync(resolve(coaches, name)))
  } else if (kind === 'source' && /^[a-z]+_expressions\.jpg$/.test(name)) res.end(readFileSync(resolve(sources, name)))
  else { res.setHeader('content-type', 'text/html'); res.end(`<!doctype html><title>Working</title><body style="background:#23432f"><script>(${clean})(${JSON.stringify(files)})</script>`) }
}).listen(5199, '127.0.0.1', () => console.log('Open http://localhost:5199'))
