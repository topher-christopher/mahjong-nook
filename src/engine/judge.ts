/** Turns coach scores into a grade and a plain-English reason. Every number quoted comes from the scorer. */
import { describeLine, handById, type Line } from './card'
import { FLOWER, JOKER, copiesOf, countKinds, joinWords, listNames, plural, tileName, type Kind } from './tiles'
import {
  Table, WEIGHTS, accuracyOf, afterSwap, deltaOf, distinctHands, gradeFor, jokerSwaps, liveGoal, lookGain, passKey, rankCalls, rankDiscards, rankPasses, usedTiles,
  type CallMove, type Grade, type LineEval, type Position, type PublicView, type Slot,
} from './coach_scorer'

export interface Verdict {
  grade: Grade
  delta: number
  accuracy: number
  /** What the player did and what the coach would do. */
  chosen: string
  best: string
  bestKinds: Kind[]
  /** One or two sentences. */
  why: string
  /** Tiles the coach wants kept, for highlighting. */
  keep: Kind[]
  /** Hand the coach is aiming at after the best move, and after the chosen one. */
  target: string | null
  chosenTarget: string | null
  dead: boolean
  /** How far ahead the best move was; big gaps make good review moments. */
  swing: number
  /** The stretch goal this was judged against, if any. */
  goal?: string
}

export const lineName = (e: { line: Line }) => describeLine(e.line)
export const awayText = (n: number) => (n === 0 ? 'Mahjong' : `${n} away`)
/** What a line still needs, split by whether a joker may stand in. */
export function needText(line: Line, slots: Slot[][]): { real: string; any: string } {
  const left = (joker: boolean) => listNames(line.groups.flatMap((g, i) => (g.joker === joker ? g.kinds.filter((_, j) => slots[i][j] === 'need') : [])).sort((a, b) => a - b))
  return { real: left(false), any: left(true) }
}
/** Distinct hands within two tiles of your best one. */
export const inReach = (pos: Position) => distinctHands(pos.lines, 18).filter((e) => e.need <= (pos.best?.need ?? 0) + 2)
const jokerGroups = (e: LineEval) => e.line.flexible.length
const the = (k: Kind) => `the ${tileName(k)}`
const cap = (s: string) => s[0].toUpperCase() + s.slice(1)
const s = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

function keepList(pos: Position, rack: Kind[], gone: Kind[]): Kind[] {
  if (!pos.best) return []
  const counts = countKinds(rack)
  for (const k of gone) counts[k]--
  const used = usedTiles(pos.best.line, counts)
  return used.flatMap((n, k) => Array<Kind>(n).fill(k))
}

const base = (delta: number, dead: boolean) => {
  const grade = gradeFor(delta, dead)
  return { delta: dead ? 1 : delta, grade, accuracy: dead ? 0 : accuracyOf(delta), dead }
}

/** Changing your mind is never punished: a move that gives up the goal is judged by the whole card. */
const letGo = (goal: string, v: Verdict): Verdict => ({ ...v, why: `That lets ${handById(goal).name} go, so this is judged by your closest hand. ${v.why}` })

/* ---------- Discard ---------- */

