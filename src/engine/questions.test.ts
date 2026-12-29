import { describe, expect, it } from 'vitest'
import { judge, type Answer, type Challenge } from './challenge'
import { MAKERS, fits, type Maker } from './questions'
import { LINES } from './card'
import { winningLine } from './coach_scorer'
import { BEATS, buildScene, legalTable } from './generate'
import { rankCalls, Table } from './coach_scorer'
import { JOKER, copiesOf, tileName } from './tiles'

const NAMED = Array.from({ length: JOKER }, (_, k) => k)

const SLOW: Maker[] = ['pass', 'blind', 'discard', 'call', 'tempt', 'target', 'aim', 'shift']
const answers = (c: Challenge): Answer[] => (c.type === 'quiz' ? c.options.map((_, index) => ({ type: 'quiz', index })) : c.type === 'tap' ? c.options.map((_, i) => ({ type: 'tap', picks: [i] })) : [])

describe('question makers', () => {
  for (const name of Object.keys(MAKERS) as Maker[]) it(`${name}: always has a fair answer`, () => {
    const prompts = new Set<string>()
    for (let i = 0; i < (SLOW.includes(name) ? 6 : 300); i++) {
      const c = MAKERS[name](`t:${name}:${i}`)
      prompts.add(JSON.stringify([c.prompt, 'show' in c ? c.show : 0, 'options' in c ? c.options : 0, 'pairs' in c ? c.pairs : 0, c.view]))
      expect(MAKERS[name](`t:${name}:${i}`)).toEqual(c)
      expect(legalTable(c.view)).toBe(true)
      expect(c.prompt).not.toMatch(/undefined|NaN/)
      if (c.type === 'quiz') {
        expect(new Set(c.options.map((o) => o.label)).size, c.prompt).toBe(c.options.length)
        expect(c.options.length).toBeGreaterThan(1)
        expect(answers(c).filter((a) => judge(c, a).grade === 'Best'), c.prompt).toHaveLength(1)
        for (const o of c.options) expect(o.why).not.toMatch(/undefined|NaN/)
        for (const k of new Set(c.show)) expect(c.show!.filter((x) => x === k).length).toBeLessThanOrEqual(copiesOf(k))
      }
      if (c.type === 'tap') {
        expect(new Set(c.options).size).toBe(c.options.length)
        expect(c.right.length).toBeGreaterThan(0)
        expect(judge(c, { type: 'tap', picks: c.right }).grade).toBe('Best')
        expect(judge(c, { type: 'tap', picks: [c.options.findIndex((_, n) => !c.right.includes(n))] }).grade).toBe('Mistake')
      }
      if (c.type === 'match') {
        expect(new Set(c.pairs.map((p) => p[0])).size).toBe(4)
        expect(judge(c, { type: 'match', misses: 0 }).grade).toBe('Best')
        expect(judge(c, { type: 'match', misses: 1 }).grade).toBe('Mistake')
      }
    }
    expect(prompts.size).toBeGreaterThan(2)
  }, 40000)

  it('"one tile away" is finished by exactly one of the choices', () => {
    for (let i = 0; i < 200; i++) {
      const c = MAKERS.missing(`m${i}`)
      if (c.type !== 'quiz') throw new Error()
      expect(c.show).toHaveLength(13)
      for (const o of c.options) expect(!!winningLine([...c.show!, o.tiles![0]], []), `${c.prompt} ${o.label}`).toBe(o.correct)
    }
  })
  it('"which hand" never offers a second hand that also fits', () => {
    for (let i = 0; i < 200; i++) {
      const c = MAKERS.which(`w${i}`)
      if (c.type !== 'quiz') throw new Error()
      const good = new Set(LINES.filter((l) => fits(l, c.show!)).map((l) => l.hand.id))
      expect(c.options.filter((o) => good.has(o.hand!))).toHaveLength(1)
    }
  })
  it('"Is it Mahjong?" agrees with the rules engine', () => {
    const seen = new Set<string>()
    for (let i = 0; i < 200; i++) {
      const c = MAKERS.mahjong(`h${i}`)
      if (c.type !== 'quiz') throw new Error()
      const right = c.options.find((o) => o.correct)!.label
      seen.add(right)
      expect(c.show).toHaveLength(13)
      // The discard is named in the prompt; put it back and ask the engine.
      const wins = NAMED.filter((k) => c.prompt.includes(`discards ${/^[aeiou8]/i.test(tileName(k)) ? 'an' : 'a'} ${tileName(k)}.`)).some((k) => !!winningLine([...c.show!, k], []))
      expect(wins, c.prompt).toBe(right.startsWith('Yes'))
    }
    expect(seen.size).toBe(3)
  })
  it('stay-or-switch goes both ways, with one clearly right answer', () => {
    const right = { stay: 0, move: 0 }
    for (let i = 0; i < 24; i++) {
      const c = MAKERS.shift(`s${i}`)
      if (c.type !== 'target') throw new Error()
      const ok = c.options.map((_, index) => judge(c, { type: 'target', index }).grade === 'Best')
      expect(ok.filter(Boolean), c.prompt).toHaveLength(1)
      ok[0] ? right.stay++ : right.move++
    }
    expect(Math.min(right.stay, right.move)).toBeGreaterThan(4)
  }, 60000)
  it('a tempting call is nearly always one to let go', () => {
    let leave = 0
    for (let i = 0; i < 20; i++) { const c = MAKERS.tempt(`t${i}`); if (c.type === 'call' && rankCalls(c.view, c.offered)[0].move.type === 'pass') leave++ }
    expect(leave).toBeGreaterThan(17)
  }, 60000)
  it('the riskiest throw really is riskier than the others', () => {
    for (let i = 0; i < 100; i++) {
      const c = MAKERS.guard(`g${i}`)
      if (c.type !== 'quiz') throw new Error()
      const t = new Table(c.view)
      for (const o of c.options) expect(t.dangerOf(o.tiles![0]) > 0.5).toBe(o.correct)
    }
  })
  it('a scene follows one legal hand from beat to beat', () => {
    let moved = 0
    for (let i = 0; i < 12; i++) {
      const beats = [...BEATS.slice(0, 3), 'shift', 'draw', 'call', 'draw'] as typeof BEATS[number][]
      const cs = buildScene(`scene${i}`, beats).map((f) => f())
      cs.forEach((c, n) => {
        expect(legalTable(c.view), `${i} ${beats[n]}`).toBe(true)
        expect(c.prompt).not.toMatch(/undefined|NaN/)
        if (c.prompt.startsWith("Here's a new hand")) moved++
      })
    }
    expect(moved).toBeLessThan(6)
  }, 90000)
  it('never calls a pair with a joker legal', () => {
    for (let i = 0; i < 200; i++) {
      const c = MAKERS.legal(`l${i}`)
      if (c.type !== 'quiz') throw new Error()
      expect(c.show).toContain(JOKER)
      expect(c.options.find((o) => o.correct)!.label.startsWith('Yes')).toBe(c.show!.length >= 3)
    }
  })
})
