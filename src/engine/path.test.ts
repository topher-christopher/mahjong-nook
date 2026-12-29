import { describe, expect, it } from 'vitest'
import { handById } from './card'
import { addDays, nextCard, weekStrip } from './calendar'
import { FREE_SECTIONS, LEGEND_TRIES, LESSON_COUNT, SECTIONS, buildDailySteps, buildLesson, buildMix, lessonById, lessonFor, lessonsOf, lockOf, sectionState, skillNow, upNext, weakestSkill, type Marks } from './path'
import { EARN, discount, finishLesson, freshDay, fromV1, goalsFor, type LessonResult, type Rewards } from './progress'
import { MAKERS } from './questions'
import { parseTiles } from './tiles'

const fresh: Rewards = { marks: {}, days: {}, tiles: 0, skills: {}, today: freshDay(''), dailyDay: '' }
const result = (id: string, chombos = 0): LessonResult => ({ id, seconds: 90, accuracy: 100, chombos, right: 10, run: 8, answers: [['tiles', 100]] })
const finished = (n: number, best = 0): Marks => Object.fromEntries(SECTIONS.slice(0, n).flatMap(lessonsOf).map((l) => [l.id, { best: l.legend ? 0 : best, tries: 1 }]))

describe('curriculum', () => {
  it('has ten sections that end in a legendary lesson, with valid steps', () => {
    expect(SECTIONS).toHaveLength(10)
    expect(LESSON_COUNT).toBeGreaterThan(40)
    for (const s of SECTIONS) {
      for (const m of [...s.review, ...s.legend]) expect(MAKERS, m).toHaveProperty(m)
      expect(s.legend.length).toBeGreaterThanOrEqual(8)
      for (const l of s.lessons) for (const step of l.steps) {
        if (typeof step === 'string') { if (!step.startsWith('drill:')) expect(MAKERS, step).toHaveProperty(step.split('*')[0]); continue }
        if (step.tiles) expect(parseTiles(step.tiles).length).toBeGreaterThan(0)
        if ('say' in step && step.hand) expect(handById(step.hand)).toBeTruthy()
        if ('ask' in step) expect(new Set(step.a.map((x) => x[0])).size).toBe(step.a.length)
      }
    }
  })
  it('builds every lesson with enough practice in it, and new questions each time', () => {
    for (const l of SECTIONS.flatMap(lessonsOf)) {
      const steps = buildLesson(l, 'a')
      const asks = steps.flatMap((s) => ('make' in s ? [s] : []))
      expect(asks.length, l.id).toBeGreaterThanOrEqual(6)
      expect(new Set(asks.map((s) => s.key)).size).toBe(asks.length)
      if (l.at < 3) expect(asks.map((s) => s.make(0))).not.toEqual(buildLesson(l, 'b').flatMap((s) => ('make' in s ? [s.make(0)] : [])))
      if (l.at < 3) for (const s of asks) expect(s.make(1)).not.toBe(s.make(0))
    }
    expect(buildDailySteps('2027-01-05')).toHaveLength(5)
    expect(buildMix({}, 'tiles', 'x')).toHaveLength(8)
  }, 60000)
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
    expect(skillNow([])).toEqual({ now: null, was: null })
    expect(skillNow([...Array(8).fill(50), ...Array(12).fill(100)])).toEqual({ now: 100, was: 50 })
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
    expect(discount(finished(FREE_SECTIONS, 1))).toBe(1)
    expect(discount(finished(FREE_SECTIONS))).toBe(5)
    expect(discount(finished(10))).toBe(5)
    expect(sectionState(finished(1), SECTIONS[0]).mastered).toBe(true)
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
