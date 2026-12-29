/** One question format shared by lessons, drills, the daily deal and hand reviews. */
import type { Line } from './card'
import { listNames, tileName, type Kind } from './tiles'
import { winningLine, type CallMove, type PublicView } from './coach_scorer'
import { callLabel, judgeCall, judgeDiscard, judgePass, judgeTargets, lineName, type Verdict } from './judge'

export type Skill = 'tiles' | 'jokers' | 'card' | 'charleston' | 'discard' | 'calls' | 'dead'
export const SKILLS: Record<Skill, { name: string; tip: string }> = {
  tiles: { name: 'Knowing the Tiles', tip: 'Naming any tile at a glance and counting copies' },
  jokers: { name: 'Joker Rules', tip: 'Where jokers can and cannot go' },
  card: { name: 'Reading the Card', tip: 'Seeing which tiles a line is asking for' },
  charleston: { name: 'Charleston Passing', tip: 'Choosing three tiles that cost you nothing' },
  discard: { name: 'Discard Efficiency', tip: 'Throwing the tile that costs the least' },
  calls: { name: 'Calling', tip: 'Knowing when to take a discard and when to let it go' },
  dead: { name: 'Dead-Hand Radar', tip: 'Spotting hands that can no longer be finished' },
}

interface Base { id: string; skill: Skill; title: string; prompt: string; view: PublicView; takeaway?: string; free?: boolean; /** Stretch goal to judge against. */ goal?: string; /** Hides the corner labels, which would give the answer away. */ bare?: boolean }
export interface QuizOption { label: string; tiles?: Kind[]; /** Shows this card hand under the label. */ hand?: string; correct: boolean; why: string }
export type Challenge = Base & (
  | { type: 'pass'; blindAllowed: boolean }
  | { type: 'discard'; drawn?: Kind }
  | { type: 'call'; offered: Kind; from: number }
  | { type: 'target'; options: Line[]; /** Words before each hand's name, such as "Stay with". */ labels?: string[] }
  | { type: 'quiz'; options: QuizOption[]; showTable?: boolean; show?: Kind[]; showHand?: string }
  | { type: 'tap'; options: Kind[]; right: number[]; why: string }
  | { type: 'match'; pairs: [Kind, string][]; why: string }
)
export type Answer =
  | { type: 'pass'; own: Kind[]; blind: number }
  | { type: 'discard'; k: Kind }
  | { type: 'call'; move: CallMove }
  | { type: 'win' }
  | { type: 'target'; index: number }
  | { type: 'quiz'; index: number }
  | { type: 'tap'; picks: number[] }
  | { type: 'match'; misses: number }

/** A wrong answer in a lesson. "Okay" choices are still fine, just not the best one. */
export const isChombo = (v: Verdict) => v.grade === 'Mistake' || v.grade === 'Suboptimal'
/** The same line, read back from a saved accuracy: the lowest score that isn't a chombo is 71. */
export const countsAsRight = (accuracy: number) => accuracy > 70
const plain = (ok: boolean, chosen: string, best: string, why: string, accuracy = ok ? 100 : 0): Verdict =>
  ({ grade: ok ? 'Best' : 'Mistake', delta: ok ? 0 : 1, accuracy, chosen, best, bestKinds: [], why, keep: [], target: null, chosenTarget: null, dead: false, swing: 1 })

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
  if (c.type === 'tap' && a.type === 'tap') {
    const right = c.right.map((i) => c.options[i])
    const missed = c.right.filter((i) => !a.picks.includes(i)).map((i) => c.options[i])
    const extra = a.picks.filter((i) => !c.right.includes(i)).map((i) => c.options[i])
    const ok = !missed.length && !extra.length
    const slip = c.right.length === 1 && extra.length ? `That's the ${tileName(extra[0])}. ` : `${extra.length ? `${listNames(extra)} ${extra.length > 1 ? "don't" : "doesn't"} belong. ` : ''}${missed.length ? `You missed ${listNames(missed)}. ` : ''}`
    return plain(ok, listNames(a.picks.map((i) => c.options[i])), listNames(right), `${slip}${c.why}`)
  }
  if (c.type === 'match' && a.type === 'match') return plain(!a.misses, `${a.misses} missed`, 'All matched', a.misses ? `All matched, with ${a.misses} ${a.misses === 1 ? 'mix-up' : 'mix-ups'} on the way. ${c.why}` : c.why, Math.max(0, 100 - 30 * a.misses))
  throw new Error('Answer does not fit the question')
}
