import { describe, expect, it } from 'vitest'
import { CARD, LINES, lineByKey } from './card'
import { Table, liveGoal, rankCalls, rankDiscards, rankPasses, type Exposure, type PublicView } from './coach_scorer'
import { YOU, chooseGoal, newGame, passTiles, publicView, type GameState } from './game'
import { MAX_STRETCH, coachPick, findStretch, goalStatus, recordHand, stretchOffer, winCount, type Progress } from './goals'
import { judgeCall, judgeDiscard, judgePass } from './judge'
import { canPass } from './coach_scorer'
import { parseTile as t, parseTiles as ts } from './tiles'

const view = (rack: string, o: { discards?: string; exposures?: Exposure[][] } = {}): PublicView => ({
  seat: 0, rack: ts(rack), discards: ts(o.discards ?? ''), exposures: o.exposures ?? [[], [], [], []], wallCount: 80,
})
const none = { wins: {}, tried: {} }
/** Closest hand is a run of Bams; Evens Ladder in Bams is the goal. */
const RUN = 'F F B3 B3 B3 B4 B4 B4 B5 B5 B5 B6 B6 C1'

describe('grading with a stretch goal', () => {
  it('scores only the goal hand, for every hand on the card', () => {
    for (const h of CARD.hands) {
      const line = LINES.find((l) => l.hand.id === h.id)!
      const v = view('F D1 B4 C6 N E 0')
      const pos = new Table(v, undefined, h.id).position()
      expect(pos.lines.length, h.id).toBeGreaterThan(0)
      expect(pos.lines.every((e) => e.line.hand.id === line.hand.id)).toBe(true)
    }
  })
  it('praises a throw the goal does not need, even if the easy hand wanted it', () => {
    expect(judgeDiscard(view(RUN), t('B3')).grade).not.toBe('Best')
    const v = judgeDiscard(view(RUN), t('B3'), 'EV-01')
    expect(v).toMatchObject({ goal: 'EV-01', target: 'EV-01', chosenTarget: 'EV-01', grade: 'Best' })
  })
  it('marks down a throw the goal needs', () => {
    const v = judgeDiscard(view(RUN), t('B6'), 'EV-01')
    expect(['Okay', 'Suboptimal', 'Mistake']).toContain(v.grade)
    expect(v.why).toContain('Evens Ladder')
  })
  it('judges a move that gives up the goal by the whole card', () => {
    const v = view('F F B3 B3 B3 B4 B4 B5 B5 B5 B6 B6 C1', { discards: 'D9 B4' })
    const move = rankCalls(v, t('B4'))[0].move
    expect(move.type).toBe('call')
    const goal = 'SP-01' // concealed, so any exposure rules it out
    expect(liveGoal(v, goal)).toBe(goal)
    const plain = judgeCall(v, t('B4'), move), mine = judgeCall(v, t('B4'), move, goal)
    expect(mine).toMatchObject({ grade: plain.grade, accuracy: plain.accuracy, dead: false, goal: undefined })
    expect(mine.why).toMatch(/lets Seven Pairs, Evens go/)
  })
  it('goes back to normal advice once the goal is dead', () => {
    const v = view(RUN, { exposures: [[{ k: t('N'), size: 3, jokers: 0 }], [], [], []] })
    expect(liveGoal(v, 'EV-01')).toBeUndefined()
    expect(judgeDiscard(v, t('C1'), 'EV-01')).toEqual(judgeDiscard(v, t('C1')))
    expect(goalStatus(v, 'EV-01')).toMatchObject({ name: 'Evens Ladder', best: null })
  })
  it('keeps a second way to make the goal open', () => {
    // Like Numbers works with 3s or 6s here, so the 3 Dot and 6 Dot both stay.
    const v = view('D1 D1 D3 D4 D6 D8 B3 B6 C3 C4 C6 C8 W J')
    expect(rankPasses(v, 3, new Table(v, undefined, 'LN-01'))[0].move.every((k) => !ts('D3 D6 B3 B6 C3 C6').includes(k))).toBe(true)
  })
  it('breaks ties in favour of the closest hand', () => {
    const v = view(RUN)
    expect(rankDiscards(v, new Table(v, undefined, 'EV-01'))[0].move).toBe(t('C1'))
  })
})

