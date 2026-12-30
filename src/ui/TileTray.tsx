import { useEffect, useRef, useState, type ReactNode } from 'react'
import { TILE_SETS, designOf } from '../config/tileSets'
import { RACKS, haveIn, ownsSet, rackOf, SET_SIZE } from '../engine/progress'
import { play } from '../platform/sound'
import { inPlay, useStore } from '../store'
import { BAM, FLOWER, JOKER, suited, type Kind } from '../engine/tiles'
import { Bare, Design, TileFace, go, still } from './kit'

/** Lands tiles one at a time, resting a moment on each rack it fills. */
export function useLanding(from: number, to: number, go = true): number {
  const sound = useStore((s) => s.settings.sound)
  const [at, setAt] = useState(from)
  const heard = useRef(0)
  useEffect(() => {
    if (!go || at >= to) return
    if (still()) { setAt(to); return }
    const rest = at > from && rackOf(at, true).full
    const t = setTimeout(() => {
      const next = at + 1, sixth = Math.floor((6 * (next - from)) / (to - from))
      if (rackOf(next, true).full) play('chime', sound)
      else if (sixth > heard.current) play('tick', sound, sixth)
      heard.current = sixth
      setAt(next)
    }, rest ? 1000 : Math.max(35, Math.min(110, 1600 / (to - from))))
    return () => clearTimeout(t)
  }, [at, from, to, go, sound])
  return at
}

/** One rack of a set, with a place waiting for every tile. `from` marks where newly landed tiles begin. */
export function TileTray({ tiles, from, pick, set }: { tiles: number; from?: number; pick?: number; set?: number }) {
  const landed = from !== undefined && tiles > from
  const now = rackOf(tiles, landed)
  const n = pick ?? now.n, which = set ?? now.set, rack = RACKS[n], design = designOf(which)
  const have = haveIn(tiles, which, n, landed)
  // The first tile in this rack that landed just now.
  const fresh = from === undefined ? Infinity : from - now.start
  return (
    <div className={`tray ${which > now.set ? 'soon' : ''}`} role="img" aria-label={`${design.name}, ${rack.name}: ${have} of ${rack.kinds.length} tiles`}>
      <div aria-hidden style={{ gridTemplateColumns: `repeat(${rack.kinds.length / 4}, 1fr)` }}>
        <Design.Provider value={design.id}><Bare.Provider value>{rack.kinds.map((k, i) => <span key={`${which}-${n}-${i}`} className={i >= have ? 'gap' : i >= fresh ? 'land' : ''}><TileFace k={k} /></span>)}</Bare.Provider></Design.Provider>
      </div>
    </div>
  )
}

const FACES: Kind[] = [suited(BAM, 1), FLOWER, JOKER]
/** A few faces that show a design off. */
function Sample({ design, faces = FACES }: { design: string; faces?: Kind[] }) {
  return <span className="sample" aria-hidden><Design.Provider value={design}><Bare.Provider value>{faces.map((k) => <TileFace key={k} k={k} />)}</Bare.Provider></Design.Provider></span>
}

/** Puts a finished set on the table and in lessons. */
function PlayWith({ design, name }: { design: string; name: string }) {
  const on = useStore(inPlay) === design, sound = useStore((s) => s.settings.sound), set = useStore((s) => s.set)
  return on ? <p className="inplay" role="status">You're playing with this set</p>
    : <button className="btn" onClick={() => { set({ tileSet: design }); play('roll', sound) }}>Play with {name}</button>
}

/** Tiles landing after a lesson, and a bow for any set they finish. */
export function Landing({ from, at, to, children }: { from: number; at: number; to: number; children?: ReactNode }) {
  const built = rackOf(at).sets, done = built > rackOf(from).sets && at === to
  return (
    <section className="landing">
      <TileTray tiles={at} from={from} />
      <p role="status"><b>{trayNews(from, at, to)}</b></p>
      {children}
      {done && <div className="newset">
        <Sample design={designOf(built - 1).id} />
        <h2>{designOf(built - 1).name} is yours</h2>
        <p>{built === TILE_SETS.length ? `That's all ${TILE_SETS.length} tile sets. What a collection!` : <>Next up: <b>{designOf(built).name}</b></>}</p>
        <PlayWith design={designOf(built - 1).id} name={designOf(built - 1).name} />
      </div>}
    </section>
  )
}

