import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import art from 'virtual:tile-art'
import { coachById, type CoachId } from '../config/coaches'
import { GILT } from '../config/tileSets'
import { FLOWER, JOKER, isSuited, numberOf, suitOf, tileArt, tileCode, tileName, type Kind } from '../engine/tiles'
import type { StripDay } from '../engine/calendar'
import type { Pose } from '../engine/content'
import type { Grade } from '../engine/coach_scorer'
import { useStore } from '../store'

export const asset = (path: string) => `${import.meta.env.BASE_URL}assets/${path}`
const HAVE = new Set(art)

/* ---------- Navigation: the hash keeps the phone's back button working ---------- */
const subscribe = (f: () => void) => { window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f) }
export const useRoute = () => useSyncExternalStore(subscribe, () => window.location.hash.replace(/^#\/?/, ''))
export const go = (to: string) => { window.location.hash = `/${to}` }

/* ---------- Tiles ---------- */
export type Mark = 'best' | 'miss' | 'keep' | 'new' | 'picked' | undefined
const suitClass = (k: Kind) => (isSuited(k) ? ['dot', 'bam', 'crak'][suitOf(k) / 9] : 'plain')
/** Turns off corner labels while a question asks what a tile is. */
export const Bare = createContext(false)
/** Which tile design to draw. App sets it to the one in play. */
export const Design = createContext('classic')
export function TileFace({ k, mark, dim }: { k: Kind; mark?: Mark; dim?: boolean }) {
  const bare = useContext(Bare)
  const labels = useStore((s) => s.settings.labels) && !bare
  const design = useContext(Design), file = tileArt(k, design)
  const cls = `tile ${GILT.has(design) ? 'gilt' : ''} ${mark ? `m-${mark}` : ''} ${dim ? 'dim' : ''}`
  if (HAVE.has(file)) return (
    <span className={cls} title={bare ? undefined : tileName(k)}>
      <img src={asset(`tiles/${file}`)} alt={tileName(k)} draggable={false} />
      {labels && k !== FLOWER && k !== JOKER && <b className={`tag ${suitClass(k)}`} aria-hidden>{isSuited(k) ? `${numberOf(k)}${tileCode(k)[0]}` : tileCode(k)}</b>}
    </span>
  )
  // Artwork not drawn yet: a plain labeled rectangle with the exact file name it is waiting for.
  return (
    <span className={`${cls} todo ${suitClass(k)}`} role="img" aria-label={tileName(k)} title={`${tileName(k)} (needs public/assets/tiles/${file})`}>
      <b>{isSuited(k) ? numberOf(k) : tileCode(k)}</b><i>{tileName(k).replace(/^\d /, '')}</i><small>{file}</small>
    </span>
  )
}
export function TileRow({ kinds, marks, size = 'm' }: { kinds: Kind[]; marks?: Mark[]; size?: 's' | 'm' }) {
  return <span className={`tiles ${size}`}>{kinds.map((k, i) => <TileFace key={i} k={k} mark={marks?.[i]} />)}</span>
}
/** Marks the first matching copies of each listed tile. */
export function markKinds(rack: Kind[], groups: [Kind[], Mark][]): Mark[] {
  const out: Mark[] = rack.map(() => undefined)
  for (const [list, mark] of groups) for (const k of list) { const i = rack.findIndex((x, j) => x === k && !out[j]); if (i >= 0) out[i] = mark }
  return out
}

/* ---------- Coach ---------- */
export function CoachImg({ pose, id }: { pose: Pose; id?: CoachId }) {
  const mine = useStore((s) => s.coach)
  const c = coachById(id ?? mine)
  return <img className="coach-img" src={asset(`coach/${c.id}_${pose}.webp`)} alt={`${c.name}, ${pose}`} draggable={false} />
}
export function CoachSays({ pose, children }: { pose: Pose; children: ReactNode }) {
  return <div className="says"><CoachImg pose={pose} /><div className="bubble">{children}</div></div>
}
/** A Nook Tile: your coach on a blank tile. */
export function CoachTile() {
  const c = coachById(useStore((s) => s.coach))
  return <span className="coach-tile" aria-hidden><img src={asset('tiles/blank.png')} alt="" /><span><img src={asset(`coach/${c.id}_welcome.webp`)} alt="" /></span></span>
}
export const poseFor = (g: Grade): Pose => ({ Best: 'impressed', Strong: 'impressed', Okay: 'pointing', Suboptimal: 'thinking', Mistake: 'shrug' } as const)[g]
export const poseForScore = (n: number): Pose => (n >= 90 ? 'celebrating' : n >= 75 ? 'impressed' : n >= 55 ? 'pointing' : 'shrug')

/* ---------- Layout ---------- */
export function Page({ title, back, children, wide }: { title: string; back?: string; children: ReactNode; wide?: boolean }) {
  return (
    <main className={`page ${wide ? 'wide' : ''}`}>
      <header className="bar">{back !== undefined && <button className="link" onClick={() => go(back)}>Back</button>}<h1>{title}</h1></header>
      {children}
    </main>
  )
}
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); return () => d?.close() }, [])
  return (
    <dialog ref={ref} className="sheet" aria-label={title} onCancel={(e) => { e.preventDefault(); onClose() }} onClick={(e) => { if (e.target === ref.current) onClose() }}>
      <div className="sheet-in"><header className="bar"><h2>{title}</h2><button className="link" onClick={onClose}>Close</button></header>{children}</div>
    </dialog>
  )
}
export const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
/** Counts up to a number once `go` is true. `onStep` hears each tenth of the way. */
export function useCount(to: number, go: boolean, ms = 900, onStep?: (n: number) => void): number {
  const [n, setN] = useState(0)
  const step = useRef(onStep); step.current = onStep
  useEffect(() => {
    if (!go) return
    if (still() || !to) { setN(to); return }
    let frame = 0, last = 0
    const t0 = performance.now()
    const tick = (t: number) => {
      const p = Math.min(1, Math.max(0, t - t0) / ms)
      setN(Math.round(to * (1 - (1 - p) ** 3)))
      if (Math.floor(p * 6) > last) { last = Math.floor(p * 6); step.current?.(last) }
      if (p < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    // If the page is hidden, frames stop; land on the right number anyway.
    const end = setTimeout(() => setN(to), ms + 80)
    return () => { cancelAnimationFrame(frame); clearTimeout(end) }
  }, [to, go, ms])
  return n
}
/** A bar that can start from an earlier value and grow. */
export function Bar({ value, max, from, label }: { value: number; max: number; from?: number; label: string }) {
  const [now, setNow] = useState(from ?? value)
  useEffect(() => { const t = setTimeout(() => setNow(value), 350); return () => clearTimeout(t) }, [value])
  return <div className="barline" role="img" aria-label={`${label}: ${value} of ${max}`}><i style={{ width: `${max ? (100 * now) / max : 0}%` }} /></div>
}
/** The seven days of a streak week. The seventh holds a treat. */
export function WeekStrip({ days, pop }: { days: StripDay[]; pop?: boolean }) {
  const now = days.filter((d) => d.state === 'done').length - 1
  return <ol className={`week ${pop ? 'pop' : ''}`} aria-label={`${now + 1} of 7 days done`}>{days.map((d, i) => (
    <li key={d.key} className={`${d.state} ${pop && i === now ? 'new' : ''}`}><span>{d.state === 'done' ? '✓' : i === 6 ? <img src={asset('tiles/blank.png')} alt="Treat" /> : ''}</span><small>{d.letter}</small></li>))}</ol>
}
export function Meter({ label, value, was, right, of }: { label: string; value: number | null; was: number | null; right: number; of: number }) {
  return (
    <div className="meter">
      <span>{label}</span><b>{value === null ? 'Not yet' : `${value}%`}</b>
      <div className="track" role="img" aria-label={`${label}: ${value ?? 0} percent`}><i style={{ width: `${value ?? 0}%` }} />{was !== null && <u style={{ left: `min(${was}%, 100% - 3px)` }} />}</div>
      {value !== null && <small>{right} of your last {of} right{was === null || was === value ? '' : value > was ? `, up from ${was}% before` : `. Before those, ${was}%`}</small>}
    </div>
  )
}
/** Two views of one tab. */
export function Segments({ label, at, options }: { label: string; at: string; options: [to: string, name: string][] }) {
  return <nav className="segs" aria-label={label}>{options.map(([to, name]) => <button key={to} aria-current={at === to ? 'page' : undefined} onClick={() => go(to)}>{name}</button>)}</nav>
}
export function Toggle({ label, note, on, set }: { label: string; note?: string; on: boolean; set: (v: boolean) => void }) {
  return <label className="toggle"><span>{label}{note && <small>{note}</small>}</span><input type="checkbox" role="switch" checked={on} onChange={(e) => set(e.target.checked)} /></label>
}
