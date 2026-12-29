import { useState } from 'react'
import { SKILLS, type Skill } from '../engine/challenge'
import { FREE_SECTIONS, LEGEND_TRIES, LESSON_COUNT, SECTIONS, lessonDone, lessonFor, lessonsOf, lockOf, perfectCount, sectionState, skillNow, upNext, weakestSkill, type LessonInfo } from '../engine/path'
import { discount, setProgress, SET_SIZE } from '../engine/progress'
import { isPro, todayKey, useStore } from '../store'
import { Bar, CoachSays, CoachTile, Meter, Page, Segments, asset, go } from '../ui/kit'
import { LessonTiles } from '../ui/LessonTiles'
import { Paywall } from '../ui/Sheets'

export function PathScreen({ view }: { view?: string }) {
  const skills = view === 'skills'
  return (
    <Page title="Your path">
      <Segments label="Your path" at={skills ? 'path/skills' : 'path'} options={[['path', 'Lessons'], ['path/skills', "What's sticking"]]} />
      {skills ? <Sticking /> : <Outline />}
    </Page>
  )
}

function Outline() {
  const s = useStore()
  const pro = isPro(s)
  const [wall, setWall] = useState(false)
  const next = upNext(s.marks, pro, s.dailyDay === todayKey(s))
  const { sets, have } = setProgress(s.tiles)
  const perfect = perfectCount(s.marks), off = discount(s.marks)
  const state = (l: LessonInfo) => {
    const m = s.marks[l.id], lock = lockOf(s.marks, pro, l)
    if (m?.best === 0) return 'Perfect'
    if (m) return `${m.best} ${m.best === 1 ? 'chombo' : 'chombos'}`
    return lock === 'paid' ? 'Locked' : lock === 'later' ? 'Later' : next.id === l.id ? 'Start' : l.legend ? 'Skip ahead' : 'Open'
  }
  const note = (l: LessonInfo) => {
    const m = s.marks[l.id]
    if (l.legend && m && !lessonDone(s.marks, l)) return `Needs a clean table. Try ${m.tries} of ${LEGEND_TRIES}, then the next section opens anyway`
    if (m?.best) return 'Retake it for a perfect score'
    return l.legend ? 'Harder questions, and no chombos allowed' : ''
  }
  return <>
    <section className="panel wallet-panel">
      <CoachTile /><div><p><b>{s.tiles} Nook Tiles</b></p><p className="fine">{sets ? `${sets} full ${sets === 1 ? 'set' : 'sets'} built. ` : ''}{have} of {SET_SIZE} toward {sets ? 'your next' : 'your first'} full set</p><Bar label="Tiles toward a full set" value={have} max={SET_SIZE} /></div>
    </section>
    <p>{perfect} of {LESSON_COUNT} lessons perfect. Gold means no chombos.{!pro && ` ${off ? `You've earned $${off} off the full unlock so far.` : 'Finish the free sections for $1 off the full unlock, or play them all perfectly for $5 off.'}`}</p>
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
            return <li key={l.id}><button className={`path ${m?.best === 0 ? 'done' : ''} ${next.id === l.id ? 'now' : ''}`} disabled={lock === 'later'} onClick={() => (lock === 'paid' ? setWall(true) : go(`lesson/${l.id}`))}>
              <span className="num">{l.legend ? <img src={asset('tiles/joker.png')} alt="" /> : l.number}</span><span><b>{l.title}</b>{text && <small>{text}</small>}</span><em>{state(l)}</em></button></li>
          })}</ol>
        </details>
      )
    })}
    {wall && <Paywall reason={`The first ${FREE_SECTIONS} sections are yours to keep. The other ${SECTIONS.length - FREE_SECTIONS} cover turns, calling, free jokers, dead hands, smart pivots and your first real table.`} onClose={() => setWall(false)} />}
  </>
}

/** Read from every lesson answer, so there's no separate test to take. */
function Sticking() {
  const s = useStore()
  const weak = weakestSkill(s.skills)
  const lesson = weak && lessonFor(s.marks, isPro(s), weak)
  const now = weak && skillNow(s.skills[weak]).now!
  return <>
    <p className="quiet">Every lesson answer feeds this, so there's nothing extra to take. Each bar shows your last dozen answers, and the gold line is where you were before.</p>
    <section className="panel">{(Object.keys(SKILLS) as Skill[]).map((k) => { const { now: value, was } = skillNow(s.skills[k]); return <Meter key={k} label={SKILLS[k].name} value={value} was={was} /> })}</section>
    {weak && now! < 90 ? <><CoachSays pose="pointing"><p><b>Next focus: {SKILLS[weak].name}.</b> {SKILLS[weak].tip}.</p></CoachSays>
      {lesson && <button className="btn" onClick={() => go(`lesson/${lesson.id}`)}>{s.marks[lesson.id] ? 'Retake' : 'Take'} {lesson.legend ? `the ${lesson.section.title} legend` : lesson.title}</button>}</>
      : <CoachSays pose={weak ? 'celebrating' : 'welcome'}><p>{weak ? "Everything you've learned so far is sticking. Wonderful!" : "Finish a lesson or two and I'll show you what's sticking."}</p></CoachSays>}
    <button className="btn alt" onClick={() => go('lesson/mix')}>Extra practice on mixed questions</button>
  </>
}
