/** The learning path: ten sections of short lessons, each ending in a legendary one. */
import raw from '../assets/data/path_v1.json'
import { dayNumber } from './calendar'
import { SKILLS, type Challenge, type Skill } from './challenge'
import { DRILLS, type Pose } from './content'
import { buildDaily, emptyView } from './generate'
import { MAKERS, type Maker } from './questions'
import { makeRng, pick, shuffle } from './rng'
import { parseTiles } from './tiles'

export type Say = { say: string; pose: Pose; tiles?: string; hand?: string }
type Ask = { ask: string; tiles?: string; bare?: boolean; a: [label: string, why: string][] }
type RawStep = string | Say | Ask
export interface Section { id: string; title: string; subtitle: string; tile: string; skill: Skill; can: string; review: Maker[]; lessons: { title: string; steps: RawStep[] }[]; legend: Maker[] }
export const SECTIONS = (raw as unknown as { sections: Section[] }).sections
/** Sections open without the full unlock. */
export const FREE_SECTIONS = 4
/** After this many finished tries the next section opens anyway, so nobody gets stuck for good. */
export const LEGEND_TRIES = 3
const REVIEW = 2

/** Fewest chombos so far, and how many times it was finished. */
export interface Mark { best: number; tries: number }
export type Marks = Record<string, Mark>

export interface LessonInfo { id: string; section: Section; at: number; number: number; title: string; legend: boolean }
export const lessonsOf = (section: Section): LessonInfo[] => {
  const at = SECTIONS.indexOf(section)
  return [...section.lessons.map((l, i) => ({ id: `${section.id}-${i + 1}`, section, at, number: i + 1, title: l.title, legend: false })), { id: `${section.id}-legend`, section, at, number: section.lessons.length + 1, title: 'Legendary lesson', legend: true }]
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
export type Step = Say | { key: string; /** Asks the same idea again; `again` changes the tiles or the order. */ make: (again: number) => Challenge }
const made = (maker: Maker, seed: string): Step => ({ key: seed, make: (again) => MAKERS[maker](`${seed}:${again}`) })
const reorder = (c: Challenge, seed: string): Challenge => (c.type === 'quiz' ? { ...c, options: shuffle(c.options, makeRng(seed)) } : c)

function toSteps(step: RawStep, skill: Skill, seed: string): Step[] {
  if (typeof step === 'string') {
    if (step.startsWith('drill:')) { const d = DRILLS.find((x) => x.id === step.slice(6))!; return [{ key: seed, make: (again) => reorder(d, `${seed}:${again}`) }] }
    const [maker, times] = step.split('*')
    return Array.from({ length: Number(times ?? 1) }, (_, i) => made(maker as Maker, `${seed}:${i}`))
  }
  if ('say' in step) return [step]
  const c: Challenge = { id: seed, skill, type: 'quiz', title: '', prompt: step.ask, view: emptyView(), bare: step.bare, show: step.tiles ? parseTiles(step.tiles) : undefined, options: step.a.map(([label, why], i) => ({ label, why, correct: !i })) }
  return [{ key: seed, make: (again) => reorder(c, `${seed}:${again}`) }]
}
/** A new seed gives new tiles and a new order, so a replay is never the same quiz twice. */
export function buildLesson(l: LessonInfo, seed: string): Step[] {
  const rng = makeRng(`${seed}:mix`)
  if (l.legend) return shuffle(l.section.legend, rng).map((m, i) => made(m, `${seed}:${i}`))
  const steps = l.section.lessons[l.number - 1].steps.flatMap((s, i) => toSteps(s, l.section.skill, `${seed}:${i}`))
  // Later sections keep bringing the earlier ones back.
  const before = SECTIONS.slice(0, l.at)
  const review = before.length ? Array.from({ length: REVIEW }, (_, i) => made(pick(pick(before, rng).review, rng), `${seed}:r${i}`)) : []
  return [...steps, ...review]
}
export const buildDailySteps = (day: string): Step[] => buildDaily(day, dayNumber(day)).steps.map((c) => ({ key: c.id, make: () => c }))
/** Eight questions from everything opened so far, half of them on the weakest skill. */
export function buildMix(marks: Marks, weakest: Skill | null, seed: string): Step[] {
  const rng = makeRng(`${seed}:mix`)
  const open = SECTIONS.filter((_, i) => !i || sectionState(marks, SECTIONS[i - 1]).passed)
  const weak = open.filter((s) => s.skill === weakest)
  return shuffle(Array.from({ length: 8 }, (_, i) => pick(pick(i < 4 && weak.length ? weak : open, rng).review, rng)), rng).map((m, i) => made(m, `${seed}:${i}`))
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
export function skillNow(list: number[] | undefined): { now: number | null; was: number | null } {
  if (!list?.length) return { now: null, was: null }
  const before = list.slice(0, -RECENT)
  return { now: mean(list.slice(-RECENT)), was: before.length >= 4 ? mean(before) : null }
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
