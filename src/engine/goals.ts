/** Hands won on the practice card, and the optional "stretch goals" that lead to new ones. */
import { CARD, describeLine, handById } from './card'
import { Table, distinctHands, liveGoal, type LineEval, type PublicView } from './coach_scorer'
import { makeRng } from './rng'

/** Finished Free Play hands before the coach starts suggesting goals. */
export const GOALS_AFTER = 10
/** A goal may start at most this many tiles behind your closest hand. */
export const MAX_STRETCH = 1
/** How often a deal that suits a goal comes with an offer. */
const OFFER_CHANCE = 0.5

export interface StretchOffer { hand: string; lineKey: string; name: string; closest: string; /** Tiles further away than your closest hand. */ further: number }
export interface HandRecord { wins: Record<string, number>; tried: Record<string, number> }

export const winCount = (wins: Record<string, number>) => CARD.hands.filter((h) => wins[h.id]).length

/**
 * A hand worth stretching for: alive, almost as close as your best one, and the one
 * you have won least, then tried least. Reads only what you can see.
 */
export function findStretch(view: PublicView, { wins, tried }: HandRecord): { goal: LineEval; closest: LineEval } | null {
  const table = new Table(view)
  const closest = table.position().best
  if (!closest) return null
  const live = table.lines.map((p) => table.evalLine(p, table.rack, table.seen)).filter((e) => !e.dead).sort((a, b) => b.ev - a.ev || (a.line.key < b.line.key ? -1 : 1))
  const near = distinctHands(live, CARD.hands.length).filter((e) => e.line.hand.id !== closest.line.hand.id && e.need <= closest.need + MAX_STRETCH)
  const seen = (r: Record<string, number>, e: LineEval) => r[e.line.hand.id] ?? 0
  const goal = near.sort((a, b) => seen(wins, a) - seen(wins, b) || seen(tried, a) - seen(tried, b) || b.ev - a.ev)[0]
  return goal ? { goal, closest } : null
}

/** The coach's suggestion for a fresh deal, or null. The same deal and record always give the same answer. */
export function stretchOffer(view: PublicView, record: HandRecord, seed: string, always = false): StretchOffer | null {
  if (!always && makeRng(`stretch:${seed}`)() >= OFFER_CHANCE) return null
  const found = findStretch(view, record)
  if (!found) return null
  const { goal, closest } = found
  return { hand: goal.line.hand.id, lineKey: goal.line.key, name: describeLine(goal.line), closest: describeLine(closest.line), further: Math.max(0, goal.need - closest.need) }
}

/** The hand that looks easiest to finish right now, whatever goal is set. */
export const coachPick = (view: PublicView): LineEval | null => new Table(view).position().best

export interface GoalStatus {
  id: string; name: string; best: LineEval | null
  /** The coach's pick when it is a different hand. */
  pick: LineEval | null
  /** Tiles the coach's pick is ahead by. */
  behind: number
}
/** Where a chosen goal stands now. `best` is null once it can't be finished. */
export function goalStatus(view: PublicView, goal: string | null | undefined): GoalStatus | null {
  if (!goal) return null
  const name = handById(goal).name
  const top = coachPick(view)
  const pick = top && top.line.hand.id !== goal ? top : null
  if (!liveGoal(view, goal)) return { id: goal, name, best: null, pick, behind: 0 }
  const best = new Table(view, undefined, goal).position().best!
  return { id: goal, name, best, pick, behind: pick ? Math.max(0, best.need - pick.need) : 0 }
}

export interface Progress extends HandRecord {
  hands: { played: number; won: number }
  /** The deal counted last, so undoing and finishing again never counts twice. */
  counted: { seed: string; won: boolean }
}
/** Counts a finished hand once. A win reached after an undo still counts as that deal's win. */
export function recordHand(p: Progress, seed: string, wonWith: string | null): Progress {
  const again = p.counted.seed === seed
  const newWin = !!wonWith && !(again && p.counted.won)
  return {
    ...p,
    hands: { played: p.hands.played + (again ? 0 : 1), won: p.hands.won + (newWin ? 1 : 0) },
    wins: newWin ? { ...p.wins, [wonWith!]: (p.wins[wonWith!] ?? 0) + 1 } : p.wins,
    counted: { seed, won: newWin || (again && p.counted.won) },
  }
}
