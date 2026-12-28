import { describe, expect, it } from 'vitest'
import { DRILLS, LESSONS, RAW_DRILLS } from './content'
import { judge } from './challenge'
import { rankBlind, rankCalls, rankDiscards, rankPasses, winningLine, Table } from './coach_scorer'
import { legalTable } from './generate'
import { handById } from './card'
import { parseTile, parseTiles } from './tiles'

describe('curated drills', () => {
  it('ships 12 drills covering all four skills, four of them free', () => {
    expect(DRILLS).toHaveLength(12)
    expect(new Set(DRILLS.map((d) => d.skill)).size).toBe(4)
    expect(DRILLS.filter((d) => d.free)).toHaveLength(4)
  })
  DRILLS.forEach((c, i) => {
    const raw = RAW_DRILLS[i]
    it(`${raw.id} "${raw.title}": the coach agrees with the lesson`, () => {
      expect(legalTable(c.view)).toBe(true)
      expect(raw.takeaway.length).toBeGreaterThan(20)
      if (c.type === 'pass') {
        const top = rankBlind(c.view)[0].move
        if (raw.expectFrom) expect(rankPasses(c.view)[0].move.every((k) => parseTiles(raw.expectFrom!).includes(k))).toBe(true)
        if (raw.expectBlind === 0) expect(top.blind).toBe(0)
        if (raw.expectBlind) expect(top.blind).toBeGreaterThan(0)
        const best = raw.blind ? top : { own: rankPasses(c.view)[0].move, blind: 0 }
        expect(judge(c, { type: 'pass', ...best }).grade).toBe('Best')
      } else if (c.type === 'discard') {
        const ranked = rankDiscards(c.view)
        expect(ranked[0].move).toBe(parseTile(raw.expect!))
        expect(ranked[0].score - ranked[1].score).toBeGreaterThan(0.8)
      } else if (c.type === 'target') {
        const grades = c.options.map((_, index) => judge(c, { type: 'target', index }))
        expect(grades.findIndex((g) => g.grade === 'Best')).toBe(raw.targets!.indexOf(raw.expect!))
        expect(grades.some((g) => g.dead)).toBe(true)
      } else if (c.type === 'call') {
        const wins = !!winningLine([...c.view.rack, c.offered], [])
        expect(wins).toBe(raw.expectCall === 'win')
        if (wins) expect([judge(c, { type: 'win' }).grade, judge(c, { type: 'call', move: { type: 'pass' } }).grade]).toEqual(['Best', 'Mistake'])
        if (!wins) expect(rankCalls(c.view, c.offered)[0].move.type).toBe(raw.expectCall)
      } else expect(c.options.filter((o) => o.correct)).toHaveLength(1)
    })
  })
})

describe('explanations quote real numbers', () => {
  it('names the tile lost and the exact slip', () => {
    const c = DRILLS.find((d) => d.id === 'd04')!
    const v = judge(c, { type: 'discard', k: parseTile('B5') })
    const need = rankDiscards(c.view)[0].pos.best!.need
    expect(v.why).toContain('5 Bam')
    expect(v.why).toContain(`from ${need} away to ${need + 1} away`)
    expect(v.why).toContain('2 copies of it are already face up')
  })
  it('explains the dead Soap hand with the live count', () => {
    const c = DRILLS.find((d) => d.id === 'd03')!
    if (c.type !== 'target') throw new Error()
    const v = judge(c, { type: 'target', index: c.options.findIndex((o) => o.hand.id === 'YR-02') })
    expect(v.grade).toBe('Mistake')
    expect(v.why).toMatch(/dead.*Soap/)
    expect(new Table(c.view).seen[parseTile('0')]).toBe(1)
  })
})

describe('lessons', () => {
  it('have valid tiles, hands and exactly one right answer per question', () => {
    expect(LESSONS).toHaveLength(10)
    for (const l of LESSONS) for (const s of l.steps) {
      if (s.tiles) expect(parseTiles(s.tiles).length).toBeGreaterThan(0)
      if ('ask' in s) expect(s.options.filter((o) => o.correct)).toHaveLength(1)
      else if (s.hand) expect(handById(s.hand)).toBeTruthy()
    }
  })
})
