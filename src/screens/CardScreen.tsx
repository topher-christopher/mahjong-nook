import { useMemo } from 'react'
import { CARD, LINES, describeLine, handById, type HandSpec } from '../engine/card'
import { Table, fillLine, liveGoal, type LineEval, type PublicView } from '../engine/coach_scorer'
import { publicView } from '../engine/game'
import { coachPick, winCount } from '../engine/goals'
import { awayText } from '../engine/judge'
import { useStore } from '../store'
import { Bar, Page, Toggle, go } from '../ui/kit'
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

/** The card file writes runs as "X = 1 to 6"; say it in words, or leave it out once real numbers are showing. */
function suitsText(h: HandSpec, real: boolean) {
  const text = h.suits.replace(/, X = .*/, '')
  if (real || !h.x) return text
  return text === h.suits ? `${text}, shown with 3s` : `${text}, starting on any number from ${h.x.min} to ${h.x.max}. Shown from 3`
}

function HowToRead() {
  return (
    <details className="panel how"><summary>How to read this card</summary>
      <dl>
        <div><dt>The tiles</dt><dd>Each hand is 14 tiles. Collect exactly those tiles and you win. Suits can usually be swapped for other suits.</dd></div>
        <div><dt><span className="grp jk">Gold outline</span></dt><dd>Jokers can stand in for these tiles. Everywhere else needs the real tile.</dd></div>
        <div><dt>Open</dt><dd>You may call other players' discards to build it. Printed cards mark these with an X.</dd></div>
        <div><dt>Concealed</dt><dd>You must draw every tile yourself, except the very last one. Printed cards mark these with a C.</dd></div>
        <div><dt>Soap (0)</dt><dd>The White Dragon. It also counts as a zero.</dd></div>
        <div><dt>Points</dt><dd>Harder hands are worth more.</dd></div>
        <div><dt>During a hand</dt><dd>Bright tiles are yours, faded tiles are still needed, and J means your joker covers it.</dd></div>
      </dl>
    </details>
  )
}

export function CardList({ view, goal, onGoal }: { view: PublicView | null; goal?: string | null; onGoal?: (hand: string | null) => void }) {
  const wins = useStore((s) => s.wins)
  const short = useStore((s) => s.settings.shorthand)
  const setting = useStore((s) => s.setting)
  const [family, setFamily] = useState(false)
  const status = useMemo(() => (view ? handStatus(view) : null), [view])
  const pick = useMemo(() => (view ? coachPick(view) : null), [view])
  const pickId = pick?.line.hand.id
  const groups = useMemo(() => {
    const families = CARD.sections.map((sec) => ({ name: sec.name, hands: CARD.hands.filter((h) => h.section === sec.id) }))
    if (!status || family) return families
    const live = CARD.hands.filter((h) => status.get(h.id)).sort((a, b) => status.get(a.id)!.need - status.get(b.id)!.need || status.get(b.id)!.ev - status.get(a.id)!.ev)
    return [{ name: 'Closest first', hands: live }, { name: "Can't be finished now", hands: CARD.hands.filter((h) => !status.get(h.id)) }].filter((g) => g.hands.length)
  }, [status, family])
  return (
    <div className="card-list">
      <section className="panel tally"><p><b>{winCount(wins)} of {CARD.hands.length}</b> hands won in Free Play</p><Bar label="Hands won" value={winCount(wins)} max={CARD.hands.length} /></section>
      <p>{view ? 'Every winning hand, and how close your tiles are to each.' : `The ${CARD.hands.length} winning hands. While you play, this page also shows how close you are to each one.`}</p>
      <HowToRead />
      {pick && onGoal && <div className="panel goals">
        {goal && <p><b>Your goal:</b> {handById(goal).name} <button className="link" onClick={() => onGoal(null)}>Drop goal</button></p>}
        <p><b>Coach's pick:</b> {describeLine(pick.line)}, {pick.need} away. {goal === pickId ? "That's your goal already." : <button className="link" onClick={() => onGoal(pickId!)}>{goal ? 'Switch to this' : 'Make this my goal'}</button>}</p>
        <p className="fine">The easiest hand to finish with your tiles right now. Pick any other hand below to practice it instead.</p>
      </div>}
      <details className="panel how"><summary>Change how it looks</summary>
        {view && <Toggle label="Group by family" note="Evens, runs, winds and so on, instead of closest first" on={family} set={setFamily} />}
        <Toggle label="Show it like a printed card" note="Colored numbers and letters instead of tiles" on={short} set={(v) => setting({ shorthand: v })} />
        {short && <p className="fine">{status ? 'Blue is Dots, green is Bams, red is Craks.' : 'Blue, green and red mean different suits; you choose which. Black has no suit.'}</p>}
      </details>
      {groups.map((sec) => (
        <section key={sec.name}><h2>{sec.name}</h2>{sec.hands.map((h) => {
          const e = status?.get(h.id)
          return (
            <article key={h.id} className={`hand ${status && !e ? 'dead' : ''}`}>
              <header><b>{h.name}{goal === h.id && <i className="mark goal">Your goal</i>}{view && onGoal && pickId === h.id && <i className="mark pick">Coach's pick</i>}{wins[h.id] > 0 && <i className="mark">Won{wins[h.id] > 1 ? ` ${wins[h.id]} times` : ''}</i>}</b>{status && <em>{e ? awayText(e.need) : "Can't finish"}</em>}</header>
              {e ? <LineTiles line={e.line} slots={view ? fillLine(e.line, view) : undefined} /> : <SpecTiles hand={h} />}
              <footer><span>{suitsText(h, !!e)}</span><span>{h.concealed ? 'Concealed' : 'Open'}, {h.points} points</span></footer>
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
  return <Page title="Hands to Win" wide><p className="fine">{CARD.disclaimer}</p><CardList view={view} goal={view && liveGoal(view, game?.goal)} onGoal={view ? (hand) => { pickGoal(hand); if (hand) go('table') } : undefined} /><p className="quiet">{LINES.length} ways to win, once you count every suit and number.</p></Page>
}
