import { lessonDone, lessonsOf, type Section } from '../engine/path'
import { useStore } from '../store'
import { asset } from './kit'

/** A section at a glance, one tile per lesson. Perfect ones glow gold; the rest show what stands in the way in red. The joker is the legendary lesson. */
export function LessonTiles({ section, fresh }: { section: Section; fresh?: string }) {
  const marks = useStore((s) => s.marks)
  return <ol className="lesson-tiles">{lessonsOf(section).map((l) => {
    const m = marks[l.id], done = lessonDone(marks, l), miss = m && m.best > 0
    return <li key={l.id} className={`${m?.best === 0 ? 'perfect' : done ? 'done' : 'todo'} ${fresh === l.id ? 'fresh' : ''}`} aria-label={`${l.title}: ${m?.best === 0 ? 'perfect' : miss ? l.game ? `${m.score}%, not perfect yet` : `${m.best} ${m.best === 1 ? 'chombo' : 'chombos'}` : 'not done yet'}`}>
      <img src={asset(`tiles/${l.legend ? 'joker' : 'blank'}.png`)} alt="" />{!l.legend && <b>{done ? '✓' : l.number}</b>}{miss && <i>{l.game ? `${m.score}%` : m.best}</i>}</li>
  })}</ol>
}