export function judgeDiscard(view: PublicView, k: Kind, wanted?: string | null): Verdict {
  const goal = liveGoal(view, wanted)
  const table = new Table(view, undefined, goal)
  const before = table.position()
  const ranked = rankDiscards(view, table)
  const best = ranked[0]
  const mine = ranked.find((r) => r.move === k)!
  if (goal && !mine.pos.best) return letGo(goal, judgeDiscard(view, k))
  const dead = !mine.pos.best && !!best.pos.best
  const b = base(deltaOf(best.score, mine.score), dead)
  return {
    ...b, goal, chosen: `Discard ${tileName(k)}`, best: `Discard ${tileName(best.move)}`, bestKinds: [best.move],
    why: discardWhy(), keep: keepList(best.pos, view.rack, [best.move]),
    target: best.pos.best?.line.hand.id ?? null, chosenTarget: mine.pos.best?.line.hand.id ?? null,
    swing: deltaOf(best.score, ranked[Math.min(ranked.length - 1, 2)].score),
  }

  function reason(m: Kind, pos: Position): string {
    const seen = table.seen[m]
    const facts = [pos.best && before.best && pos.best.need <= before.best.need ? `${lineName(pos.best)} doesn't need it` : `it costs the least of your ${s(view.rack.length, 'tile')}`]
    if (seen) facts.push(`${s(seen, 'cop').replace(/cop$/, 'copy').replace(/cops$/, 'copies')} of it ${seen === 1 ? 'is' : 'are'} already face up, so it's safer to throw`)
    return facts.join(', and ')
  }
  function discardWhy(): string {
    if (!best.pos.best) return 'No hand on the card can be finished from here, so play safe and throw tiles opponents can already see.'
    if (dead) return `Throwing ${the(k)} leaves no hand you can finish. ${cap(the(best.move))} keeps ${lineName(best.pos.best)} alive, ${awayText(best.pos.best.need)}.`
    if (b.grade === 'Best' || b.grade === 'Strong') {
      const e = mine.pos.best!
      const backups = inReach(mine.pos).length - 1
      return `${cap(reason(k, mine.pos))}. You're ${awayText(e.need)}${/doesn't need it/.test(reason(k, mine.pos)) ? '' : ` from ${lineName(e)}`}${backups > 0 ? ` with ${s(backups, 'backup hand')} in reach` : ''}.`
    }
    const was = best.pos.best, now = mine.pos.at(was.line)
    let cost: string
    if (k === JOKER) cost = `Jokers fill any group of three or more, so throwing one takes ${lineName(was)} from ${awayText(was.need)} to ${awayText(now?.need ?? was.need + 1)}.`
    else if (now && now.need > was.need) cost = `${lineName(was)} needs ${the(k)}, so you slip from ${awayText(was.need)} to ${awayText(now.need)}.`
    else if (!now) cost = `Throwing ${the(k)} rules out ${lineName(was)}, ${goal ? 'your closest way to the goal' : 'your closest hand'}.`
    else if (table.dangerOf(k) > table.dangerOf(best.move) + 0.15) cost = `${cap(the(k))} fits what an opponent has face up, so it may help them.`
    else if (goal) cost = `Throwing ${the(k)} makes ${lineName(was)} harder to finish.`
    else cost = `Throwing ${the(k)} leaves you ${s(inReach(mine.pos).length, 'hand')} in reach instead of ${inReach(best.pos).length}.`
    return `${cost} Better: ${the(best.move)}, because ${reason(best.move, best.pos)}.`
  }
}

/* ---------- Charleston ---------- */

