/** Free Play: a full solo hand against three bots. Every function returns a new state, so undo is just the previous one. */
import type { Line } from './card'
import { BLANK, JOKER, buildDeck, sortTiles, tileName, type Kind, type Tile } from './tiles'
import {
  callOptions, canPass, jokerSwaps, rankBlind, rankCalls, rankDiscards, rankPasses, winningLine, Table, afterSwap,
  type CallMove, type CallOption, type Exposure, type JokerSwap, type PublicView,
} from './coach_scorer'
import { groupName, judgeCall, judgeDiscard, judgePass, missedSwap, type Verdict } from './judge'
import type { StretchOffer } from './goals'
import { makeRng, shuffle } from './rng'

export type Difficulty = 'easy' | 'medium' | 'hard'
export type Phase = 'charleston' | 'vote' | 'courtesy' | 'draw' | 'discard' | 'claim' | 'over'
export const YOU = 0
export const SEAT_NAMES = ['You', 'Right', 'Across', 'Left']
/** Offsets: right is the next seat, across is two, left is three. */
export const PASSES = [
  { name: 'First Right', to: 1, blind: false }, { name: 'First Across', to: 2, blind: false }, { name: 'First Left', to: 3, blind: true },
  { name: 'Second Left', to: 3, blind: false }, { name: 'Second Across', to: 2, blind: false }, { name: 'Second Right', to: 1, blind: true },
] as const

export interface ExposedGroup extends Exposure { tiles: Tile[] }
export interface Discarded { tile: Tile; seat: number }
export type MoveKind = 'pass' | 'discard' | 'call'
export interface MoveLog extends Verdict { kind: MoveKind; when: string; view: PublicView; offered?: Kind; pivot: boolean; note?: string }
export interface Result { type: 'win' | 'wall'; seat?: number; line?: Line; selfDrawn?: boolean }
export interface GameState {
  seed: string; difficulty: Difficulty; blanks: number
  wall: Tile[]; racks: Tile[][]; exposures: ExposedGroup[][]; discards: Discarded[]
  east: number; turn: number; phase: Phase
  /** Index into PASSES. */
  pass: number
  received: number[]; drawn: number | null
  claim: { discard: Discarded; canWin: boolean; options: CallOption[]; bots: BotClaim[] } | null
  result: Result | null; log: MoveLog[]; event: string; moves: number
  /** Hand the player chose to stretch for, and the one the coach suggests before the first pass. */
  goal?: string | null; offer?: StretchOffer | null
}
interface BotClaim { seat: number; win: boolean; option?: CallOption }

const kinds = (tiles: Tile[]) => tiles.map((t) => t.k)
const take = (tiles: Tile[], ids: number[]) => ids.map((id) => {
  const t = tiles.find((x) => x.id === id)
  if (!t) throw new Error('That tile is not in the rack')
  return t
})
const drop = (tiles: Tile[], ids: number[]) => tiles.filter((t) => !ids.includes(t.id))
const replace = <T,>(list: T[], i: number, v: T) => list.map((x, j) => (j === i ? v : x))

/** The only window onto the table for coach and bots alike. */
export function publicView(g: GameState, seat = YOU): PublicView {
  return {
    seat, rack: kinds(g.racks[seat]), exposures: g.exposures.map((l) => l.map(({ k, size, jokers }) => ({ k, size, jokers }))),
    discards: g.discards.map((d) => d.tile.k), wallCount: g.wall.length,
  }
}

export function newGame(o: { seed: string; difficulty?: Difficulty; blanks?: number; east?: number }): GameState {
  const rng = makeRng(`deal:${o.seed}`)
  const deck = shuffle(buildDeck(o.blanks ?? 0), rng)
  const east = o.east ?? Math.floor(rng() * 4)
  const racks = [0, 1, 2, 3].map((s) => deck.splice(0, s === east ? 14 : 13))
  racks[YOU] = sortTiles(racks[YOU])
  return {
    seed: o.seed, difficulty: o.difficulty ?? 'easy', blanks: o.blanks ?? 0, wall: deck, racks, exposures: [[], [], [], []], discards: [],
    east, turn: east, phase: 'charleston', pass: 0, received: [], drawn: null, claim: null, result: null, log: [], moves: 0,
    event: `${east === YOU ? 'You are' : `${SEAT_NAMES[east]} is`} East.`,
  }
}

