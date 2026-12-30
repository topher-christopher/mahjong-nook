import { useState } from 'react'
import { COACHES } from '../config/coaches'
import { addDays } from '../engine/calendar'
import { FREE_SECTIONS, SECTIONS, lessonsOf } from '../engine/path'
import { SET_SIZE } from '../engine/progress'
import { todayKey, useStore } from '../store'
import { Sheet, Toggle } from '../ui/kit'

/** Only in `npm run dev` and `npm run build:tester`. */
export function TesterPanel() {
  const s = useStore()
  const [open, setOpen] = useState(false)
  const today = todayKey(s)
  const sample = () => s.set({
    skills: { tiles: [...Array(8).fill(60), ...Array(12).fill(92)], jokers: [...Array(8).fill(50), ...Array(12).fill(75)], card: Array(6).fill(50), charleston: Array(6).fill(80) },
    days: { ...s.days, ...Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [addDays(today, -n), 1])) }, tiles: s.tiles + 120,
  })
  const finish = (n: number) => s.set({ marks: { ...s.marks, ...Object.fromEntries(SECTIONS.slice(0, n).flatMap(lessonsOf).map((l) => [l.id, { best: l.number === 2 && l.at > 0 ? 2 : 0, tries: 1 }])) } })
  return <>
    <button className="tester" onClick={() => setOpen(true)}>Tester tools</button>
    {open && <Sheet title="Tester tools" onClose={() => setOpen(false)}>
      <p className="quiet">This panel is stripped from release builds.</p>
      <Toggle label="Skip the paywall" on={s.tester.pro} set={(v) => s.setTester({ pro: v })} />
      <Toggle label="Unlock all coaches" on={s.tester.coaches} set={(v) => s.setTester({ coaches: v })} />
      <Toggle label="Offer a stretch goal on every deal" on={s.tester.goals} set={(v) => s.setTester({ goals: v })} />
      <h3>Coach and app icon</h3>
      <div className="row">{COACHES.map((c) => <button key={c.id} className="btn alt" aria-pressed={s.coach === c.id} onClick={() => { s.setTester({ coaches: true }); s.set({ coach: c.id }) }}>{c.name}</button>)}</div>
      <h3>Date: {today}</h3>
      <div className="row"><button className="btn alt" onClick={() => s.setTester({ dayOffset: s.tester.dayOffset + 1 })}>Next day</button><button className="btn alt" onClick={() => s.setTester({ dayOffset: s.tester.dayOffset + 7 })}>Next week</button><button className="btn alt" onClick={() => s.setTester({ dayOffset: 0 })}>Real date</button></div>
      <h3>Path</h3>
      <div className="row"><button className="btn alt" onClick={() => finish(1)}>Finish section 1</button><button className="btn alt" onClick={() => finish(FREE_SECTIONS)}>Finish the free path</button></div>
      <h3>Nook Tiles: {s.tiles}</h3>
      <div className="row"><button className="btn alt" onClick={() => s.set({ tiles: s.tiles + SET_SIZE })}>Add a full set</button><button className="btn alt" onClick={() => s.set({ tiles: (Math.floor(s.tiles / SET_SIZE) + 1) * SET_SIZE - 5 })}>5 short of a set</button></div>
      <h3>Data</h3>
      <div className="row"><button className="btn alt" onClick={sample}>Add sample progress</button><button className="btn alt" onClick={() => { s.reset(); setOpen(false) }}>Reset everything</button></div>
    </Sheet>}
  </>
}