export function judgePass(view: PublicView, own: Kind[], blind = 0, blindAllowed = blind > 0, wanted?: string | null): Verdict {
  const goal = liveGoal(view, wanted)
  const table = new Table(view, undefined, goal)
  const gain = lookGain(table)
  const options = (blindAllowed ? [0, 1, 2, 3] : [0]).map((bl) => {
    const list = rankPasses(view, 3 - bl, table)
    return { blind: bl, list, score: (list[0]?.score ?? -99) + gain * (3 - bl) }
  }).sort((a, b) => b.score - a.score)
  const best = options[0].list[0]
  const mineList = blindAllowed ? options.find((o) => o.blind === blind)!.list : options[0].list
  const mine = mineList.find((r) => passKey(r.move) === passKey(own)) ?? mineList[mineList.length - 1]
  if (goal && !mine.pos.best) return letGo(goal, judgePass(view, own, blind, blindAllowed))
  const mineScore = mine.score + gain * (3 - blind)
  const dead = !mine.pos.best && !!best.pos.best
  const b = base(deltaOf(options[0].score, mineScore), dead)
  const label = (kinds: Kind[], bl: number) => `Pass ${[kinds.length ? listNames(kinds) : '', bl ? `${bl} blind` : ''].filter(Boolean).join(' + ')}`
  const reach = inReach(best.pos)
  const names = reach.slice(0, 2).map((e) => lineName(e))
  const good = b.grade === 'Best' || b.grade === 'Strong'
  const keeps = goal
    ? `keeps ${lineName(best.pos.best!)} ${awayText(best.pos.best!.need)}, with ${s(jokerGroups(best.pos.best!), 'joker-friendly group')}`
    : best.pos.best
    ? `keeps ${s(reach.length, 'hand')} in reach (${joinWords(names)}), with ${s(jokerGroups(best.pos.best), 'joker-friendly group')} in the closest one`
    : 'keeps your options open'
  const lost = best.pos.best && mine.pos.at(best.pos.best.line)
  const slip = best.pos.best && lost && lost.need > best.pos.best.need
    ? `That pass takes ${lineName(best.pos.best)} from ${awayText(best.pos.best.need)} to ${awayText(lost.need)}. `
    : best.pos.best && !lost ? `That pass gives up on ${lineName(best.pos.best)}, ${goal ? 'your closest way to the goal' : 'your closest hand'}. ` : ''
  const blindNote = !blindAllowed ? '' : options[0].blind
    ? ` Your own tiles are worth more than a peek, so send ${options[0].blind} blind.`
    : ' You can spare three of your own, so look at everything coming in.'
  return {
    ...b, goal, chosen: label(own, blind), best: label(best.move, options[0].blind), bestKinds: best.move,
    why: good ? `Good pass. It ${keeps}.${blindNote}` : `${slip}Better: ${best.move.length ? `pass ${listNames(best.move)}` : 'pass blind'}. That ${keeps}.${blindNote}`,
    keep: keepList(best.pos, view.rack, best.move), target: best.pos.best?.line.hand.id ?? null, chosenTarget: mine.pos.best?.line.hand.id ?? null,
    swing: deltaOf(best.score, mineList[Math.min(mineList.length - 1, 12)].score),
  }
}

/* ---------- Calls ---------- */

const GROUP_NAMES: Record<number, string> = { 3: 'pung', 4: 'kong', 5: 'quint', 6: 'sextet' }
export const groupName = (size: number) => GROUP_NAMES[size] ?? `group of ${size}`
export const callLabel = (m: CallMove, k: Kind) => (m.type === 'pass' ? 'Let it go' : `Call ${tileName(k)} for a ${groupName(m.option.size)}`)

export function judgeCall(view: PublicView, k: Kind, move: CallMove, wanted?: string | null): Verdict {
  const goal = liveGoal(view, wanted)
  const ranked = rankCalls(view, k, goal)
  const best = ranked[0]
  const same = (m: CallMove) => m.type === move.type && (m.type === 'pass' || (move.type === 'call' && m.option.size === move.option.size))
  const mine = ranked.find((r) => same(r.move))!
  if (goal && !mine.pos.best) return letGo(goal, judgeCall(view, k, move))
  const stay = ranked.find((r) => r.move.type === 'pass')!
  const dead = move.type === 'call' && !mine.pos.best && !!stay.pos.best
  const b = base(deltaOf(best.score, mine.score), dead)
  const good = b.grade === 'Best' || b.grade === 'Strong'
  return {
    ...b, goal, chosen: callLabel(move, k), best: callLabel(best.move, k), bestKinds: best.move.type === 'call' ? [k] : [],
    why: why(), keep: keepList(best.pos, view.rack, []), target: best.pos.best?.line.hand.id ?? null, chosenTarget: mine.pos.best?.line.hand.id ?? null,
    swing: deltaOf(best.score, ranked[ranked.length - 1].score),
  }

  function why(): string {
    const call = ranked.find((r) => r.move.type === 'call' && (move.type === 'pass' || same(r.move)))
    if (dead) return `No hand on the card fits a face-up ${groupName((move as { option: { size: number } }).option.size)} of ${plural(k)} from here. That's a dead hand: once exposed, it can't be taken back.`
    if (!stay.pos.best) return 'Your hand was already out of options, so this choice changes little.'
    const stayName = lineName(stay.pos.best)
    if (best.move.type === 'call') {
      const e = best.pos.best!
      const line = `Calling makes a ${groupName(best.move.option.size)} of ${plural(k)} and leaves ${lineName(e)} ${awayText(e.need)}`
      return good && move.type === 'call' ? `${line}, and you skip the wait for a draw.` : `${line}. ${move.type === 'pass' ? `Waiting keeps you ${awayText(stay.pos.best.need)}.` : `That group size fits the card better.`}`
    }
    const e = call?.pos.best
    if (stay.pos.best.line.hand.concealed) return `${stayName} is a concealed hand. Exposing anything rules it out, so let this one go unless it's your winning tile.`
    if (!e && goal) return `A face-up group of ${plural(k)} doesn't fit ${stayName}, so calling would give up your goal.`
    if (!e) return `No hand on the card fits a face-up group of ${plural(k)} from here, so calling would leave you with a dead hand.`
    const singles = e.pairNeed ? `, including ${s(e.pairNeed, 'tile')} jokers can't replace` : ''
    return `Calling locks in ${plural(k)} and leaves you ${awayText(e.need)} from ${lineName(e)}${singles}. Staying hidden keeps ${stayName} ${awayText(stay.pos.best.need)}${goal ? '' : ` with ${s(inReach(stay.pos).length, 'hand')} in reach`}.`
  }
}

