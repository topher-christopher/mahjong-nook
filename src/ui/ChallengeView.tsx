import { useMemo, useState, type ReactNode } from 'react'
import { callOptions, canPass, winningLine } from '../engine/coach_scorer'
import { callLabel, lineName } from '../engine/judge'
import { isChombo, judge, type Answer, type Challenge } from '../engine/challenge'
import type { Verdict } from '../engine/judge'
import { tileName, type Kind, type Tile } from '../engine/tiles'
import { cheerFor, coachById } from '../config/coaches'
import { useStore } from '../store'
import { play } from '../platform/sound'
import { Bare, CoachSays, TileFace, TileRow, markKinds, poseFor } from './kit'
import { Rack } from './Rack'
import { Discards, Exposures } from './TableInfo'
import { LineTiles, SpecTiles } from './HandLine'
import { MatchGrid, TapGrid } from './TileQuestions'
import { handById } from '../engine/card'

/** Counts answers, so the coach works through every cheer before repeating one. */
let turn = Math.floor(Math.random() * 50)

/** Asks one question, grades it on the spot and explains why. */
interface Props {
  c: Challenge; onDone: (v: Verdict) => void; next?: string; extra?: ReactNode
  /** In a lesson: right answers in a row so far. Misses are called chombos. */
  combo?: number
  onVerdict?: (v: Verdict) => void
}
export function ChallengeView({ c, onDone, next = 'Continue', extra, combo, onVerdict }: Props) {
  const coach = coachById(useStore((s) => s.coach))
  const sound = useStore((s) => s.settings.sound)
  const tiles = useMemo<Tile[]>(() => c.view.rack.map((k, id) => ({ id, k })), [c])
  const [order, setOrder] = useState(tiles)
  const [picked, setPicked] = useState<number[]>([])
  const [blind, setBlind] = useState(0)
  const [verdict, setVerdict] = useState<Verdict | null>(null)
  const [choice, setChoice] = useState<number | null>(null)
  const [cheer, setCheer] = useState('')

  const need = c.type === 'pass' ? 3 - blind : c.type === 'discard' ? 1 : 0
  const answer = (a: Answer, index: number | null = null) => {
    const v = judge(c, a)
    setChoice(index); setVerdict(v); setCheer(cheerFor(coach, v.grade, ++turn)); play(isChombo(v) ? 'wrong' : 'right', sound, combo ?? 0); onVerdict?.(v)
  }
  const tap = (id: number) => {
    if (verdict || !need) return
    const t = tiles[id]
    if (c.type === 'pass' && !canPass(t.k)) return
    play('note', sound)
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : need === 1 ? [id] : [...p, id].slice(-need)))
  }
  const kindsPicked = picked.map((id) => tiles[id].k)
  const marks = verdict && (c.type === 'pass' || c.type === 'discard')
    ? order.map((t) => {
        const best = markKinds(order.map((x) => x.k), [[verdict.bestKinds, 'best'], [verdict.keep, 'keep']])
        const mark = best[order.indexOf(t)]
        return picked.includes(t.id) && mark !== 'best' ? 'miss' as const : mark
      })
    : undefined
  const wins = c.type === 'call' && !!winningLine([...c.view.rack, c.offered], c.view.exposures[0])
  const showsTable = c.view.discards.length > 0 || c.view.exposures.some((l) => l.length > 0)
  const simple = c.type === 'quiz' || c.type === 'tap' || c.type === 'match'
  const rackShown = c.type === 'quiz' ? !!c.showTable : !simple
  const badge = verdict && (combo !== undefined && isChombo(verdict) ? 'Chombo' : simple && !isChombo(verdict) ? 'Right' : verdict.grade)

  return (
    <Bare.Provider value={!!c.bare && !verdict}><section className={`challenge ${verdict ? "answered" : ""}`}>
      {c.title && <h2>{c.title}</h2>}
      {verdict ? <p>{c.prompt}</p> : <CoachSays pose="thinking"><p className="prompt">{c.prompt}</p></CoachSays>}
      {c.type === 'quiz' && (c.show || c.showHand) && <div className="felt show">{c.showHand && <><b>{handById(c.showHand).name} on the card{handById(c.showHand).x ? ', shown with 3s' : ''}</b><SpecTiles hand={handById(c.showHand)} /></>}{c.show && (c.showHand ? <b>Your tiles</b> : c.view.discards.length > 0 && <b>You hold</b>)}{c.show && <span className={c.show.length > 7 ? 'many' : ''}><TileRow kinds={c.show} /></span>}</div>}
      {c.type === 'tap' && <TapGrid c={c} done={!!verdict} onAnswer={(picks) => answer({ type: 'tap', picks })} />}
      {c.type === 'match' && <MatchGrid c={c} done={!!verdict} onAnswer={(misses) => answer({ type: 'match', misses })} />}
      {showsTable && <div className="mini-table">{c.type === 'quiz' && c.view.discards.length > 0 && <b>On the table</b>}<Exposures lists={c.view.exposures} />{c.view.discards.length > 0 && <Discards kinds={c.view.discards.map((k, id) => ({ k, id }))} last={c.type === 'call' ? c.view.discards.length - 1 : undefined} />}</div>}
      {c.type === 'call' && <div className="offer"><TileFace k={c.offered} mark="new" /><span>{['You', 'Right', 'Across', 'Left'][c.from]} discarded <b>{tileName(c.offered)}</b></span></div>}
      {rackShown && <Rack tiles={order} selected={picked} marks={marks} onTap={tap} onReorder={verdict ? undefined : (ids) => setOrder(ids.map((id) => tiles[id]))} blocked={c.type === 'pass' ? (t) => !canPass(t.k) : undefined} />}

      {!verdict && c.type === 'pass' && c.blindAllowed && (
        <fieldset className="seg"><legend>Tiles to pass blind</legend>{[0, 1, 2, 3].map((n) => <button key={n} type="button" aria-pressed={blind === n} onClick={() => { setBlind(n); setPicked((p) => p.slice(0, 3 - n)) }}>{n}</button>)}</fieldset>
      )}
      {!verdict && need > 0 && <button className="btn" disabled={picked.length !== need} onClick={() => answer(c.type === 'pass' ? { type: 'pass', own: kindsPicked, blind } : { type: 'discard', k: kindsPicked[0] })}>
        {picked.length === need ? (c.type === 'pass' ? `Pass ${need}${blind ? ` and ${blind} blind` : ''}` : `Discard ${tileName(kindsPicked[0])}`) : `Choose ${need - picked.length} ${picked.length ? 'more' : need === 1 ? 'tile' : 'tiles'}`}
      </button>}
      {!verdict && need === 0 && c.type === 'pass' && <button className="btn" onClick={() => answer({ type: 'pass', own: [], blind: 3 })}>Pass 3 blind</button>}

      {c.type === 'call' && !verdict && <div className="stack">
        {wins && <button className="btn" onClick={() => answer({ type: 'win' })}>Mahjong!</button>}
        {callOptions(c.view.rack, c.offered).map((option) => <button key={option.size} className="btn alt" onClick={() => answer({ type: 'call', move: { type: 'call', option } })}>{callLabel({ type: 'call', option }, c.offered)}{option.jokers ? ` (${option.jokers} ${option.jokers === 1 ? 'joker' : 'jokers'})` : ''}</button>)}
        <button className="btn alt" onClick={() => answer({ type: 'call', move: { type: 'pass' } })}>Let it go</button>
      </div>}

      {c.type === 'target' && <div className="stack">{c.options.map((l, i) => (
        <button key={l.key} className={`choice ${verdict ? state(i, choice, verdict.best === lineName({ line: l })) : ''}`} disabled={!!verdict} onClick={() => answer({ type: 'target', index: i }, i)}>
          <b>{c.labels ? `${c.labels[i]} ` : ''}{lineName({ line: l })}</b><LineTiles line={l} />
        </button>))}</div>}
      {c.type === 'quiz' && <div className="stack">{c.options.map((o, i) => (
        <button key={o.label} className={`choice ${verdict ? state(i, choice, o.correct) : ''}`} disabled={!!verdict} onClick={() => answer({ type: 'quiz', index: i }, i)}>
          <b>{o.label}</b>{o.hand && <SpecTiles hand={handById(o.hand)} />}{o.tiles && <TileRow size="s" kinds={o.tiles as Kind[]} />}
        </button>))}</div>}

      {verdict && <div className="verdict" role="status">
        <CoachSays pose={poseFor(verdict.grade)}>
          <p><b className={`grade g-${verdict.grade}`}>{badge}</b> {cheer}</p>
          <p>{verdict.why}</p>
          {c.takeaway && <p className="takeaway">{c.takeaway}</p>}
        </CoachSays>
        {(c.type === 'pass' || c.type === 'discard') && verdict.keep.length > 0 && <p className="legend"><i className="k best" /> Coach's pick <i className="k keep" /> Keep{marks?.includes('miss') && <> <i className="k miss" /> Your pick</>}</p>}
        <button className="btn" autoFocus onClick={() => onDone(verdict)}>{next}</button>{extra}
      </div>}
    </section></Bare.Provider>
  )
}
const state = (i: number, chosen: number | null, right: boolean) => (right ? 'right' : i === chosen ? 'wrong' : 'other')
