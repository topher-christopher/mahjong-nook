import { useMemo, useState } from 'react'
import type { Challenge } from '../engine/challenge'
import { makeRng, shuffle } from '../engine/rng'
import { tileName } from '../engine/tiles'
import { play } from '../platform/sound'
import { useStore } from '../store'
import { TileFace } from './kit'

type Of<T extends Challenge['type']> = Extract<Challenge, { type: T }>

/** Tap one tile, or tap several and check. */
export function TapGrid({ c, done, onAnswer }: { c: Of<'tap'>; done: boolean; onAnswer: (picks: number[]) => void }) {
  const sound = useStore((s) => s.settings.sound)
  const [picks, setPicks] = useState<number[]>([])
  const many = c.prompt.includes('every')
  const tap = (i: number) => {
    if (many) { play('soft', sound); setPicks((p) => (p.includes(i) ? p.filter((x) => x !== i) : [...p, i])) } else { setPicks([i]); onAnswer([i]) }
  }
  return <>
    <div className={`tapgrid ${c.options.length > 4 ? 'eight' : ''}`}>{c.options.map((k, i) => (
      <button key={i} type="button" disabled={done} aria-pressed={picks.includes(i)} aria-label={tileName(k)} className={done ? (c.right.includes(i) ? 'right' : picks.includes(i) ? 'wrong' : 'other') : picks.includes(i) ? 'on' : ''} onClick={() => tap(i)}><TileFace k={k} /></button>
    ))}</div>
    {many && !done && <button className="btn" disabled={!picks.length} onClick={() => onAnswer(picks)}>{picks.length ? `Check ${picks.length} ${picks.length === 1 ? 'tile' : 'tiles'}` : 'Tap the tiles'}</button>}
  </>
}

/** Tiles on the left, names on the right. Every pair must be found; mix-ups are counted. */
export function MatchGrid({ c, done, onAnswer }: { c: Of<'match'>; done: boolean; onAnswer: (misses: number) => void }) {
  const sound = useStore((s) => s.settings.sound)
  const names = useMemo(() => shuffle(c.pairs.map((_, i) => i), makeRng(`${c.id}:names`)), [c])
  const [tile, setTile] = useState<number | null>(null)
  const [name, setName] = useState<number | null>(null)
  const [found, setFound] = useState<number[]>([])
  const [misses, setMisses] = useState(0)
  const [bad, setBad] = useState<[number, number] | null>(null)
  const check = (t: number | null, n: number | null) => {
    setBad(null); setTile(t); setName(n)
    if (t === null || n === null) { play('soft', sound); return }
    setTile(null); setName(null)
    if (t !== n) { play('wrong', sound); setBad([t, n]); setMisses(misses + 1); return }
    const all = [...found, t]
    setFound(all)
    if (all.length === c.pairs.length) onAnswer(misses)
    else play('right', sound, all.length - 1)
  }
  const cls = (i: number, on: boolean, side: 0 | 1) => (found.includes(i) ? 'right' : bad?.[side] === i ? 'wrong' : on ? 'on' : '')
  return (
    <div className="matchgrid">
      <div>{c.pairs.map(([k], i) => <button key={i} type="button" disabled={done || found.includes(i)} aria-label={tileName(k)} aria-pressed={tile === i} className={cls(i, tile === i, 0)} onClick={() => check(i, name)}><TileFace k={k} /></button>)}</div>
      <div>{names.map((i) => <button key={i} type="button" disabled={done || found.includes(i)} aria-pressed={name === i} className={`choice ${cls(i, name === i, 1)}`} onClick={() => check(tile, i)}><b>{c.pairs[i][1]}</b></button>)}</div>
    </div>
  )
}
