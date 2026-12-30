/** Tile kinds are small integers so the coach can count them quickly. */
export type Kind = number

export const DOT = 0, BAM = 9, CRAK = 18
export const N = 27, E = 28, W = 29, S = 30
export const RED = 31, GREEN = 32, SOAP = 33
export const FLOWER = 34, JOKER = 35, BLANK = 36
export const KINDS = 37

/** A physical tile. `id` is unique within one deck. */
export interface Tile { id: number; k: Kind }

export type SuitBase = typeof DOT | typeof BAM | typeof CRAK
export const SUITS: SuitBase[] = [DOT, BAM, CRAK]

/** How many copies of each kind a deck holds (blanks are a table option, counted separately). */
export const copiesOf = (k: Kind) => (k === FLOWER || k === JOKER ? 8 : k === BLANK ? 0 : 4)

export const isSuited = (k: Kind) => k < 27
export const isWind = (k: Kind) => k >= N && k <= S
export const isDragon = (k: Kind) => k >= RED && k <= SOAP
export const numberOf = (k: Kind) => (k % 9) + 1
export const suitOf = (k: Kind): SuitBase => (k < 9 ? DOT : k < 18 ? BAM : CRAK)
export const suited = (suit: SuitBase, n: number): Kind => suit + n - 1

/** Dragon that belongs to each suit: Green with Bams, Red with Craks, Soap with Dots. */
export const dragonFor = (suit: SuitBase): Kind => (suit === BAM ? GREEN : suit === CRAK ? RED : SOAP)

const SUIT_NAMES: Record<number, string> = { [DOT]: 'Dot', [BAM]: 'Bam', [CRAK]: 'Crak' }
const SPECIAL: Record<number, [name: string, code: string, file: string]> = {
  [N]: ['North', 'N', 'wind_n'], [E]: ['East', 'E', 'wind_e'], [W]: ['West', 'W', 'wind_w'], [S]: ['South', 'S', 'wind_s'],
  [RED]: ['Red Dragon', 'R', 'dragon_red'], [GREEN]: ['Green Dragon', 'G', 'dragon_green'], [SOAP]: ['Soap', '0', 'dragon_soap'],
  [FLOWER]: ['Flower', 'F', 'flower'], [JOKER]: ['Joker', 'J', 'joker'], [BLANK]: ['Blank', 'X', 'blank'],
}

export const tileName = (k: Kind) => (isSuited(k) ? `${numberOf(k)} ${SUIT_NAMES[suitOf(k)]}` : SPECIAL[k][0])
export const suitName = (s: SuitBase) => `${SUIT_NAMES[s]}s`
/** File name (without folder) the artwork must use. */
export const tileFile = (k: Kind) => `${isSuited(k) ? `${SUIT_NAMES[suitOf(k)].toLowerCase()}_${numberOf(k)}` : SPECIAL[k][2]}.png`

/** The same face in another tile design, under public/assets/tiles/. */
export const tileArt = (k: Kind, design = 'classic') => (design === 'classic' ? tileFile(k) : `${design}/${tileFile(k).replace('.png', '.webp')}`)

/** Short codes used in the data files: D1..D9, B1..B9, C1..C9, N E W S, R G 0, F J X. */
export const tileCode = (k: Kind) => (isSuited(k) ? `${SUIT_NAMES[suitOf(k)][0]}${numberOf(k)}` : SPECIAL[k][1])
const CODES = new Map<string, Kind>(Array.from({ length: KINDS }, (_, k) => [tileCode(k), k]))
export function parseTile(code: string): Kind {
  const k = CODES.get(code)
  if (k === undefined) throw new Error(`Unknown tile code "${code}"`)
  return k
}
export const parseTiles = (text: string): Kind[] => text.split(/\s+/).filter(Boolean).map(parseTile)

export function plural(k: Kind) {
  return `${tileName(k)}s`
}

const NUMBER_WORDS: Record<number, string> = { 2: 'two', 3: 'three', 4: 'four' }
export function listNames(kinds: Kind[]): string {
  const counts = new Map<Kind, number>()
  for (const k of kinds) counts.set(k, (counts.get(k) ?? 0) + 1)
  const parts = [...counts].map(([k, n]) => (n > 1 ? `${NUMBER_WORDS[n] ?? n} ${plural(k)}` : tileName(k)))
  return joinWords(parts)
}
export function joinWords(parts: string[]): string {
  return parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')}${parts.length > 2 ? ',' : ''} and ${parts[parts.length - 1]}`
}

/** 152 tiles, plus up to 6 optional house blanks. */
export function buildDeck(blanks = 0): Tile[] {
  const deck: Tile[] = []
  for (let k = 0; k < BLANK; k++) for (let c = 0; c < copiesOf(k); c++) deck.push({ id: deck.length, k })
  for (let b = 0; b < Math.min(6, Math.max(0, blanks)); b++) deck.push({ id: deck.length, k: BLANK })
  return deck
}

export function countKinds(kinds: Iterable<Kind>): number[] {
  const c = new Array<number>(KINDS).fill(0)
  for (const k of kinds) c[k]++
  return c
}

/** Rack order: flowers, suits by number, winds, dragons, blanks, jokers. */
const ORDER = (k: Kind) => (k === FLOWER ? -1 : k)
export const sortTiles = (tiles: Tile[]): Tile[] => {
  const rank = (k: Kind) => (k === JOKER ? 99 : k === BLANK ? 98 : ORDER(k))
  return [...tiles].sort((a, b) => rank(a.k) - rank(b.k) || a.id - b.id)
}
