/** Seeded question makers. The same seed gives everyone the same tiles. */
import { LINES, lineTiles, type Line } from './card'
import { BLANK, JOKER, KINDS, buildDeck, copiesOf, countKinds, tileName, type Kind } from './tiles'
import { Table, callOptions, distinctHands, jokerSwaps, rankCalls, rankDiscards, rankPasses, rankBlind, type Exposure, type PublicView } from './coach_scorer'
import { groupName, lineName } from './judge'
import { makeRng, pick, shuffle, type Rng } from './rng'
import type { Challenge, QuizOption } from './challenge'

const noExposures = (): Exposure[][] => [[], [], [], []]
export const emptyView = (): PublicView => ({ seat: 0, rack: [], exposures: noExposures(), discards: [], wallCount: 99 })
const sorted = (kinds: Kind[]) => [...kinds].sort((a, b) => (a === JOKER ? 99 : a === 34 ? -1 : a) - (b === JOKER ? 99 : b === 34 ? -1 : b))

/** Deals until a question is worth asking; falls back to the last try so it always returns. */
function search<T>(tries: number, make: () => T | null, ok: (t: T) => boolean): T {
  let last: T | null = null
  for (let i = 0; i < tries || !last; i++) {
    const t = make()
    if (!t) continue
    last = t
    if (ok(t)) return t
    if (i > tries + 50) break
  }
  return last!
}

export function dealtRack(rng: Rng, size = 13): PublicView {
  return { ...emptyView(), rack: sorted(shuffle(buildDeck(), rng).slice(0, size).map((t) => t.k)) }
}

/** A believable mid-hand rack: most of one real line, some strays, and tiles already on the table. */
export function midHand(rng: Rng, o: { have?: number; size?: number; discards?: number; line?: Line } = {}): PublicView {
  const line = o.line ?? pick(LINES, rng)
  const have = o.have ?? 9
  const pool = countKinds(buildDeck().map((t) => t.k))
  const rack: Kind[] = []
  for (const k of shuffle(lineTiles(line), rng)) {
    if (rack.length >= have) break
    if (pool[k] > 0) { rack.push(k); pool[k]-- } else if (pool[JOKER] > 0) { rack.push(JOKER); pool[JOKER]-- }
  }
  const rest = shuffle(pool.flatMap((n, k) => Array<Kind>(n).fill(k)), rng)
  while (rack.length < (o.size ?? 14)) rack.push(rest.pop()!)
  const discards: Kind[] = []
  while (discards.length < (o.discards ?? 12)) { const k = rest.pop()!; if (k !== JOKER) discards.push(k) }
  return { seat: 0, rack: sorted(rack), exposures: noExposures(), discards, wallCount: 99 - discards.length }
}

export function makePass(seed: string, blindAllowed = false, wantBlind = false): Challenge {
  const rng = makeRng(seed)
  const view = search(blindAllowed ? 6 : 8, () => (wantBlind ? midHand(rng, { have: 11, size: 13, discards: 0 }) : dealtRack(rng)), (v) => {
    if (new Table(v).position().best!.need > 8) return false
    if (blindAllowed) return rankBlind(v)[0].move.blind > 0 === wantBlind
    const r = rankPasses(v)
    return r[0].score - r[Math.floor(r.length / 2)].score > 10
  })
  return {
    id: seed, skill: 'charleston', type: 'pass', blindAllowed, view, title: blindAllowed ? 'First Left' : 'First Right',
    prompt: blindAllowed ? 'Pass three. You may send some of the incoming tiles on without looking.' : 'Choose three tiles to pass to the right.',
  }
}

export function makeDiscard(seed: string, view?: PublicView): Challenge {
  const rng = makeRng(seed)
  const v = view ?? search(8, () => midHand(rng, { have: 8 + Math.floor(rng() * 3), discards: 10 + Math.floor(rng() * 12) }), (x) => {
    const r = rankDiscards(x)
    return r[0].score - r[Math.min(3, r.length - 1)].score > 2 && r[0].score - r[r.length - 1].score > 12
  })
  return { id: seed, skill: 'discard', type: 'discard', view: v, title: 'Your discard', prompt: 'Which tile should go?' }
}

