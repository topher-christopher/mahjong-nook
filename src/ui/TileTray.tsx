import { useEffect, useRef, useState } from 'react'
import { RACKS, rackOf, SET_SIZE } from '../engine/progress'
import { play } from '../platform/sound'
import { useStore } from '../store'
import { Bare, TileFace, still } from './kit'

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

/** One rack of the set, with a place waiting for every tile. `from` marks where newly landed tiles begin. */
export function TileTray({ tiles, from, pick }: { tiles: number; from?: number; pick?: number }) {
  const now = rackOf(tiles, from !== undefined && tiles > from)
  const n = pick ?? now.n, rack = RACKS[n]
  const have = n < now.n ? rack.kinds.length : n > now.n ? 0 : now.have
  // The first tile in this rack that landed just now.
  const fresh = from === undefined ? Infinity : from - now.start
  return (
    <div className="tray" role="img" aria-label={`${rack.name}: ${have} of ${rack.kinds.length} tiles`}>
      <div aria-hidden style={{ gridTemplateColumns: `repeat(${rack.kinds.length / 4}, 1fr)` }}>
        <Bare.Provider value>{rack.kinds.map((k, i) => <span key={`${n}-${i}`} className={i >= have ? 'gap' : i >= fresh ? 'land' : ''}><TileFace k={k} /></span>)}</Bare.Provider>
      </div>
    </div>
  )
}

/** What just happened to the set, in one line. Finished racks are news at once; the rest waits for the last tile. */
export function trayNews(from: number, at: number, to: number): string {
  if (Math.floor(at / SET_SIZE) > Math.floor(from / SET_SIZE)) return 'You finished a whole set, all 152 tiles!'
  const a = rackOf(from), b = rackOf(at)
  if (b.n > a.n) return `${RACKS[b.n - 1].name} rack finished!`
  if (at < to) return ''
  return `${b.left} more to finish the ${RACKS[b.n].name} rack`
}

/** The whole set on the Path tab: the rack you're on, and a look at the other three. */
export function TileSet() {
  const tiles = useStore((s) => s.tiles)
  const now = rackOf(tiles)
  const [pick, setPick] = useState(now.n)
  return (
    <section className="panel set">
      <header className="split"><h2>Your tile set</h2><b>{tiles % SET_SIZE} of {SET_SIZE}</b></header>
      <TileTray tiles={tiles} pick={pick} />
      <div className="racks">{RACKS.map((r, i) => <button key={r.name} className={i < now.n ? 'full' : ''} aria-pressed={pick === i} onClick={() => setPick(i)}><b>{r.name}</b><small>{i < now.n ? 'Full' : `${i === now.n ? now.have : 0} of ${r.kinds.length}`}</small></button>)}</div>
      <p className="fine">Lessons, games and daily goals earn tiles. {now.left} more to finish the {RACKS[now.n].name} rack.{now.sets ? ` You've built ${now.sets} full ${now.sets === 1 ? 'set' : 'sets'} so far.` : ' Four full racks make a real 152-tile set.'}</p>
    </section>
  )
}
