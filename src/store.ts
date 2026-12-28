import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { COACHES, coachById, type CoachId } from './config/coaches'
import { FREE_REVIEWS_PER_DAY } from './config/pricing'
import { addDays, dateKey } from './engine/calendar'
import type { Skill } from './engine/challenge'
import { chooseGoal, type Difficulty, type GameState } from './engine/game'
import { GOALS_AFTER } from './engine/goals'
import { TESTER } from './platform/tester'

export interface DailyResult { accuracy: number; pivots: number; dead: number }
export interface CheckInResult { accuracy: number; skills: Record<Skill, number> }
export interface Settings { wheels: boolean; labels: boolean; shorthand: boolean; sound: boolean; blanks: number; difficulty: Difficulty; goals: boolean }

interface Saved {
  coach: CoachId; pro: boolean
  /** Said "I already know how to play", so Home skips the basics. */
  knows: boolean
  daily: Record<string, DailyResult>; drills: Record<string, number>; lessons: Record<string, boolean>; checkins: Record<string, CheckInResult>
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
  coach: 'magoo', pro: false, knows: false, daily: {}, drills: {}, lessons: {}, checkins: {}, hands: { played: 0, won: 0 }, reviews: { day: '', used: 0 }, handNo: 1, wins: {}, tried: {}, counted: { seed: '', won: false },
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
}), { name: 'mahjong-nook', version: 1, partialize: ({ history: _h, ...rest }) => rest,
  // Saves from before a setting existed pick up its default.
  merge: (saved, now) => { const old = saved as Partial<Saved> | undefined; return { ...now, ...old, settings: { ...now.settings, ...old?.settings }, tester: { ...now.tester, ...old?.tester } } },
}))

export const isPro = (s: Saved) => s.pro || (TESTER && s.tester.pro)
export const todayKey = (s: Saved) => addDays(dateKey(new Date()), TESTER ? s.tester.dayOffset : 0)
export const goalsReady = (s: Saved) => s.hands.played >= GOALS_AFTER || (TESTER && s.tester.goals)
export const statOf = (s: Saved, stat: 'drills' | 'hands') => (stat === 'drills' ? Object.keys(s.drills).length : s.hands.played)
export function coachUnlocked(s: Saved, id: CoachId) {
  const u = coachById(id).unlock
  return !u || (TESTER && s.tester.coaches) || statOf(s, u.stat) >= u.need
}
export const newlyUnlocked = (before: Saved, after: Saved) => COACHES.find((c) => !coachUnlocked(before, c.id) && coachUnlocked(after, c.id))
export const reviewsLeft = (s: Saved) => (isPro(s) ? Infinity : FREE_REVIEWS_PER_DAY - (s.reviews.day === todayKey(s) ? s.reviews.used : 0))