/** Makes a line impossible by putting its missing natural tiles face up. */
function killLine(view: PublicView, keep: Line, rng: Rng): { view: PublicView; dead: Line } | null {
  const table = new Table(view)
  const near = distinctHands(table.position().lines, 6).filter((e) => e.line.key !== keep.key && e.line.hand.id !== keep.hand.id)
  for (const e of shuffle(near, rng)) {
    const m = e.missing.find((x) => !x.joker && !lineTiles(keep).includes(x.k) && x.live - x.n + 1 <= 4)
    if (!m) continue
    const next = { ...view, discards: shuffle([...view.discards, ...Array<Kind>(m.live - m.n + 1).fill(m.k)], rng) }
    if (new Table(next).position().at(keep) && !new Table(next).position().at(e.line)) return { view: next, dead: e.line }
  }
  return null
}

export function makeTarget(seed: string, base?: PublicView): Challenge {
  const rng = makeRng(seed)
  const made = search(12, () => {
    const view = base ?? midHand(rng, { have: 8, discards: 8 })
    const best = new Table(view).position().best
    if (!best) return null
    const killed = killLine(view, best.line, rng)
    const v = killed?.view ?? view
    const tops = distinctHands(new Table(v).position().lines, 5)
    const others = tops.slice(1).filter((e) => e.line.hand.id !== killed?.dead.hand.id && tops[0].ev - e.ev > 1.5).map((e) => e.line)
    const options = [tops[0].line, ...(killed ? [killed.dead] : []), ...others].slice(0, 3)
    return { view: v, options: shuffle(options, rng), dead: !!killed }
  }, (m) => m.dead && m.options.length === 3)
  return { id: seed, skill: 'dead', type: 'target', view: made.view, options: made.options, title: 'Pick a target', prompt: 'Which hand should you aim for? Check the discards first.' }
}

export function makeCall(seed: string, base?: PublicView): Challenge {
  const rng = makeRng(seed)
  const wantCall = rng() < 0.5
  const made = search(14, () => {
    const view = base ?? midHand(rng, { have: 9, size: 13, discards: 10 })
    const t = new Table(view)
    const kinds = shuffle(Array.from({ length: BLANK - 1 }, (_, k) => k).filter((k) => copiesOf(k) - t.rack[k] - t.seen[k] > 0 && callOptions(view.rack, k).some((o) => o.jokers === 0)), rng)
    if (!kinds.length) return null
    const scored = kinds.slice(0, 4).map((k) => { const v = { ...view, discards: [...view.discards, k] }; const r = rankCalls(v, k); return { v, k, call: r[0].move.type === 'call', gap: r[0].score - r[1].score } })
    return scored.find((x) => x.call === wantCall && x.gap > 2) ?? scored[0]
  }, (m) => m.call === wantCall && m.gap > 2)
  const from = 1 + Math.floor(rng() * 3)
  return { id: seed, skill: 'dead', type: 'call', view: made.v, offered: made.k, from, title: 'Call or let it go?', prompt: `An opponent discards ${tileName(made.k)}. What do you do?` }
}

export function makeJokerQuiz(seed: string, style: 'fill' | 'swap'): Challenge {
  const rng = makeRng(seed)
  if (style === 'fill') {
    const line = pick(LINES.filter((l) => l.flexible.length && l.naturals.length), rng)
    const yes = pick(line.groups.filter((g) => g.joker), rng)
    const no = line.groups.filter((g) => !g.joker)
    const describe = (kinds: Kind[]) => (new Set(kinds).size > 1 ? 'The mixed group' : `The ${kinds.length === 2 ? 'pair' : groupName(kinds.length)} of ${tileName(kinds[0])}s`)
    const options: QuizOption[] = [
      { label: describe(yes.kinds), tiles: yes.kinds, correct: true, why: `Jokers can stand in for any tile in a group of three or more matching tiles, like this ${groupName(yes.kinds.length)}.` },
      ...shuffle(no, rng).slice(0, 2).map((g) => ({ label: describe(g.kinds), tiles: g.kinds, correct: false, why: new Set(g.kinds).size > 1 ? 'Those are single tiles side by side, not a matching group, so every one must be real.' : 'Jokers are never allowed in a pair.' })),
    ]
    return { id: seed, skill: 'jokers', type: 'quiz', view: emptyView(), title: 'Joker spot', prompt: `You're playing ${lineName({ line })} and draw a joker. Where can it go?`, options: shuffle(options, rng) }
  }
  const ks = shuffle(Array.from({ length: 34 }, (_, k) => k), rng)
  const [a, b, c, d] = ks
  const exposures: Exposure[][] = [[], [{ k: a, size: 4, jokers: 1 + Math.floor(rng() * 2) }], [{ k: b, size: 3, jokers: 0 }], [{ k: c, size: 3, jokers: 1 }]]
  const rack = sorted([a, b, d, ...ks.slice(4, 14)])
  const view: PublicView = { seat: 0, rack, exposures, discards: [], wallCount: 60 }
  const options: QuizOption[] = [
    { label: tileName(a), tiles: [a], correct: true, why: `Your ${tileName(a)} matches an exposure that contains a joker, so on your turn you can trade it and keep the joker.` },
    { label: tileName(b), tiles: [b], correct: false, why: 'That exposure is all real tiles, so there is no joker to win.' },
    { label: tileName(d), tiles: [d], correct: false, why: 'Nobody has exposed that tile, so there is nothing to trade with.' },
  ]
  if (jokerSwaps(view).length !== 1) throw new Error('Swap quiz must have one answer')
  return { id: seed, skill: 'jokers', type: 'quiz', showTable: true, view, title: 'Free joker', prompt: "It's your turn. Which of your tiles can you trade for a joker?", options: shuffle(options, rng) }
}

