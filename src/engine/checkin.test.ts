import { describe, expect, it } from 'vitest'
import { buildCheckIn, legalTable } from './generate'
import { judge } from './challenge'

describe('weekly check-in', () => {
  it('asks ten legal questions across all four skills, new each week', () => {
    const a = buildCheckIn('2027-01-04')
    expect(a).toHaveLength(10)
    expect(new Set(a.map((c) => c.skill))).toEqual(new Set(['charleston', 'discard', 'jokers', 'dead']))
    for (const c of a) {
      expect(legalTable(c.view)).toBe(true)
      if (c.type === 'quiz') expect(c.options.filter((_, index) => judge(c, { type: 'quiz', index }).grade === 'Best')).toHaveLength(1)
      if (c.type === 'target') expect(c.options.map((_, index) => judge(c, { type: 'target', index }).grade)).toContain('Best')
    }
    expect(buildCheckIn('2027-01-11').map((c) => c.view.rack)).not.toEqual(a.map((c) => c.view.rack))
  }, 20000)
})
