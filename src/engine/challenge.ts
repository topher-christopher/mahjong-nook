/** One question format shared by drills, the daily, the weekly check-in and lesson quizzes. */
import type { Line } from './card'
import type { Kind } from './tiles'
import { winningLine, type CallMove, type PublicView } from './coach_scorer'
import { callLabel, judgeCall, judgeDiscard, judgePass, judgeTargets, lineName, type Verdict } from './judge'

export type Skill = 'charleston' | 'jokers' | 'dead' | 'discard'
export const SKILLS: Record<Skill, { name: string; tip: string }> = {
  charleston: { name: 'Charleston Passing', tip: 'Choosing three tiles that cost you nothing' },
  jokers: { name: 'Joker Rules', tip: 'Where jokers can and cannot go' },
  dead: { name: 'Dead-Hand Radar', tip: 'Spotting hands that can no longer be finished' },
  discard: { name: 'Discard Efficiency', tip: 'Throwing the tile that costs the least' },
}

interface Base { id: string; skill: Skill; title: string; prompt: string; view: PublicView; takeaway?: string; free?: boolean; /** Stretch goal to judge against. */ goal?: string }
export interface QuizOption { label: string; tiles?: Kind[]; correct: boolean; why: string }
export type Challenge = Base & (
  | { type: 'pass'; blindAllowed: boolean }
  | { type: 'discard'; drawn?: Kind }
  | { type: 'call'; offered: Kind; from: number }
  | { type: 'target'; options: Line[] }
  | { type: 'quiz'; options: QuizOption[]; showTable?: boolean }
)
export type Answer =
  | { type: 'pass'; own: Kind[]; blind: number }
  | { type: 'discard'; k: Kind }
  | { type: 'call'; move: CallMove }
  | { type: 'win' }
  | { type: 'target'; index: number }
  | { type: 'quiz'; index: number }

export function judge(c: Challenge, a: Answer): Verdict {
  if (c.type === 'pass' && a.type === 'pass') return judgePass(c.view, a.own, a.blind, c.blindAllowed, c.goal)
  if (c.type === 'discard' && a.type === 'discard') return judgeDiscard(c.view, a.k, c.goal)
  if (c.type === 'call' && (a.type === 'call' || a.type === 'win')) {
    const line = winningLine([...c.view.rack, c.offered], c.view.exposures[c.view.seat])
    if (line) {
      const won = a.type === 'win'
      const why = `That tile completes ${lineName({ line })}. ${line.hand.concealed ? 'Even a concealed hand may claim its last tile from a discard.' : 'Any hand may claim its last tile.'}`
      return {
        grade: won ? 'Best' : 'Mistake', delta: won ? 0 : 1, accuracy: won ? 100 : 0, chosen: a.type === 'win' ? 'Mahjong!' : callLabel(a.move, c.offered), best: 'Mahjong!', bestKinds: [c.offered],
        why: won ? why : `You had Mahjong! ${why}`, keep: c.view.rack, target: line.hand.id, chosenTarget: null, dead: false, swing: 1,
      }
    }
  }
  if (c.type === 'call' && a.type === 'call') return judgeCall(c.view, c.offered, a.move, c.goal)
  if (c.type === 'target' && a.type === 'target') return judgeTargets(c.view, c.options)[a.index].verdict
  if (c.type === 'quiz' && a.type === 'quiz') {
    const mine = c.options[a.index], right = c.options.find((o) => o.correct)!
    return {
      grade: mine.correct ? 'Best' : 'Mistake', delta: mine.correct ? 0 : 1, accuracy: mine.correct ? 100 : 0, chosen: mine.label, best: right.label, bestKinds: right.tiles ?? [],
      why: mine.correct ? mine.why : `${mine.why} ${right.why}`, keep: [], target: null, chosenTarget: null, dead: false, swing: 1,
    }
  }
  throw new Error('Answer does not fit the question')
}
