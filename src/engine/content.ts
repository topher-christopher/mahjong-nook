import drillsRaw from '../assets/data/drills_v1.json'
import lessonsRaw from '../assets/data/lessons_v1.json'
import { LINES, type Line } from './card'
import type { Challenge, QuizOption, Skill } from './challenge'
import { Table, type Exposure, type PublicView } from './coach_scorer'
import { parseTile, parseTiles } from './tiles'

interface RawOption { label: string; tiles?: string; correct?: boolean; why: string }
export interface RawDrill {
  id: string; skill: Skill; type: 'pass' | 'discard' | 'call' | 'target' | 'quiz'; title: string; prompt: string; takeaway: string; free?: boolean
  rack?: string; discards?: string; exposures?: string[]; blind?: boolean; showTable?: boolean; offered?: string; from?: number; targets?: string[]; options?: RawOption[]
  expect?: string; expectFrom?: string; expectBlind?: number; expectCall?: 'call' | 'pass' | 'win'
}
export const RAW_DRILLS = drillsRaw.drills as RawDrill[]

/** "B7x4j2" is a kong of 7 Bams that contains two jokers. */
export function parseExposures(text = ''): Exposure[] {
  return text.split(/\s+/).filter(Boolean).map((t) => {
    const m = /^(\w+)x(\d)j(\d)$/.exec(t)
    if (!m) throw new Error(`Bad exposure "${t}"`)
    return { k: parseTile(m[1]), size: Number(m[2]), jokers: Number(m[3]) }
  })
}
const option = (o: RawOption): QuizOption => ({ label: o.label, correct: !!o.correct, why: o.why, tiles: o.tiles ? parseTiles(o.tiles) : undefined })

/** The version of a hand that suits this rack best, even if it is dead. */
function closestLine(handId: string, view: PublicView): Line {
  const t = new Table(view)
  return LINES.filter((l) => l.hand.id === handId).map((l) => t.evalLine({ line: l, naturals: l.naturals, flexible: l.flexible }, t.rack, t.seen)).sort((a, b) => b.ev - a.ev)[0].line
}

export function toChallenge(d: RawDrill): Challenge {
  const view: PublicView = {
    seat: 0, rack: parseTiles(d.rack ?? ''), discards: parseTiles(d.discards ?? ''), exposures: [0, 1, 2, 3].map((s) => parseExposures(d.exposures?.[s])), wallCount: 70,
  }
  const base = { id: d.id, skill: d.skill, title: d.title, prompt: d.prompt, takeaway: d.takeaway, free: d.free, view }
  switch (d.type) {
    case 'pass': return { ...base, type: 'pass', blindAllowed: !!d.blind }
    case 'discard': return { ...base, type: 'discard' }
    case 'call': return { ...base, type: 'call', offered: parseTile(d.offered!), from: d.from ?? 1 }
    case 'target': return { ...base, type: 'target', options: d.targets!.map((id) => closestLine(id, view)) }
    case 'quiz': return { ...base, type: 'quiz', showTable: d.showTable, options: d.options!.map(option) }
  }
}
export const DRILLS: Challenge[] = RAW_DRILLS.map(toChallenge)

export type Pose = 'welcome' | 'thinking' | 'pointing' | 'impressed' | 'shrug' | 'celebrating'
export type LessonStep = { say: string; pose: Pose; tiles?: string; hand?: string } | { ask: string; tiles?: string; options: { label: string; correct: boolean; why: string }[] }
export interface Lesson { id: string; title: string; subtitle: string; steps: LessonStep[] }
export const LESSONS = lessonsRaw.lessons as Lesson[]
export const FREE_LESSONS = 4

export interface Progress { lessons: Record<string, boolean>; drills: Record<string, number>; checkins: Record<string, unknown> }
export interface NextUp { to: string; title: string; text: string; tile: string }
/** The one thing Home suggests besides the daily and a hand. Never a locked one. */
export function nextUp(p: Progress, pro: boolean, week: string): NextUp {
  const at = LESSONS.findIndex((l, i) => !p.lessons[l.id] && (pro || i < FREE_LESSONS))
  if (at >= 0) return { to: `lesson/${LESSONS[at].id}`, title: `Next lesson: ${LESSONS[at].title}`, text: `Lesson ${at + 1} of ${LESSONS.length}, about three minutes`, tile: 'flower' }
  if (!p.checkins[week] && (pro || !Object.keys(p.checkins).length)) return { to: 'checkin', title: 'Weekly Check-In', text: 'Ten quick questions that show what is sticking', tile: 'crak_5' }
  const drill = DRILLS.find((d) => p.drills[d.id] === undefined && (pro || d.free))
  if (drill) return { to: `drill/${drill.id}`, title: `Next drill: ${drill.title}`, text: 'One tricky moment, one decision', tile: 'crak_5' }
  return { to: 'learn/practice', title: 'Sharpen a skill', text: 'Replay any drill and beat your score', tile: 'crak_5' }
}
/** The free lessons a first-time player needs before the daily makes sense. Null once they are done. */
export function basicsLeft(p: Progress): { lesson: Lesson; number: number } | null {
  const i = LESSONS.findIndex((l, n) => n < FREE_LESSONS && !p.lessons[l.id])
  return i < 0 ? null : { lesson: LESSONS[i], number: i + 1 }
}
