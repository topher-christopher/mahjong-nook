import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { COACHES, coachById, type CoachId } from './config/coaches'
import { FREE_REVIEWS_PER_DAY } from './config/pricing'
import { TILE_SETS } from './config/tileSets'
import { addDays, dateKey } from './engine/calendar'
import type { Skill } from './engine/challenge'
import { chooseGoal, type Difficulty, type GameState } from './engine/game'
import { GOALS_AFTER } from './engine/goals'
import { lessonsDone } from './engine/path'
import { freshDay, fromV1, ownsSet, type Rewards } from './engine/progress'
import { TESTER } from './platform/tester'

export interface Settings { wheels: boolean; labels: boolean; shorthand: boolean; sound: boolean; blanks: number; difficulty: Difficulty; goals: boolean }

/** A lesson left halfway. Its questions are rebuilt from the seed, so only the place and the score are kept. */
export interface OpenLesson { seed: string; day: string; steps: number; at: number; queue: [step: number, again: number][]; tally: Tally; seconds: number }
export interface Tally { right: number; run: number; best: number; chombos: number; answers: [Skill, number][] }
/** The hand of a coached-game lesson, kept apart from Free Play. */
export interface LessonHand { id: string; game: GameState; hints: number; seconds: number }

interface Saved extends Rewards {
  open: Record<string, OpenLesson>; hand: LessonHand | null
  coach: CoachId; pro: boolean
  /** The tile design chosen for the table and lessons. Read it through `inPlay`. */
  tileSet: string
  /** Coaches unlocked before the rules for it changed. */
  met: CoachId[]
  hands: { played: number; won: number }; reviews: { day: string; used: number }; handNo: number
  /** Free Play wins and accepted stretch goals, by card hand id. */
  wins: Record<string, number>; tried: Record<string, number>; counted: { seed: string; won: boolean }
  settings: Settings; game: GameState | null
  tester: { pro: boolean; coaches: boolean; goals: boolean; dayOffset: number }
}
interface Actions {
  set: (patch: Partial<Saved>) => void
  setting: (patch: Partial<Settings>) => void
  setTester: (patch: Partial<Saved['tester']>) => void
  history: GameState[]
  reset: () => void
  /** Sets, switches or drops (null) the goal for the hand in play. */
  pickGoal: (hand: string | null) => void
}
const fresh: Saved = {
  coach: 'magoo', pro: false, tileSet: TILE_SETS[0].id, met: [], marks: {}, days: {}, tiles: 0, skills: {}, today: freshDay(''), dailyDay: '', totals: { seconds: 0, right: 0 }, open: {}, hand: null, hands: { played: 0, won: 0 }, reviews: { day: '', used: 0 }, handNo: 1, wins: {}, tried: {}, counted: { seed: '', won: false },
  settings: { wheels: true, labels: true, shorthand: false, sound: true, blanks: 0, difficulty: 'easy', goals: true }, game: null, tester: { pro: false, coaches: false, goals: false, dayOffset: 0 },
}
export const useStore = create<Saved & Actions>()(persist((set) => ({
  ...fresh, history: [],
  set: (patch) => set(patch),
  setting: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
  setTester: (patch) => set((s) => ({ tester: { ...s.tester, ...patch } })),
  reset: () => set({ ...fresh, history: [] }),
  pickGoal: (hand) => set((s) => {
    if (!s.game || s.game.phase === 'over') return s
    const tried = hand && hand !== s.game.goal ? { ...s.tried, [hand]: (s.tried[hand] ?? 0) + 1 } : s.tried
    return { game: chooseGoal(s.game, hand), tried }
  }),
}), { name: 'mahjong-nook', version: 2, partialize: ({ history: _h, ...rest }) => rest,
  migrate: (saved, version) => {
    if (version >= 2) return saved as Saved & Actions
    const { daily, drills, lessons: _l, checkins, knows: _k, ...rest } = saved as Record<string, never>
    return { ...(rest as object), ...fromV1({ daily, drills, checkins }) } as Saved & Actions
  },
  // Saves from before a setting existed pick up its default.
  merge: (saved, now) => { const old = saved as Partial<Saved> | undefined; return { ...now, ...old, settings: { ...now.settings, ...old?.settings }, tester: { ...now.tester, ...old?.tester } } },
}))

export const isPro = (s: Saved) => s.pro || (TESTER && s.tester.pro)
/** The design in play: the chosen one, as long as its set is finished. */
export const inPlay = (s: Saved) => (ownsSet(s.tiles, TILE_SETS.findIndex((t) => t.id === s.tileSet)) ? s.tileSet : TILE_SETS[0].id)
export const todayKey = (s: Saved) => addDays(dateKey(new Date()), TESTER ? s.tester.dayOffset : 0)
export const goalsReady = (s: Saved) => s.hands.played >= GOALS_AFTER || (TESTER && s.tester.goals)
export const statOf = (s: Saved, stat: 'lessons' | 'hands') => (stat === 'lessons' ? lessonsDone(s.marks) : s.hands.played)
export function coachUnlocked(s: Saved, id: CoachId) {
  const u = coachById(id).unlock
  return !u || s.met.includes(id) || (TESTER && s.tester.coaches) || statOf(s, u.stat) >= u.need
}
export const newlyUnlocked = (before: Saved, after: Saved) => COACHES.find((c) => !coachUnlocked(before, c.id) && coachUnlocked(after, c.id))
export const reviewsLeft = (s: Saved) => (isPro(s) ? Infinity : FREE_REVIEWS_PER_DAY - (s.reviews.day === todayKey(s) ? s.reviews.used : 0))
