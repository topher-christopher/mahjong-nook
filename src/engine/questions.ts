/** Quick questions about the basics. Each maker is seeded, so a new seed asks the same idea with new tiles. */
import { CARD, LINES, describeLine, lineTiles, type HandSpec, type Line } from './card'
import type { Challenge, QuizOption, Skill } from './challenge'
import { emptyView, makeAim, makeCall, makeDiscard, makeJokerQuiz, makePass, makeShift, makeTarget } from './generate'
import { Table, winningLine, type Exposure } from './coach_scorer'
import { groupName } from './judge'
import { makeRng, pick, shuffle, type Rng } from './rng'
import { BAM, CRAK, DOT, FLOWER, GREEN, JOKER, RED, SOAP, SUITS, copiesOf, countKinds, dragonFor, isDragon, isSuited, isWind, numberOf, plural, suitName, suitOf, suited, tileName, type Kind, type SuitBase } from './tiles'

const NUMBERED = Array.from({ length: 27 }, (_, k) => k)
const WINDS: Kind[] = [27, 28, 29, 30], DRAGONS: Kind[] = [RED, GREEN, SOAP]
const WORDS = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight']
const cap = (word: string) => word[0].toUpperCase() + word.slice(1)
/** "Two (2)" */
const both = (n: number) => `${cap(WORDS[n])} (${n})`
const LOOK: Record<SuitBase, string> = { [DOT]: 'Round circles mean Dots.', [BAM]: 'Bamboo sticks mean Bams.', [CRAK]: 'A number above a Chinese character means Craks.' }
const byRack = (a: Kind, b: Kind) => (a === FLOWER ? -1 : a) - (b === FLOWER ? -1 : b)
const an = (word: string) => (/^[aeiou8]/i.test(word) ? `an ${word}` : `a ${word}`)

/** One line that helps you remember the tile. */
function lookOf(k: Kind): string {
  if (k === BAM) return 'The 1 Bam is the odd one out: a plant or a bird instead of a single stick.'
  if (isSuited(k)) return LOOK[suitOf(k)]
  if (isWind(k)) return `Winds carry their first letter: ${tileName(k)[0]} for ${tileName(k)}.`
  return k === SOAP ? 'Soap is the White Dragon. Look for the frame.' : k === RED ? 'The Red Dragon is the red character with no number.' : k === GREEN ? 'The Green Dragon is the green character with no number.' : `There are eight ${plural(k)} in the set.`
}
/** How to read this exact tile. */
const readOf = (k: Kind) => (k === BAM ? lookOf(k) : k < BAM ? `Count the circles: ${numberOf(k)}.` : k < CRAK ? `Count the sticks: ${numberOf(k)}.` : `The number on top says ${numberOf(k)}, and the character means Crak.`)
const wordFor = (size: number) => (size === 2 ? 'pair' : groupName(size))
/** Tiles that are easy to confuse with this one. */
function lookalikes(k: Kind, rng: Rng, n: number): Kind[] {
  if (!isSuited(k)) return shuffle([...WINDS, ...DRAGONS].filter((x) => x !== k), rng).sort((a, b) => Number(isWind(b) === isWind(k)) - Number(isWind(a) === isWind(k))).slice(0, n)
  const others = SUITS.filter((s) => s !== suitOf(k)).map((s) => suited(s, numberOf(k)))
  const near = [-2, -1, 1, 2].map((d) => numberOf(k) + d).filter((x) => x >= 1 && x <= 9).map((x) => suited(suitOf(k), x))
  return shuffle([...shuffle(near, rng).slice(0, Math.ceil(n / 2)), ...shuffle(others, rng)].slice(0, n), rng)
}
type Extra = { show?: Kind[]; showHand?: string; bare?: boolean; discards?: Kind[] }
function quiz(seed: string, skill: Skill, title: string, prompt: string, options: QuizOption[], { discards, ...extra }: Extra = {}): Challenge {
  return { id: seed, skill, type: 'quiz', title, prompt, view: { ...emptyView(), discards: discards ?? [] }, options: shuffle(options, makeRng(`${seed}:order`)), ...extra }
}
const tap = (seed: string, title: string, prompt: string, options: Kind[], ok: (k: Kind) => boolean, why: string, skill: Skill = 'tiles'): Challenge =>
  ({ id: seed, skill, type: 'tap', title, prompt, view: emptyView(), options, right: options.flatMap((k, i) => (ok(k) ? [i] : [])), why, bare: true })
