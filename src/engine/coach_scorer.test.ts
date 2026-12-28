import { describe, expect, it } from 'vitest'
import { LINES, lineTiles } from './card'
import { JOKER, SOAP, parseTile as t, parseTiles as ts, tileCode } from './tiles'
import { needText } from './judge'
import { makeRng } from './rng'
import { Table, afterCall, callOptions, fillLine, gradeFor, isDead, jokerSwaps, passChoices, rankBlind, rankCalls, rankDiscards, rankPasses, winningLine, type Exposure, type PublicView } from './coach_scorer'

export const view = (rack: string, o: { discards?: string; exposures?: Exposure[][] } = {}): PublicView => ({
  seat: 0, rack: ts(rack), discards: ts(o.discards ?? ''), exposures: o.exposures ?? [[], [], [], []], wallCount: 80,
})

describe('winning hands', () => {
  it('recognises every concrete line on the card', () => {
    for (const l of LINES) {
      const kinds = lineTiles(l)
      // Quints need jokers for any fifth copy.
      const seen = new Map<number, number>()
      const real = kinds.map((k) => { const n = (seen.get(k) ?? 0) + 1; seen.set(k, n); return n > (k === t('F') ? 8 : 4) ? JOKER : k })
      expect(winningLine(real, []), l.key).not.toBeNull()
    }
  })
  it('shows exactly the tiles each hand still needs, for any rack and exposure', () => {
    const rng = makeRng('slots')
    const pick = <T,>(list: T[]) => list[Math.floor(rng() * list.length)]
    let jokers = 0, exposed = 0
    for (let n = 0; n < 150; n++) {
      const group = pick(LINES.filter((l) => !l.hand.concealed)).flexible[0]
      const mine: Exposure[] = n % 2 && group ? [{ k: group[0], size: group[1], jokers: Math.max(group[1] - 4, Math.floor(rng() * 2)) }] : []
      const v: PublicView = { seat: 0, rack: Array.from({ length: 13 - (mine[0]?.size ?? 0) }, () => Math.floor(rng() * 36)), discards: [], exposures: [mine, [], [], []], wallCount: 80 }
      const table = new Table(v)
      for (const p of table.lines) {
        const slots = fillLine(p.line, v).flat()
        expect(slots.filter((x) => x === 'need').length, p.line.key).toBe(table.evalLine(p, table.rack, table.seen).need)
        jokers += slots.filter((x) => x === 'joker').length; exposed += mine.length
      }
    }
    expect(jokers).toBeGreaterThan(0); expect(exposed).toBeGreaterThan(0)
  })
  it('never covers a pair or single with a joker, and says so in words', () => {
    const line = LINES.find((l) => l.naturals.length > 0 && l.flexible.length > 0)!
    const v = view('J J J J J J J J')
    const slots = fillLine(line, v)
    line.groups.forEach((g, i) => { if (!g.joker) expect(slots[i]).not.toContain('joker') })
    expect(needText(line, slots).real).not.toBe('')
    expect(needText(line, fillLine(line, view(''))).any).not.toBe('')
  })
  it('never lets a joker stand in for a pair or single', () => {
    expect(winningLine(ts('B1 B1 B3 B3 B3 B5 B5 B5 B5 B7 B7 B7 B9 B9'), [])?.hand.id).toBe('OD-01')
    expect(winningLine(ts('B1 J B3 B3 B3 B5 B5 B5 B5 B7 B7 B7 B9 B9'), [])).toBeNull()
    expect(winningLine(ts('B1 B1 B3 J B3 B5 J B5 B5 B7 B7 B7 B9 B9'), [])?.hand.id).toBe('OD-01')
    expect(winningLine(ts('F F D2 D2 D4 D4 D6 D6 D8 D8 R R G J'), [])).toBeNull()
  })
  it('refuses a concealed hand once anything is exposed', () => {
    const rest = ts('D2 0 D2 0 B2 0 B2 0 R R R')
    expect(winningLine([...rest, ...ts('G G G')], [])?.hand.id).toBe('YR-02')
    expect(winningLine(rest, [{ k: t('G'), size: 3, jokers: 0 }])).toBeNull()
  })
})

describe('dead lines', () => {
  it('kills the four-Soap hand when one Soap is discarded', () => {
    const rack = 'D2 D2 B2 B2 0 0 R R R G G G C9'
    const has = (v: PublicView) => new Table(v).position().lines.some((e) => e.line.hand.id === 'YR-02' && e.need === 2)
    expect(has(view(rack))).toBe(true)
    expect(has(view(rack, { discards: '0' }))).toBe(false)
  })
  it('counts your own copies, not just the table, when deciding what is live', () => {
    const e = new Table(view('F F B2 B4 B4 B4 B6 B6 B6 B6 B8 B8 B8', { discards: 'B2 B2' })).position().lines.find((l) => l.line.hand.id === 'EV-01')!
    expect(e.need).toBe(1)
    expect(e.missing[0]).toMatchObject({ k: t('B2'), n: 1, live: 1 })
  })
  it('keeps joker-friendly groups alive when the natural tiles are gone', () => {
    const v = view('N N N N E E E W W W W S S', { discards: 'S S' })
    expect(new Table(v).position().best).toMatchObject({ need: 1, dead: false })
  })
  it('flags a rack whose exposures fit nothing', () => {
    expect(isDead({ ...view('D1 D1 D3 D3 D5 D5 D7 D7'), exposures: [[{ k: t('D2'), size: 6, jokers: 2 }], [], [], []] })).toBe(true)
  })
})

