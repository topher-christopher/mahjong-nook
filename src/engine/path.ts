/** The learning path: ten sections of short lessons, each ending in a legendary one. */
import raw from '../assets/data/path_v1.json'
import { dayNumber } from './calendar'
import { SKILLS, countsAsRight, type Challenge, type Skill } from './challenge'
import { DRILLS, type Pose } from './content'
import { BEATS, buildDaily, buildScene, emptyView, makeAim, makeCall, makeDiscard, makeShift, type Beat } from './generate'
import type { Difficulty } from './game'
import { MAKERS, SLOW, printOf, subjectOf, type Maker } from './questions'
import { makeRng, pick, shuffle } from './rng'
import { parseTiles } from './tiles'

export type Say = { say: string; pose: Pose; tiles?: string; hand?: string }
type Ask = { ask: string; tiles?: string; bare?: boolean; a: [label: string, why: string][] }
type Tap = { tap: string; tiles: string; right: string; why: string }
type RawStep = string | Say | Ask | Tap
/** A lesson played at the real table. It's scored on your choices, never on winning. */
export interface GameLesson { level: Difficulty; /** Tips after each move and a few hints. */ coach: boolean; /** Ends early, after the trading. */ stop?: 'charleston' }
/** A coached game at this accuracy or better counts as perfect. */
export const GAME_GOAL = 95
export interface Section { id: string; title: string; subtitle: string; tile: string; skill: Skill; can: string; review: Maker[]; lessons: { title: string; steps: RawStep[]; game?: GameLesson }[]; legend: Maker[] }
export const SECTIONS = (raw as unknown as { sections: Section[] }).sections
/** Sections open without the full unlock. */
export const FREE_SECTIONS = 4
/** After this many finished tries the next section opens anyway, so nobody gets stuck for good. */
export const LEGEND_TRIES = 3
const REVIEW = 2

/** Fewest chombos so far (0 is perfect), and how many times it was finished. Coached games also keep their best accuracy. */
export interface Mark { best: number; tries: number; score?: number }
export type Marks = Record<string, Mark>

export interface LessonInfo { id: string; section: Section; at: number; number: number; title: string; legend: boolean; game?: GameLesson }
export const lessonsOf = (section: Section): LessonInfo[] => {
  const at = SECTIONS.indexOf(section)
  return [...section.lessons.map((l, i) => ({ id: `${section.id}-${i + 1}`, section, at, number: i + 1, title: l.title, legend: false, game: l.game })), { id: `${section.id}-legend`, section, at, number: section.lessons.length + 1, title: 'Legendary lesson', legend: true }]
}
const ALL = SECTIONS.flatMap(lessonsOf)
export const LESSON_COUNT = ALL.length
export const lessonById = (id: string) => ALL.find((l) => l.id === id)

export function lessonDone(marks: Marks, l: LessonInfo): boolean {
  const m = marks[l.id]
  return !!m && (!l.legend || m.best === 0 || m.tries >= LEGEND_TRIES)
}
export interface SectionState { done: number; perfect: number; total: number; /** The next section is open. */ passed: boolean; mastered: boolean }
export function sectionState(marks: Marks, section: Section): SectionState {
  const list = lessonsOf(section)
  const passed = lessonDone(marks, list[list.length - 1])
  const perfect = list.filter((l) => marks[l.id]?.best === 0).length
  return { done: list.filter((l) => lessonDone(marks, l)).length, perfect, total: list.length, passed, mastered: perfect === list.length }
}
export const perfectCount = (marks: Marks) => ALL.filter((l) => marks[l.id]?.best === 0).length
export const lessonsDone = (marks: Marks) => ALL.filter((l) => marks[l.id]).length

export type Lock = 'open' | 'later' | 'paid'
/** Legendary lessons open with their section, so anyone who knows the material can skip ahead. */
export function lockOf(marks: Marks, pro: boolean, l: LessonInfo): Lock {
  if (l.at >= FREE_SECTIONS && !pro) return 'paid'
  if (l.at > 0 && !sectionState(marks, SECTIONS[l.at - 1]).passed) return 'later'
  const list = lessonsOf(l.section)
  return l.legend || marks[l.id] || sectionState(marks, l.section).passed || list.slice(0, l.number - 1).every((x) => lessonDone(marks, x)) ? 'open' : 'later'
}

