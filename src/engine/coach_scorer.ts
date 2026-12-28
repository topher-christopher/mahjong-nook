/**
 * The coach. Pure maths, no network, no language model.
 *
 * It only ever receives a `PublicView`: your own rack, face-up exposures, face-up
 * discards and the wall count. The type has no field for hidden tiles, so the coach
 * cannot peek even by accident.
 *
 *   HandEV = w1·(14 − tiles still needed) + w2·liveCopies − w3·missing singles/pairs
 *            − joker shortfall − concealed cost + a small nudge for points
 *   MoveScore = best HandEV + w4·(backup hands sharing 6+ kept tiles) + depth + table safety
 *
 * With a stretch goal, only that hand's lines are scored. The rest of the card breaks ties.
 */
import { LINES, type Line } from './card'
import { BLANK, FLOWER, JOKER, KINDS, copiesOf, countKinds, type Kind } from './tiles'

export interface Exposure { k: Kind; size: number; jokers: number }
export interface PublicView {
  seat: number
  rack: Kind[]
  /** All four seats, indexed by seat number. */
  exposures: Exposure[][]
  discards: Kind[]
  wallCount: number
}

export const WEIGHTS = {
  progress: 10, live: 10, pairMissing: 2.5, jokerShort: 4, concealed: 3, points: 0.04,
  flexibility: 0.7, flexibilityCap: 6, depth: 0.12, seenSafety: 0.5, danger: 4, callCost: 2,
  /** Share of the closest hand's score that breaks ties under a stretch goal. Too small to change a grade. */
  goalTie: 0.03,
}
/** MoveScore points that count as a 100% swing. One tile of lost progress lands around 25%. */
export const GRADE_SPAN = 42

export type Grade = 'Best' | 'Strong' | 'Okay' | 'Suboptimal' | 'Mistake'
export function gradeFor(delta: number, illegalOrDead = false): Grade {
  if (illegalOrDead || delta > 0.3) return 'Mistake'
  return delta <= 0.02 ? 'Best' : delta <= 0.08 ? 'Strong' : delta <= 0.18 ? 'Okay' : 'Suboptimal'
}
export const deltaOf = (best: number, chosen: number) => Math.min(1, Math.max(0, (best - chosen) / GRADE_SPAN))
/** 100 for the best move, sliding down smoothly with the size of the miss. */
export const accuracyOf = (delta: number) => Math.round(100 * Math.max(0, 1 - Math.max(0, delta - 0.02) * 1.8))

export interface Missing { k: Kind; n: number; joker: boolean; live: number }
export interface LineEval {
  line: Line
  /** Tiles still needed (0 = Mahjong). */
  need: number
  pairNeed: number
  dead: boolean
  ev: number
  missing: Missing[]
}
export interface Position {
  score: number
  best: LineEval | null
  /** Live lines within reach of the best, strongest first. */
  lines: LineEval[]
  backups: number
  /** This position's view of any line; null when it is dead or ruled out. */
  at: (line: Line) => LineEval | null
}
/** Lines this far below the best never affect a score or a sentence. */
const CONTENDER_RANGE = 40

interface Prepared { line: Line; naturals: [Kind, number][]; flexible: [Kind, number][] }

/** Removes groups you have already exposed; null when the exposure rules the line out. */
export function fitExposures(line: Line, exposures: Exposure[]): Prepared | null {
  if (!exposures.length) return { line, naturals: line.naturals, flexible: line.flexible }
  if (line.hand.concealed) return null
  const flexible = [...line.flexible]
  for (const e of exposures) {
    const i = flexible.findIndex(([k, size]) => k === e.k && size === e.size)
    if (i < 0) return null
    flexible.splice(i, 1)
  }
  return { line, naturals: line.naturals, flexible }
}

const ALL: Prepared[] = LINES.map((line) => ({ line, naturals: line.naturals, flexible: line.flexible }))
/** Lines that use one tile in two groups need the careful count. */
const SHARED = new Set(LINES.filter((l) => l.naturals.some(([k]) => l.flexible.some(([f]) => f === k)) || new Set(l.flexible.map(([k]) => k)).size < l.flexible.length))

/** Exposures rarely change, so remember which lines still fit them. */
const fitCache = new Map<string, Prepared[]>()
function linesFor(exposures: Exposure[]): Prepared[] {
  if (!exposures.length) return ALL
  const key = exposures.map((e) => `${e.k}x${e.size}`).join()
  let fit = fitCache.get(key)
  if (!fit) {
    if (fitCache.size > 400) fitCache.clear()
    fit = LINES.flatMap((l) => fitExposures(l, exposures) ?? [])
    fitCache.set(key, fit)
  }
  return fit
}

