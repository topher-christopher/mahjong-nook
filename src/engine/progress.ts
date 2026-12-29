/** Rewards: Nook Tiles, daily goals, the day streak and the discount. All pure, so all testable. */
import { streak } from './calendar'
import type { Skill } from './challenge'
import { FREE_SECTIONS, SECTIONS, lessonById, logSkills, sectionState, type Marks, type Section, type SectionState, type SkillLog } from './path'
import { makeRng, shuffle } from './rng'

export interface DayStats { day: string; lessons: number; right: number; run: number; clean: number; tiles: number; hands: number }
export type DayStat = Exclude<keyof DayStats, 'day'>
export interface Rewards {
  marks: Marks
  /** Lessons finished, by day. The streak is read from the keys. */
  days: Record<string, number>
  tiles: number; skills: SkillLog; today: DayStats
  /** The last day the daily deal was played. */
  dailyDay: string
}
export const freshDay = (day: string): DayStats => ({ day, lessons: 0, right: 0, run: 0, clean: 0, tiles: 0, hands: 0 })
const statsFor = (r: Rewards, day: string) => (r.today.day === day ? r.today : freshDay(day))

/* ---------- Nook Tiles ---------- */
export const EARN = { lesson: 10, clean: 5, legend: 30, goal: 5, treat: 40 }
/** A real set is 152 tiles, so that's what you build. */
export const SET_SIZE = 152
export const setProgress = (tiles: number) => ({ sets: Math.floor(tiles / SET_SIZE), have: tiles % SET_SIZE })

/* ---------- Daily goals ---------- */
export interface Goal { id: string; stat: DayStat; need: number; text: string }
const GOALS: Record<DayStat, [need: number, text: string][]> = {
  lessons: [[1, 'Finish a lesson'], [2, 'Finish 2 lessons'], [3, 'Finish 3 lessons']],
  right: [[10, 'Answer 10 questions right'], [20, 'Answer 20 questions right']],
  run: [[5, 'Get 5 right in a row'], [8, 'Get 8 right in a row']],
  clean: [[1, 'Finish a lesson with no chombos']],
  tiles: [[20, 'Earn 20 Nook Tiles'], [40, 'Earn 40 Nook Tiles']],
  hands: [[1, 'Finish a hand in Free Play']],
}
/** Three goals a day, the same for everyone. */
export function goalsFor(day: string): Goal[] {
  const rng = makeRng(`goals:${day}`)
  return shuffle(Object.keys(GOALS) as DayStat[], rng).slice(0, 3).map((stat) => { const [need, text] = GOALS[stat][Math.floor(rng() * GOALS[stat].length)]; return { id: `${stat}${need}`, stat, need, text } })
}
export interface GoalMove { goal: Goal; before: number; after: number; done: boolean; justDone: boolean }
export function goalMoves(before: DayStats, after: DayStats): GoalMove[] {
  return goalsFor(after.day).map((goal) => {
    const b = Math.min(goal.need, before[goal.stat]), a = Math.min(goal.need, after[goal.stat])
    return { goal, before: b, after: a, done: a >= goal.need, justDone: a >= goal.need && b < goal.need }
  })
}
export const goalsToday = (r: Rewards, day: string) => { const t = statsFor(r, day); return goalMoves(t, t) }
/** Adds to today's counts and pays for any goal that completes. Bonus tiles don't feed the tile goal. */
function bump(r: Rewards, day: string, add: Partial<Omit<DayStats, 'day'>>): { patch: Pick<Rewards, 'today' | 'tiles'>; goals: GoalMove[]; bonus: number } {
  const before = statsFor(r, day)
  const today: DayStats = { day, lessons: before.lessons + (add.lessons ?? 0), right: before.right + (add.right ?? 0), run: Math.max(before.run, add.run ?? 0), clean: before.clean + (add.clean ?? 0), tiles: before.tiles + (add.tiles ?? 0), hands: before.hands + (add.hands ?? 0) }
  const goals = goalMoves(before, today)
  const bonus = goals.filter((g) => g.justDone).length * EARN.goal
  return { patch: { today, tiles: r.tiles + (add.tiles ?? 0) + bonus }, goals, bonus }
}
export const finishHand = (r: Rewards, day: string) => bump(r, day, { hands: 1 }).patch

