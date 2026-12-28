import { useRef, useState, type PointerEvent } from 'react'
import { tileName, type Tile } from '../engine/tiles'
import { TileFace, type Mark } from './kit'

interface Props { tiles: Tile[]; selected?: number[]; marks?: Mark[]; onTap?: (id: number) => void; onReorder?: (ids: number[]) => void; blocked?: (t: Tile) => boolean }
interface Drag { id: number; from: number; over: number; x: number; y: number; startX: number; startY: number; moved: boolean; slots: DOMRect[] }

/** Tap to choose, drag to rearrange. Two rows in portrait, one in landscape. */
export function Rack({ tiles, selected = [], marks, onTap, onReorder, blocked }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const order = [...tiles]
  if (drag?.moved) order.splice(drag.over, 0, ...order.splice(drag.from, 1))

  const down = (e: PointerEvent<HTMLButtonElement>, id: number, from: number) => {
    if (e.button || !box.current) return
    e.currentTarget.setPointerCapture(e.pointerId)
    setDrag({ id, from, over: from, x: 0, y: 0, startX: e.clientX, startY: e.clientY, moved: false, slots: [...box.current.children].map((c) => c.getBoundingClientRect()) })
  }
  const move = (e: PointerEvent) => {
    if (!drag || !onReorder) return
    const x = e.clientX - drag.startX, y = e.clientY - drag.startY
    if (!drag.moved && Math.hypot(x, y) < 8) return
    let over = drag.over, near = Infinity
    drag.slots.forEach((r, i) => { const d = Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)); if (d < near) { near = d; over = i } })
    setDrag({ ...drag, x, y, over, moved: true })
  }
  const up = () => {
    if (!drag) return
    if (drag.moved) onReorder?.(order.map((t) => t.id))
    else onTap?.(drag.id)
    setDrag(null)
  }
  return (
    <div className="rack"><div className="rack-in" ref={box}>
      {order.map((t, i) => {
        const held = drag?.moved && drag.id === t.id
        const a = held ? drag.slots[drag.from] : null, b = held ? drag.slots[drag.over] : null
        const on = selected.includes(t.id)
        return (
          <button key={t.id} type="button" className={`slot ${on ? 'up' : ''} ${held ? 'held' : ''}`} aria-pressed={on} aria-label={tileName(t.k)}
            aria-disabled={blocked?.(t) || undefined}
            style={a && b ? { transform: `translate(${drag!.x + a.left - b.left}px, ${drag!.y + a.top - b.top}px) scale(1.08)` } : undefined}
            onPointerDown={(e) => down(e, t.id, i)} onPointerMove={move} onPointerUp={up} onPointerCancel={() => setDrag(null)}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onTap?.(t.id) } }}>
            <TileFace k={t.k} mark={marks?.[tiles.findIndex((x) => x.id === t.id)]} dim={blocked?.(t)} />
          </button>
        )
      })}
    </div></div>
  )
}