export class Table {
  readonly lines: Prepared[]
  /** Every line your exposures allow, whatever the goal. */
  private readonly whole: Prepared[]
  readonly rack: number[]
  /** Face-up copies outside your own rack. */
  readonly seen: number[]
  readonly unseen: number
  private danger?: number[]

  constructor(readonly view: PublicView, exposures: Exposure[] = view.exposures[view.seat], readonly goal?: string) {
    this.whole = linesFor(exposures)
    this.lines = goal ? this.whole.filter((p) => p.line.hand.id === goal) : this.whole
    this.rack = countKinds(view.rack)
    this.seen = countKinds(view.discards)
    view.exposures.forEach((list, seat) => {
      for (const e of seat === view.seat ? exposures : list) {
        this.seen[e.k] += e.size - e.jokers
        this.seen[JOKER] += e.jokers
      }
    })
    let known = 0
    for (let k = 0; k < BLANK; k++) known += this.rack[k] + this.seen[k]
    this.unseen = Math.max(1, 152 - known)
  }

  evalLine(p: Prepared, rack: number[], seen: number[]): LineEval {
    const w = WEIGHTS
    const missing: Missing[] = []
    let pairNeed = 0, flexNeed = 0, liveSum = 0, liveParts = 0, dead = false, jokersRequired = 0
    const spare = new Map<Kind, number>()
    const live = (k: Kind) => Math.max(0, copiesOf(k) - rack[k] - seen[k])
    for (const [k, n] of p.naturals) {
      const have = Math.min(n, rack[k])
      spare.set(k, rack[k] - have)
      const d = n - have
      if (!d) continue
      const l = live(k)
      pairNeed += d
      if (l < d) dead = true
      liveSum += Math.min(1, l / (d * 2.5)); liveParts++
      missing.push({ k, n: d, joker: false, live: l })
    }
    const jokersLive = Math.max(0, 8 - rack[JOKER] - seen[JOKER])
    for (const [k, n] of p.flexible) {
      const have = Math.min(n, spare.get(k) ?? rack[k])
      spare.set(k, (spare.get(k) ?? rack[k]) - have)
      const d = n - have
      if (!d) continue
      const l = live(k)
      flexNeed += d
      jokersRequired += Math.max(0, d - l)
      liveSum += Math.min(1, (l + jokersLive * 0.35) / (d * 2)); liveParts++
      missing.push({ k, n: d, joker: true, live: l })
    }
    if (jokersRequired > rack[JOKER] + jokersLive) dead = true
    const need = pairNeed + Math.max(0, flexNeed - rack[JOKER])
    const short = Math.max(0, jokersRequired - rack[JOKER])
    const ev = w.progress * (14 - need) + w.live * (liveParts ? liveSum / liveParts : 1) - w.pairMissing * pairNeed
      - w.jokerShort * short - (p.line.hand.concealed ? w.concealed : 0) + w.points * p.line.hand.points
    return { line: p.line, need, pairNeed, dead, ev, missing }
  }

  private slowEv(p: Prepared, rack: number[], seen: number[]) { const e = this.evalLine(p, rack, seen); return e.dead ? NaN : e.ev }

  /** Same arithmetic as evalLine without building the details. NaN means dead. */
  private quickEv(p: Prepared, rack: number[], seen: number[], jokersLive: number): number {
    const w = WEIGHTS
    let pairNeed = 0, flexNeed = 0, liveSum = 0, liveParts = 0, required = 0
    for (const [k, n] of p.naturals) {
      const d = n - rack[k]
      if (d <= 0) continue
      const l = (k === FLOWER ? 8 : 4) - rack[k] - seen[k]
      if (l < d) return NaN
      pairNeed += d
      liveSum += Math.min(1, l / (d * 2.5)); liveParts++
    }
    for (const [k, n] of p.flexible) {
      const d = n - rack[k]
      if (d <= 0) continue
      const l = Math.max(0, (k === FLOWER ? 8 : 4) - rack[k] - seen[k])
      flexNeed += d
      if (d > l) required += d - l
      liveSum += Math.min(1, (l + jokersLive * 0.35) / (d * 2)); liveParts++
    }
    const jokers = rack[JOKER]
    if (required > jokers + jokersLive) return NaN
    const need = pairNeed + Math.max(0, flexNeed - jokers)
    return w.progress * (14 - need) + w.live * (liveParts ? liveSum / liveParts : 1) - w.pairMissing * pairNeed
      - w.jokerShort * Math.max(0, required - jokers) - (p.line.hand.concealed ? w.concealed : 0) + w.points * p.line.hand.points
  }