const opt = (label: string, correct: boolean, why: string, more: Partial<QuizOption> = {}): QuizOption => ({ label, correct, why, ...more })
/** The right number and two nearby wrong ones. */
function counts(right: number, why: string, rng: Rng, k: Kind, max = 4): QuizOption[] {
  const wrong = shuffle(Array.from({ length: max + 1 }, (_, n) => n).filter((n) => n !== right), rng).sort((a, b) => Math.abs(a - right) - Math.abs(b - right)).slice(0, 2)
  const more = (n: number) => (n ? { tiles: Array<Kind>(n).fill(k) } : {})
  return [opt(both(right), true, why, more(right)), ...wrong.map((n) => opt(both(n), false, 'Count it once more.', more(n)))]
}
const suitsUsed = (h: HandSpec) => new Set(h.groups.flatMap((g) => g.tiles ?? [g.tile!]).flatMap((t) => (t.kind === 'num' ? [t.suit] : t.kind === 'dragon' && t.suit ? [t.suit] : []))).size
/** The 14 tiles you would really hold: a set has only four of most tiles, so a quint's fifth is a joker. */
function realTiles(line: Line): Kind[] {
  const used = new Map<Kind, number>()
  return lineTiles(line).map((k) => { const n = (used.get(k) ?? 0) + 1; used.set(k, n); return n > copiesOf(k) ? JOKER : k })
}
/** Whether 14 tiles complete this exact line. */
export function fits(line: Line, kinds: Kind[]): boolean {
  const have = countKinds(kinds)
  for (const [k, n] of line.naturals) if ((have[k] -= n) < 0) return false
  let jokers = have[JOKER]
  for (const [k, n] of line.flexible) { const use = Math.min(n, have[k]); have[k] -= use; jokers -= n - use }
  return jokers === 0 && have.every((n, k) => k === JOKER || n === 0)
}

