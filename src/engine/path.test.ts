import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { handById } from './card'
import { addDays, nextCard, weekStrip } from './calendar'
import { FREE_SECTIONS, GAME_GOAL, beatsOf, LEGEND_TRIES, LESSON_COUNT, SECTIONS, buildDailySteps, buildLesson, buildMix, lessonById, lessonFor, lessonsOf, lockOf, sectionState, skillNow, upNext, weakestSkill, type Marks } from './path'
import { EARN, RACKS, SET_SIZE, MOST_OFF, discount, dollars, finishLesson, freshDay, fromV1, goalsFor, haveIn, ownsSet, rackOf, type LessonResult, type Rewards } from './progress'
import { MAKERS, SLOW, printOf, subjectOf } from './questions'
import { priceAfter } from '../config/pricing'
import { TILE_SETS, designOf } from '../config/tileSets'
import { buildDeck, parseTiles, tileArt } from './tiles'

const fresh: Rewards = { marks: {}, days: {}, tiles: 0, skills: {}, today: freshDay(''), dailyDay: '', totals: { seconds: 0, right: 0 } }
const result = (id: string, chombos = 0): LessonResult => ({ id, seconds: 90, accuracy: 100, chombos, right: 10, run: 8, answers: [['tiles', 100]] })
const finished = (n: number, best = 0): Marks => Object.fromEntries(SECTIONS.slice(0, n).flatMap(lessonsOf).map((l) => [l.id, { best: l.legend ? 0 : best, tries: 1 }]))

describe('curriculum', () => {
  it('has ten sections that end in a legendary lesson, with valid steps', () => {
    expect(SECTIONS).toHaveLength(10)
    expect(LESSON_COUNT).toBeGreaterThan(40)
    for (const s of SECTIONS) {
      for (const m of [...s.review, ...s.legend]) expect(MAKERS, m).toHaveProperty(m)
      expect(s.legend.length).toBeGreaterThanOrEqual(8)
      expect(s.lessons.length, s.id).toBeGreaterThanOrEqual(5)
      for (const l of s.lessons) for (const step of l.steps) {
        if (typeof step === 'string') { if (step.startsWith('scene:')) { expect(beatsOf(step).length).toBeGreaterThan(2); continue } if (!step.startsWith('drill:')) expect(MAKERS, step).toHaveProperty(step.split('*')[0]); continue }
        if (step.tiles) expect(parseTiles(step.tiles).length).toBeGreaterThan(0)
        if ('say' in step && step.hand) expect(handById(step.hand)).toBeTruthy()
        if ('tap' in step) { expect(parseTiles(step.tiles).filter((k) => k === parseTiles(step.right)[0])).toHaveLength(1); continue }
        if ('ask' in step) expect(new Set(step.a.map((x) => x[0])).size).toBe(step.a.length)
      }
    }
  })
  it('builds every lesson with enough practice in it, and new questions each time', () => {
    for (const l of SECTIONS.flatMap(lessonsOf)) {
      const steps = buildLesson(l, 'a')
      const asks = steps.flatMap((s) => ('make' in s ? [s] : []))
      if (l.game) { expect(asks).toHaveLength(0); expect(steps.length).toBeGreaterThan(0); continue }
      expect(asks.length, l.id).toBeGreaterThanOrEqual(6)
      expect(new Set(asks.map((s) => s.key)).size).toBe(asks.length)
      if (l.at < 3) expect(asks.map((s) => s.make(0))).not.toEqual(buildLesson(l, 'b').flatMap((s) => ('make' in s ? [s.make(0)] : [])))
      if (l.at < 3) for (const s of asks) expect(s.make(1)).not.toBe(s.make(0))
    }
    expect(buildDailySteps('2027-01-05')).toHaveLength(5)
    expect(buildMix({}, 'tiles', 'x')).toHaveLength(8)
  }, 60000)
})

