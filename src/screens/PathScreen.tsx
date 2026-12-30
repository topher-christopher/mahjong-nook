import { useState } from 'react'
import { SKILLS, type Skill } from '../engine/challenge'
import { FREE_SECTIONS, GAME_GOAL, LEGEND_TRIES, LESSON_COUNT, SECTIONS, lessonDone, lessonFor, lessonsOf, lockOf, perfectCount, sectionState, skillNow, upNext, weakestSkill, type LessonInfo } from '../engine/path'
import { isPro, todayKey, useStore } from '../store'
import { CoachSays, Meter, Page, Segments, asset, go } from '../ui/kit'
import { LessonTiles } from '../ui/LessonTiles'
import { Savings } from '../ui/Savings'
import { Paywall } from '../ui/Sheets'
import { TileSet, TileShelf } from '../ui/TileTray'

/** "1 h 12 min" */
const spent = (seconds: number) => { const m = Math.floor(seconds / 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min` }

export function PathScreen({ view }: { view?: string }) {
  return (
    <Page title="Your path">
      <Segments label="Your path" at={view ? `path/${view}` : 'path'} options={[['path', 'Lessons'], ['path/skills', "What's sticking"], ['path/tiles', 'Tile sets']]} />
      {view === 'skills' ? <Sticking /> : view === 'tiles' ? <TileShelf /> : <Outline />}
    </Page>
  )
}

function Outline() {
  const s = useStore()
  const pro = isPro(s)
  const [wall, setWall] = useState('')
  const next = upNext(s.marks, pro, s.dailyDay === todayKey(s))
  const perfect = perfectCount(s.marks)
  const state = (l: LessonInfo) => {
    const m = s.marks[l.id], lock = lockOf(s.marks, pro, l)
    if (m?.best === 0) return <em className="perfect">Perfect{l.game ? <small>{m.score}%</small> : ''}</em>
    if (m) return <em className="miss">{l.game ? <><b>{m.score}%</b>so far</> : <><b>{m.best}</b>{m.best === 1 ? 'chombo' : 'chombos'}</>}</em>
    if (s.open[l.id] || s.hand?.id === l.id) return <em>Resume</em>
    return <em>{lock === 'paid' ? 'Locked' : lock === 'later' ? 'Later' : next.id === l.id ? 'Start' : l.legend ? 'Skip ahead' : 'Open'}</em>
  }
  const note = (l: LessonInfo) => {
    const m = s.marks[l.id]
    if (l.legend && m && !lessonDone(s.marks, l)) return `Needs a clean table. Try ${m.tries} of ${LEGEND_TRIES}, then the next section opens anyway`
    if (l.game) return m?.best === 0 ? '' : m ? `Reach ${GAME_GOAL}% accuracy for gold` : l.game.stop ? 'Trade tiles at a real table' : l.game.coach ? 'A real game with your coach' : 'A real game, just you'
    if (m?.best) return 'Retake it for a perfect score'
    return l.legend ? 'Harder questions, and no chombos allowed' : ''
  }
  return <>
    <TileSet />
    <p>{perfect} of {LESSON_COUNT} lessons perfect. Perfect ones glow gold.</p>
    {s.totals.seconds >= 60 && <p className="fine">{spent(s.totals.seconds)} of learning so far, and {s.totals.right} right {s.totals.right === 1 ? 'answer' : 'answers'}.</p>}
    {!pro && <Savings onUnlock={() => setWall('Pay once and the whole path is yours, at the price you earned.')} />}
    {SECTIONS.map((section, n) => {
      const at = sectionState(s.marks, section), list = lessonsOf(section), paid = n >= FREE_SECTIONS && !pro
      const now = next.lesson?.at === n
      return (
        <details key={section.id} className={`panel section ${at.mastered ? 'gold' : ''}`} open={now}>
          <summary>
            <img src={asset(`tiles/${section.tile}.png`)} alt="" />
            <span><small>Section {n + 1}</small><b>{section.title}</b><small>{at.mastered ? 'Every lesson perfect' : at.passed ? `Finished, ${at.perfect} of ${at.total} perfect` : at.done ? `${at.done} of ${at.total} done, ${at.perfect} perfect` : paid ? 'Part of the full unlock' : section.subtitle}</small></span>
          </summary>
          <LessonTiles section={section} />
          <ol className="lessons">{list.map((l) => {
            const lock = lockOf(s.marks, pro, l), m = s.marks[l.id], text = note(l)
            return <li key={l.id}><button className={`path ${m?.best === 0 ? 'done' : ''} ${next.id === l.id ? 'now' : ''}`} disabled={lock === 'later'} onClick={() => (lock === 'paid' ? setWall(`The first ${FREE_SECTIONS} sections are yours to keep. The other ${SECTIONS.length - FREE_SECTIONS} cover turns, calling, free jokers, dead hands, smart pivots and coached games at the real table.`) : go(`lesson/${l.id}`))}>
              <span className="num">{l.legend ? <img src={asset('tiles/joker.png')} alt="" /> : l.number}</span><span><b>{l.title}</b>{text && <small>{text}</small>}</span>{state(l)}</button></li>
          })}</ol>
        </details>
      )
    })}
    {wall && <Paywall reason={wall} onClose={() => setWall('')} />}
  </>
}

/** Read from every lesson answer, so there's no separate test to take. */
function Sticking() {
  const s = useStore()
  const weak = weakestSkill(s.skills)
  const lesson = weak && lessonFor(s.marks, isPro(s), weak)
  const now = weak && skillNow(s.skills[weak]).now!
  return <>
    <p className="quiet">Every lesson answer feeds this, so there's nothing extra to take. Each bar is your last dozen first tries on a skill, so one miss moves it about 8%. The gold line is how you did before those.</p>
    <section className="panel">{(Object.keys(SKILLS) as Skill[]).map((k) => { const { now: value, ...rest } = skillNow(s.skills[k]); return <Meter key={k} label={SKILLS[k].name} value={value} {...rest} /> })}</section>
    {weak && now! < 90 ? <><CoachSays pose="pointing"><p><b>Next focus: {SKILLS[weak].name}.</b> {SKILLS[weak].tip}.</p></CoachSays>
      {lesson && <button className="btn" onClick={() => go(`lesson/${lesson.id}`)}>{s.marks[lesson.id] ? 'Retake' : 'Take'} {lesson.legend ? `the ${lesson.section.title} legend` : lesson.title}</button>}</>
      : <CoachSays pose={weak ? 'celebrating' : 'welcome'}><p>{weak ? "Everything you've learned so far is sticking. Wonderful!" : "Finish a lesson or two and I'll show you what's sticking."}</p></CoachSays>}
    <button className="btn alt" onClick={() => go('lesson/mix')}>Extra practice on mixed questions</button>
  </>
}