  /** Scores a set of tiles you would keep. `gone` are tiles leaving your hand. */
  position(rack: number[] = this.rack, gone: Kind[] = []): Position {
    let seen = this.seen
    if (gone.length) { seen = [...seen]; for (const k of gone) seen[k]++ }
    const at = (line: Line) => {
      const p = this.lines.find((x) => x.line.key === line.key)
      const e = p && this.evalLine(p, rack, seen)
      return e && !e.dead ? e : null
    }
    const jokersLive = Math.max(0, 8 - rack[JOKER] - seen[JOKER])
    const evOf = (p: Prepared) => (SHARED.has(p.line) ? this.slowEv(p, rack, seen) : this.quickEv(p, rack, seen, jokersLive))
    const highest = (list: number[]) => { let top = -Infinity; for (const v of list) if (v > top) top = v; return top }
    const evs = this.lines.map(evOf)
    const top1 = highest(evs)
    const evals: LineEval[] = []
    evs.forEach((v, i) => { if (v >= top1 - CONTENDER_RANGE) evals.push(this.evalLine(this.lines[i], rack, seen)) })
    evals.sort((a, b) => b.ev - a.ev || a.need - b.need || (a.line.key < b.line.key ? -1 : 1))
    const best = evals[0]
    if (!best) return { score: 0, best: null, lines: [], backups: 0, at }
    const kept = usedTiles(best.line, rack)
    let backups = 0
    for (let i = 1; i < evals.length && i < 60 && backups < WEIGHTS.flexibilityCap; i++) {
      if (evals[i].ev < best.ev - 32) break
      const other = usedTiles(evals[i].line, rack)
      let shared = Math.min(kept[JOKER], other[JOKER])
      for (let k = 0; k < JOKER; k++) shared += Math.min(kept[k], other[k])
      if (shared >= 6) backups++
    }
    // Depth rewards having a second plan: other hands, or other ways to make the same goal.
    const depth = (this.goal ? evals.slice(0, 6) : distinctHands(evals, 3)).reduce((s, e) => s + e.ev, 0) / (this.goal ? 6 : 3)
    const tie = this.goal ? WEIGHTS.goalTie * highest(this.whole.map(evOf)) : 0
    return { score: best.ev + WEIGHTS.flexibility * backups + WEIGHTS.depth * depth + tie, best, lines: evals, backups, at }
  }

  /** 0..1 for each tile: how well it fits hands that match opponents' face-up exposures. */
  dangerOf(k: Kind): number {
    if (!this.danger) {
      const d = new Array<number>(KINDS).fill(0)
      this.view.exposures.forEach((list, seat) => {
        if (seat === this.view.seat || !list.length) return
        const fits = linesFor(list)
        if (!fits.length) return
        const weight = Math.min(1, list.length / 2 + 0.1)
        const hits = new Array<number>(KINDS).fill(0)
        for (const p of fits) for (const x of new Set([...p.flexible, ...p.naturals].map(([x]) => x))) hits[x]++
        for (let x = 0; x < KINDS; x++) d[x] = Math.max(d[x], weight * (hits[x] / fits.length))
      })
      this.danger = d
    }
    return this.danger[k]
  }

  /** Chance that one unseen tile helps your best hand or a close backup. */
  usefulChance(pos: Position): number {
    const wanted = new Set<Kind>()
    for (const e of distinctHands(pos.lines, 3)) if (pos.best && e.ev > pos.best.ev - 12) for (const m of e.missing) wanted.add(m.k)
    let live = Math.max(0, 8 - this.rack[JOKER] - this.seen[JOKER])
    for (const k of wanted) live += Math.max(0, copiesOf(k) - this.rack[k] - this.seen[k])
    return Math.min(0.6, live / this.unseen)
  }
}

/** Rack tiles a line actually uses, jokers included. */
export function usedTiles(line: Line, rack: number[]): number[] {
  const used = new Array<number>(KINDS).fill(0)
  let jokerSlots = 0
  for (const [k, n] of line.naturals) used[k] = Math.min(n, rack[k])
  for (const [k, n] of line.flexible) {
    const take = Math.min(n, rack[k] - used[k])
    used[k] += take
    jokerSlots += n - take
  }
  used[JOKER] = Math.min(rack[JOKER], jokerSlots)
  return used
}