/* ---------- Choosing a target ---------- */

export interface TargetOption { eval: LineEval; verdict: Verdict }
export function judgeTargets(view: PublicView, lines: Line[]): TargetOption[] {
  const table = new Table(view)
  const evals = lines.map((l) => {
    const p = table.lines.find((x) => x.line.key === l.key)
    return p ? table.evalLine(p, table.rack, table.seen) : null
  })
  const usable = evals.filter((e): e is LineEval => !!e)
  const best = usable.filter((e) => !e.dead).sort((a, b) => b.ev - a.ev)[0] ?? usable[0]
  return usable.map((e) => {
    const b = base(deltaOf(best.ev, e.ev), e.dead)
    const gone = e.missing.find((m) => !m.joker && m.live < m.n)
    const thin = [...e.missing].filter((m) => !m.joker).sort((a, c) => a.live - c.live)[0]
    const pairs = e.pairNeed ? `${s(e.pairNeed, 'tile')} jokers can't replace` : 'no pairs left to find'
    const why = e.dead
      ? gone
        ? `This hand is dead. It still needs ${gone.n === 1 ? 'a' : gone.n} natural ${tileName(gone.k)}, and ${gone.live === 0 ? 'every other copy is' : `only ${gone.live} is left; the rest are`} face up${gone.live === 0 ? ' or in your hand' : ''}.`
        : 'This hand is dead. Too many of its tiles are already face up.'
      : e === best
        ? `Closest and healthiest: ${awayText(e.need)}, with ${pairs}.`
        : `${cap(awayText(e.need))}, with ${pairs}${thin && thin.live <= 1 ? ` and only ${thin.live} live ${tileName(thin.k)}` : ''}. ${lineName(best)} is ${best.need < e.need ? `closer at ${awayText(best.need)}` : 'easier to finish'}.`
    return {
      eval: e,
      verdict: { ...b, chosen: lineName(e), best: lineName(best), bestKinds: [], why, keep: keepList({ best } as Position, view.rack, []), target: best.line.hand.id, chosenTarget: e.line.hand.id, swing: b.delta },
    }
  })
}

/** A joker swap you could make right now that clearly helps. */
export function missedSwap(view: PublicView, wanted?: string | null): string | null {
  const goal = liveGoal(view, wanted)
  const top = (v: PublicView) => rankDiscards(v, new Table(v, undefined, goal))[0]?.score ?? 0
  const now = top(view)
  for (const sw of jokerSwaps(view)) {
    if (top(afterSwap(view, sw)) - now > WEIGHTS.progress / 2)
      return `You could also have traded your ${tileName(sw.k)} for the joker in ${sw.seat === view.seat ? 'your own' : "an opponent's"} exposure.`
  }
  return null
}
export const copiesText = (k: Kind) => (k === FLOWER ? '8' : String(copiesOf(k)))
