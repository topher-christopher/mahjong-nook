import { coachById } from '../config/coaches'
import { dayNumber, streak, weekKey } from '../engine/calendar'
import { FREE_LESSONS, basicsLeft, nextUp } from '../engine/content'
import { isPro, todayKey, useStore } from '../store'
import { CoachImg, asset, go } from '../ui/kit'

/** Home answers one question: what should I do now? Everything else lives in its own tab. */
export function Home() {
  const s = useStore()
  const today = todayKey(s)
  const run = streak(Object.keys(s.daily), today)
  const done = s.daily[today]
  const coach = coachById(s.coach)
  // The daily assumes you know the tiles, so first-time players get the basics instead.
  const basics = s.knows || s.hands.played || Object.keys(s.daily).length ? null : basicsLeft(s)
  const next = nextUp(s, isPro(s), weekKey(today))
  const playing = s.game && s.game.phase !== 'over'
  return (
    <main className="page wide home">
      <header className="masthead"><img src={asset('ui/mahjong_nook.webp')} alt="Mahjong Nook" /></header>
      <section className="felt hero">
        {basics ? <div className="hero-text">
          <h1>{basics.number === 1 ? 'New to mahjong? Start here' : `Lesson ${basics.number}: ${basics.lesson.title}`}</h1>
          <p>{basics.number === 1 ? 'Four short lessons cover the tiles, jokers, the card and trading.' : `${FREE_LESSONS - basics.number + 1} of ${FREE_LESSONS} starter lessons to go.`}</p>
          <button className="btn light" onClick={() => go(`lesson/${basics.lesson.id}`)}>{basics.number === 1 ? 'Meet the tiles' : 'Keep going'}</button>
          <button className="link" onClick={() => s.set({ knows: true })}>I know how to play</button>
        </div> : <div className="hero-text">
          <h1>Today's 3‑Minute Coach</h1>
          <p className="hello">{done ? 'All done for today. Lovely work.' : coach.hello}</p>
          <p>{done ? `Coach Accuracy ${done.accuracy}% on Daily #${dayNumber(today)}` : 'Five quick decisions, new every day.'}</p>
          <button className="btn light" onClick={() => go('daily')}>{done ? 'See your result' : 'Start today'}</button>
          <p className="streak"><b>{run.days}</b> {run.days === 1 ? 'day' : 'days'} in a row{run.rested ? ', rest day used' : ''}</p>
        </div>}
        <CoachImg pose={done ? 'celebrating' : 'welcome'} />
      </section>

      <section className="paths">
        <button className="path main" onClick={() => go(playing ? 'table' : 'play')}><img src={asset('tiles/joker.png')} alt="" /><span><b>{playing ? 'Resume your hand' : 'Play a hand'}</b><small>{playing ? `${s.game!.wall.length} tiles left in the wall` : 'You and three practice opponents'}</small></span></button>
        {basics
          ? <button className="path" onClick={() => go('daily')}><img src={asset('tiles/crak_5.png')} alt="" /><span><b>Today's 3‑Minute Coach</b><small>Five quick decisions. Best after the starter lessons</small></span></button>
          : <button className="path" onClick={() => go(next.to)}><img src={asset(`tiles/${next.tile}.png`)} alt="" /><span><b>{next.title}</b><small>{next.text}</small></span></button>}
      </section>
    </main>
  )
}
