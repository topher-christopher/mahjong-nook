import { coachById } from '../config/coaches'
import { nextCard, streak, weekStrip } from '../engine/calendar'
import { CARD } from '../engine/card'
import { winCount } from '../engine/goals'
import { SECTIONS, sectionState, upNext } from '../engine/path'
import { MOST_OFF, discount, goalsToday } from '../engine/progress'
import { isPro, todayKey, useStore } from '../store'
import { Bar, CoachImg, CoachTile, WeekStrip, asset, go } from '../ui/kit'
import { GoalList } from './Finish'

/** One big box for today's lesson, then a hand to play, today's goals and the real table. */
export function Home() {
  const s = useStore()
  const today = todayKey(s)
  const run = streak(Object.keys(s.days), today)
  const next = upNext(s.marks, isPro(s), s.dailyDay === today)
  const { lesson } = next
  const at = lesson && sectionState(s.marks, lesson.section)
  const place = s.open[next.id], halfway = s.hand?.id === next.id || (!!place && place.at > 0 && (next.id !== 'daily' || place.day === today))
  const off = discount(s.marks)
  const playing = s.game && s.game.phase !== 'over'
  const won = winCount(s.wins), card = nextCard(today)
  const title = lesson ? (lesson.legend ? 'Legendary lesson' : lesson.title) : next.id === 'daily' ? 'The daily deal' : 'Extra practice'
  return (
    <main className="page wide home">
      <header className="masthead"><img src={asset('ui/mahjong_nook.webp')} alt="Mahjong Nook" /></header>
      <section className="felt hero">
        <div className="hero-top">
          <div className="hero-text">
            <p className="over">{lesson ? `Section ${lesson.at + 1}: ${lesson.section.title}` : next.id === 'daily' ? "Today's lesson" : 'Keep it fresh'}</p>
            <h1>{title}</h1>
            {!lesson && <p>{next.id === 'daily' ? 'Five decisions, the same for everyone.' : 'Eight questions, picked for you.'}</p>}
            <button className="btn light" onClick={() => go(`lesson/${next.id}`)}>{halfway ? 'Resume' : run.doneToday ? 'Keep going' : Object.keys(s.marks).length ? 'Start' : 'Start learning'}</button>
          </div>
          <CoachImg pose={run.doneToday ? 'celebrating' : 'welcome'} />
        </div>
        <div className="hero-more">
          {lesson && at ? <button className="secbar" onClick={() => go('path')}>
            <span><b>{at.done} of {at.total}</b> lessons done</span><span>{at.perfect === at.done && at.done ? 'All perfect so far' : `${at.perfect} perfect`}</span>
            <Bar label="Section progress" value={at.done} max={at.total} />
          </button> : <button className="secbar" onClick={() => go('path')}><span>{next.blocked ? `Next section: ${next.blocked.title}` : `All ${SECTIONS.length} sections finished`}</span><span>See the path</span></button>}
          <div className="streakrow"><p className="streak"><b>{run.days}</b> {run.days === 1 ? 'day' : 'days'}<br />in a row</p><WeekStrip days={weekStrip(Object.keys(s.days), today)} /></div>
        </div>
      </section>
      {lesson && at?.done === 0 && !lesson.legend && <button className="link center" onClick={() => go(`lesson/${lesson.section.id}-legend`)}>Know this already? Skip ahead</button>}
      {!run.doneToday && run.days === 0 && !lesson?.at && <p className="fine center">{coachById(s.coach).hello}</p>}

      <section className="paths">
        <button className="path main" onClick={() => go(playing ? 'table' : 'play')}><img src={asset('tiles/joker.png')} alt="" /><span><b>{playing ? 'Resume your hand' : 'Free Play'}</b><small>{playing ? `${s.game!.wall.length} tiles left in the wall` : 'A full hand against three practice opponents'}</small></span></button>
        <button className="path" onClick={() => go('card')}><img src={asset('tiles/dragon_soap.png')} alt="" /><span><b>Hands to Win</b><small>{won} of {CARD.hands.length} won at the table</small><Bar label="Hands won" value={won} max={CARD.hands.length} /></span></button>
      </section>

      {!isPro(s) && Object.keys(s.marks).length > 0 && <button className="path save" onClick={() => go('path')}><strong>${off}</strong><span><b>{off === MOST_OFF ? `All $${MOST_OFF} earned` : off ? `You've earned $${off} off the full unlock` : 'Your lessons can earn money off'}</b><small>{off === MOST_OFF ? 'The best price there is, thanks to perfect lessons' : `Perfect sections earn $1 each, up to $${MOST_OFF}. See how close you are`}</small></span></button>}

      <section className="panel"><header className="split"><h2>Today's goals</h2><button className="wallet" onClick={() => go('path/tiles')} aria-label={`${s.tiles} Nook Tiles`}><CoachTile />{s.tiles}</button></header><GoalList goals={goalsToday(s, today)} /></section>

      <button className="path real" onClick={() => go('ready')}><img src={asset('tiles/wind_e.png')} alt="" /><span><b>Ready for your real table?</b><small>What to bring, what to ask and what to say</small><em>{card.year} card in about {card.days} {card.days === 1 ? 'day' : 'days'}</em></span></button>
    </main>
  )
}
