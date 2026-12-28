import type { Exposure } from '../engine/coach_scorer'
import { JOKER, isSuited, suitOf, type Kind } from '../engine/tiles'
import { TileFace, TileRow } from './kit'

const NAMES = ['You', 'Right', 'Across', 'Left']
export const exposureKinds = (e: Exposure): Kind[] => [...Array<Kind>(e.size - e.jokers).fill(e.k), ...Array<Kind>(e.jokers).fill(JOKER)]

/** Discards grouped by suit so counting copies is easy. */
export function Discards({ kinds, last, onPick }: { kinds: { k: Kind; id: number }[]; last?: number; onPick?: (id: number) => void }) {
  const groups: { k: Kind; id: number }[][] = [[], [], [], []]
  for (const d of kinds) groups[isSuited(d.k) ? suitOf(d.k) / 9 : 3].push(d)
  return (
    <div className="discards" aria-label="Discards" tabIndex={0}>
      {!kinds.length && <p className="quiet">Discards will gather here</p>}
      {groups.map((g, i) => g.length > 0 && (
        <div key={i} className="dgroup">{[...g].sort((a, b) => a.k - b.k).map((d) => onPick
          ? <button key={d.id} className="pick" onClick={() => onPick(d.id)}><TileFace k={d.k} /></button>
          : <TileFace key={d.id} k={d.k} mark={d.id === last ? 'new' : undefined} />)}</div>
      ))}
    </div>
  )
}
export function Exposures({ lists }: { lists: Exposure[][] }) {
  return <>{lists.map((l, seat) => l.length > 0 && (
    <div key={seat} className="exposed"><b>{NAMES[seat]}</b>{l.map((e, i) => <TileRow key={i} size="s" kinds={exposureKinds(e)} />)}</div>
  ))}</>
}