/** For each tile of a line: you have it, a joker of yours covers it, or you still need it. */
export type Slot = 'have' | 'joker' | 'need'
export function fillLine(line: Line, view: PublicView): Slot[][] {
  const rack = countKinds(view.rack)
  const down = [...view.exposures[view.seat]]
  const out: Slot[][] = line.groups.map((g) => g.kinds.map(() => 'need'))
  const exposed = line.groups.map((g, i) => {
    const at = g.joker ? down.findIndex((e) => e.k === g.kinds[0] && e.size === g.kinds.length) : -1
    if (at < 0) return false
    const [e] = down.splice(at, 1)
    out[i] = g.kinds.map((_, j) => (j < e.size - e.jokers ? 'have' : 'joker'))
    return true
  })
  // Same order as evalLine: pairs and singles take your real tiles first, then the bigger groups, then jokers.
  const fill = (joker: boolean, slot: Slot, of: (k: Kind) => Kind) => line.groups.forEach((g, i) => {
    if (g.joker === joker && !exposed[i]) g.kinds.forEach((k, j) => { if (out[i][j] === 'need' && rack[of(k)] > 0) { rack[of(k)]--; out[i][j] = slot } })
  })
  fill(false, 'have', (k) => k); fill(true, 'have', (k) => k); fill(true, 'joker', () => JOKER)
  return out
}

export function distinctHands(lines: LineEval[], n: number): LineEval[] {
  const out: LineEval[] = []
  for (const e of lines) {
    if (out.some((o) => o.line.hand.id === e.line.hand.id)) continue
    out.push(e)
    if (out.length === n) break
  }
  return out
}

const without = (rack: number[], kinds: Kind[]) => { const r = [...rack]; for (const k of kinds) r[k]--; return r }

export interface Ranked<M> { move: M; score: number; pos: Position }
const byScore = <M,>(a: Ranked<M>, b: Ranked<M>) => b.score - a.score

/* ---------- Discards ---------- */

export function rankDiscards(view: PublicView, table = new Table(view)): Ranked<Kind>[] {
  const out: Ranked<Kind>[] = []
  for (let k = 0; k < KINDS; k++) {
    if (!table.rack[k]) continue
    const pos = table.position(without(table.rack, [k]), k === BLANK ? [] : [k])
    const safety = WEIGHTS.seenSafety * Math.min(3, table.seen[k]) - WEIGHTS.danger * table.dangerOf(k)
    // A blank can be traded for any discard, so it is worth about half a tile of progress.
    out.push({ move: k, score: pos.score + safety - (k === BLANK ? 6 : 0), pos })
  }
  return out.sort(byScore)
}

/* ---------- Charleston ---------- */

export const canPass = (k: Kind) => k !== JOKER && k !== BLANK

/** Every distinct way to choose `n` passable tiles. */
export function passChoices(rack: number[], n: number): Kind[][] {
  const out: Kind[][] = []
  const walk = (from: Kind, left: number, acc: Kind[]) => {
    if (!left) { out.push(acc); return }
    for (let k = from; k <= FLOWER; k++) {
      const used = acc.filter((x) => x === k).length
      if (rack[k] > used) walk(k, left - 1, [...acc, k])
    }
  }
  walk(0, n, [])
  return out
}
export const passKey = (kinds: Kind[]) => [...kinds].sort((a, b) => a - b).join(',')

export function rankPasses(view: PublicView, n = 3, table = new Table(view)): Ranked<Kind[]>[] {
  return passChoices(table.rack, n)
    .map((move) => { const pos = table.position(without(table.rack, move), move); return { move, score: pos.score, pos } })
    .sort(byScore)
}

export interface BlindChoice { own: Kind[]; blind: number }
/**
 * How many tiles to forward unseen. Every tile you look at has some chance of helping,
 * so blind passing only wins when your own tiles are worth more than that chance.
 */
export function rankBlind(view: PublicView, table = new Table(view)): Ranked<BlindChoice>[] {
  const gain = lookGain(table)
  return [0, 1, 2, 3].map((blind) => {
    const best = rankPasses(view, 3 - blind, table)[0]
    return { move: { own: best?.move ?? [], blind }, score: (best?.score ?? -99) + gain * (3 - blind), pos: best?.pos ?? table.position() }
  }).sort(byScore)
}
/** Value of looking at one incoming Charleston tile. Passed tiles are usually others' leftovers. */
export const lookGain = (table: Table) => WEIGHTS.progress * 0.55 * table.usefulChance(table.position())

