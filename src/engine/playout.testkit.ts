import { expect, it } from 'vitest'
import { afterSwap, jokerSwaps, rankBlind, rankCalls, rankDiscards, rankPasses, winningLine } from './coach_scorer'
import { PASSES, YOU, advance, answerClaim, courtesy, declareMahjong, discard, newGame, passTiles, publicView, reviewMoments, takeJoker, voteSecond, waitingOnYou, type Difficulty, type GameState } from './game'

const all = (g: GameState) => [...g.wall, ...g.racks.flat(), ...g.discards.map((d) => d.tile), ...g.exposures.flat().flatMap((e) => e.tiles)]

/** You play the coach's best move every time. */
export function playOut(seed: string, difficulty: Difficulty, blanks = 0): GameState {
  let g = newGame({ seed, difficulty, blanks })
  const total = 152 + blanks
  for (let guard = 0; guard < 600 && g.phase !== 'over'; guard++) {
    if (g.phase === 'charleston') {
      const { own: want, blind } = PASSES[g.pass].blind ? rankBlind(publicView(g))[0].move : { own: rankPasses(publicView(g))[0].move, blind: 0 }
      const left = [...g.racks[YOU]]
      g = passTiles(g, want.map((k) => left.splice(left.findIndex((x) => x.k === k), 1)[0].id), blind)
    } else if (g.phase === 'vote') g = voteSecond(g, true)
    else if (g.phase === 'courtesy') g = courtesy(g, [])
    else if (g.phase === 'claim') g = g.claim!.canWin ? declareMahjong(g) : answerClaim(g, rankCalls(publicView(g), g.claim!.discard.tile.k)[0].move)
    else if (g.phase === 'discard' && g.turn === YOU) {
      if (winningLine(g.racks[YOU].map((x) => x.k), g.exposures[YOU])) g = declareMahjong(g)
      else {
        // Take any joker trade that helps, just as the coach suggests.
        const view = publicView(g), now = rankDiscards(view)[0].score
        const swap = jokerSwaps(view).find((s) => rankDiscards(afterSwap(view, s))[0].score > now)
        if (swap) { g = takeJoker(g, swap); continue }
        const k = rankDiscards(publicView(g))[0].move; g = discard(g, g.racks[YOU].find((x) => x.k === k)!.id) }
    } else g = advance(g)
    if (new Set(all(g).map((x) => x.id)).size !== total || all(g).length !== total) throw new Error(`Tiles lost in ${seed}`)
    g.racks.forEach((r, s) => {
      const n = r.length + g.exposures[s].reduce((a, e) => a + e.size, 0)
      if (n !== 13 && n !== 14) throw new Error(`Seat ${s} holds ${n} tiles`)
    })
  }
  return g
}

export function fullHandTest(seed: string, level: Difficulty, blanks: number) {
  it(`${level}: finishes legally and never loses a tile`, () => {
    const g = playOut(seed, level, blanks)
    expect(waitingOnYou(g)).toBe(true)
    expect(g.phase).toBe('over')
    expect(g.log.every((m) => m.grade === 'Best')).toBe(true)
    const moments = reviewMoments(g.log)
    expect(moments.length).toBeGreaterThanOrEqual(3)
    expect(moments.length).toBeLessThanOrEqual(4)
  }, 20000)
}