describe('no repeats', () => {
  it('never asks the same thing twice running, and rarely twice in a lesson', () => {
    let twins = 0, total = 0
    for (const l of SECTIONS.flatMap(lessonsOf)) for (let n = 0; n < 25; n++) {
      const quick = buildLesson(l, `r${n}`).flatMap((s) => ('make' in s ? [s.maker && !SLOW.has(s.maker) ? s.make(0) : null] : []))
      quick.forEach((c, i) => {
        const before = quick[i - 1]
        if (!c) return
        total++
        if (quick.slice(0, i).some((x) => x && printOf(x) === printOf(c))) twins++
        if (!before) return
        expect(printOf(c), l.id).not.toBe(printOf(before))
        if (subjectOf(c)) expect(subjectOf(c), l.id).not.toBe(subjectOf(before))
      })
    }
    expect(twins / total).toBeLessThan(0.01)
  }, 60000)
  it('brings a missed question back with different tiles, and not as a copy of the one before', () => {
    for (let n = 0; n < 60; n++) for (const s of buildLesson(lessonById('tiles-5')!, `m${n}`)) if ('make' in s && s.maker) {
      expect(printOf(s.make(1))).not.toBe(printOf(s.make(0)))
      expect(printOf(s.make(1, s.make(2)))).not.toBe(printOf(s.make(2)))
    }
  })
})

describe('moving along the path', () => {
  const at = (id: string) => lessonById(id)!
  it('goes lesson by lesson, then needs a clean legendary lesson', () => {
    expect(upNext({}, false, false).id).toBe('tiles-1')
    const all = Object.fromEntries(lessonsOf(SECTIONS[0]).slice(0, -1).map((l) => [l.id, { best: 2, tries: 1 }]))
    expect(upNext(all, false, false).id).toBe('tiles-legend')
    expect(upNext({ ...all, 'tiles-legend': { best: 1, tries: 1 } }, false, false).id).toBe('tiles-legend')
    expect(upNext({ ...all, 'tiles-legend': { best: 0, tries: 2 } }, false, false).id).toBe('jokers-1')
    expect(upNext({ ...all, 'tiles-legend': { best: 1, tries: LEGEND_TRIES } }, false, false).id).toBe('jokers-1')
  })
  it('lets someone who knows it skip ahead with the legendary lesson', () => {
    expect(lockOf({}, false, at('tiles-legend'))).toBe('open')
    expect(lockOf({}, false, at('tiles-2'))).toBe('later')
    expect(lockOf({}, false, at('jokers-legend'))).toBe('later')
    expect(upNext({ 'tiles-legend': { best: 0, tries: 1 } }, false, false).id).toBe('jokers-1')
  })
  it('never sends a free player to something locked, and always has a lesson for today', () => {
    const p = finished(FREE_SECTIONS)
    expect(upNext(p, false, false)).toMatchObject({ id: 'daily', blocked: { id: SECTIONS[FREE_SECTIONS].id } })
    expect(upNext(p, false, true).id).toBe('mix')
    expect(upNext(p, true, true).id).toBe('turns-1')
    expect(lockOf(p, false, at('turns-1'))).toBe('paid')
    expect(upNext(finished(10), true, false)).toMatchObject({ id: 'daily', blocked: null })
  })
  it('knows what is sticking and where to go back', () => {
    expect(skillNow([])).toMatchObject({ now: null, was: null })
    expect(skillNow([...Array(8).fill(50), ...Array(12).fill(100)])).toEqual({ now: 100, was: 50, right: 12, of: 12 })
    expect(skillNow([...Array(20).fill(100), 0])).toEqual({ now: 92, was: 100, right: 11, of: 12 })
    expect(weakestSkill({ tiles: [100, 100, 100, 100], jokers: [0, 50, 0, 50], card: [0] })).toBe('jokers')
    expect(lessonFor({ 'tiles-1': { best: 0, tries: 1 }, 'tiles-2': { best: 3, tries: 1 } }, false, 'tiles')?.id).toBe('tiles-2')
  })
})

