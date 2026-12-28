import { useState } from 'react'
import { COACHES } from '../config/coaches'
import { addDays, weekKey } from '../engine/calendar'
import { todayKey, useStore } from '../store'
import { Sheet, Toggle } from '../ui/kit'

/** Only in `npm run dev` and `npm run build:tester`. */
export function TesterPanel() {
  const s = useStore()
  const [open, setOpen] = useState(false)
  const today = todayKey(s)
  const sample = () => s.set({
    checkins: { ...s.checkins, [addDays(weekKey(today), -14)]: { accuracy: 54, skills: { charleston: 45, jokers: 60, dead: 40, discard: 70 } }, [addDays(weekKey(today), -7)]: { accuracy: 74, skills: { charleston: 68, jokers: 80, dead: 65, discard: 82 } } },
    daily: { ...s.daily, ...Object.fromEntries([1, 2, 3, 4, 5].map((n) => [addDays(today, -n), { accuracy: 70 + n * 3, pivots: 1, dead: 0 }])) },
  })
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
      <h3>Data</h3>
      <div className="row"><button className="btn alt" onClick={sample}>Add sample progress</button><button className="btn alt" onClick={() => { s.reset(); setOpen(false) }}>Reset everything</button></div>
    </Sheet>}
  </>
}
