import { useMemo } from 'react'
import { CARD, LINES, describeLine, handById } from '../engine/card'
import { Table, liveGoal, type LineEval, type PublicView } from '../engine/coach_scorer'
import { publicView } from '../engine/game'
import { coachPick, winCount } from '../engine/goals'
import { useStore } from '../store'
import { Page, Toggle, go } from '../ui/kit'
import { LineTiles, SpecTiles } from '../ui/HandLine'
import { useState } from 'react'

/** Each hand's version the coach would aim for with this rack; a hand with no live version is dead. */
export function handStatus(view: PublicView): Map<string, LineEval | null> {
  const t = new Table(view)
  const out = new Map<string, LineEval | null>(CARD.hands.map((h) => [h.id, null]))
  for (const p of t.lines) {
    const e = t.evalLine(p, t.rack, t.seen)
    if (e.dead) continue
    const now = out.get(p.line.hand.id)
    if (!now || e.ev > now.ev) out.set(p.line.hand.id, e)
  }
  return out
}

export function CardList({ view, goal, onGoal }: { view: PublicView | null; goal?: string | null; onGoal?: (hand: string | null) => void }) {
  const wins = useStore((s) => s.wins)
  const short = useStore((s) => s.settings.shorthand)
  const setting = useStore((s) => s.setting)
  const [mine, setMine] = useState(!!view)
  const status = useMemo(() => (view && mine ? handStatus(view) : null), [view, mine])
  const pick = useMemo(() => (view ? coachPick(view) : null), [view])
  const pickId = pick?.line.hand.id
  return (
    <div className="card-list">
      <p className="pill"><b>X</b> Open: you may call discards <b>C</b> Concealed: no calls until the winning tile <b>0</b> Soap (White Dragon) <span className="grp jk">gold outline</span> jokers allowed</p>
      <p className="tally"><b>{winCount(wins)} of {CARD.hands.length}</b> hands won in Free Play</p>
      {pick && onGoal && <div className="panel goals">
        {goal && <p><b>Your goal:</b> {handById(goal).name} <button className="link" onClick={() => onGoal(null)}>Drop goal</button></p>}
        <p><b>Coach's pick:</b> {describeLine(pick.line)}, {pick.need} away. {goal === pickId ? "That's your goal already." : <button className="link" onClick={() => onGoal(pickId!)}>{goal ? 'Switch to this' : 'Make this my goal'}</button>}</p>
        <p className="fine">The coach picks the hand that looks easiest to finish with your tiles. Choose any other hand below to practice it, and change your mind whenever you like.</p>
      </div>}
      <div className="toggles">
        <Toggle label="Color shorthand" on={short} set={(v) => setting({ shorthand: v })} />
        {view ? <Toggle label="For my rack" on={mine} set={setMine} /> : <p className="quiet">Start a Free Play hand to see how far you are from each line.</p>}
      </div>
      {short && <p className="fine">{status ? 'Blue is Dots, green is Bams, red is Craks.' : 'Blue, green and red mean different suits; you choose which. Black tiles have no suit.'}</p>}
      {CARD.sections.map((sec) => (
        <section key={sec.id}><h2>{sec.name}</h2>{CARD.hands.filter((h) => h.section === sec.id).map((h) => {
          const e = status?.get(h.id)
          return (
            <article key={h.id} className={`hand ${status && !e ? 'dead' : ''}`}>
              <header><b>{h.name}{goal === h.id && <i className="mark goal">Your goal</i>}{view && onGoal && pickId === h.id && <i className="mark pick">Coach's pick</i>}{wins[h.id] > 0 && <i className="mark">Won{wins[h.id] > 1 ? ` ${wins[h.id]} times` : ''}</i>}</b><span>{h.concealed ? 'C' : 'X'} {h.points}</span></header>
              {e ? <LineTiles line={e.line} /> : <SpecTiles hand={h} />}
              <footer><span>{h.suits}{h.x && !e ? `, shown with X = 3` : ''}</span>{status && <em>{e ? (e.need ? `${e.need} away` : 'Mahjong!') : 'DEAD'}</em>}</footer>
              <p className="quiet">{h.coachTag}</p>
              {e && onGoal && goal !== h.id && <button className="link start" aria-label={`Make ${h.name} my goal`} onClick={() => onGoal(h.id)}>{goal ? 'Switch to this goal' : 'Make this my goal'}</button>}
            </article>
          )
        })}</section>
      ))}
    </div>
  )
}
export function CardScreen() {
  const game = useStore((s) => s.game)
  const pickGoal = useStore((s) => s.pickGoal)
  const view = useMemo(() => (game && game.phase !== 'over' ? publicView(game) : null), [game])
  return <Page title="Practice Card" wide><p className="fine">{CARD.disclaimer}</p><CardList view={view} goal={view && liveGoal(view, game?.goal)} onGoal={view ? (hand) => { pickGoal(hand); if (hand) go('table') } : undefined} /><p className="quiet">{LINES.length} ways to win, once you count every suit and number.</p></Page>
}
