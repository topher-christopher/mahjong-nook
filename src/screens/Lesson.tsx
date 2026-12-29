import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Coach } from '../config/coaches'
import { handById } from '../engine/card'
import { dayNumber } from '../engine/calendar'
import { isChombo, type Challenge } from '../engine/challenge'
import { newGame, YOU, averageAccuracy, type GameState, type MoveKind } from '../engine/game'
import type { Skill } from '../engine/challenge'
import type { Verdict } from '../engine/judge'
import { FREE_SECTIONS, SECTIONS, buildDailySteps, buildLesson, buildMix, lessonById, lockOf, weakestSkill, type GameLesson, type LessonInfo, type Say, type Step } from '../engine/path'
import { finishLesson, type LessonResult, type Report } from '../engine/progress'
import { parseTiles } from '../engine/tiles'
import { isPro, newlyUnlocked, todayKey, useStore, type OpenLesson, type Tally } from '../store'
import { ChallengeView } from '../ui/ChallengeView'
import { CoachSays, Page, TileRow, go } from '../ui/kit'
import { SpecTiles } from '../ui/HandLine'
import { Paywall } from '../ui/Sheets'
import { Finish } from './Finish'
import { TableScreen } from './Play'

/** Hints in a coached game. */
const HINTS = 3
/** Longest pause that still counts as learning time, so a phone left on the table doesn't add hours. */
const IDLE = 90_000

/** Plays any lesson by id: a path lesson, "daily" (the daily deal) or "mix" (extra practice). */
export function LessonPlayer({ id }: { id: string }) {
  const s = useStore()
  const [round, setRound] = useState(0)
  const lesson = lessonById(id)
  // Decided on the way in, so finishing a lesson never locks its own last screens.
  const [lock] = useState(() => (lesson ? lockOf(s.marks, isPro(s), lesson) : id === 'daily' || id === 'mix' ? 'open' : 'later'))
  if (lock === 'paid') return <Page title={lesson!.section.title} back="path"><p>Sections {FREE_SECTIONS + 1} to {SECTIONS.length} are part of the full unlock.</p><Paywall reason={`${lesson!.section.title} is part of the full unlock, along with every section after it.`} onClose={() => go('path')} /></Page>
  if (lock === 'later') return <Page title="Lesson" back="path"><p>This lesson opens a little further along the path.</p><button className="btn" onClick={() => go('path')}>See the path</button></Page>
  const again = () => { close(id); setRound(round + 1); window.scrollTo(0, 0) }
  return lesson?.game ? <GameSession key={round} lesson={lesson} game={lesson.game} again={again} /> : <Session key={round} id={id} again={again} />
}
/** Forgets a half-finished lesson. */
const close = (id: string) => useStore.setState((s) => { const { [id]: _, ...open } = s.open; return { open, hand: s.hand?.id === id ? null : s.hand } })

/** Saves the result and works out what to celebrate. */
function useFinish(id: string, day: string) {
  const [end, setEnd] = useState<{ report: Report; coach?: Coach } | null>(null)
  const finish = (result: Omit<LessonResult, 'id'>) => {
    const before = useStore.getState()
    const { patch, report } = finishLesson(before, day, { id, ...result })
    before.set(patch)
    close(id)
    setEnd({ report, coach: newlyUnlocked(before, useStore.getState()) })
    window.scrollTo(0, 0)
  }
  return { end, finish }
}
/** Active time only. */
function useClock(from: number) {
  const ref = useRef({ total: from, mark: Date.now() })
  return () => { const now = Date.now(), c = ref.current; c.total += Math.min(IDLE, now - c.mark) / 1000; c.mark = now; return Math.round(c.total) }
}

function SayStep({ step, label, onNext }: { step: Say; label: string; onNext: () => void }) {
  return <section className="challenge teach">
    <CoachSays pose={step.pose}><p>{step.say}</p></CoachSays>
    {step.tiles && <div className="felt show"><TileRow kinds={parseTiles(step.tiles)} /></div>}
    {step.hand && <div className="felt show"><b>{handById(step.hand).name}</b><SpecTiles hand={handById(step.hand)} /></div>}
    <button className="btn" autoFocus onClick={onNext}>{label}</button>
  </section>
}

