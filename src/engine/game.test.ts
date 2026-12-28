import { describe, expect, it } from 'vitest'
import { FLOWER, JOKER, SOAP, BLANK, buildDeck, countKinds, isDragon, isSuited, isWind, parseTile as t, type Tile } from './tiles'
import { PASSES, YOU, courtesy, newGame, passTiles, publicView, useBlank, voteSecond, type GameState } from './game'
import { judgeDiscard } from './judge'

const all = (g: GameState): Tile[] => [...g.wall, ...g.racks.flat(), ...g.discards.map((d) => d.tile), ...g.exposures.flat().flatMap((e) => e.tiles)]
const passable = (g: GameState, n = 3) => g.racks[YOU].filter((x) => x.k !== JOKER && x.k !== BLANK).slice(0, n).map((x) => x.id)
const throughCharleston = (g: GameState) => {
  for (let i = 0; i < 3; i++) g = passTiles(g, passable(g))
  return courtesy(voteSecond(g, false), [])
}

describe('deck', () => {
  it('holds exactly 152 standard tiles', () => {
    const deck = buildDeck()
    expect(deck).toHaveLength(152)
    expect(new Set(deck.map((x) => x.id)).size).toBe(152)
    const n = (f: (k: number) => boolean) => deck.filter((x) => f(x.k)).length
    expect([n(isSuited), n(isWind), n(isDragon), n((k) => k === FLOWER), n((k) => k === JOKER)]).toEqual([108, 16, 12, 8, 8])
  })
  it('keeps house blanks separate from Soap', () => {
    const c = countKinds(buildDeck(6).map((x) => x.k))
    expect([c[SOAP], c[BLANK]]).toEqual([4, 6])
    expect(buildDeck(99)).toHaveLength(158)
  })
})

describe('Charleston', () => {
  it('runs right, across, left, then left, across, right', () => {
    expect(PASSES.map((p) => p.name)).toEqual(['First Right', 'First Across', 'First Left', 'Second Left', 'Second Across', 'Second Right'])
    expect(PASSES.filter((p) => p.blind).map((p) => p.name)).toEqual(['First Left', 'Second Right'])
  })
  it('moves tiles to the right seat and keeps every rack the same size', () => {
    for (const seed of ['a', 'b', 'c']) {
      let g = newGame({ seed, east: 1 })
      for (let i = 0; i < 3; i++) {
        const ids = passable(g)
        g = passTiles(g, ids)
        expect(ids.every((id) => g.racks[PASSES[i].to].some((x) => x.id === id))).toBe(true)
        expect(g.racks.map((r) => r.length)).toEqual([13, 14, 13, 13])
      }
      expect(g.phase).toBe('vote')
      expect(new Set(all(g).map((x) => x.id)).size).toBe(152)
    }
  })
  it('allows blind passes only on First Left and Second Right', () => {
    let g = newGame({ seed: 'blind', difficulty: 'hard' })
    expect(() => passTiles(g, passable(g, 1), 2)).toThrow(/Blind/)
    g = passTiles(g, passable(g)); expect(() => passTiles(g, [], 3)).toThrow(/Blind/)
    g = passTiles(g, passable(g))
    const before = g.racks[YOU].length
    g = passTiles(g, passable(g, 1), 2)
    expect(g.received).toHaveLength(1)
    expect(g.racks[YOU]).toHaveLength(before)
    expect(new Set(all(g).map((x) => x.id)).size).toBe(152)
  })
  it('refuses jokers, blanks and wrong counts', () => {
    const g = newGame({ seed: 'x', blanks: 6 })
    const joker = { id: 9001, k: JOKER }, blank = { id: 9002, k: BLANK }
    const rigged = { ...g, racks: g.racks.map((r, i) => (i === YOU ? [...r.slice(2), joker, blank] : r)) }
    const two = passable(rigged, 2)
    expect(() => passTiles(rigged, [...two, 9001])).toThrow(/Jokers/)
    expect(() => passTiles(rigged, [...two, 9002])).toThrow(/Jokers/)
    expect(() => passTiles(rigged, two)).toThrow(/three/)
  })
})

describe('no peeking', () => {
  it('gives the same advice whatever the opponents and wall hold', () => {
    const g = throughCharleston(newGame({ seed: 'peek', east: YOU }))
    const hidden = [...g.racks[1], ...g.racks[2], ...g.racks[3], ...g.wall].reverse()
    const other: GameState = { ...g, racks: [g.racks[0], hidden.splice(0, 13), hidden.splice(0, 13), hidden.splice(0, 13)], wall: hidden }
    expect(publicView(other)).toEqual(publicView(g))
    expect(judgeDiscard(publicView(other), g.racks[YOU][0].k)).toEqual(judgeDiscard(publicView(g), g.racks[YOU][0].k))
    expect(Object.keys(publicView(g)).sort()).toEqual(['discards', 'exposures', 'rack', 'seat', 'wallCount'])
  })
})

describe('blanks', () => {
  it('trades a blank for a discard but never for a joker', () => {
    const g = throughCharleston(newGame({ seed: 'z', east: YOU, blanks: 6 }))
    const d = (k: string, id: number) => ({ tile: { id, k: t(k) }, seat: 1 })
    const rigged: GameState = { ...g, racks: g.racks.map((r, i) => (i === YOU ? [...r.filter((x) => x.k !== BLANK), { id: 800, k: BLANK }] : r)), discards: [d('B2', 801), d('J', 802)] }
    expect(useBlank(rigged, 801).racks[YOU].some((x) => x.id === 801)).toBe(true)
    expect(() => useBlank(rigged, 802)).toThrow()
  })
})
