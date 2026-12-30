/** Rewards: Nook Tiles, daily goals, the day streak and the discount. All pure, so all testable. */
import { streak } from './calendar'
import type { Skill } from './challenge'
import { FREE_SECTIONS, GAME_GOAL, SECTIONS, lessonById, logSkills, sectionState, type Marks, type Section, type SectionState, type SkillLog } from './path'
import { makeRng, shuffle } from './rng'
import { E, FLOWER, GREEN, JOKER, N, RED, S, SOAP, SUITS, W, suitName, suited, type Kind, type SuitBase } from './tiles'

export interface DayStats { day: string; lessons: number; right: number; run: number; clean: number; tiles: number; hands: number }
export type DayStat = Exclude<keyof DayStats, 'day'>
export interface Rewards {
  marks: Marks
  /** Lessons finished, by day. The streak is read from the keys. */
  days: Record<string, number>
  tiles: number; skills: SkillLog; today: DayStats
  /** The last day the daily deal was played. */
  dailyDay: string
  /** Everything since the first lesson: seconds spent in lessons, and questions answered right. */
  totals: { seconds: number; right: number }
}
export const freshDay = (day: string): DayStats => ({ day, lessons: 0, right: 0, run: 0, clean: 0, tiles: 0, hands: 0 })
const statsFor = (r: Rewards, day: string) => (r.today.day === day ? r.today : freshDay(day))

/* ---------- Nook Tiles ---------- */
export const EARN = { lesson: 10, game: 20, clean: 5, legend: 30, goal: 5, treat: 40 }
/** A real set is 152 tiles, so that's what you build. */
export const SET_SIZE = 152
/** The set fills four racks, one after another. Each is four rows deep, one row per copy, the way you'd check a real set. */
const four = (kinds: Kind[]) => [kinds, kinds, kinds, kinds].flat()
const suit = (base: SuitBase) => ({ name: suitName(base), kinds: four([1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => suited(base, n))) })
export const RACKS: { name: string; kinds: Kind[] }[] = [...SUITS.map(suit), { name: 'Specials', kinds: four([N, E, W, S, RED, GREEN, SOAP, FLOWER, FLOWER, JOKER, JOKER]) }]
/** The rack being filled. `landed` stays on a rack that was just finished instead of moving to the next one. */
export function rackOf(tiles: number, landed = false) {
  const last = landed && tiles > 0 ? tiles - 1 : tiles
  const sets = Math.floor(last / SET_SIZE)
  let n = 0, start = sets * SET_SIZE
  while (last >= start + RACKS[n].kinds.length) start += RACKS[n++].kinds.length
  const have = tiles - start, left = RACKS[n].kinds.length - have
  return { sets: Math.floor(tiles / SET_SIZE), /** Which set this rack belongs to, counting from 0. */ set: sets, n, start, have, left, full: left === 0 }
}
/** Whether a design can be played with. The first one always can; the rest once their set is finished. */
export const ownsSet = (tiles: number, set: number) => set === 0 || (set > 0 && set < Math.floor(tiles / SET_SIZE))
/** How many tiles are in rack `n` of the given set. */
export function haveIn(tiles: number, set: number, n: number, landed = false): number {
  const now = rackOf(tiles, landed), before = set - now.set || n - now.n
  return before < 0 ? RACKS[n].kinds.length : before > 0 ? 0 : now.have
}