describe('choosing your own goal', () => {
  it('can aim for any hand that is still possible, however far away', () => {
    const v = view(RUN)
    for (const h of CARD.hands) {
      const status = goalStatus(v, h.id)!
      if (!status.best) continue
      expect(judgeDiscard(v, t('C1'), h.id).target, h.id).toBe(h.id)
      expect(status.behind).toBeGreaterThanOrEqual(0)
    }
  })
  it("always shows the coach's pick beside a different goal, and how far ahead it is", () => {
    const v = view(RUN), pick = coachPick(v)!
    const far = goalStatus(v, 'WD-01')!
    expect(far.pick!.line.key).toBe(pick.line.key)
    expect(far.behind).toBe(far.best!.need - pick.need)
    expect(far.behind).toBeGreaterThan(3)
    expect(goalStatus(v, pick.line.hand.id)).toMatchObject({ pick: null, behind: 0 })
  })
  it('can switch mid-hand without touching the tiles', () => {
    const g = newGame({ seed: 'switch' })
    const far = chooseGoal(g, 'WD-01'), back = chooseGoal(far, coachPick(publicView(g))!.line.hand.id)
    expect(back.racks).toBe(g.racks)
    expect(back.wall).toBe(g.wall)
    expect(chooseGoal(back, null).goal).toBeNull()
  })
})

describe('fair play', () => {
  const start = (goal: string | null) => chooseGoal(newGame({ seed: 'fair', difficulty: 'hard' }), goal)
  const ids = (g: GameState) => g.racks[YOU].filter((x) => canPass(x.k)).slice(0, 3).map((x) => x.id)
  it('never lets opponents react to your goal', () => {
    const a = start(null), b = start('EV-01')
    expect(passTiles(b, ids(b)).racks).toEqual(passTiles(a, ids(a)).racks)
  })
  it('offers and grades from public information only', () => {
    const g = start('OD-02')
    const hidden = [...g.racks[1], ...g.racks[2], ...g.racks[3], ...g.wall].reverse()
    const sizes = g.racks.map((r) => r.length)
    const other: GameState = { ...g, racks: [g.racks[0], hidden.splice(0, sizes[1]), hidden.splice(0, sizes[2]), hidden.splice(0, sizes[3])], wall: hidden }
    const own = g.racks[YOU].filter((x) => canPass(x.k)).slice(0, 3).map((x) => x.k)
    expect(stretchOffer(publicView(other), none, 's', true)).toEqual(stretchOffer(publicView(g), none, 's', true))
    expect(judgePass(publicView(other), own, 0, false, 'OD-02')).toEqual(judgePass(publicView(g), own, 0, false, 'OD-02'))
  })
})

describe('offers', () => {
  const deals = Array.from({ length: 60 }, (_, i) => publicView(newGame({ seed: `offer${i}` })))
  it('suggests a live hand that is close, and never the closest one', () => {
    for (const v of deals) {
      const f = findStretch(v, none)
      if (!f) continue
      expect(f.goal.dead).toBe(false)
      expect(f.goal.line.hand.id).not.toBe(f.closest.line.hand.id)
      expect(f.goal.need - f.closest.need).toBeLessThanOrEqual(MAX_STRETCH)
    }
  })
  it('prefers hands you have not won, then ones you have not tried', () => {
    const v = deals.find((d) => findStretch(d, none))!
    const first = findStretch(v, none)!.goal.line.hand.id
    const second = findStretch(v, { wins: { [first]: 1 }, tried: {} })!.goal.line.hand.id
    expect(second).not.toBe(first)
    expect(findStretch(v, { wins: {}, tried: { [first]: 1 } })!.goal.line.hand.id).toBe(second)
  })
  it('is optional: roughly half of deals, and the same deal always answers the same', () => {
    const offers = deals.map((v, i) => stretchOffer(v, none, `offer${i}`))
    expect(offers).toEqual(deals.map((v, i) => stretchOffer(v, none, `offer${i}`)))
    const n = offers.filter(Boolean).length
    expect(n).toBeGreaterThan(15); expect(n).toBeLessThan(45)
    for (const o of offers) if (o) expect(lineByKey.get(o.lineKey)!.hand.id).toBe(o.hand)
  })
})

describe('hands won', () => {
  const blank: Progress = { hands: { played: 0, won: 0 }, wins: {}, tried: {}, counted: { seed: '', won: false } }
  it('counts each deal once, even after undo', () => {
    let p = recordHand(blank, 'a', 'EV-01')
    p = recordHand(p, 'a', 'EV-01')
    expect(p).toMatchObject({ hands: { played: 1, won: 1 }, wins: { 'EV-01': 1 } })
    p = recordHand(p, 'a', null)
    p = recordHand(p, 'a', 'LN-02')
    expect(p.wins).toEqual({ 'EV-01': 1 })
    expect(recordHand(p, 'b', 'EV-01')).toMatchObject({ hands: { played: 2, won: 2 }, wins: { 'EV-01': 2 } })
  })
  it('lets a loss become a win after undo', () => {
    const p = recordHand(recordHand(blank, 'a', null), 'a', 'OD-01')
    expect(p.hands).toEqual({ played: 1, won: 1 })
    expect(winCount(p.wins)).toBe(1)
  })
})
