/** Dates as local YYYY-MM-DD keys. All functions are pure so streaks are easy to test. */
export const LAUNCH = '2026-12-27'
const pad = (n: number) => String(n).padStart(2, '0')
export const dateKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const dayIndex = (key: string) => { const [y, m, d] = key.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 86400000) }
const fromIndex = (i: number) => { const d = new Date(i * 86400000); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}` }
export const addDays = (key: string, n: number) => fromIndex(dayIndex(key) + n)
export const dayNumber = (key: string) => Math.max(1, dayIndex(key) - dayIndex(LAUNCH) + 1)
/** Monday that starts the week. */
export const weekKey = (key: string) => { const i = dayIndex(key); return fromIndex(i - ((i + 3) % 7)) }

/**
 * Days in a row, ending today or yesterday. One missed day in any seven is forgiven
 * (a rest day), so a busy evening never wipes out weeks of practice.
 */
export function streak(done: Iterable<string>, today: string): { days: number; doneToday: boolean; rested: boolean } {
  const set = new Set(done)
  const doneToday = set.has(today)
  let i = dayIndex(today) - (doneToday ? 0 : 1)
  let days = 0, lastRest = Infinity, rested = false
  for (;;) {
    if (set.has(fromIndex(i))) days++
    else if (set.has(fromIndex(i - 1)) && lastRest - i >= 7) { lastRest = i; rested = true }
    else break
    i--
  }
  return { days, doneToday, rested: rested && days > 0 }
}