/* ---------- Daily goals ---------- */
export interface Goal { id: string; stat: DayStat; need: number; text: string }
const GOALS: Record<DayStat, [need: number, text: string][]> = {
  lessons: [[1, 'Finish a lesson'], [2, 'Finish 2 lessons'], [3, 'Finish 3 lessons']],
  right: [[10, 'Answer 10 questions right'], [20, 'Answer 20 questions right']],
  run: [[5, 'Get 5 right in a row'], [8, 'Get 8 right in a row']],
  clean: [[1, 'Finish a lesson with no chombos']],
  tiles: [[20, 'Earn 20 Nook Tiles'], [40, 'Earn 40 Nook Tiles']],
  hands: [[1, 'Finish a full hand at the table']],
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
export interface LessonResult { id: string; seconds: number; accuracy: number; chombos: number; right: number; run: number; answers: [Skill, number][]; /** Coached games only. */ won?: boolean }
export interface Report {
  result: LessonResult
  /** `from` is how many Nook Tiles there were before. */
  tiles: { from: number; base: number; clean: number; goals: number; total: number }
  goals: GoalMove[]
  section: { section: Section; next: Section | null; before: SectionState; after: SectionState } | null
  /** A legendary lesson that still has to be won. */
  retry: boolean
  /** No chombos, or a coached game at GAME_GOAL or better. */
  clean: boolean
  /** Finished, but a perfect score is still waiting. */
  polish: boolean
  /** Dollars off the full unlock, before and after. */
  saved: { from: number; to: number }
  /** Only on the first lesson of the day. */
  streak: { from: number; to: number; treat: number } | null
}
export function finishLesson(r: Rewards, day: string, result: LessonResult): { patch: Rewards; report: Report } {
  const lesson = lessonById(result.id)
  const old = r.marks[result.id], game = lesson?.game
  const clean = game ? result.accuracy >= GAME_GOAL : result.chombos === 0
  const missed = clean ? 0 : Math.max(1, result.chombos)
  const marks = lesson ? { ...r.marks, [result.id]: { best: Math.min(old?.best ?? Infinity, missed), tries: (old?.tries ?? 0) + 1, ...(game ? { score: Math.max(old?.score ?? 0, result.accuracy) } : {}) } } : r.marks
  // Replaying a lesson you already have perfect pays a little less.
  const full = game && !game.stop ? EARN.game : EARN.lesson
  const base = lesson?.legend && clean && old?.best !== 0 ? EARN.legend : old?.best === 0 ? full / 2 : full
  const extra = clean && old?.best !== 0 ? EARN.clean : 0
  const first = !r.days[day]
  const from = streak(Object.keys(r.days), day).days
  const days = { ...r.days, [day]: (r.days[day] ?? 0) + 1 }
  const to = streak(Object.keys(days), day).days
  const treat = first && to % 7 === 0 ? EARN.treat : 0
  const { patch, goals, bonus } = bump(r, day, { lessons: 1, right: result.right, run: result.run, clean: result.chombos ? 0 : 1, tiles: base + extra })
  return {
    patch: { marks, days, skills: logSkills(r.skills, result.answers), dailyDay: result.id === 'daily' ? day : r.dailyDay, today: patch.today, tiles: patch.tiles + treat, totals: { seconds: r.totals.seconds + result.seconds, right: r.totals.right + result.right } },
    report: {
      result, goals, tiles: { from: r.tiles, base, clean: extra, goals: bonus, total: base + extra + bonus },
      section: lesson ? { section: lesson.section, next: SECTIONS[lesson.at + 1] ?? null, before: sectionState(r.marks, lesson.section), after: sectionState(marks, lesson.section) } : null,
      retry: !!lesson?.legend && marks[result.id].best > 0, clean, polish: !!lesson && !lesson.legend && marks[result.id].best > 0, saved: { from: discount(r.marks), to: discount(marks) },
      streak: first ? { from, to, treat } : null,
    },
  }
}

/* ---------- The discount ---------- */
/** $1 for finishing the free sections, and $1 more for each one with no chombos anywhere: $5 at most. */
export interface DollarStep { text: string; have: number; need: number; done: boolean }
/** The five dollars and how close each one is. */
export function dollars(marks: Marks): DollarStep[] {
  const free = SECTIONS.slice(0, FREE_SECTIONS).map((s) => ({ s, at: sectionState(marks, s) }))
  const passed = free.filter((x) => x.at.passed).length
  return [
    { text: `Finish sections 1 to ${FREE_SECTIONS}`, have: passed, need: FREE_SECTIONS, done: passed === FREE_SECTIONS },
    ...free.map(({ s, at }) => ({ text: `Every lesson perfect in ${s.title}`, have: at.perfect, need: at.total, done: at.mastered })),
  ]
}
export const MOST_OFF = FREE_SECTIONS + 1
export const discount = (marks: Marks): number => dollars(marks).filter((d) => d.done).length

/* ---------- Saves from before the path ---------- */
interface OldSave { daily?: Record<string, unknown>; drills?: Record<string, number>; checkins?: Record<string, { skills: Partial<Record<Skill, number>> }> }
/** Keeps streak days, check-in scores and an unlocked Owl. The old one-page lessons don't count toward the new path. */
export function fromV1(old: OldSave): { days: Record<string, number>; skills: SkillLog; met: string[] } {
  const skills = Object.keys(old.checkins ?? {}).sort().reduce<SkillLog>((log, week) => logSkills(log, Object.entries(old.checkins![week].skills) as [Skill, number][]), {})
  return { days: Object.fromEntries(Object.keys(old.daily ?? {}).map((d) => [d, 1])), skills, met: Object.keys(old.drills ?? {}).length >= 5 ? ['owl'] : [] }
}
