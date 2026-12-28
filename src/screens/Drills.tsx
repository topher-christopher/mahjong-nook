import { useState } from 'react'
import { SKILLS } from '../engine/challenge'
import { DRILLS } from '../engine/content'
import { isPro, newlyUnlocked, useStore } from '../store'
import { ChallengeView } from '../ui/ChallengeView'
import { UnlockSheet } from './CoachScreen'
import { Page, go } from '../ui/kit'
import { Paywall } from '../ui/Sheets'
import type { Coach } from '../config/coaches'

export function DrillList() {
  const s = useStore()
  const [wall, setWall] = useState(false)
  return (
    <Page title="Scenario Drills" back="learn/practice">
      <p className="quiet">One situation, one decision, and the reason behind it. Works offline.</p>
      <div className="lessons">{DRILLS.map((d) => {
        const locked = !d.free && !isPro(s), score = s.drills[d.id]
        return <button key={d.id} className="path" onClick={() => (locked ? setWall(true) : go(`drill/${d.id}`))}><span><b>{d.title}</b><small>{SKILLS[d.skill].name}</small></span><em>{score !== undefined ? `${score}%` : locked ? 'Locked' : ''}</em></button>
      })}</div>
      {wall && <Paywall reason="Four starter drills are free. The full set adds blind passing, concealed traps and reading the table." onClose={() => setWall(false)} />}
    </Page>
  )
}
export function DrillPlayer({ id }: { id: string }) {
  const s = useStore()
  const at = DRILLS.findIndex((d) => d.id === id)
  const d = DRILLS[at]
  const [unlocked, setUnlocked] = useState<Coach | null>(null)
  const open = (x: typeof d | undefined) => !!x && (x.free || isPro(s))
  if (!d || !open(d)) return <Page title="Drill" back="drills"><p>This drill isn't open yet.</p></Page>
  const next = DRILLS.slice(at + 1).find(open)
  const leave = () => go(next ? `drill/${next.id}` : 'drills')
  return (
    <Page title={SKILLS[d.skill].name} back="drills">
      <ChallengeView c={d} next={next ? 'Next drill' : 'Back to drills'} onDone={(v) => {
        const before = useStore.getState()
        s.set({ drills: { ...s.drills, [id]: Math.max(s.drills[id] ?? 0, v.accuracy) } })
        const u = newlyUnlocked(before, useStore.getState())
        if (u) setUnlocked(u); else leave()
      }} />
      {unlocked && <UnlockSheet coach={unlocked} onClose={() => { setUnlocked(null); leave() }} />}
    </Page>
  )
}