describe('rewards', () => {
  const day = '2027-01-05'
  it('pays for lessons, clean lessons and legends', () => {
    expect(finishLesson(fresh, day, result('tiles-1')).report.tiles).toMatchObject({ base: EARN.lesson, clean: EARN.clean })
    expect(finishLesson(fresh, day, result('tiles-1', 2)).report.tiles).toMatchObject({ base: EARN.lesson, clean: 0 })
    expect(finishLesson(fresh, day, result('tiles-legend')).report).toMatchObject({ tiles: { base: EARN.legend }, retry: false, section: { after: { passed: true } } })
    expect(finishLesson(fresh, day, result('tiles-legend', 1)).report).toMatchObject({ tiles: { base: EARN.lesson }, retry: true, section: { after: { passed: false } } })
  })
  it('keeps the best score and never makes a perfect lesson worse', () => {
    const once = finishLesson(fresh, day, result('tiles-1')).patch
    expect(finishLesson(once, day, result('tiles-1', 4)).patch.marks['tiles-1']).toEqual({ best: 0, tries: 2 })
  })
  it('levels up the streak on the first lesson of the day only', () => {
    const r = { ...fresh, days: { '2027-01-02': 1, '2027-01-03': 1, '2027-01-04': 2 } }
    const a = finishLesson(r, day, result('tiles-1'))
    expect(a.report.streak).toEqual({ from: 3, to: 4, treat: 0 })
    expect(finishLesson(a.patch, day, result('tiles-2')).report.streak).toBeNull()
  })
  it('scores a coached game on choices, not on winning', () => {
    const game = SECTIONS.flatMap(lessonsOf).find((l) => l.game && !l.game.stop)!.id
    const good = finishLesson(fresh, day, { ...result(game, 2), accuracy: GAME_GOAL, won: false })
    expect(good.patch.marks[game]).toEqual({ best: 0, tries: 1, score: GAME_GOAL })
    expect(good.report).toMatchObject({ clean: true, polish: false, tiles: { base: EARN.game } })
    const rough = finishLesson(fresh, day, { ...result(game, 0), accuracy: GAME_GOAL - 1, won: true })
    expect(rough.patch.marks[game]).toEqual({ best: 1, tries: 1, score: GAME_GOAL - 1 })
    expect(rough.report).toMatchObject({ clean: false, polish: true })
    expect(finishLesson(good.patch, day, { ...result(game, 4), accuracy: 50 }).patch.marks[game]).toMatchObject({ best: 0, score: GAME_GOAL })
  })
  it('offers a retake until a lesson is perfect, and keeps lifetime totals', () => {
    const a = finishLesson(fresh, day, result('tiles-1', 1))
    expect(a.report).toMatchObject({ polish: true, clean: false })
    const b = finishLesson(a.patch, day, result('tiles-1'))
    expect(b.report).toMatchObject({ polish: false, clean: true })
    expect(b.patch.totals).toEqual({ seconds: 180, right: 20 })
  })
  it('brings a treat every seventh day', () => {
    const days = Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [addDays(day, -n), 1]))
    const { patch, report } = finishLesson({ ...fresh, days }, day, result('tiles-1'))
    expect(report.streak).toEqual({ from: 6, to: 7, treat: EARN.treat })
    expect(patch.tiles).toBe(report.tiles.total + EARN.treat)
  })
  it('gives three different goals a day and pays each once', () => {
    for (let i = 0; i < 60; i++) expect(new Set(goalsFor(addDays(day, i)).map((g) => g.stat)).size).toBe(3)
    let r = fresh, paid = 0
    for (let i = 0; i < 12; i++) { const x = finishLesson(r, day, result('mix')); r = x.patch; paid += x.report.tiles.goals }
    expect(paid).toBe(EARN.goal * goalsFor(day).filter((g) => g.stat !== 'hands').length)
  })
  it('discounts $1 for finishing the free path and $5 for a flawless one', () => {
    expect(discount({})).toBe(0)
    expect(dollars({})).toHaveLength(MOST_OFF)
    expect(finishLesson({ ...fresh, marks: { ...finished(1), 'tiles-1': { best: 1, tries: 1 } } }, day, result('tiles-1')).report.saved).toEqual({ from: 0, to: 1 })
    expect(discount(finished(FREE_SECTIONS, 1))).toBe(1)
    expect(discount(finished(FREE_SECTIONS))).toBe(MOST_OFF)
    expect(discount(finished(10))).toBe(MOST_OFF)
    expect([priceAfter(0), priceAfter(MOST_OFF)]).toEqual(['$9.99', '$4.99'])
    expect(sectionState(finished(1), SECTIONS[0]).mastered).toBe(true)
  })
  it('fills four racks that add up to a real set', () => {
    const count = (kinds: number[]) => kinds.reduce<Record<number, number>>((c, k) => ({ ...c, [k]: (c[k] ?? 0) + 1 }), {})
    expect(count(RACKS.flatMap((r) => r.kinds))).toEqual(count(buildDeck().map((t) => t.k)))
    expect(rackOf(0)).toMatchObject({ sets: 0, n: 0, have: 0, left: 36 })
    expect(rackOf(36)).toMatchObject({ n: 1, have: 0 })
    expect(rackOf(36, true)).toMatchObject({ n: 0, have: 36, full: true })
    expect(rackOf(SET_SIZE - 1)).toMatchObject({ sets: 0, n: 3, left: 1 })
    expect(rackOf(SET_SIZE)).toMatchObject({ sets: 1, n: 0, have: 0 })
    expect(rackOf(SET_SIZE, true)).toMatchObject({ sets: 1, n: 3, full: true })
    const a = finishLesson({ ...fresh, tiles: 30 }, day, result('tiles-1')).report.tiles
    expect(a.from).toBe(30)
  })
  it('gives every full set its own design, ending with marble and red', () => {
    expect(rackOf(SET_SIZE)).toMatchObject({ set: 1 })
    expect(rackOf(SET_SIZE, true)).toMatchObject({ set: 0 })
    expect([0, 1, 7, 8].map((n) => designOf(n).id)).toEqual(['classic', 'porcelain', 'red', 'classic'])
    expect(TILE_SETS.slice(-2).map((t) => t.id)).toEqual(['marble', 'red'])
    const tiles = SET_SIZE + 40 // Blue Porcelain, four tiles into the second rack
    expect([[0, 3], [1, 0], [1, 1], [1, 2], [2, 0]].map(([set, n]) => haveIn(tiles, set, n))).toEqual([44, 36, 4, 0, 0])
  })
  it('lets you play with the first design and any finished one', () => {
    expect([0, 1, 2, -1].map((n) => ownsSet(0, n))).toEqual([true, false, false, false])
    expect([1, 2].map((n) => ownsSet(SET_SIZE * 2 - 1, n))).toEqual([false, false])
    expect([1, 2].map((n) => ownsSet(SET_SIZE * 2, n))).toEqual([true, false])
    expect(TILE_SETS.every((_, n) => ownsSet(SET_SIZE * 9, n))).toBe(true)
  })
  it('has artwork for every face of every design', () => {
    const missing = TILE_SETS.flatMap((t) => [...new Set(RACKS.flatMap((r) => r.kinds))].map((k) => `public/assets/tiles/${tileArt(k, t.id)}`)).filter((f) => !existsSync(f))
    expect(missing).toEqual([])
  })
  it('brings old saves along', () => {
    const o = fromV1({ daily: { '2027-01-04': {}, '2027-01-05': {} }, drills: { a: 1, b: 1, c: 1, d: 1, e: 1 }, checkins: { '2027-01-04': { skills: { jokers: 60 } } } })
    expect(o).toEqual({ days: { '2027-01-04': 1, '2027-01-05': 1 }, skills: { jokers: [60] }, met: ['owl'] })
    expect(fromV1({})).toEqual({ days: {}, skills: {}, met: [] })
  })
})

describe('the week strip and the new card', () => {
  const strip = (done: string[], today: string) => weekStrip(done, today).map((d) => d.state[0]).join('')
  it('shows seven days, filling up toward the treat', () => {
    expect(strip([], '2027-01-05')).toBe('taaaaaa')
    expect(strip(['2027-01-05'], '2027-01-05')).toBe('daaaaaa')
    expect(strip(['2027-01-03', '2027-01-04'], '2027-01-05')).toBe('ddtaaaa')
    const seven = [0, 1, 2, 3, 4, 5, 6].map((n) => addDays('2027-01-05', -n))
    expect(strip(seven, '2027-01-05')).toBe('ddddddd')
    expect(strip(seven, '2027-01-06')).toBe('taaaaaa')
    expect(weekStrip([], '2027-01-05')[0].letter).toBe('T')
  })
  it('counts down to the next official card', () => {
    expect(nextCard('2026-12-28')).toEqual({ year: 2027, days: 94 })
    expect(nextCard('2027-04-01')).toEqual({ year: 2028, days: 366 })
  })
})
