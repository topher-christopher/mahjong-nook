import { useMemo, useState } from 'react'
import type { Coach } from '../config/coaches'
import { handById } from '../engine/card'
import { dayNumber } from '../engine/calendar'
import { isChombo, type Skill } from '../engine/challenge'
import type { Verdict } from '../engine/judge'
import { FREE_SECTIONS, SECTIONS, buildDailySteps, buildLesson, buildMix, lessonById, lockOf, weakestSkill, type Step } from '../engine/path'
import { finishLesson, type Report } from '../engine/progress'
import { parseTiles } from '../engine/tiles'
import { isPro, newlyUnlocked, todayKey, useStore } from '../store'
import { ChallengeView } from '../ui/ChallengeView'
import { CoachSays, Page, TileRow, go } from '../ui/kit'
import { SpecTiles } from '../ui/HandLine'
import { Paywall } from '../ui/Sheets'
import { Finish } from './Finish'

/** Plays any lesson by id: a path lesson, "daily" (the daily deal) or "mix" (extra practice). */
export function LessonPlayer({ id }: { id: string }) {
  const s = useStore()
  const [round, setRound] = useState(0)
  const lesson = lessonById(id)
  // Decided on the way in, so finishing a lesson never locks its own last screens.
  const [lock] = useState(() => (lesson ? lockOf(s.marks, isPro(s), lesson) : id === 'daily' || id === 'mix' ? 'open' : 'later'))
  if (lock === 'paid') return <Page title={lesson!.section.title} back="path"><p>Sections {FREE_SECTIONS + 1} to {SECTIONS.length} are part of the full unlock.</p><Paywall reason={`${lesson!.section.title} is part of the full unlock, along with every section after it.`} onClose={() => go('path')} /></Page>
  if (lock === 'later') return <Page title="Lesson" back="path"><p>This lesson opens a little further along the path.</p><button className="btn" onClick={() => go('path')}>See the path</button></Page>
  return <Session key={round} id={id} again={() => setRound(round + 1)} />
}

interface Tally { right: number; run: number; best: number; chombos: number; answers: [Skill, number][] }

function Session({ id, again }: { id: string; again: () => void }) {
  const s = useStore()
  const lesson = lessonById(id)
  const [day] = useState(() => todayKey(s))
  const [start] = useState(() => Date.now())
  const steps = useMemo<Step[]>(() => {
    const seed = `${id}:${start}`
    return lesson ? buildLesson(lesson, seed) : id === 'daily' ? buildDailySteps(day) : buildMix(s.marks, weakestSkill(s.skills), seed)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const [queue, setQueue] = useState(() => steps.map((step) => ({ step, again: 0 })))
  const [i, setI] = useState(0)
  const [t, setT] = useState<Tally>({ right: 0, run: 0, best: 0, chombos: 0, answers: [] })
  const [end, setEnd] = useState<{ report: Report; coach?: Coach } | null>(null)
  const at = queue[i]
  // Made only when it's reached: some questions take the coach a moment to work out.
  const c = useMemo(() => (at && 'make' in at.step ? at.step.make(at.again) : null), [at])

  if (end) return <Finish report={end.report} coach={end.coach} day={day} again={again} />

  const title = lesson ? (lesson.legend ? `Legendary: ${lesson.section.title}` : lesson.title) : id === 'daily' ? `Daily Deal #${dayNumber(day)}` : 'Extra practice'
  const scored = (v: Verdict) => {
    const miss = isChombo(v), first = !at.again
    const run = miss ? 0 : t.run + 1
    // Only first tries count toward the score. A second look is just for learning.
    setT({ right: t.right + (miss ? 0 : 1), run, best: Math.max(t.best, run), chombos: t.chombos + (miss && first ? 1 : 0), answers: first ? [...t.answers, [c!.skill, v.accuracy]] : t.answers })
    // Missed ideas come back at the end with new tiles. The daily is the same for everyone and a legend is a test, so not there.
    if (miss && lesson && !lesson.legend && at.again < 2) setQueue([...queue, { step: at.step, again: at.again + 1 }])
  }
  const forward = () => {
    if (i + 1 < queue.length) { setI(i + 1); window.scrollTo(0, 0); return }
    const before = useStore.getState()
    const { patch, report } = finishLesson(before, day, {
      id, seconds: Math.round((Date.now() - start) / 1000), chombos: t.chombos, right: t.right, run: t.best, answers: t.answers,
      accuracy: t.answers.length ? Math.round(t.answers.reduce((n, a) => n + a[1], 0) / t.answers.length) : 100,
    })
    s.set(patch)
    setEnd({ report, coach: newlyUnlocked(before, useStore.getState()) })
    window.scrollTo(0, 0)
  }
  return (
    <Page title={title} back="">
      <div className="lesson-top">
        <progress max={queue.length} value={i} aria-label={`Step ${i + 1} of ${queue.length}`} />
        <p><span>{at.again ? 'One more look' : t.run > 1 ? `${t.run} right in a row` : `${i + 1} of ${queue.length}`}</span><b className={t.chombos ? 'has' : ''}>{t.chombos ? `${t.chombos} ${t.chombos === 1 ? 'chombo' : 'chombos'}` : 'No chombos'}</b></p>
      </div>
      {c ? <ChallengeView key={i} c={c} combo={t.run} onVerdict={scored} onDone={forward} next={i + 1 < queue.length ? 'Continue' : 'Finish'}
        extra={lesson?.legend && t.chombos > 0 && i + 1 < queue.length ? <button className="link center" onClick={again}>Start over with new questions</button> : undefined} />
        : 'say' in at.step && <section className="challenge teach" key={i}>
          <CoachSays pose={at.step.pose}><p>{at.step.say}</p></CoachSays>
          {at.step.tiles && <div className="felt show"><TileRow kinds={parseTiles(at.step.tiles)} /></div>}
          {at.step.hand && <div className="felt show"><b>{handById(at.step.hand).name}</b><SpecTiles hand={handById(at.step.hand)} /></div>}
          <button className="btn" autoFocus onClick={forward}>{i ? 'Got it' : "Let's go"}</button>
        </section>}
    </Page>
  )
}
