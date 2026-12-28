import { describe, expect, it } from 'vitest'
import { addDays, dateKey, dayNumber, streak, weekKey } from './calendar'
import { buildDaily, legalTable } from './generate'
import { winningLine } from './coach_scorer'

describe('daily coach', () => {
  it('is identical for everyone on the same date and legal all week', () => {
    expect(buildDaily('2027-01-05', 10)).toEqual(buildDaily('2027-01-05', 10))
    for (let i = 0; i < 7; i++) {
      const key = addDays('2027-01-05', i)
      const d = buildDaily(key, dayNumber(key))
      expect(d.steps.map((s) => s.type)).toEqual(['pass', 'target', 'discard', 'discard', 'call'])
      for (const s of d.steps) expect(legalTable(s.view), `${key} ${s.title}`).toBe(true)
      expect(d.steps.map((s) => s.view.rack.length)).toEqual([13, 14, 14, 14, 13])
      expect(winningLine(d.steps[1].view.rack, [])).toBeNull()
    }
  }, 20000)
})

describe('streaks', () => {
  const days = (...k: string[]) => k
  it('counts consecutive days and waits until tomorrow to break', () => {
    expect(streak(days('2027-01-03', '2027-01-04', '2027-01-05'), '2027-01-05')).toMatchObject({ days: 3, doneToday: true })
    expect(streak(days('2027-01-03', '2027-01-04'), '2027-01-05')).toMatchObject({ days: 2, doneToday: false })
  })
  it('forgives one missed day per week, not two', () => {
    expect(streak(days('2027-01-01', '2027-01-02', '2027-01-04', '2027-01-05'), '2027-01-05').days).toBe(4)
    expect(streak(days('2027-01-01', '2027-01-02', '2027-01-05'), '2027-01-05').days).toBe(1)
    expect(streak(days('2027-01-01', '2027-01-03', '2027-01-05'), '2027-01-05').days).toBe(2)
  })
  it('handles month ends and weeks', () => {
    expect(dateKey(new Date(2027, 0, 5))).toBe('2027-01-05')
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01')
    expect(weekKey('2027-01-03')).toBe('2026-12-28')
    expect(weekKey('2027-01-04')).toBe('2027-01-04')
  })
})