function Session({ id, again }: { id: string; again: () => void }) {
  const s = useStore()
  const lesson = lessonById(id)
  const [today] = useState(() => todayKey(s))
  const [saved] = useState<OpenLesson | null>(() => { const o = s.open[id]; return o && (id !== 'daily' || o.day === today) ? o : null })
  const [seed] = useState(() => saved?.seed ?? `${id}:${Date.now()}`)
  const steps = useMemo<Step[]>(() => (lesson ? buildLesson(lesson, seed) : id === 'daily' ? buildDailySteps(today) : buildMix(s.marks, weakestSkill(s.skills), seed)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [])
  // An app update can change a lesson's steps. A saved place in the old version means nothing then.
  const place = saved && saved.steps === steps.length && saved.at > 0 ? saved : null
  const [queue, setQueue] = useState<[number, number][]>(() => place?.queue ?? steps.map((_, n) => [n, 0]))
  const [i, setI] = useState(place?.at ?? 0)
  const [t, setT] = useState<Tally>(place?.tally ?? { right: 0, run: 0, best: 0, chombos: 0, answers: [] })
  const clock = useClock(place?.seconds ?? 0)
  const { end, finish } = useFinish(id, today)
  const at = queue[i], step = at && steps[at[0]], retry = at?.[1] ?? 0
  const asked = useRef<Record<number, Challenge>>({})
  // Made only when it's reached: some questions take the coach a moment to work out.
  const c = useMemo(() => (step && 'make' in step ? (asked.current[i] ??= step.make(retry, asked.current[i - 1])) : null), [step, retry, i])

  if (end) return <Finish report={end.report} coach={end.coach} day={today} again={again} />

  /** Leaving at any moment comes back to the next unanswered question, with chombos kept. */
  const keep = (next: number, q: [number, number][], tally: Tally) => useStore.setState((x) => ({ open: { ...x.open, [id]: { seed, day: today, steps: steps.length, at: next, queue: q, tally, seconds: clock() } } }))
  const title = lesson ? (lesson.legend ? `Legendary: ${lesson.section.title}` : lesson.title) : id === 'daily' ? `Daily Deal #${dayNumber(today)}` : 'Extra practice'
  const scored = (v: Verdict) => {
    const miss = isChombo(v), first = !retry
    const run = miss ? 0 : t.run + 1
    // Only first tries count toward the score. A second look is just for learning.
    const tally: Tally = { right: t.right + (miss ? 0 : 1), run, best: Math.max(t.best, run), chombos: t.chombos + (miss && first ? 1 : 0), answers: first ? [...t.answers, [c!.skill, v.accuracy]] : t.answers }
    // Missed ideas come back at the end with new tiles. The daily is the same for everyone and a legend is a test, so not there.
    const q: [number, number][] = miss && lesson && !lesson.legend && retry < 2 ? [...queue, [at[0], retry + 1]] : queue
    setT(tally); setQueue(q); keep(i + 1, q, tally)
  }
  const done = () => finish({
    seconds: clock(), chombos: t.chombos, right: t.right, run: t.best, answers: t.answers,
    accuracy: t.answers.length ? Math.round(t.answers.reduce((n, a) => n + a[1], 0) / t.answers.length) : 100,
  })
  const forward = () => {
    if (i + 1 >= queue.length) { done(); return }
    if (!c) keep(i + 1, queue, t)
    setI(i + 1); window.scrollTo(0, 0)
  }
  const restart = <button className="link center" onClick={again}>Start over with new questions</button>
  if (!step) return <Page title={title} back=""><CoachSays pose="impressed"><p>You'd just answered the last question. Let's see how you did.</p></CoachSays><button className="btn" onClick={done}>Finish</button></Page>
  return (
    <Page title={title} back="">
      <div className="lesson-top">
        <progress max={queue.length} value={i} aria-label={`Step ${i + 1} of ${queue.length}`} />
        <p><span>{retry ? 'One more look' : t.run > 1 ? `${t.run} right in a row` : `${i + 1} of ${queue.length}`}</span><b className={t.chombos ? 'has' : ''}>{t.chombos ? `${t.chombos} ${t.chombos === 1 ? 'chombo' : 'chombos'}` : 'No chombos'}</b></p>
      </div>
      {place && i === place.at && <p className="resumed"><span>Right where you left off.</span>{id !== 'daily' && <button className="link" onClick={again}>Start over</button>}</p>}
      {c ? <ChallengeView key={i} c={c} combo={t.run} onVerdict={scored} onDone={forward} next={i + 1 < queue.length ? 'Continue' : 'Finish'} extra={lesson && t.chombos > 0 && i + 1 < queue.length ? restart : undefined} />
        : 'say' in step && <SayStep key={i} step={step} label={i ? 'Got it' : "Let's go"} onNext={forward} />}
    </Page>
  )
}

const SKILL_OF: Record<MoveKind, Skill> = { pass: 'charleston', discard: 'discard', call: 'calls' }

/** A lesson played at the real table and scored on choices, not on winning. */
function GameSession({ lesson, game, again }: { lesson: LessonInfo; game: GameLesson; again: () => void }): ReactNode {
  const s = useStore()
  const { id } = lesson
  const [today] = useState(() => todayKey(s))
  const says = lesson.section.lessons[lesson.number - 1].steps as Say[]
  const mine = s.hand?.id === id ? s.hand : null
  const [i, setI] = useState(mine ? says.length : 0)
  const clock = useClock(mine?.seconds ?? 0)
  const { end, finish } = useFinish(id, today)
  const deal = i >= says.length && !mine && !end
  useEffect(() => {
    if (deal) s.set({ hand: { id, game: newGame({ seed: `${id}:${Date.now()}`, difficulty: game.level }), hints: game.coach ? HINTS : 0, seconds: 0 } })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deal])

  if (end) return <Finish report={end.report} coach={end.coach} day={today} again={again} />
  if (i < says.length) return <Page title={lesson.title} back=""><SayStep key={i} step={says[i]} label={i + 1 < says.length ? 'Got it' : "Let's play"} onNext={() => setI(i + 1)} /></Page>
  if (!mine) return null
  const done = () => {
    const log = mine.game.log
    let run = 0, best = 0
    for (const m of log) { run = isChombo(m) ? 0 : run + 1; best = Math.max(best, run) }
    const chombos = log.filter(isChombo).length
    finish({ seconds: clock(), chombos, right: log.length - chombos, run: best, answers: log.map((m) => [SKILL_OF[m.kind], m.accuracy]), accuracy: averageAccuracy(log), won: mine.game.result?.seat === YOU })
  }
  return <TableScreen g={mine.game} lesson={{
    title: lesson.title, coach: game.coach, stop: game.stop, hints: mine.hints, done,
    save: (g: GameState) => s.set({ hand: { ...mine, game: g, seconds: clock() } }),
    useHint: () => s.set({ hand: { ...mine, hints: mine.hints - 1 } }),
  }} />
}