export const MAKERS = {
  /* ---- Tiles ---- */
  suit: (seed) => {
    const k = pick(NUMBERED, makeRng(seed))
    return quiz(seed, 'tiles', 'Name the suit', 'Which suit is this tile?', SUITS.map((s) => opt(suitName(s), s === suitOf(k), s === suitOf(k) ? lookOf(k) : `Not ${suitName(s)}.`)), { show: [k], bare: true })
  },
  name: (seed) => {
    const rng = makeRng(seed), k = pick(NUMBERED, rng)
    return quiz(seed, 'tiles', 'Name the tile', 'What is this tile called?', [k, ...lookalikes(k, rng, 2)].map((x) => opt(tileName(x), x === k, x === k ? readOf(k) : 'Look at the picture, then the number.')), { show: [k], bare: true })
  },
  honor: (seed) => {
    const rng = makeRng(seed), k = pick([...WINDS, ...DRAGONS], rng)
    return quiz(seed, 'tiles', 'Name the tile', 'What is this tile called?', [k, ...lookalikes(k, rng, 2)].map((x) => opt(tileName(x), x === k, x === k ? lookOf(k) : 'Not quite.')), { show: [k], bare: true })
  },
  kind: (seed) => {
    const rng = makeRng(seed), k = pick(pick([NUMBERED, WINDS, DRAGONS], rng), rng)
    const is = isWind(k) ? 'A Wind' : isDragon(k) ? 'A Dragon' : 'A suit tile'
    return quiz(seed, 'tiles', 'What kind of tile?', 'Which family does this tile belong to?', ['A suit tile', 'A Wind', 'A Dragon'].map((l) => opt(l, l === is, l === is ? `This is the ${tileName(k)}. ${lookOf(k)}` : 'Not this one.')), { show: [k], bare: true })
  },
  find: (seed) => {
    const rng = makeRng(seed), k = pick(NUMBERED, rng)
    return tap(seed, 'Find the tile', `Tap the ${tileName(k)}.`, shuffle([k, ...lookalikes(k, rng, 3)], rng), (x) => x === k, readOf(k))
  },
  findhonor: (seed) => {
    const rng = makeRng(seed), k = pick([...WINDS, ...DRAGONS], rng)
    return tap(seed, 'Find the tile', `Tap the ${k === SOAP ? 'White Dragon' : isWind(k) ? `${tileName(k)} Wind` : tileName(k)}.`, shuffle([k, ...lookalikes(k, rng, 3)], rng), (x) => x === k, lookOf(k))
  },
  /* Winds only, for the lesson before Dragons are introduced. */
  findwind: (seed) => {
    const rng = makeRng(seed), k = pick(WINDS, rng)
    return tap(seed, 'Find the tile', `Tap the ${tileName(k)} Wind.`, shuffle(WINDS, rng), (x) => x === k, lookOf(k))
  },
  windname: (seed) => {
    const rng = makeRng(seed), k = pick(WINDS, rng)
    return quiz(seed, 'tiles', 'Name the tile', 'Which Wind is this?', [k, ...shuffle(WINDS.filter((x) => x !== k), rng).slice(0, 2)].map((x) => opt(tileName(x), x === k, x === k ? lookOf(k) : 'Look at the letter.')), { show: [k], bare: true })
  },
  everywind: (seed) => {
    const rng = makeRng(seed), mine = shuffle(WINDS, rng).slice(0, 2 + Math.floor(rng() * 3))
    return tap(seed, 'Find them all', 'Tap every Wind.', shuffle([...mine, ...shuffle(NUMBERED, rng).slice(0, 8 - mine.length)], rng), isWind, 'Winds are the four letters: N, E, W and S.')
  },
  every: (seed) => {
    const rng = makeRng(seed)
    const s = pick(SUITS, rng)
    const mine = shuffle(NUMBERED.filter((k) => suitOf(k) === s), rng).slice(0, 3 + Math.floor(rng() * 2))
    const rest = shuffle(NUMBERED.filter((k) => suitOf(k) !== s), rng).slice(0, 8 - mine.length)
    return tap(seed, 'Find them all', `Tap every ${suitName(s).slice(0, -1)}.`, shuffle([...mine, ...rest], rng), (k) => suitOf(k) === s, LOOK[s])
  },
  everyhonor: (seed) => {
    const rng = makeRng(seed), winds = rng() < 0.5
    const mine = shuffle(winds ? WINDS : DRAGONS, rng).slice(0, winds ? 3 : 2 + Math.floor(rng() * 2))
    const rest = [...shuffle(winds ? DRAGONS : WINDS, rng).slice(0, 2), ...shuffle(NUMBERED, rng)].slice(0, 8 - mine.length)
    return tap(seed, 'Find them all', `Tap every ${winds ? 'Wind' : 'Dragon'}.`, shuffle([...mine, ...rest], rng), winds ? isWind : isDragon, winds ? 'Winds are the four letters: N, E, W and S.' : 'The Dragons are the red character, the green character and the framed Soap.')
  },
  odd: (seed) => {
    const rng = makeRng(seed), [s, other] = shuffle(SUITS, rng)
    const three = shuffle(NUMBERED.filter((k) => suitOf(k) === s), rng).slice(0, 3), one = suited(other, 1 + Math.floor(rng() * 9))
    return tap(seed, 'Odd one out', 'Three tiles share a suit. Tap the one that doesn\'t.', shuffle([...three, one], rng), (k) => k === one, `The ${tileName(one)} is the odd one out. The other three are ${suitName(s)}.`)
  },
  pairs: (seed) => {
    const rng = makeRng(seed), n = 2 + Math.floor(rng() * 8)
    const four = [...SUITS.map((s) => suited(s, n)), suited(pick(SUITS, rng), n === 9 ? 8 : n + 1)]
    return { id: seed, skill: 'tiles', type: 'match', title: 'Match them up', prompt: 'Tap a tile, then its name.', view: emptyView(), pairs: shuffle(four, rng).map((k) => [k, tileName(k)]), why: 'Same number, three suits: circles, sticks and characters.', bare: true }
  },
  pairshonor: (seed) => {
    const rng = makeRng(seed)
    const four = [...DRAGONS, pick(WINDS, rng)]
    return { id: seed, skill: 'tiles', type: 'match', title: 'Match them up', prompt: 'Tap a tile, then its name.', view: emptyView(), pairs: shuffle(four, rng).map((k) => [k, tileName(k)]), why: 'Winds have letters. Dragons are red, green, and the framed Soap.', bare: true }
  },
  copies: (seed) => {
    const k = pick([...NUMBERED, ...WINDS, ...DRAGONS], makeRng(seed))
    return quiz(seed, 'tiles', 'How many?', `How many copies of the ${tileName(k)} are in the set?`, [opt(both(4), true, 'Every numbered tile, Wind and Dragon has four copies.'), opt(both(8), false, 'Only Flowers and Jokers come in eights.'), opt(both(2), false, 'There are more than that.')], { show: [k] })
  },
  eights: (seed) => {
    const rng = makeRng(seed), k = rng() < 0.6 ? pick([FLOWER, JOKER], rng) : pick([...NUMBERED, ...WINDS, ...DRAGONS], rng), n = copiesOf(k)
    return quiz(seed, 'jokers', 'How many?', `How many copies of the ${tileName(k)} are in the set?`, [4, 8, 6].map((x) => opt(both(x), x === n, x === n ? 'Flowers and Jokers come in eights. Everything else comes in fours.' : 'Not that many.')), { show: [k] })
  },
  left: (seed) => {
    const rng = makeRng(seed), k = pick([...NUMBERED, ...WINDS, ...DRAGONS], rng), mine = 1 + Math.floor(rng() * 2), out = Math.floor(rng() * 3), left = 4 - mine - out
    return quiz(seed, 'tiles', 'Count to four', `You hold ${WORDS[mine]} ${mine > 1 ? plural(k) : tileName(k)} and ${out ? `${WORDS[out]} ${out > 1 ? 'are' : 'is'}` : 'none are'} on the table. How many could still turn up?`, counts(left, `Four in the set, minus your ${WORDS[mine]}${out ? `, minus the ${WORDS[out]} on the table` : ''}, leaves ${WORDS[left]}.`, rng, k), { show: Array<Kind>(mine).fill(k), discards: Array<Kind>(out).fill(k) })
  },
  dragonsuit: (seed) => {
    const s = pick(SUITS, makeRng(seed)), d = dragonFor(s)
    return quiz(seed, 'tiles', 'Partners', `Which Dragon goes with ${suitName(s)}?`, DRAGONS.map((k) => opt(tileName(k), k === d, k === d ? 'Green goes with Bams, Red with Craks, and Soap with Dots. Cards call this the matching Dragon.' : 'That one partners a different suit.', { tiles: [k] })))
  },
  /* ---- Jokers and groups ---- */
  legal: (seed) => {
    const rng = makeRng(seed), k = pick([...NUMBERED, ...WINDS, ...DRAGONS], rng), size = rng() < 0.45 ? 2 : 3 + Math.floor(rng() * 3), ok = size > 2
    const jokers = size === 2 ? 1 : Math.max(size - 4, 1 + Math.floor(rng() * 2))
    const yes = `Yes, that's a legal ${wordFor(size)}`, no = "No, jokers can't do that"
    return quiz(seed, 'jokers', 'Is it allowed?', 'These tiles make one finished group. Is it allowed?', [opt(yes, ok, ok ? `Count every tile: ${WORDS[size - jokers]} real and ${WORDS[jokers]} ${jokers > 1 ? 'jokers' : 'joker'} make ${WORDS[size]}, a ${wordFor(size)}. Groups of three or more may use jokers${size - jokers === 1 ? ', even next to a single real tile' : ''}.` : 'Jokers never work in a pair.'), opt(no, !ok, ok ? 'Count the finished group, not just the real tiles.' : 'Count every tile: one real and one joker make two. That\'s a pair, and both tiles in a pair must be real.')], { show: [...Array<Kind>(size - jokers).fill(k), ...Array<Kind>(jokers).fill(JOKER)] })
  },
  group: (seed) => {
    const rng = makeRng(seed), k = pick([...NUMBERED, ...WINDS, ...DRAGONS], rng), size = 2 + Math.floor(rng() * 4), jokers = size === 5 ? 1 : size > 2 && rng() < 0.4 ? 1 : 0
    const sizes = shuffle([2, 3, 4, 5].filter((n) => n !== size), rng).slice(0, 2)
    const label = (n: number) => `A ${wordFor(n)}`
    return quiz(seed, 'jokers', 'Name the group', 'What do you call this group?', [size, ...sizes].map((n) => opt(label(n), n === size, n === size ? 'Two is a pair, three a pung, four a kong, five a quint. Jokers count toward the total.' : `That would be ${WORDS[n]} tiles.`)), { show: [...Array<Kind>(size - jokers).fill(k), ...Array<Kind>(jokers).fill(JOKER)] })
  },
  jokersfor: (seed) => {
    const rng = makeRng(seed), k = pick([...NUMBERED, ...WINDS, ...DRAGONS], rng), size = 3 + Math.floor(rng() * 3), have = Math.max(size - 3, 1 + Math.floor(rng() * Math.min(3, size - 1))), n = size - have
    return quiz(seed, 'jokers', 'Finish the group', `You hold ${WORDS[have]} ${have > 1 ? plural(k) : tileName(k)}. How many jokers would make a ${groupName(size)}?`, counts(n, `A ${groupName(size)} is ${WORDS[size]} tiles. You have ${WORDS[have]}, so ${WORDS[n]} more.`, rng, JOKER, 3), { show: Array<Kind>(have).fill(k) })
  },
  joins: (seed) => {
    const rng = makeRng(seed), k = pick([...NUMBERED, ...WINDS, ...DRAGONS], rng), size = pick([2, 2, 3, 3, 3, 4], rng), ok = size > 2
    const real = ok ? 1 + Math.floor(rng() * (size - 1)) : 1, jokers = size - real, word = wordFor(size)
    return quiz(seed, 'jokers', 'What does the hand ask for?', `Your hand asks for a ${word} of ${plural(k)}, which is ${WORDS[size]} tiles. Do these finish it?`, [
      opt('Yes, that finishes it', ok, ok ? `A finished ${word} has ${WORDS[size]} tiles, so jokers may fill the gaps. ${cap(WORDS[real])} real and ${WORDS[jokers]} ${jokers > 1 ? 'jokers' : 'joker'} is fine.` : 'Not this time.'),
      opt("No, the joker can't go there", !ok, ok ? 'It can. What counts is the size of the finished group.' : `A finished pair has only two tiles, so both must be real. You still need another ${tileName(k)}.`),
    ], { show: [...Array<Kind>(real).fill(k), ...Array<Kind>(jokers).fill(JOKER)] })
  },
  fill: (seed) => makeJokerQuiz(seed, 'fill'),
  swap: (seed) => makeJokerQuiz(seed, 'swap'),
  real: (seed) => {
    const rng = makeRng(seed)
    const h = pick(CARD.hands.filter((x) => x.groups.filter((g) => g.jokerEligible).length > 1 && x.groups.some((g) => !g.jokerEligible)), rng)
    const line = pick(LINES.filter((l) => l.hand.id === h.id), rng)
    const label = (kinds: Kind[]) => (new Set(kinds).size > 1 ? 'The mixed group' : `The ${wordFor(kinds.length)} of ${plural(kinds[0])}`)
    const no = pick(line.groups.filter((g) => !g.joker), rng), yes = shuffle(line.groups.filter((g) => g.joker), rng).slice(0, 2)
    return quiz(seed, 'jokers', 'Real tiles only', `These are parts of ${h.name}, a hand on our card. Which part must be all real tiles?`, [opt(label(no.kinds), true, 'Pairs and singles are always real tiles, so collect those first.', { tiles: no.kinds }), ...yes.map((g) => opt(label(g.kinds), false, 'Jokers can help there.', { tiles: g.kinds }))])
  },
  /* ---- Card ---- */
  suits: (seed) => {
    const rng = makeRng(seed), h = pick(CARD.hands.filter((x) => suitsUsed(x) > 0), rng), n = suitsUsed(h)
    return quiz(seed, 'card', 'Read the colors', `How many suits does ${h.name} use?`, [1, 2, 3].map((x) => opt(both(x), x === n, x === n ? `${h.suits.replace(/, X = .*/, '')}. You choose which suits to use.` : 'Look at the pictures again.')), { showHand: h.id })
  },
  like: (seed) => {
    const rng = makeRng(seed), k = pick(NUMBERED, rng), s = pick(SUITS.filter((x) => x !== suitOf(k)), rng), right = suited(s, numberOf(k))
    const wrong = shuffle(NUMBERED.filter((x) => numberOf(x) !== numberOf(k)), rng).slice(0, 3)
    return tap(seed, 'Like numbers', `Tap the like number for ${tileName(k)}.`, shuffle([right, ...wrong], rng), (x) => x === right, `Like numbers are the same number in different suits, so ${tileName(k)} goes with ${tileName(right)}.`, 'card')
  },
  next: (seed) => {
    const rng = makeRng(seed), s = pick(SUITS, rng), n = 1 + Math.floor(rng() * 6), right = suited(s, n + 3), other = pick(SUITS.filter((x) => x !== s), rng)
    const wrong = [suited(other, n + 3), n + 4 <= 9 ? suited(s, n + 4) : suited(other, n + 2), suited(other, n)]
    return { ...tap(seed, 'What comes next?', `A run in one suit goes ${[0, 1, 2].map((d) => tileName(suited(s, n + d))).join(', ')}. Tap the next tile.`, shuffle([right, ...wrong], rng), (x) => x === right, `Runs count up in the same suit, so ${tileName(right)} is next.`, 'card'), bare: false }
  },
  which: (seed) => {
    const rng = makeRng(seed), line = pick(LINES, rng), mine = realTiles(line)
    const clash = new Set(LINES.filter((l) => fits(l, mine)).map((l) => l.hand.id))
    const others = shuffle(CARD.hands.filter((h) => !clash.has(h.id) && h.section !== line.hand.section), rng).slice(0, 2)
    return quiz(seed, 'card', 'Which hand is it?', 'These 14 tiles win. Which line do they match?', [line.hand, ...others].map((h) => opt(h.name, h.id === line.hand.id, h.id === line.hand.id ? `This is ${describeLine(line)}. Count the groups, then check the numbers.` : `${h.name} asks for different groups.`, { hand: h.id })), { show: mine.sort(byRack) })
  },
  missing: (seed) => {
    const rng = makeRng(seed), line = pick(LINES, rng), all = realTiles(line), gone = pick(all.filter((k) => k !== JOKER), rng)
    const rack = [...all]; rack.splice(rack.indexOf(gone), 1)
    const wrong = shuffle([...new Set([...lookalikes(gone === FLOWER ? RED : gone, rng, 5), ...shuffle(NUMBERED, rng).slice(0, 6)])].filter((k) => k !== gone && !winningLine([...rack, k], [])), rng).slice(0, 2)
    return quiz(seed, 'card', 'One tile away', `You're one tile from ${describeLine(line)}. Which tile finishes it?`, [opt(tileName(gone), true, `${an(tileName(gone))[0].toUpperCase()}${an(tileName(gone)).slice(1)} completes the line.`, { tiles: [gone] }), ...wrong.map((k) => opt(tileName(k), false, `The line has no room for ${an(tileName(k))}.`, { tiles: [k] }))], { show: rack.sort(byRack), showHand: line.hand.id })
  },
  aim: (seed) => makeAim(seed),
  mahjong: (seed) => {
    const rng = makeRng(seed)
    for (;;) {
      const line = pick(LINES, rng), all = realTiles(line), kind = pick(['win', 'win', 'wrong', 'joker'], rng)
      const gone = pick(all.filter((k) => k !== JOKER), rng), rack = [...all]
      rack.splice(rack.indexOf(gone), 1)
      let offered = gone, stuck = gone
      if (kind === 'wrong') offered = pick(lookalikes(gone === FLOWER ? RED : gone, rng, 4), rng)
      if (kind === 'joker') {
        if (!line.naturals.length) continue
        stuck = pick(line.naturals, rng)[0]
        if (stuck === gone || !rack.includes(stuck)) continue
        rack[rack.indexOf(stuck)] = JOKER
      }
      if (rack.filter((k) => k === offered).length >= copiesOf(offered) || !!winningLine([...rack, offered], []) !== (kind === 'win')) continue
      return quiz(seed, 'calls', 'Is it Mahjong?', `You're going for ${describeLine(line)}. Someone discards ${an(tileName(offered))}. Is it Mahjong?`, [
        opt('Yes, Mahjong!', kind === 'win', kind === 'win' ? 'Every group is complete, and any hand may claim its last tile from a discard.' : 'Check each group against the card.'),
        opt("No, it's the wrong tile", kind === 'wrong', kind === 'wrong' ? `Close, but the tile you need is ${an(tileName(gone))}.` : kind === 'win' ? 'It fits exactly where the gap is.' : 'The discard fits. Look at your jokers.'),
        opt("No, a joker can't go there", kind === 'joker', kind === 'joker' ? `One of your jokers is standing in for ${an(tileName(stuck))}, in a spot that takes real tiles only.` : 'Pairs and singles are all real here.'),
      ], { show: rack.sort(byRack), showHand: line.hand.id })
    }
  },
  /* ---- Play ---- */
  pass: (seed) => makePass(seed),
  blind: (seed) => makePass(seed, true, makeRng(seed)() < 0.5),
  discard: (seed) => makeDiscard(seed),
  call: (seed) => makeCall(seed),
  tempt: (seed) => makeCall(seed, undefined, 'leave'),
  target: (seed) => makeTarget(seed),
  shift: (seed) => makeShift(seed),
  guard: (seed) => {
    const rng = makeRng(seed)
    for (;;) {
      const line = pick(LINES.filter((l) => !l.hand.concealed && l.flexible.length > 1), rng), seat = 1 + Math.floor(rng() * 3)
      const shown: Exposure[] = shuffle(line.flexible, rng).slice(0, 2).map(([k, size]) => ({ k, size, jokers: Math.max(0, size - copiesOf(k)) + (size > 2 && rng() < 0.4 && size <= copiesOf(k) ? 1 : 0) }))
      const view = { ...emptyView(), exposures: [0, 1, 2, 3].map((s) => (s === seat ? shown : [])) }
      const table = new Table(view), loose = shuffle([...NUMBERED, ...WINDS, ...DRAGONS].filter((k) => !shown.some((e) => e.k === k)), rng)
      const hot = [...loose].sort((a, b) => table.dangerOf(b) - table.dangerOf(a))[0], cool = loose.filter((k) => table.dangerOf(k) === 0).slice(0, 2)
      if (table.dangerOf(hot) < 0.6 || cool.length < 2) continue
      const uses = lineTiles(line).includes(hot), who = ['', 'The player on your right', 'The player across', 'The player on your left'][seat]
      const c = quiz(seed, 'discard', 'Read the table', `${who} is showing these groups. Which of your loose tiles is riskiest to throw?`, [
        opt(tileName(hot), true, `${uses ? `Those groups could be ${describeLine(line)}, which wants` : 'Hands with those groups often want'} ${an(tileName(hot))}. Hold it if you can.`, { tiles: [hot] }),
        ...cool.map((k) => opt(tileName(k), false, `No hand with those groups uses ${an(tileName(k))}.`, { tiles: [k] })),
      ])
      return { ...c, view }
    }
  },
  safer: (seed) => {
    const rng = makeRng(seed), [a, b, c, ...rest] = shuffle([...NUMBERED, ...WINDS, ...DRAGONS], rng), n = 2 + Math.floor(rng() * 2)
    return quiz(seed, 'discard', 'Safest throw', 'None of these help you. Which is least likely to help anyone else?', [opt(tileName(a), true, `${WORDS[n][0].toUpperCase()}${WORDS[n].slice(1)} are already on the table, so hardly anyone can use it.`, { tiles: [a] }), ...[b, c].map((k) => opt(tileName(k), false, `No ${plural(k)} are out yet, so somebody may be collecting them.`, { tiles: [k] }))], { discards: shuffle([...Array<Kind>(n).fill(a), ...rest.slice(0, 7)], rng) })
  },
  cancall: (seed) => {
    const rng = makeRng(seed), k = pick([...NUMBERED, ...WINDS, ...DRAGONS], rng), size = pick([2, 3, 3, 4, 4], rng), jokers = Math.floor(rng() * 2), have = size === 2 ? 1 : 1 + Math.floor(rng() * 3)
    const total = have + jokers + 1, pair = size === 2, ok = !pair && total >= size, word = wordFor(size)
    return quiz(seed, 'calls', 'Can you call it?', `You hold these. Someone discards ${an(tileName(k))}, and it wouldn't win the hand. Can you call it for a ${word}?`, [
      opt('Yes', ok, ok ? `With the discard you have at least ${WORDS[size]}, enough for a ${word}.` : 'Not this time.'),
      opt("No, I don't have enough", !pair && !ok, pair ? 'You would have two tiles.' : ok ? 'Count your jokers and the discard too.' : `A ${word} is ${WORDS[size]} tiles. Even with the discard you'd have ${WORDS[total]}.`),
      opt("No, pairs can't be called", pair, pair ? 'You can only claim a tile for a pair when it wins the hand.' : `A ${word} isn't a pair.`),
    ], { show: [...Array<Kind>(have).fill(k), ...Array<Kind>(jokers).fill(JOKER)] })
  },
  alive: (seed) => {
    const rng = makeRng(seed), zero = rng() < 0.25, k = zero ? SOAP : pick([...NUMBERED, ...WINDS, RED, GREEN], rng), need = zero ? 4 : pick([1, 2, 2], rng)
    const have = Math.floor(rng() * need), out = Math.floor(rng() * (5 - have)), left = 4 - have - out, ok = left >= need - have
    const what = zero ? 'all four Soaps' : need === 2 ? `a pair of ${plural(k)}` : `a single ${tileName(k)}`
    return quiz(seed, 'dead', 'Alive or dead?', `Your line needs ${what}. You hold ${WORDS[have]}, and ${WORDS[out]} ${out === 1 ? 'is' : 'are'} on the table. Can you still finish it?`, [
      opt('Yes, enough are left', ok, ok ? `You need ${WORDS[need - have]} more and ${WORDS[left]} could still turn up.` : 'Count the ones already gone.'),
      opt('No, it\'s dead', !ok, ok ? 'It\'s closer than you think, but it can still be done.' : `You need ${WORDS[need - have]} more real ${need - have === 1 ? 'tile' : 'tiles'}, and ${left ? `only ${WORDS[left]} could still turn up` : 'none are left'}.`),
      opt('Yes, with a joker', false, zero ? 'Those Soaps are zeros in a mixed group, so jokers can\'t help.' : 'Jokers can\'t stand in for pairs or singles.'),
    ], { show: have ? Array<Kind>(have).fill(k) : undefined, discards: Array<Kind>(out).fill(k) })
  },
} satisfies Record<string, (seed: string) => Challenge>
export type Maker = keyof typeof MAKERS
/** These ask the coach, so they take a moment and are never made ahead of time. Their racks are different every time anyway. */
export const SLOW: ReadonlySet<string> = new Set<Maker>(['pass', 'blind', 'discard', 'call', 'tempt', 'target', 'aim', 'shift'])

/** Two questions with the same print look the same to a player. */
export function printOf(c: Challenge): string {
  const right = c.type === 'quiz' ? c.options.filter((o) => o.correct).map((o) => o.label) : c.type === 'tap' ? c.right.map((i) => c.options[i]).sort() : c.type === 'match' ? c.pairs.map((p) => p[0]).sort() : c.view.rack
  return JSON.stringify([c.prompt, c.type === 'quiz' ? c.show : 0, right])
}
/** What a question is about, when it's about one tile or one hand: two in a row on the same one feel like a repeat. */
export function subjectOf(c: Challenge): string {
  if (c.type === 'tap') return c.right.length === 1 ? tileName(c.options[c.right[0]]) : ''
  if (c.type !== 'quiz') return ''
  if (c.showHand) return c.showHand
  return c.show?.length && c.show.every((k) => k === c.show![0]) ? tileName(c.show[0]) : ''
}
