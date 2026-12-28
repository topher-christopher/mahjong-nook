import { useState } from 'react'
import { coachById } from '../config/coaches'
import { dayNumber, streak, weekKey } from '../engine/calendar'
import { SKILLS, type Skill } from '../engine/challenge'
import { DRILLS, LESSONS } from '../engine/content'
import { todayKey, useStore } from '../store'
import { CoachImg, Meter, asset, go } from '../ui/kit'
import { BridgeSheet } from '../ui/Sheets'

export function Home() {
  const s = useStore()
  const [bridge, setBridge] = useState(false)
  const today = todayKey(s)
  const run = streak(Object.keys(s.daily), today)
  const done = s.daily[today]
  const nextLesson = LESSONS.find((l) => !s.lessons[l.id])
  const weeks = Object.keys(s.checkins).sort()
  const latest = weeks.length ? s.checkins[weeks[weeks.length - 1]] : null
  const first = weeks.length > 1 ? s.checkins[weeks[0]] : null
  const coach = coachById(s.coach)
  return (
    <main className="page wide home">
      <header className="masthead"><img src={asset('ui/mahjong_nook.webp')} alt="Mahjong Nook" /></header>
      <section className="felt hero">
        <div className="hero-text">
          <h1>Today's 3‑Minute Coach</h1>
          <p className="hello">{done ? 'All done for today. Lovely work.' : coach.hello}</p>
          <p>{done ? `Coach Accuracy ${done.accuracy}% on Daily #${dayNumber(today)}` : 'One Charleston puzzle, then a short guided hand.'}</p>
          <button className="btn light" onClick={() => go('daily')}>{done ? 'See your result' : 'Start today'}</button>
          <p className="streak"><b>{run.days}</b> {run.days === 1 ? 'day' : 'days'} in a row{run.rested ? ', rest day used' : ''}</p>
        </div>
        <CoachImg pose={done ? 'celebrating' : 'welcome'} />
      </section>

      <section className="paths">
        <button className="path" onClick={() => go(nextLesson ? `lesson/${nextLesson.id}` : 'learn')}><img src={asset('tiles/bam_1.png')} alt="" /><span><b>{nextLesson ? `Next lesson: ${nextLesson.title}` : 'Lessons complete'}</b><small>{Object.keys(s.lessons).length} of {LESSONS.length} lessons done</small></span></button>
        <button className="path" onClick={() => go('drills')}><img src={asset('tiles/crak_5.png')} alt="" /><span><b>Scenario Drills</b><small>Spot the best move. {Object.keys(s.drills).length} of {DRILLS.length} tried</small></span></button>
        <button className="path" onClick={() => go(s.game && s.game.phase !== 'over' ? 'table' : 'play')}><img src={asset('tiles/joker.png')} alt="" /><span><b>{s.game && s.game.phase !== 'over' ? 'Resume your hand' : 'Free Play'}</b><small>You and three practice opponents</small></span></button>
        <button className="path" onClick={() => go('card')}><img src={asset('tiles/dragon_soap.png')} alt="" /><span><b>Practice Card</b><small>18 original hands to learn from</small></span></button>
      </section>

      <section className="panel">
        <h2>Weekly Check-In</h2>
        <p className="quiet">{latest ? (first ? 'From your first check-in to your latest.' : 'Your starting point. Come back next week to see it move.') : 'Ten quick questions that show what is sticking.'}</p>
        {(Object.keys(SKILLS) as Skill[]).map((k) => <Meter key={k} label={SKILLS[k].name} value={latest?.skills[k] ?? null} was={first?.skills[k]} />)}
        <button className="btn alt" onClick={() => go('checkin')}>{s.checkins[weekKey(today)] ? "See this week's check-in" : "Take this week's check-in"}</button>
      </section>
      <button className="link center" onClick={() => setBridge(true)}>Ready for your real table?</button>
      {bridge && <BridgeSheet onClose={() => setBridge(false)} />}
    </main>
  )
}