/* ---------- Bots (same scorer, same public view, different steadiness) ---------- */

const NOISE: Record<Difficulty, number> = { easy: 16, medium: 6, hard: 0 }
const botRng = (g: GameState, seat: number) => makeRng(`${g.seed}:${g.moves}:${seat}:${g.wall.length}:${g.pass}`)
function wobble<M extends { score: number }>(g: GameState, seat: number, ranked: M[]): M {
  const n = NOISE[g.difficulty]
  if (!n) return ranked[0]
  const rng = botRng(g, seat)
  return ranked.map((r) => ({ r, s: r.score + rng() * n })).sort((a, b) => b.s - a.s)[0].r
}
function idsFor(rack: Tile[], want: Kind[]): number[] {
  const left = [...rack]
  return want.map((k) => { const i = left.findIndex((t) => t.k === k); return left.splice(i, 1)[0].id })
}

/* ---------- Charleston ---------- */

function log(g: GameState, kind: MoveKind, when: string, view: PublicView, v: Verdict, extra: Partial<MoveLog> = {}): MoveLog[] {
  // Once a hand is dead there is no right answer left, so nothing after that is graded.
  if (!v.target && !v.dead) return g.log
  const last = g.log[g.log.length - 1]
  const pivot = kind !== 'pass' && last?.goal === v.goal && !!last?.chosenTarget && !!v.chosenTarget && last.chosenTarget !== v.chosenTarget && (v.grade === 'Best' || v.grade === 'Strong')
  return [...g.log, { ...v, kind, when, view, pivot, ...extra }]
}

/**
 * Pass three tiles. `blind` tiles are forwarded from the incoming pass without being seen,
 * which is only legal on First Left and Second Right.
 */
export function passTiles(g: GameState, ids: number[], blind = 0): GameState {
  if (g.phase !== 'charleston') throw new Error('Not in the Charleston')
  const step = PASSES[g.pass]
  if (blind && !step.blind) throw new Error('Blind passing is only allowed on First Left and Second Right')
  if (blind < 0 || ids.length + blind !== 3 || new Set(ids).size !== ids.length) throw new Error('Pass exactly three tiles')
  const mine = take(g.racks[YOU], ids)
  if (mine.some((t) => !canPass(t.k))) throw new Error('Jokers and blanks cannot be passed')

  const own: Tile[][] = [mine], blinds = [blind]
  for (const seat of [1, 2, 3]) {
    const view = publicView(g, seat)
    // The seat across always looks, so there is always a real pile to start from.
    const b = step.blind && seat !== 2 && g.difficulty !== 'easy' ? rankBlind(view)[0].move.blind : 0
    own[seat] = take(g.racks[seat], idsFor(g.racks[seat], wobble(g, seat, rankPasses(view, 3 - b)).move))
    blinds[seat] = b
  }
  const piles: Tile[][] = [], incoming: Tile[][] = []
  let seat = [0, 1, 2, 3].find((s) => blinds[s] === 0)!
  piles[seat] = own[seat]
  for (let i = 0; i < 4; i++) {
    const to = (seat + step.to) % 4
    incoming[to] = piles[seat]
    if (!piles[to]) piles[to] = [...own[to], ...incoming[to].slice(0, blinds[to])]
    seat = to
    // Passing across splits the table into two pairs; hop to the other pair halfway.
    if (step.to === 2 && i === 1) { seat = (seat + 1) % 4; piles[seat] = own[seat] }
  }
  const racks = g.racks.map((r, s) => [...drop(r, own[s].map((t) => t.id)), ...incoming[s].slice(blinds[s])])
  const received = incoming[YOU].slice(blind).map((t) => t.id)
  racks[YOU] = sortTiles(racks[YOU])

  const view = publicView(g)
  const next = g.pass + 1
  const phase: Phase = next === 3 ? 'vote' : next === 6 ? 'courtesy' : 'charleston'
  return {
    ...g, racks, received, pass: next, phase, moves: g.moves + 1, offer: null,
    log: log(g, 'pass', step.name, view, judgePass(view, kinds(mine), blind, step.blind, g.goal)),
    event: `You received ${received.length ? kinds(incoming[YOU].slice(blind)).map(tileName).join(', ') : 'nothing new'}.`,
  }
}