export interface UpNext { id: string; lesson: LessonInfo | null; /** The next section when only the unlock stands in the way. */ blocked: Section | null }
/** What "today's lesson" is. Once the open path is finished it's the daily deal, then endless extra practice. */
export function upNext(marks: Marks, pro: boolean, dailyDone: boolean): UpNext {
  const section = SECTIONS.find((s) => !sectionState(marks, s).passed)
  if (section) {
    const lesson = lessonsOf(section).find((l) => !lessonDone(marks, l))!
    if (lockOf(marks, pro, lesson) === 'open') return { id: lesson.id, lesson, blocked: null }
  }
  return { id: dailyDone ? 'mix' : 'daily', lesson: null, blocked: section ?? null }
}

/* ---------- Building a lesson ---------- */
export interface Question {
  key: string; maker?: Maker
  /** Asks the same idea again; `again` changes the tiles or the order. `after` is the question just before, so it won't be repeated. */
  make: (again: number, after?: Challenge | null) => Challenge
}
export type Step = Say | Question
const made = (maker: Maker, seed: string): Question => ({ key: seed, maker, make: (again) => MAKERS[maker](`${seed}:${again}`) })
/** Asked back to back, these would feel like the same question. */
const alike = (a: Challenge, b: Challenge) => printOf(a) === printOf(b) || (!!subjectOf(a) && subjectOf(a) === subjectOf(b))
const TRIES = 24
/**
 * Makes sure a lesson never repeats itself. Quick questions are drawn again until they differ from everything
 * before them; when an idea has run out of versions, it at least never follows itself.
 */
function distinct(steps: Step[]): Step[] {
  const used = new Set<string>()
  let last: Challenge | null = null
  return steps.map((s) => {
    if (!('make' in s)) return s
    if (!s.maker || SLOW.has(s.maker)) { last = s.maker || s.key.startsWith('scene') ? null : s.make(0); if (last) used.add(printOf(last)); return s }
    const maker = s.maker, ask = (again: number, n: number) => MAKERS[maker](`${s.key}:${again}${n ? `:${n}` : ''}`)
    let first = ask(0, 0), spare: Challenge | null = null
    for (let n = 1; n <= TRIES; n++) {
      const near = !!last && alike(first, last)
      if (!near && !used.has(printOf(first))) { spare = null; break }
      if (!near) spare ??= first
      first = ask(0, n)
    }
    first = spare ?? first
    used.add(printOf(first)); last = first
    return { ...s, make: (again, after) => {
      if (!again) return first
      let c = ask(again, 0)
      for (let n = 1; n <= TRIES && (printOf(c) === printOf(first) || (after && alike(c, after))); n++) c = ask(again, n)
      return c
    } }
  })
}
const reorder = (c: Challenge, seed: string): Challenge => (c.type === 'quiz' ? { ...c, options: shuffle(c.options, makeRng(seed)) } : c)