/** What just happened to the set, in one line. Finished racks are news at once; the rest waits for the last tile. */
export function trayNews(from: number, at: number, to: number): string {
  const a = rackOf(from), b = rackOf(at)
  if (b.sets > a.sets) return `All ${SET_SIZE} tiles! You finished ${designOf(b.sets - 1).name}.`
  if (b.n > a.n) return `${RACKS[b.n - 1].name} rack finished!`
  if (at < to) return ''
  return `${b.left} more to finish the ${RACKS[b.n].name} rack`
}

/** The four racks of one set, one at a time. */
function Racks({ tiles, set }: { tiles: number; set: number }) {
  const now = rackOf(tiles)
  const [pick, setPick] = useState(set === now.set ? now.n : 0)
  return <>
    <TileTray tiles={tiles} set={set} pick={pick} />
    <div className="racks">{RACKS.map((r, i) => {
      const have = haveIn(tiles, set, i), full = have === r.kinds.length
      return <button key={r.name} className={full ? 'full' : ''} aria-pressed={pick === i} onClick={() => setPick(i)}><b>{r.name}</b><small>{full ? 'Full' : `${have} of ${r.kinds.length}`}</small></button>
    })}</div>
  </>
}

/** The set you're building, on the Path tab. */
export function TileSet() {
  const tiles = useStore((s) => s.tiles)
  const now = rackOf(tiles)
  return (
    <section className="panel set">
      <header className="split"><div><small>Your tile set</small><h2>{designOf(now.set).name}</h2></div><b>{tiles % SET_SIZE} of {SET_SIZE}</b></header>
      <Racks key={now.set} tiles={tiles} set={now.set} />
      <p className="fine">Lessons, games and daily goals earn tiles. {now.left} more to finish the {RACKS[now.n].name} rack.</p>
      <button className="link" onClick={() => go('path/tiles')}>See all {TILE_SETS.length} tile sets</button>
    </section>
  )
}

/** Every tile design: the ones you've finished, the one you're on and the ones to come. */
export function TileShelf() {
  const tiles = useStore((s) => s.tiles)
  const now = rackOf(tiles), last = TILE_SETS.length - 1, playing = useStore(inPlay)
  const [pick, setPick] = useState(Math.min(now.set, last))
  const got = Math.min(now.sets, last + 1), design = TILE_SETS[pick]
  const state = (i: number) => (i < now.sets ? 'Collected' : i === now.set ? `${tiles % SET_SIZE} of ${SET_SIZE}` : i === now.set + 1 ? 'Up next' : `Set ${i + 1}`)
  return <>
    <p>{got > last ? `You've collected all ${got} tile sets. New tiles are building another ${designOf(now.set).name}.` : `Every ${SET_SIZE} Nook Tiles finishes a set, and you can play with any set you finish. ${got ? `${got} of ${last + 1} collected.` : ''}`}</p>
    <section className="panel set">
      <header className="split"><div><small>Set {pick + 1} of {last + 1}</small><h2>{design.name}</h2></div><b>{state(pick).replace(/^Set.*/, 'Not yet')}</b></header>
      <p className="fine">{design.note}</p>
      <Racks key={pick} tiles={tiles} set={pick} />
      {ownsSet(tiles, pick) ? <PlayWith design={design.id} name={design.name} /> : <p className="fine">Finish this set to play with it.</p>}
    </section>
    <div className="shelf">{TILE_SETS.map((t, i) => (
      <button key={t.id} className={i < now.sets ? 'full' : i > now.set ? 'later' : ''} aria-pressed={pick === i} onClick={() => { setPick(i); window.scrollTo({ top: 0, behavior: still() ? 'auto' : 'smooth' }) }}>
        <Sample design={t.id} faces={FACES.slice(0, 1)} /><span><b>{t.name}</b><small>{state(i)}</small>{t.id === playing && <em>In play</em>}</span>
      </button>))}</div>
  </>
}