/** After First Left anyone may stop the Charleston. Bots stop only when they are already close. */
export function voteSecond(g: GameState, go: boolean): GameState {
  if (g.phase !== 'vote') throw new Error('No vote is open')
  const stopper = go ? [1, 2, 3].find((s) => (new Table(publicView(g, s)).position().best?.need ?? 9) <= 3) : YOU
  if (stopper !== undefined) return { ...g, phase: 'courtesy', received: [], event: `${stopper === YOU ? 'You' : SEAT_NAMES[stopper]} stopped the Charleston. One optional courtesy pass across.` }
  return { ...g, phase: 'charleston', received: [], event: 'Everyone agreed to a second Charleston.' }
}

/** 0 to 3 tiles across. The smaller of the two offers is exchanged. */
export function courtesy(g: GameState, ids: number[]): GameState {
  if (g.phase !== 'courtesy') throw new Error('Not the courtesy pass')
  if (ids.length > 3) throw new Error('Pass at most three tiles')
  const mine = take(g.racks[YOU], ids)
  if (mine.some((t) => !canPass(t.k))) throw new Error('Jokers and blanks cannot be passed')
  const acrossView = publicView(g, 2)
  const need = new Table(acrossView).position().best?.need ?? 9
  const offer = need >= 7 ? 3 : need >= 5 ? 2 : need >= 4 ? 1 : 0
  const n = Math.min(offer, mine.length)
  const gives = mine.slice(0, n)
  const gets = n ? take(g.racks[2], idsFor(g.racks[2], rankPasses(acrossView, n)[0].move)) : []
  const racks = [...g.racks]
  racks[YOU] = sortTiles([...drop(racks[YOU], gives.map((t) => t.id)), ...gets])
  racks[2] = [...drop(racks[2], gets.map((t) => t.id)), ...gives]
  return {
    ...g, racks, received: gets.map((t) => t.id), phase: 'discard', turn: g.east, moves: g.moves + 1,
    event: `${n ? `Swapped ${n} across.` : 'No courtesy pass.'} ${g.east === YOU ? 'You are East, so discard first.' : `${SEAT_NAMES[g.east]} is East and discards first.`}`,
  }
}

/* ---------- Play ---------- */

const win = (g: GameState, seat: number, line: Line, selfDrawn: boolean): GameState => ({
  ...g, phase: 'over', claim: null, result: { type: 'win', seat, line, selfDrawn },
  event: seat === YOU ? `Mahjong! ${line.hand.name}.` : `${SEAT_NAMES[seat]} has Mahjong with ${line.hand.name}.`,
})

function placeDiscard(g: GameState, seat: number, id: number): GameState {
  const [tile] = take(g.racks[seat], [id])
  const discard = { tile, seat }
  const next: GameState = {
    ...g, racks: replace(g.racks, seat, drop(g.racks[seat], [id])), discards: [...g.discards, discard], drawn: null, received: [], moves: g.moves + 1,
    event: `${seat === YOU ? 'You discarded' : `${SEAT_NAMES[seat]} discarded`} ${tileName(tile.k)}.`,
  }
  return openClaims(next, discard)
}

function openClaims(g: GameState, discard: Discarded): GameState {
  const k = discard.tile.k
  const pass: GameState = { ...g, claim: null, phase: 'draw', turn: (discard.seat + 1) % 4 }
  if (k === JOKER || k === BLANK) return pass
  const bots: BotClaim[] = []
  let canWin = false, options: CallOption[] = []
  for (const step of [1, 2, 3]) {
    const seat = (discard.seat + step) % 4
    const rack = kinds(g.racks[seat])
    const wins = !!winningLine([...rack, k], g.exposures[seat])
    if (seat === YOU) { canWin = wins; options = callOptions(rack, k); continue }
    if (wins) { bots.push({ seat, win: true }); continue }
    if (!callOptions(rack, k).length) continue
    if (g.difficulty === 'easy' && botRng(g, seat)() < 0.5) continue
    const ranked = rankCalls(publicView(g, seat), k)
    if (ranked[0].move.type === 'call' && ranked[0].pos.best) bots.push({ seat, win: false, option: ranked[0].move.option })
  }
  const order = (seat: number) => (seat - discard.seat + 4) % 4
  const botWin = bots.find((b) => b.win)
  // Mahjong beats an exposure; otherwise the caller next in turn has priority.
  const youWin = canWin && (!botWin || order(YOU) < order(botWin.seat))
  const youCall = !botWin && options.length > 0 && !bots.some((b) => order(b.seat) < order(YOU))
  if (youWin || youCall) return { ...g, phase: 'claim', claim: { discard, canWin: youWin, options: youCall ? options : [], bots } }
  return resolveBots(pass, discard, bots)
}