export function beatsOf(step: string): Beat[] {
  return step.slice(6).split(',').map((b) => { if (!(BEATS as readonly string[]).includes(b)) throw new Error(`Unknown beat "${b}"`); return b as Beat })
}
function toSteps(step: RawStep, skill: Skill, seed: string): Step[] {
  if (typeof step === 'string') {
    if (step.startsWith('scene:')) {
      const beats = beatsOf(step), scene = buildScene(seed, beats)
      // A missed beat comes back as the same kind of question with a fresh hand.
      const fresh: Record<Beat, (s: string) => Challenge> = { aim: makeAim, throw: makeDiscard, draw: makeDiscard, shift: makeShift, call: makeCall }
      return beats.map((b, i) => ({ key: `scene:${seed}:${i}`, make: (again) => (again ? fresh[b](`${seed}:${i}:${again}`) : scene[i]()) }))
    }
    if (step.startsWith('drill:')) { const d = DRILLS.find((x) => x.id === step.slice(6))!; return [{ key: seed, make: (again) => reorder(d, `${seed}:${again}`) }] }
    const [maker, times] = step.split('*')
    return Array.from({ length: Number(times ?? 1) }, (_, i) => made(maker as Maker, `${seed}:${i}`))
  }
  if ('say' in step) return [step]
  if ('tap' in step) {
    const kinds = parseTiles(step.tiles), [right] = parseTiles(step.right)
    return [{ key: seed, make: (again) => { const options = shuffle(kinds, makeRng(`${seed}:${again}`)); return { id: seed, skill, type: 'tap', title: 'Find the tile', prompt: step.tap, view: emptyView(), options, right: [options.indexOf(right)], why: step.why, bare: true } } }]
  }
  const c: Challenge = { id: seed, skill, type: 'quiz', title: '', prompt: step.ask, view: emptyView(), bare: step.bare, show: step.tiles ? parseTiles(step.tiles) : undefined, options: step.a.map(([label, why], i) => ({ label, why, correct: !i })) }
  return [{ key: seed, make: (again) => reorder(c, `${seed}:${again}`) }]
}
/** A new seed gives new tiles and a new order, so a replay is never the same quiz twice. */
export function buildLesson(l: LessonInfo, seed: string): Step[] {
  const rng = makeRng(`${seed}:mix`)
  if (l.legend) return distinct(shuffle(l.section.legend, rng).map((m, i) => made(m, `${seed}:${i}`)))
  const steps = l.section.lessons[l.number - 1].steps.flatMap((s, i) => toSteps(s, l.section.skill, `${seed}:${i}`))
  // Later sections keep bringing the earlier ones back.
  const before = SECTIONS.slice(0, l.at)
  const ideas = before.length && !l.game ? shuffle([...new Set(Array.from({ length: 6 }, () => pick(pick(before, rng).review, rng)))], rng).slice(0, REVIEW) : []
  return distinct([...steps, ...ideas.map((m, i) => made(m, `${seed}:r${i}`))])
}
export const buildDailySteps = (day: string): Step[] => buildDaily(day, dayNumber(day)).steps.map((c) => ({ key: c.id, make: () => c }))
/** Eight questions from everything opened so far, half of them on the weakest skill. */
export function buildMix(marks: Marks, weakest: Skill | null, seed: string): Step[] {
  const rng = makeRng(`${seed}:mix`)
  const open = SECTIONS.filter((_, i) => !i || sectionState(marks, SECTIONS[i - 1]).passed)
  const weak = open.filter((s) => s.skill === weakest)
  return distinct(shuffle(Array.from({ length: 8 }, (_, i) => pick(pick(i < 4 && weak.length ? weak : open, rng).review, rng)), rng).map((m, i) => made(m, `${seed}:${i}`)))
}

/* ---------- What is sticking ---------- */
export type SkillLog = Partial<Record<Skill, number[]>>
const RECENT = 12, KEEP = 40
const mean = (list: number[]) => Math.round(list.reduce((a, b) => a + b, 0) / list.length)
export function logSkills(log: SkillLog, answers: [Skill, number][]): SkillLog {
  const out = { ...log }
  for (const [skill, accuracy] of answers) out[skill] = [...(out[skill] ?? []), accuracy].slice(-KEEP)
  return out
}
/** Your last dozen answers in a skill, and the ones before that. */
export function skillNow(list: number[] | undefined): { now: number | null; was: number | null; right: number; of: number } {
  if (!list?.length) return { now: null, was: null, right: 0, of: 0 }
  const before = list.slice(0, -RECENT), recent = list.slice(-RECENT)
  return { now: mean(recent), was: before.length >= 4 ? mean(before) : null, right: recent.filter(countsAsRight).length, of: recent.length }
}
/** The skill that needs you most, once there are enough answers to tell. */
export function weakestSkill(log: SkillLog): Skill | null {
  const known = (Object.keys(SKILLS) as Skill[]).filter((k) => (log[k]?.length ?? 0) >= 4).sort((a, b) => skillNow(log[a]).now! - skillNow(log[b]).now!)
  return known[0] ?? null
}
/** The best lesson to go back to for a skill: the one with the most chombos in a section that teaches it. */
export function lessonFor(marks: Marks, pro: boolean, skill: Skill): LessonInfo | null {
  return ALL.filter((l) => l.section.skill === skill && lockOf(marks, pro, l) === 'open').sort((a, b) => (marks[b.id]?.best ?? 0.5) - (marks[a.id]?.best ?? 0.5))[0] ?? null
}
