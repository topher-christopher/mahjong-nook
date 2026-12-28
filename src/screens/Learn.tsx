import { useState } from 'react'
import { handById } from '../engine/card'
import { FREE_LESSONS, LESSONS } from '../engine/content'
import { parseTiles } from '../engine/tiles'
import { play } from '../platform/sound'
import { isPro, useStore } from '../store'
import { CoachSays, Page, TileRow, go } from '../ui/kit'
import { SpecTiles } from '../ui/HandLine'
import { Paywall } from '../ui/Sheets'

export function LessonList() {
  const s = useStore()
  const [wall, setWall] = useState(false)
  return (
    <Page title="Learn">
      <p className="quiet">Three minutes each. Take one a day, or all of them tonight if your game is on Friday.</p>
      <ol className="lessons">{LESSONS.map((l, i) => {
        const locked = i >= FREE_LESSONS && !isPro(s)
        return <li key={l.id}><button className={`path ${s.lessons[l.id] ? 'done' : ''}`} onClick={() => (locked ? setWall(true) : go(`lesson/${l.id}`))}>
          <span className="num">{i + 1}</span><span><b>{l.title}</b><small>{l.subtitle}</small></span><em>{s.lessons[l.id] ? 'Done' : locked ? 'Locked' : ''}</em></button></li>
      })}</ol>
      {wall && <Paywall reason="The first four lessons are yours to keep. The other six cover calling, jokers, dead hands and smart pivots." onClose={() => setWall(false)} />}
    </Page>
  )
}

export function LessonPlayer({ id }: { id: string }) {
  const s = useStore()
  const at = LESSONS.findIndex((l) => l.id === id)
  const lesson = LESSONS[at]
  const [i, setI] = useState(0)
  const [chosen, setChosen] = useState<number | null>(null)
  if (!lesson || (at >= FREE_LESSONS && !isPro(s))) return <Page title="Lesson" back="learn"><p>This lesson isn't open yet.</p></Page>
  if (i >= lesson.steps.length) {
    const next = LESSONS[at + 1]
    return (
      <Page title={lesson.title} back="learn">
        <CoachSays pose="celebrating"><p><b>Lesson complete!</b></p><p>{next ? `Up next: ${next.title}.` : "That's the whole course. Come play a hand with me."}</p></CoachSays>
        <button className="btn" onClick={() => go(next && (at + 1 < FREE_LESSONS || isPro(s)) ? `lesson/${next.id}` : next ? 'learn' : 'play')}>{next ? 'Keep going' : 'Go to Free Play'}</button>
        <button className="btn alt" onClick={() => go('')}>Home</button>
      </Page>
    )
  }
  const step = lesson.steps[i]
  const advance = () => { setChosen(null); setI(i + 1); if (i + 1 >= lesson.steps.length) { s.set({ lessons: { ...s.lessons, [id]: true } }); play('chime', s.settings.sound) } }
  const picked = 'ask' in step && chosen !== null ? step.options[chosen] : null
  return (
    <Page title={lesson.title} back="learn">
      <progress max={lesson.steps.length} value={i + 1} aria-label={`Step ${i + 1} of ${lesson.steps.length}`} />
      <CoachSays pose={'ask' in step ? (picked ? (picked.correct ? 'impressed' : 'shrug') : 'thinking') : step.pose}><p>{'ask' in step ? (picked ? picked.why : step.ask) : step.say}</p></CoachSays>
      {step.tiles && <div className="felt show"><TileRow kinds={parseTiles(step.tiles)} /></div>}
      {'say' in step && step.hand && <div className="felt show"><b>{handById(step.hand).name}</b><SpecTiles hand={handById(step.hand)} /></div>}
      {'ask' in step
        ? <><div className="stack">{step.options.map((o, n) => <button key={o.label} className={`choice ${picked ? (o.correct ? 'right' : n === chosen ? 'wrong' : 'other') : ''}`} disabled={!!picked?.correct} onClick={() => { setChosen(n); play(o.correct ? 'chime' : 'clack', s.settings.sound) }}><b>{o.label}</b></button>)}</div>
          {picked?.correct ? <button className="btn" autoFocus onClick={advance}>Continue</button> : picked && <p className="quiet center">Try another answer.</p>}</>
        : <button className="btn" onClick={advance}>{i ? 'Continue' : "Let's go"}</button>}
    </Page>
  )
}
