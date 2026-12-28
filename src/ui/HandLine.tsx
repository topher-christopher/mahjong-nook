import { resolve, type HandSpec, type Line, type SuitVar, type TileSpec } from '../engine/card'
import { BAM, CRAK, DOT, SOAP, isSuited, numberOf, suitOf, tileCode, type Kind, type SuitBase } from '../engine/tiles'
import { useStore } from '../store'
import { TileFace } from './kit'

const SPEC_CLASS: Record<string, string> = { S1: 's1', S2: 's2', S3: 's3' }
/** In shorthand, color means "which suit goes with which", not a fixed suit. */
function shortClass(spec: TileSpec | null, k: Kind) {
  if (spec) return spec.kind === 'num' ? SPEC_CLASS[spec.suit] : spec.kind === 'dragon' && spec.suit ? SPEC_CLASS[spec.suit] : 'n'
  return isSuited(k) ? ({ [DOT]: 's1', [BAM]: 's2', [CRAK]: 's3' } as Record<number, string>)[suitOf(k)] : 'n'
}
const shortText = (k: Kind) => (isSuited(k) ? String(numberOf(k)) : tileCode(k))

export function LineTiles({ line }: { line: Line }) {
  return <Groups groups={line.groups.map((g) => ({ kinds: g.kinds, joker: g.joker, specs: null }))} />
}
export function SpecTiles({ hand }: { hand: HandSpec }) {
  const env = { suits: { S1: DOT, S2: BAM, S3: CRAK } as Record<SuitVar, SuitBase>, x: hand.x ? 3 : 0, dragon: SOAP }
  return <Groups groups={hand.groups.map((g) => { const specs = g.tiles ?? Array.from({ length: g.size }, () => g.tile!); return { kinds: specs.map((s) => resolve(s, env)), joker: g.jokerEligible, specs } })} />
}
function Groups({ groups }: { groups: { kinds: Kind[]; joker: boolean; specs: TileSpec[] | null }[] }) {
  const short = useStore((s) => s.settings.shorthand)
  return (
    <span className={`line ${short ? 'short' : ''}`}>{groups.map((g, i) => (
      <span key={i} className={`grp ${g.joker ? 'jk' : ''}`}>{g.kinds.map((k, j) => short ? <b key={j} className={shortClass(g.specs?.[j] ?? null, k)}>{shortText(k)}</b> : <TileFace key={j} k={k} />)}</span>
    ))}</span>
  )
}
