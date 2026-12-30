/** The tile designs, in the order they are collected: each one takes a full set of Nook Tiles. Names live only here. */
export interface TileSetInfo { id: string; name: string; note: string; /** Gold-edged tiles, which need a gap before a gold ring shows up. */ gilt?: boolean }
export const TILE_SETS: TileSetInfo[] = [
  { id: 'classic', name: 'Nook Classic', note: 'The set you learn with' },
  { id: 'porcelain', name: 'Blue Porcelain', note: 'Painted like a favorite teacup' },
  { id: 'blossom', name: 'Cherry Blossom', note: 'A songbird, a fan and a little spring' },
  { id: 'jade', name: 'Jade Garden', note: 'A crane in the bamboo, edged in gold', gilt: true },
  { id: 'wisteria', name: 'Wisteria', note: 'Soft lavender with violet flowers', gilt: true },
  { id: 'moonlight', name: 'Moonlight', note: 'Midnight plum, gold stars and a crescent moon', gilt: true },
  { id: 'marble', name: 'Phoenix Marble', note: 'Black marble, veins of gold and a phoenix', gilt: true },
  { id: 'red', name: 'Lucky Red', note: 'Red lacquer and gold. The last and luckiest', gilt: true },
]
export const GILT = new Set(TILE_SETS.filter((t) => t.gilt).map((t) => t.id))
/** The design of the nth set built, counting from 0. After the last one, the first comes round again. */
export const designOf = (set: number) => TILE_SETS[set % TILE_SETS.length]