/* ---------- Calls ---------- */

export interface CallOption { size: number; naturals: number; jokers: number }

/** Legal exposures for a discard. Pairs and singles are never callable except to win. */
export function callOptions(rackKinds: Kind[], k: Kind): CallOption[] {
  if (k === JOKER || k === BLANK) return []
  const r = countKinds(rackKinds)
  const out: CallOption[] = []
  for (let size = 3; size <= 6; size++) {
    const naturals = Math.min(r[k], size - 1)
    const jokers = size - 1 - naturals
    if (jokers <= r[JOKER]) out.push({ size, naturals, jokers })
  }
  return out
}

export type CallMove = { type: 'pass' } | { type: 'call'; option: CallOption }
export interface CallRanked extends Ranked<CallMove> { discard?: Kind }
export function afterCall(view: PublicView, k: Kind, option: CallOption): PublicView {
  const rack = [...view.rack]
  const drop = (kind: Kind, n: number) => { while (n-- > 0) rack.splice(rack.indexOf(kind), 1) }
  drop(k, option.naturals); drop(JOKER, option.jokers)
  const exposures = view.exposures.map((e, s) => (s === view.seat ? [...e, { k, size: option.size, jokers: option.jokers }] : e))
  // The called tile leaves the discards and becomes part of the exposure.
  const discards = [...view.discards]
  const at = discards.lastIndexOf(k)
  if (at >= 0) discards.splice(at, 1)
  return { ...view, rack, exposures, discards }
}

/** `view.discards` must already include the tile on offer. */
export function rankCalls(view: PublicView, k: Kind, goal?: string): CallRanked[] {
  const table = new Table(view, undefined, goal)
  const stay = table.position()
  const out: CallRanked[] = [{ move: { type: 'pass' }, score: stay.score + WEIGHTS.progress * table.usefulChance(stay), pos: stay }]
  for (const option of callOptions(view.rack, k)) {
    const next = afterCall(view, k, option)
    const after = rankDiscards(next, new Table(next, undefined, goal))[0]
    out.push({ move: { type: 'call', option }, score: after?.pos.best ? after.score - WEIGHTS.callCost : 0, pos: after?.pos ?? stay, discard: after?.move })
  }
  return out.sort(byScore)
}

/* ---------- Jokers ---------- */

export interface JokerSwap { seat: number; index: number; k: Kind }
export function jokerSwaps(view: Pick<PublicView, 'rack' | 'exposures'>): JokerSwap[] {
  const out: JokerSwap[] = []
  view.exposures.forEach((list, seat) => list.forEach((e, index) => { if (e.jokers > 0 && view.rack.includes(e.k)) out.push({ seat, index, k: e.k }) }))
  return out
}
export function afterSwap(view: PublicView, s: JokerSwap): PublicView {
  const rack = [...view.rack]
  rack[rack.indexOf(s.k)] = JOKER
  return { ...view, rack, exposures: view.exposures.map((l, seat) => (seat === s.seat ? l.map((e, i) => (i === s.index ? { ...e, jokers: e.jokers - 1 } : e)) : l)) }
}

/* ---------- Whole-hand questions ---------- */

/** The finished line if these tiles are Mahjong. */
export function winningLine(rackKinds: Kind[], exposures: Exposure[]): Line | null {
  if (rackKinds.length + exposures.reduce((s, e) => s + e.size, 0) !== 14) return null
  const rack = countKinds(rackKinds)
  if (rack[BLANK]) return null
  let found: Line | null = null
  for (const l of LINES) {
    const p = fitExposures(l, exposures)
    if (!p) continue
    const used = usedTiles({ ...l, flexible: p.flexible } as Line, rack)
    if (used.reduce((a, b) => a + b, 0) === rackKinds.length && (!found || l.hand.points > found.hand.points)) found = l
  }
  return found
}

/** The goal, while at least one way to make it is still alive. */
export function liveGoal(view: PublicView, goal: string | null | undefined): string | undefined {
  return goal && new Table(view, undefined, goal).position().best ? goal : undefined
}
/** True when no hand on the card can still be finished. */
export const isDead = (view: PublicView) => new Table(view).position().best === null
export const suggest = (view: PublicView, n = 3) => distinctHands(new Table(view).position().lines, n)