/* ---------- Finishing a lesson ---------- */
export interface LessonResult { id: string; seconds: number; accuracy: number; chombos: number; right: number; run: number; answers: [Skill, number][] }
export interface Report {
  result: LessonResult
  tiles: { base: number; clean: number; goals: number; total: number }
  goals: GoalMove[]
  section: { section: Section; next: Section | null; before: SectionState; after: SectionState } | null
  /** A legendary lesson that still has to be won. */
  retry: boolean
  /** Only on the first lesson of the day. */
  streak: { from: number; to: number; treat: number } | null
}
export function finishLesson(r: Rewards, day: string, result: LessonResult): { patch: Rewards; report: Report } {
  const lesson = lessonById(result.id)
  const old = r.marks[result.id], clean = result.chombos === 0
  const marks = lesson ? { ...r.marks, [result.id]: { best: Math.min(old?.best ?? Infinity, result.chombos), tries: (old?.tries ?? 0) + 1 } } : r.marks
  // Replaying a lesson you already have perfect pays a little less.
  const base = lesson?.legend && clean && old?.best !== 0 ? EARN.legend : old?.best === 0 ? EARN.lesson / 2 : EARN.lesson
  const extra = clean && old?.best !== 0 ? EARN.clean : 0
  const first = !r.days[day]
  const from = streak(Object.keys(r.days), day).days
  const days = { ...r.days, [day]: (r.days[day] ?? 0) + 1 }
  const to = streak(Object.keys(days), day).days
  const treat = first && to % 7 === 0 ? EARN.treat : 0
  const { patch, goals, bonus } = bump(r, day, { lessons: 1, right: result.right, run: result.run, clean: clean ? 1 : 0, tiles: base + extra })
  return {
    patch: { marks, days, skills: logSkills(r.skills, result.answers), dailyDay: result.id === 'daily' ? day : r.dailyDay, today: patch.today, tiles: patch.tiles + treat },
    report: {
      result, goals, tiles: { base, clean: extra, goals: bonus, total: base + extra + bonus },
      section: lesson ? { section: lesson.section, next: SECTIONS[lesson.at + 1] ?? null, before: sectionState(r.marks, lesson.section), after: sectionState(marks, lesson.section) } : null,
      retry: !!lesson?.legend && marks[result.id].best > 0,
      streak: first ? { from, to, treat } : null,
    },
  }
}

/* ---------- The discount ---------- */
/** $1 for finishing the free sections, and $1 more for each one with no chombos anywhere: $5 at most. */
export function discount(marks: Marks): number {
  const free = SECTIONS.slice(0, FREE_SECTIONS).map((s) => sectionState(marks, s))
  return (free.every((s) => s.passed) ? 1 : 0) + free.filter((s) => s.mastered).length
}

/* ---------- Saves from before the path ---------- */
interface OldSave { daily?: Record<string, unknown>; drills?: Record<string, number>; checkins?: Record<string, { skills: Partial<Record<Skill, number>> }> }
/** Keeps streak days, check-in scores and an unlocked Owl. The old one-page lessons don't count toward the new path. */
export function fromV1(old: OldSave): { days: Record<string, number>; skills: SkillLog; met: string[] } {
  const skills = Object.keys(old.checkins ?? {}).sort().reduce<SkillLog>((log, week) => logSkills(log, Object.entries(old.checkins![week].skills) as [Skill, number][]), {})
  return { days: Object.fromEntries(Object.keys(old.daily ?? {}).map((d) => [d, 1])), skills, met: Object.keys(old.drills ?? {}).length >= 5 ? ['owl'] : [] }
}
