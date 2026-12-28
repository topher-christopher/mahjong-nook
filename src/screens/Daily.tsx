import { useMemo, useState } from 'react'
import { dayNumber, streak } from '../engine/calendar'
import { buildDaily } from '../engine/generate'
import type { Verdict } from '../engine/judge'
import { play } from '../platform/sound'
import { todayKey, useStore } from '../store'
import { ChallengeView } from '../ui/ChallengeView'
import { CoachSays, Page, go, poseForScore } from '../ui/kit'

export const shareText = (num: number, r: { accuracy: number; pivots: number; dead: number }) =>
  `Mahjong Nook Daily #${num} | ${r.accuracy}% | ${r.pivots} Smart ${r.pivots === 1 ? 'Pivot' : 'Pivots'} | ${r.dead} Dead ${r.dead === 1 ? 'Hand' : 'Hands'}`

/** A pivot is two strong choices in a row that aim at different hands. Recovering from a miss doesn't count. */
export function tally(list: Verdict[]) {
  let pivots = 0
  for (let i = 2; i < list.length; i++) if (list[i].chosenTarget && list[i - 1].chosenTarget && list[i].chosenTarget !== list[i - 1].chosenTarget && list[i].delta <= 0.08 && list[i - 1].delta <= 0.08) pivots++
  return { accuracy: Math.round(list.reduce((n, v) => n + v.accuracy, 0) / list.length), pivots, dead: list.filter((v) => v.dead).length }
}

export function DailyScreen() {
  const s = useStore()
  const [key] = useState(() => todayKey(s))
  const num = dayNumber(key)
  const daily = useMemo(() => buildDaily(key, num), [key, num])
  const [list, setList] = useState<Verdict[]>([])
  const [again, setAgain] = useState(false)
  const [copied, setCopied] = useState('')
  const saved = s.daily[key]
  if (saved && !again && (list.length === 0 || list.length >= daily.steps.length)) {
    const text = shareText(num, saved)
    const copy = async () => { try { await navigator.clipboard.writeText(text); setCopied('Copied. Paste it in your group chat.') } catch { setCopied('Select the text above to copy it.') } }
    const run = streak(Object.keys(s.daily), key)
    return (
      <Page title={`Daily #${num}`} back="">
        <div className="felt result"><p>Coach Accuracy</p><strong>{saved.accuracy}%</strong><p>{run.days} {run.days === 1 ? 'day' : 'days'} in a row</p></div>
        <CoachSays pose={poseForScore(saved.accuracy)}><p>{saved.accuracy >= 90 ? 'You read that beautifully.' : saved.accuracy >= 75 ? 'Strong work. A little sharper every day.' : saved.accuracy >= 55 ? 'Good practice. Those tricky ones are how it sinks in.' : 'Tough deal today. You showed up, and that counts most.'}</p></CoachSays>
        <p className="share">{text}</p>
        <button className="btn" onClick={() => void copy()}>Copy to share</button>
        <p role="status" className="quiet center">{copied}</p>
        <button className="btn alt" onClick={() => { setList([]); setAgain(true) }}>Practice it again</button>
      </Page>
    )
  }
  const i = list.length
  if (i >= daily.steps.length) return (
    <Page title="Practice run" back=""><CoachSays pose="impressed"><p>That run scored {tally(list).accuracy}%. Your first score of {saved?.accuracy}% is the one that counts.</p></CoachSays><button className="btn" onClick={() => go('')}>Home</button></Page>
  )
  return (
    <Page title={`Daily #${num}`} back="">
      <progress max={daily.steps.length} value={i + 1} aria-label={`Step ${i + 1} of ${daily.steps.length}`} />
      <ChallengeView key={i} c={daily.steps[i]} next={i + 1 === daily.steps.length ? 'See my score' : 'Continue with the coach’s line'} onDone={(v) => {
        const next = [...list, v]
        setList(next)
        if (next.length === daily.steps.length && !saved) { s.set({ daily: { ...s.daily, [key]: tally(next) } }); play('chord', s.settings.sound) }
      }} />
    </Page>
  )
}
