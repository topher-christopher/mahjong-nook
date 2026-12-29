import { fillLine, type LineEval, type PublicView } from '../engine/coach_scorer'
import { awayText, lineName, needText } from '../engine/judge'
import { LineTiles } from './HandLine'

/** Your closest hands at the table, tile by tile. Tap for the details in words. */
export function NearHands({ hands, goal, view, onOpen }: { hands: LineEval[]; goal?: string; view: PublicView; onOpen: () => void }) {
  return (
    <section className="near" aria-label="Your closest hands">{hands.map((e, i) => (
      <button key={e.line.hand.id} onClick={onOpen} aria-label={`${goal ? 'Goal: ' : ''}${lineName(e)}, ${awayText(e.need)}. See what you need.`}>
        {i === 0 && <small>Details</small>}<b>{goal ? 'Goal: ' : ''}{lineName(e)}<em>{awayText(e.need)}</em></b><LineTiles line={e.line} slots={fillLine(e.line, view)} />
      </button>
    ))}</section>
  )
}

export function NeedList({ hands, view, goal, onGoal }: { hands: LineEval[]; view: PublicView; goal?: string; onGoal?: (hand: string) => void }) {
  return (
    <div className="card-list">
      <p className="fine">Bright tiles are yours. Faded tiles are the ones you still need. J means your joker covers it, and a gold outline means jokers are allowed.</p>
      {hands.map((e) => {
        const { hand } = e.line, slots = fillLine(e.line, view), { real, any } = needText(e.line, slots)
        return (
          <article key={hand.id} className="hand">
            <header><b>{lineName(e)}{goal === hand.id && <i className="mark goal">Your goal</i>}</b><em>{awayText(e.need)}</em></header>
            <LineTiles line={e.line} slots={slots} />
            {real && <p><b>Need the real tile:</b> {real}.</p>}
            {any && <p><b>Need, or use a joker:</b> {any}.</p>}
            <p className="quiet">{hand.concealed ? "Concealed: you can't call discards for this one until the winning tile." : 'Open: you can call discards for the gold groups.'} {hand.coachTag}</p>
            {onGoal && goal !== hand.id && <button className="link start" aria-label={`Make ${hand.name} my goal`} onClick={() => onGoal(hand.id)}>{goal ? 'Switch to this goal' : 'Make this my goal'}</button>}
          </article>
        )
      })}
    </div>
  )
}