function resolveBots(g: GameState, discard: Discarded, bots: BotClaim[]): GameState {
  const winner = bots.find((b) => b.win)
  if (winner) {
    const rack = [...g.racks[winner.seat], discard.tile]
    const line = winningLine(kinds(rack), g.exposures[winner.seat])!
    return win({ ...g, racks: replace(g.racks, winner.seat, rack), discards: g.discards.slice(0, -1) }, winner.seat, line, false)
  }
  const caller = bots[0]
  return caller ? expose(g, caller.seat, discard, caller.option!) : g
}

function expose(g: GameState, seat: number, discard: Discarded, option: CallOption): GameState {
  const k = discard.tile.k
  const rack = g.racks[seat]
  const used = take(rack, idsFor(rack, [...Array<Kind>(option.naturals).fill(k), ...Array<Kind>(option.jokers).fill(JOKER)]))
  const group: ExposedGroup = { k, size: option.size, jokers: option.jokers, tiles: [discard.tile, ...used] }
  return {
    ...g, claim: null, phase: 'discard', turn: seat, drawn: null, moves: g.moves + 1,
    racks: replace(g.racks, seat, drop(rack, used.map((t) => t.id))), discards: g.discards.filter((d) => d.tile.id !== discard.tile.id),
    exposures: replace(g.exposures, seat, [...g.exposures[seat], group]),
    event: `${seat === YOU ? 'You' : SEAT_NAMES[seat]} called ${tileName(k)} for a ${groupName(option.size)}.`,
  }
}

function swapJoker(g: GameState, seat: number, s: JokerSwap): GameState {
  const natural = g.racks[seat].find((t) => t.k === s.k)!
  const group = g.exposures[s.seat][s.index]
  const joker = group.tiles.find((t) => t.k === JOKER)!
  const next = { ...group, jokers: group.jokers - 1, tiles: group.tiles.map((t) => (t.id === joker.id ? natural : t)) }
  const rack = [...drop(g.racks[seat], [natural.id]), joker]
  return {
    ...g, racks: replace(g.racks, seat, seat === YOU ? sortTiles(rack) : rack), exposures: replace(g.exposures, s.seat, replace(g.exposures[s.seat], s.index, next)),
    moves: g.moves + 1, received: seat === YOU ? [joker.id] : g.received, event: `${seat === YOU ? 'You' : SEAT_NAMES[seat]} traded ${tileName(s.k)} for a joker.`,
  }
}

/** Runs one automatic step: a draw, or one bot's whole turn. No-op while waiting for you. */
export function advance(g: GameState): GameState {
  if (g.phase === 'draw') {
    if (!g.wall.length) return { ...g, phase: 'over', result: { type: 'wall' }, event: 'The wall is empty. Nobody wins this one.' }
    const [tile, ...wall] = g.wall
    return { ...g, wall, racks: replace(g.racks, g.turn, [...g.racks[g.turn], tile]), drawn: tile.id, received: [], phase: 'discard', event: g.turn === YOU ? `You drew ${tileName(tile.k)}.` : `${SEAT_NAMES[g.turn]} is thinking.` }
  }
  if (g.phase !== 'discard' || g.turn === YOU) return g
  const seat = g.turn
  let state = g
  for (let guard = 0; guard < 8; guard++) {
    const line = winningLine(kinds(state.racks[seat]), state.exposures[seat])
    if (line) return win(state, seat, line, true)
    const view = publicView(state, seat)
    const now = rankDiscards(view)[0].score
    const swap = state.difficulty === 'easy' && guard > 0 ? undefined : jokerSwaps(view).find((s) => rankDiscards(afterSwap(view, s))[0].score > now)
    if (!swap) break
    state = swapJoker(state, seat, swap)
  }
  const choice = wobble(state, seat, rankDiscards(publicView(state, seat)).filter((r, i) => i === 0 || r.move !== JOKER))
  return placeDiscard(state, seat, idsFor(state.racks[seat], [choice.move])[0])
}

