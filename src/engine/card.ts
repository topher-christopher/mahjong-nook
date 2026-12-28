import raw from '../assets/data/practice_card_v1.json'
import { DOT, E, FLOWER, GREEN, N, RED, S, SOAP, SUITS, W, dragonFor, suited, tileCode, type Kind, type SuitBase } from './tiles'

export type SuitVar = 'S1' | 'S2' | 'S3'
export type TileSpec =
  | { kind: 'flower' }
  | { kind: 'wind'; which: string }
  | { kind: 'num'; suit: string; value?: number; offset?: number }
  | { kind: 'dragon'; which: string; suit?: string }
export interface GroupSpec {
  label: string; size: number; jokerEligible: boolean; requiresJokers?: boolean
  tile?: TileSpec; tiles?: TileSpec[]
}
export interface HandSpec {
  id: string; section: string; name: string; points: number; concealed: boolean; suits: string
  x?: { min: number; max: number }; groups: GroupSpec[]; coachTag: string
}
export interface Card { title: string; disclaimer: string; sections: { id: string; name: string }[]; hands: HandSpec[] }

export const CARD = raw as unknown as Card
export const handById = (id: string) => CARD.hands.find((h) => h.id === id)!

export interface LineGroup { kinds: Kind[]; joker: boolean; spec: number }
/** One concrete way to complete a hand: every suit, number and dragon chosen. */
export interface Line {
  key: string; hand: HandSpec; groups: LineGroup[]
  /** Copies that must be natural tiles (singles and pairs). */
  naturals: [Kind, number][]
  /** Joker-friendly groups. */
  flexible: [Kind, number][]
  suits: SuitBase[]; x?: number
}

type Env = { suits: Record<SuitVar, SuitBase>; x: number; dragon: Kind }
export function resolve(spec: TileSpec, env: Env): Kind {
  switch (spec.kind) {
    case 'flower': return FLOWER
    case 'wind': return ({ N, E, W, S } as Record<string, Kind>)[spec.which]
    case 'num': return suited(env.suits[spec.suit as SuitVar], spec.value ?? env.x + (spec.offset ?? 0))
    case 'dragon':
      if (spec.which === 'match') return dragonFor(env.suits[spec.suit as SuitVar])
      return ({ red: RED, green: GREEN, soap: SOAP } as Record<string, Kind>)[spec.which] ?? env.dragon
  }
}
const specsOf = (g: GroupSpec) => g.tiles ?? Array.from({ length: g.size }, () => g.tile!)

const PERMS: Record<SuitVar, SuitBase>[] = []
for (const a of SUITS) for (const b of SUITS) for (const c of SUITS) if (a !== b && b !== c && a !== c) PERMS.push({ S1: a, S2: b, S3: c })

export function expandHand(hand: HandSpec): Line[] {
  const anyDragon = hand.groups.some((g) => specsOf(g).some((t) => t.kind === 'dragon' && t.which === 'any'))
  const seen = new Map<string, Line>()
  for (let x = hand.x?.min ?? 0; x <= (hand.x?.max ?? 0); x++)
    for (const suits of PERMS)
      for (const dragon of anyDragon ? [RED, GREEN, SOAP] : [SOAP]) {
        const groups = hand.groups.map((g, spec) => ({ kinds: specsOf(g).map((t) => resolve(t, { suits, x, dragon })), joker: g.jokerEligible, spec }))
        const key = `${hand.id}:${groups.map((g) => g.kinds.map(tileCode).join('') + (g.joker ? '*' : '')).sort().join('|')}`
        if (seen.has(key)) continue
        const naturals = new Map<Kind, number>()
        const flexible: [Kind, number][] = []
        for (const g of groups) {
          if (g.joker) flexible.push([g.kinds[0], g.kinds.length])
          else for (const k of g.kinds) naturals.set(k, (naturals.get(k) ?? 0) + 1)
        }
        const used = SUITS.filter((s) => groups.some((g) => g.kinds.some((k) => k < 27 && k >= s && k < s + 9)))
        seen.set(key, { key, hand, groups, naturals: [...naturals], flexible, suits: used, x: hand.x ? x : undefined })
      }
  return [...seen.values()]
}

export const LINES: Line[] = CARD.hands.flatMap(expandHand)
export const lineByKey = new Map(LINES.map((l) => [l.key, l]))
export const lineTiles = (l: Line): Kind[] => l.groups.flatMap((g) => g.kinds)

const SUIT_WORD: Record<number, string> = { [DOT]: 'Dots', 9: 'Bams', 18: 'Craks' }
/** "Four-Step Run (3 to 6 in Bams)" */
export function describeLine(l: Line): string {
  const suits = l.suits.length === 1 ? ` in ${SUIT_WORD[l.suits[0]]}` : l.suits.length === 2 ? ` in ${SUIT_WORD[l.suits[0]]} and ${SUIT_WORD[l.suits[1]]}` : ''
  if (l.x === undefined) return `${l.hand.name}${suits && ` (${suits.trim().replace(/^in /, '')})`}`
  if (l.hand.section === 'run') return `${l.hand.name} (${l.x} to ${l.x + 3}${suits})`
  if (l.hand.id === 'QU-01') return `${l.hand.name} (${l.x} to ${l.x + 2}${suits})`
  return `${l.hand.name} (${l.x}s${l.suits.length < 3 ? suits : ''})`
}
