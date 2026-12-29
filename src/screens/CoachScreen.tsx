import { COACHES, coachById, type Coach } from '../config/coaches'
import { coachUnlocked, isPro, statOf, useStore } from '../store'
import { play } from '../platform/sound'
import { TESTER } from '../platform/tester'
import { CoachImg, Page, Segments, Sheet, Toggle, asset } from '../ui/kit'
import { useState } from 'react'
import { Paywall } from '../ui/Sheets'

export function CoachScreen({ settings }: { settings?: boolean }) {
  const s = useStore()
  const [wall, setWall] = useState(false)
  return (
    <Page title="Coach">
      <Segments label="Coach" at={settings ? 'coach/settings' : 'coach'} options={[['coach', 'Your coach'], ['coach/settings', 'Settings']]} />
      {!settings && <><p className="quiet">Everyone gives the same advice. Pick the company you like, and the app icon changes to match.</p>
      <div className="coaches">{COACHES.map((c) => {
        const open = coachUnlocked(s, c.id), on = s.coach === c.id
        return (
          <button key={c.id} className={`coach ${on ? 'on' : ''}`} disabled={!open} aria-pressed={on} onClick={() => { s.set({ coach: c.id }); play('note', s.settings.sound) }}>
            <CoachImg id={c.id} pose={on ? 'celebrating' : open ? 'welcome' : 'thinking'} />
            <span><b>{c.name}</b><small>{open ? c.style : `${c.unlock!.text} (${Math.min(statOf(s, c.unlock!.stat), c.unlock!.need)} of ${c.unlock!.need})`}</small></span>
            <img className="appicon" src={`${import.meta.env.BASE_URL}icons/${c.id}-192.png`} alt={`${c.name} app icon`} />
          </button>
        )
      })}</div></>}
      {settings && <section className="panel">
        <Toggle label="Sounds" note="Soft piano notes as you play" on={s.settings.sound} set={(v) => { s.setting({ sound: v }); play('chord', v) }} />
        <Toggle label="Tips during a hand" note="The coach's advice and your closest hands" on={s.settings.wheels} set={(v) => s.setting({ wheels: v })} />
        <Toggle label="Corner labels on tiles" note="Small letters and numbers, like 3B for 3 Bam" on={s.settings.labels} set={(v) => s.setting({ labels: v })} />
        <button className="btn alt" onClick={() => setWall(true)} disabled={isPro(s)}>{isPro(s) ? 'Everything is unlocked' : 'See the full unlock'}</button>
      </section>}
      {TESTER && settings && <section className="panel"><h2>For testers</h2>
        <Toggle label="Full version" note="Switch between the free and paid app. Your progress stays put." on={s.tester.pro} set={(v) => s.setTester({ pro: v })} />
      </section>}
      <img className="foot-mark" src={asset('ui/mahjong_nook.webp')} alt="" />
      {wall && <Paywall reason="One payment opens every section and every hand review." onClose={() => setWall(false)} />}
    </Page>
  )
}
export function UnlockSheet({ coach, onClose }: { coach: Coach; onClose: () => void }) {
  const set = useStore((s) => s.set)
  const current = coachById(useStore((s) => s.coach))
  return (
    <Sheet title={`${coach.name} would like to coach you`} onClose={onClose}>
      <div className="felt result"><CoachImg id={coach.id} pose="celebrating" /></div>
      <p>{coach.style}. Same advice, new company, and a matching app icon.</p>
      <button className="btn" onClick={() => { set({ coach: coach.id }); onClose() }}>Learn with {coach.name}</button>
      <button className="btn alt" onClick={onClose}>Stay with {current.name}</button>
    </Sheet>
  )
}