describe('calls', () => {
  it('offers only groups of three or more', () => {
    expect(callOptions(ts('D4 B1 B2'), t('D4'))).toEqual([])
    expect(callOptions(ts('D4 D4 B2'), t('D4'))).toEqual([{ size: 3, naturals: 2, jokers: 0 }])
    expect(callOptions(ts('D4 J B2'), t('D4'))).toEqual([{ size: 3, naturals: 1, jokers: 1 }])
    expect(callOptions(ts('J J J'), JOKER)).toEqual([])
  })
  it('passes when calling would break a concealed hand', () => {
    const v = view('D2 0 D2 0 B2 0 B2 0 R R G G G', { discards: 'G' })
    expect(rankCalls(v, t('G'))[0].move.type).toBe('pass')
  })
  it('calls when it brings an open hand closer', () => {
    const v = view('F F B3 B3 B3 B4 B4 B5 B5 B5 B6 B6 C1', { discards: 'D9 B4' })
    const top = rankCalls(v, t('B4'))[0]
    expect(top.move).toMatchObject({ type: 'call', option: { size: 3 } })
    expect(top.discard).toBe(t('C1'))
    expect(top.pos.best!.need).toBe(1)
  })
  it('moves the called tile out of the discards', () => {
    const v = afterCall(view('B4 B4 C1', { discards: 'D9 B4' }), t('B4'), { size: 3, naturals: 2, jokers: 0 })
    expect(v.rack).toEqual(ts('C1'))
    expect(v.discards).toEqual(ts('D9'))
  })
})

describe('moves', () => {
  it('never offers jokers or blanks to the Charleston', () => {
    const v = view('J J X D1 D2 D3 B4 B5 C6 N E F F')
    for (const c of passChoices(new Table(v).rack, 3)) expect(c.some((k) => k === JOKER || tileCode(k) === 'X')).toBe(false)
  })
  it('discards the stray tile, not part of the hand', () => {
    const r = rankDiscards(view('F F B3 B3 B3 B4 B4 B5 B5 B5 B6 B6 B6 C1'))
    expect(tileCode(r[0].move)).toBe('C1')
    expect(gradeFor((r[0].score - r[r.length - 1].score) / 42)).not.toBe('Best')
  })
  it('keeps a joker over a loose tile', () => {
    const r = rankDiscards(view('F F B3 B3 B4 B4 B4 B5 B5 B6 B6 J N D9'))
    expect(tileCode(r[0].move)).not.toBe('J')
  })
  it('passes strays and keeps the pattern', () => {
    const best = rankPasses(view('B2 B2 B4 B4 B6 B6 B8 F F D7 C1 N C9'))[0]
    expect(best.move.every((k) => ts('D7 C1 N C9').includes(k))).toBe(true)
  })
  it('prefers looking at tiles unless the rack is precious', () => {
    expect(rankBlind(view('D7 C1 N C9 B2 D3 E 0 C4 B7 D8 S G'))[0].move.blind).toBe(0)
    expect(rankBlind(view('F F B3 B3 B3 B4 B4 B4 B5 B5 B6 B6 C1'))[0].move.blind).toBeGreaterThan(0)
  })
  it('finds joker swaps in any exposure, including your own', () => {
    const exposures: Exposure[][] = [[{ k: SOAP, size: 3, jokers: 1 }], [], [{ k: t('B7'), size: 4, jokers: 2 }], [{ k: t('N'), size: 3, jokers: 0 }]]
    expect(jokerSwaps({ rack: ts('0 B7 N'), exposures })).toHaveLength(2)
  })
})

describe('determinism', () => {
  it('gives identical rankings for identical public information', () => {
    const v = view('F D1 D3 D3 D5 D7 B2 B2 C9 N E 0 J')
    const run = () => rankPasses(v).slice(0, 5).map((r) => [r.move, r.score, r.pos.best!.line.key])
    expect(run()).toEqual(run())
  })
  it('ranks a Charleston pass quickly', () => {
    const start = performance.now()
    rankPasses(view('F D1 D3 B4 D5 D7 B2 C6 C9 N E 0 S'))
    expect(performance.now() - start).toBeLessThan(600)
  })
})

describe('fast path', () => {
  it('scores every contender exactly like the detailed evaluation', () => {
    const v = view('F D1 D3 D3 D5 D7 B2 B2 C9 N E 0 J', { discards: '0 D3 B2 N N C9' })
    const table = new Table(v)
    const pos = table.position()
    const slow = table.lines.map((p) => table.evalLine(p, table.rack, table.seen)).filter((e) => !e.dead).sort((a, b) => b.ev - a.ev)
    expect(pos.best!.ev).toBeCloseTo(slow[0].ev, 9)
    expect(pos.lines.map((e) => e.ev)).toEqual(slow.filter((e) => e.ev >= slow[0].ev - 40).map((e) => e.ev))
  })
})
