import { describe, expect, it } from 'vitest'
import { BUILD, CHIME, CHORD, RISE, ROLL, SCALE, nextNote, pianoNote } from './sound'

describe('piano', () => {
  it('has no two notes that clash, in any octave', () => {
    const all = [...SCALE, ...ROLL, ...CHORD, ...CHIME, ...BUILD, ...RISE.flat(), 55, 52]
    for (const a of all) for (const b of all) expect([1, 6, 11]).not.toContain(Math.abs(a - b) % 12)
  })
  it('wanders without leaving the scale or repeating a note', () => {
    let last = -1
    for (let i = 0; i < 500; i++) { const n = nextNote((i * 0.37) % 1); expect(SCALE).toContain(n); expect(n).not.toBe(last); last = n }
  })
  it('starts and ends in silence, never clips, and fades', () => {
    for (const midi of new Set([...SCALE, ...ROLL, ...CHORD, ...CHIME, ...BUILD, ...RISE.flat(), 55, 52])) {
      const d = pianoNote(midi, 22050)
      const peak = (from: number, to: number) => d.slice(from * d.length, to * d.length).reduce((m, v) => Math.max(m, Math.abs(v)), 0)
      expect(Math.abs(d[0])).toBeLessThan(0.001)
      expect(Math.abs(d[d.length - 1])).toBeLessThan(0.001)
      expect(peak(0, 1)).toBeGreaterThan(0.25)
      expect(peak(0, 1)).toBeLessThan(1)
      expect(peak(0.6, 1)).toBeLessThan(peak(0, 0.2) / 3)
    }
  })
})
