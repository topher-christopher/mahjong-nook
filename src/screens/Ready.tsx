import { nextCard } from '../engine/calendar'
import { CARD } from '../engine/card'
import { SECTIONS, sectionState } from '../engine/path'
import { todayKey, useStore } from '../store'
import { CoachSays, Page, asset } from '../ui/kit'

const SAY: [string, string][] = [
  ['"Three Bam"', 'Name every tile as you discard it.'],
  ['"Call"', 'Say it promptly when you want the discard, then show your group.'],
  ['"Mah Jongg!"', 'You won. Lay your hand face up so everyone can check it.'],
  ['"Wait, please"', 'You need a second to look before the next player draws.'],
]

/** Everything for a first real game, with a countdown to the next official card. */
export function ReadyScreen() {
  const marks = useStore((s) => s.marks)
  const { year, days } = nextCard(useStore(todayKey))
  const known = SECTIONS.filter((s) => sectionState(marks, s).passed).length
  return (
    <Page title="Your real table" back="">
      <section className="felt countdown"><img src={asset('tiles/crak_5.png')} alt="" /><div><p>The {year} official card</p><strong>{days}</strong><p>{days === 1 ? 'day' : 'days'} to go, give or take</p></div></section>
      <p>The National Mah Jongg League releases a new card every spring, usually around the first of April. The winning hands change, so most groups switch to the new card together.</p>
      <CoachSays pose="impressed"><p><b>You're covered here.</b> Our {CARD.hands.length} hands are our own, so they don't expire when the official card changes. What you learn is how to read any line on any card.</p></CoachSays>

      <section className="panel"><h2>What you can do already</h2><p className="quiet">{known} of {SECTIONS.length} sections finished</p>
        <ul className="goallist can">{SECTIONS.map((s) => { const ok = sectionState(marks, s).passed; return <li key={s.id} className={ok ? 'done' : ''}><span className="tick">{ok ? '✓' : ''}</span><p>{s.can}</p></li> })}</ul>
      </section>

      <section className="panel"><h2>Before you go</h2><ul className="plainlist">
        <li>Ask which card and year your group uses, then buy that one. A large-print version is worth it.</li>
        <li>Buy from the card's publisher or a seller you trust. Orders for a new card usually open in winter.</li>
        <li>Bring the card, reading glasses and a little change if your group plays for coins.</li>
        <li>Say you're new. Most tables are happy to slow down.</li></ul></section>

      <section className="panel"><h2>Ask about house rules</h2><ul className="plainlist">
        <li>Do you play with blanks, and how do they swap?</li>
        <li>Is the second Charleston always offered?</li>
        <li>What do you play for, if anything? Often the player who threw the winning tile pays double.</li>
        <li>What happens to a dead hand?</li></ul></section>

      <section className="panel"><h2>What to say</h2><dl className="sayings">{SAY.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl></section>

      <section className="panel"><h2>What will feel different</h2><ul className="plainlist">
        <li>You build the wall by hand: a row of 19 tiles, two high, for each player.</li>
        <li>Nobody highlights your best hand. Pick two or three lines to watch before the Charleston.</li>
        <li>Tiles look different in every set, especially the 1 Bam, the Flowers and the Soap. Look through them first.</li></ul></section>
      <p className="fine">{CARD.disclaimer} No official league hands are included in this app.</p>
    </Page>
  )
}
