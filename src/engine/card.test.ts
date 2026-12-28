import { describe, expect, it } from 'vitest'
import { CARD, LINES, expandHand } from './card'
import { FLOWER, SOAP, countKinds } from './tiles'

describe('practice card v1', () => {
  it('has the 18 hands across 9 sections, with the disclaimer', () => {
    expect(CARD.hands).toHaveLength(18)
    expect(new Set(CARD.hands.map((h) => h.id)).size).toBe(18)
    for (const s of CARD.sections) expect(CARD.hands.filter((h) => h.section === s.id)).toHaveLength(2)
    expect(CARD.disclaimer).toContain('Not affiliated with or endorsed by the National Mah Jongg League')
  })

  for (const hand of CARD.hands) {
    it(`${hand.id} is legal in every suit and number`, () => {
      const lines = expandHand(hand)
      expect(lines.length).toBeGreaterThan(0)
      for (const g of hand.groups) {
        expect(typeof g.jokerEligible).toBe('boolean')
        expect(g.tiles?.length ?? g.size).toBe(g.size)
        if (g.size <= 2 || g.tiles) expect(g.jokerEligible).toBe(false)
        expect(!!g.requiresJokers).toBe(g.size >= 5)
        if (hand.section === 'pairs') expect(g.jokerEligible).toBe(false)
      }
      if (hand.section === 'pairs') expect(hand.concealed).toBe(true)
      for (const line of lines) {
        const tiles = line.groups.flatMap((g) => g.kinds)
        expect(tiles).toHaveLength(14)
        expect(tiles.every((k) => Number.isInteger(k) && k >= 0 && k <= FLOWER)).toBe(true)
        const outsideQuints = countKinds(line.groups.filter((g) => g.kinds.length < 5).flatMap((g) => g.kinds))
        outsideQuints.forEach((n, k) => expect(n).toBeLessThanOrEqual(k === FLOWER ? 8 : 4))
        for (const g of line.groups) if (g.joker) expect(new Set(g.kinds).size).toBe(1)
      }
    })
  }

  it('expands to the expected number of concrete lines', () => {
    const count = (id: string) => LINES.filter((l) => l.hand.id === id).length
    expect([count('YR-01'), count('YR-02'), count('LN-01'), count('LN-02'), count('QU-01'), count('CR-02'), count('WD-01')]).toEqual([6, 3, 27, 27, 21, 36, 1])
  })

  it('uses all four Soaps as natural tiles in YR-02', () => {
    for (const l of LINES.filter((l) => l.hand.id === 'YR-02')) expect(new Map(l.naturals).get(SOAP)).toBe(4)
  })
})