/* ---------- Weekly check-in ---------- */

export function buildCheckIn(week: string): Challenge[] {
  const s = (n: number) => `check:${week}:${n}`
  const list = [
    makePass(s(1)), makeDiscard(s(2)), makeJokerQuiz(s(3), 'fill'), makeTarget(s(4)), makePass(s(5), true, makeRng(s(5))() < 0.5),
    makeDiscard(s(6)), makeJokerQuiz(s(7), 'swap'), makeCall(s(8)), makePass(s(9)), makeDiscard(s(10)),
  ]
  return list
}

/* ---------- Daily ---------- */

export interface Daily { key: string; num: number; steps: Challenge[] }
export function buildDaily(key: string, num: number): Daily {
  const s = (n: string) => `daily:${key}:${n}`
  const blindDay = num % 2 === 0
  const pass = makePass(s('pass'), blindDay, blindDay && num % 4 === 0)
  const target = makeTarget(s('target'))
  const first = makeDiscard(s('d1'), target.view)
  // Everyone continues from the coach's move, so everyone sees the same tiles all day.
  const step = (view: PublicView): PublicView => { const k = rankDiscards(view)[0].move; const rack = [...view.rack]; rack.splice(rack.indexOf(k), 1); return { ...view, rack, discards: [...view.discards, k] } }
  const rng = makeRng(s('draw'))
  const draw = (view: PublicView): Kind => {
    const t = new Table(view)
    const useful = new Set(t.position().best!.missing.filter((m) => m.live > 0).map((m) => m.k))
    const live = (k: Kind) => copiesOf(k) - t.rack[k] - t.seen[k]
    const pool = Array.from({ length: BLANK }, (_, k) => k).flatMap((k) => Array<Kind>(Math.max(0, live(k)) * (useful.has(k) ? 6 : 1)).fill(k))
    return pick(pool, rng)
  }
  const after1 = step(target.view)
  const drawn = draw(after1)
  const second: Challenge = { ...makeDiscard(s('d2'), { ...after1, rack: [...after1.rack, drawn], wallCount: after1.wallCount - 4 }), drawn, prompt: `You draw ${tileName(drawn)}. What goes now?` } as Challenge
  const call = makeCall(s('call'), step(second.view))
  return {
    key, num,
    steps: [
      { ...pass, title: `Part A: ${pass.title}` }, { ...target, title: 'Part B: Pick a target' }, { ...first, title: 'Part B: First discard' }, { ...second, title: 'Part B: Second discard' }, { ...call, title: 'Part B: Call or let it go?' },
    ],
  }
}

/** Lets tests confirm generated tables never use more tiles than a real set has. */
export function legalTable(v: PublicView): boolean {
  const c = countKinds([...v.rack, ...v.discards])
  for (const e of v.exposures.flat()) { c[e.k] += e.size - e.jokers; c[JOKER] += e.jokers }
  for (let k = 0; k < KINDS; k++) if (c[k] > copiesOf(k)) return false
  return true
}
