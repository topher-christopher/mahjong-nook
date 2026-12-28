import { useMemo, useState } from 'react'
import { weekKey } from '../engine/calendar'
import { SKILLS, type Skill } from '../engine/challenge'
import { buildCheckIn } from '../engine/generate'
import { isPro, todayKey, useStore } from '../store'
import { ChallengeView } from '../ui/ChallengeView'
import { CoachSays, Meter, Page, go, poseForScore } from '../ui/kit'
import { Paywall } from '../ui/Sheets'

export function CheckInScreen() {
  const s = useStore()
  const [week] = useState(() => weekKey(todayKey(s)))
  const weeks = Object.keys(s.checkins).sort()
  const saved = s.checkins[week]
  const free = weeks.length === 0 || isPro(s)
  const list = useMemo(() => (saved || !free ? [] : buildCheckIn(week)), [week, saved, free])
  const [scores, setScores] = useState<number[]>([])
  if (saved) {
    const before = weeks.filter((w) => w < week).pop()
    const prev = before ? s.checkins[before] : null
    const skills = Object.keys(SKILLS) as Skill[]
    const weakest = [...skills].sort((a, b) => saved.skills[a] - saved.skills[b])[0]
    return (
      <Page title="Weekly Check-In" back="learn/practice">
        <div className="felt result"><p>This week</p><strong>{saved.accuracy}%</strong><p>{prev ? `${prev.accuracy}% last time` : 'Your starting point'}</p></div>
        <section className="panel">{skills.map((k) => <Meter key={k} label={SKILLS[k].name} value={saved.skills[k]} was={prev?.skills[k]} />)}</section>
        <CoachSays pose={poseForScore(saved.accuracy)}><p>{saved.skills[weakest] === 100 ? 'A clean sheet in every skill. Wonderful!' : `Next focus: ${SKILLS[weakest].name}. ${SKILLS[weakest].tip}.`}</p></CoachSays>
        <button className="btn" onClick={() => go('drills')}>Practice with drills</button><button className="btn alt" onClick={() => go('')}>Home</button>
      </Page>
    )
  }
  if (!free) return <Page title="Weekly Check-In" back="learn/practice"><p>You have your starting point. New check-ins each week are part of the full unlock.</p><Paywall reason="See your progress move week by week, skill by skill." onClose={() => go('learn/practice')} /></Page>
  const i = scores.length
  return (
    <Page title="Weekly Check-In" back="learn/practice">
      <progress max={list.length} value={i + 1} aria-label={`Question ${i + 1} of ${list.length}`} />
      <ChallengeView key={i} c={list[i]} next={i + 1 === list.length ? 'See results' : 'Next question'} onDone={(v) => {
        const all = [...scores, v.accuracy]
        if (all.length < list.length) { setScores(all); return }
        const skills = {} as Record<Skill, number>
        for (const k of Object.keys(SKILLS) as Skill[]) { const mine = all.filter((_, n) => list[n].skill === k); skills[k] = Math.round(mine.reduce((a, b) => a + b, 0) / mine.length) }
        s.set({ checkins: { ...s.checkins, [week]: { accuracy: Math.round(all.reduce((a, b) => a + b, 0) / all.length), skills } } })
      }} />
    </Page>
  )
}
