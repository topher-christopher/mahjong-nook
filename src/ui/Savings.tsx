import { priceAfter } from '../config/pricing'
import { MOST_OFF, discount, dollars } from '../engine/progress'
import { useStore } from '../store'
import { Bar } from './kit'

/** How the five dollars are earned, and how close each one is. */
export function DollarList() {
  const marks = useStore((s) => s.marks)
  return <ul className="goallist dollars">{dollars(marks).map((d) => (
    <li key={d.text} className={d.done ? 'done' : ''}><span className="tick">$1</span><div><p>{d.text}<small>{d.done ? 'Earned' : `${d.have} of ${d.need}`}</small></p>{!d.done && <Bar label={d.text} value={d.have} max={d.need} />}</div></li>))}</ul>
}
/** The discount so far, front and centre for anyone on the free path. */
export function Savings({ onUnlock }: { onUnlock: () => void }) {
  const marks = useStore((s) => s.marks)
  const off = discount(marks)
  // The one closest to done; ties go to the earlier section.
  const next = dollars(marks).filter((d) => !d.done).sort((a, b) => b.have / b.need - a.have / a.need)[0]
  return (
    <section className="panel savings">
      <header><strong>${off}<small> off</small></strong><div><h2>{off ? "You've earned this" : 'Learn well, pay less'}</h2><p>{off === MOST_OFF ? `All ${MOST_OFF} dollars off the full unlock. ` : `Free lessons can earn you $${MOST_OFF} off the full unlock. `}Your price: {off > 0 && <s>{priceAfter(0)}</s>} <b>{priceAfter(off)}</b></p></div></header>
      {next && <div className="next"><p><b>Next $1:</b> {next.text[0].toLowerCase() + next.text.slice(1)}<small>{next.have} of {next.need}</small></p><Bar label={next.text} value={next.have} max={next.need} /></div>}
      <details><summary>All five dollars</summary><DollarList /><button className="link" onClick={onUnlock}>See the full unlock</button></details>
    </section>
  )
}