/* ---------- Your moves ---------- */

const yourTurn = (g: GameState) => { if (g.phase !== 'discard' || g.turn !== YOU) throw new Error('Not your turn') }

export function discard(g: GameState, id: number): GameState {
  yourTurn(g)
  const [tile] = take(g.racks[YOU], [id])
  const view = publicView(g)
  const note = missedSwap(view, g.goal) ?? undefined
  return placeDiscard({ ...g, log: log(g, 'discard', `Discard ${g.log.filter((l) => l.kind === 'discard').length + 1}`, view, judgeDiscard(view, tile.k, g.goal), { note }) }, YOU, id)
}
export function answerClaim(g: GameState, move: CallMove): GameState {
  if (g.phase !== 'claim' || !g.claim) throw new Error('Nothing to call')
  const { discard: d, options, bots } = g.claim
  const view = publicView(g)
  const state = options.length ? { ...g, log: log(g, 'call', `${SEAT_NAMES[d.seat]}'s discard`, view, judgeCall(view, d.tile.k, move, g.goal), { offered: d.tile.k }) } : g
  if (move.type === 'pass') return resolveBots({ ...state, claim: null, phase: 'draw', turn: (d.seat + 1) % 4 }, d, bots)
  if (!options.some((o) => o.size === move.option.size)) throw new Error('That call is not legal')
  return expose(state, YOU, d, move.option)
}
export function declareMahjong(g: GameState): GameState {
  if (g.phase === 'claim' && g.claim?.canWin) {
    const rack = [...g.racks[YOU], g.claim.discard.tile]
    return win({ ...g, racks: replace(g.racks, YOU, sortTiles(rack)), discards: g.discards.slice(0, -1) }, YOU, winningLine(kinds(rack), g.exposures[YOU])!, false)
  }
  yourTurn(g)
  const line = winningLine(kinds(g.racks[YOU]), g.exposures[YOU])
  if (!line) throw new Error('Not Mahjong yet')
  return win(g, YOU, line, true)
}
export function takeJoker(g: GameState, s: JokerSwap): GameState { yourTurn(g); return swapJoker(g, YOU, s) }
/** House rule: on your turn a blank can be traded for any face-up discard except a joker. */
export function useBlank(g: GameState, discardId: number): GameState {
  yourTurn(g)
  const blank = g.racks[YOU].find((t) => t.k === BLANK)
  const at = g.discards.findIndex((d) => d.tile.id === discardId)
  if (!blank || at < 0 || g.discards[at].tile.k === JOKER || g.discards[at].tile.k === BLANK) throw new Error('That trade is not allowed')
  const got = g.discards[at].tile
  return {
    ...g, racks: replace(g.racks, YOU, sortTiles([...drop(g.racks[YOU], [blank.id]), got])), discards: replace(g.discards, at, { tile: blank, seat: YOU }),
    received: [got.id], moves: g.moves + 1, event: `You traded a Blank for ${tileName(got.k)}.`,
  }
}
export function reorderRack(g: GameState, ids: number[]): GameState {
  return { ...g, racks: replace(g.racks, YOU, take(g.racks[YOU], ids)) }
}
export const chooseGoal = (g: GameState, goal: string | null): GameState => ({ ...g, goal, offer: null })
export const waitingOnYou = (g: GameState) =>
  g.phase === 'over' || g.phase === 'charleston' || g.phase === 'vote' || g.phase === 'courtesy' || g.phase === 'claim' || (g.phase === 'discard' && g.turn === YOU)

/* ---------- Review ---------- */

export function reviewMoments(moves: MoveLog[], n = 4): MoveLog[] {
  // Biggest misses first, then the moments where a good choice mattered most.
  const weight = (m: MoveLog) => (m.delta > 0.08 ? 1 + m.delta : m.pivot ? 0.9 : m.swing * 0.8)
  return [...moves].map((m, i) => ({ m, i })).sort((a, b) => weight(b.m) - weight(a.m) || a.i - b.i).slice(0, n).sort((a, b) => a.i - b.i).map((x) => x.m)
}
export const averageAccuracy = (list: { accuracy: number }[]) => (list.length ? Math.round(list.reduce((s, m) => s + m.accuracy, 0) / list.length) : 0)
