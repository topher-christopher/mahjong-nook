import { useEffect, useState, type ReactNode } from 'react'
import type { Coach } from '../config/coaches'
import { dayNumber, weekStrip } from '../engine/calendar'
import { GAME_GOAL, LEGEND_TRIES, lessonById, lessonsOf, upNext } from '../engine/path'
import { MOST_OFF, discount, type GoalMove, type Report } from '../engine/progress'
import { play } from '../platform/sound'
import { isPro, useStore } from '../store'
import { Bar, CoachImg, CoachTile, WeekStrip, asset, go, useCount } from '../ui/kit'
import { LessonTiles } from '../ui/LessonTiles'
import { Paywall } from '../ui/Sheets'
import { TileTray, trayNews, useLanding } from '../ui/TileTray'
import { UnlockSheet } from './CoachScreen'

const CONFETTI = ['flower', 'bam_1', 'dot_5', 'dragon_red', 'joker', 'crak_5', 'wind_e', 'dragon_green', 'dot_1', 'bam_5', 'flower', 'joker']
const clock = (n: number) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`

export function GoalList({ goals, grow }: { goals: GoalMove[]; grow?: boolean }) {
  return <ul className="goallist">{goals.map((g) => (
    <li key={g.goal.id} className={g.done ? 'done' : ''}><span className="tick">{g.done ? '✓' : ''}</span><div><p>{g.goal.text}<small>{g.done ? 'Done' : `${g.after} of ${g.goal.need}`}</small></p><Bar label={g.goal.text} from={grow ? g.before : undefined} value={g.after} max={g.goal.need} /></div></li>))}</ul>
}

/** Up to three full screens after a lesson: your numbers, your section, and once a day your streak. */
export function Finish({ report, coach, day, again }: { report: Report; coach?: Coach; day: string; again: () => void }) {
  const s = useStore()
  const screens = ['stats', ...(report.section ? ['section'] : []), ...(report.streak ? ['streak'] : [])]
  const [at, setAt] = useState(0)
  const [meet, setMeet] = useState<(() => void) | null>(null)
  const next = upNext(s.marks, isPro(s), s.dailyDay === day)
  const id = report.result.id
  /** A newly unlocked coach says hello before you leave. */
  const leave = (then: () => void) => () => (coach ? setMeet(() => then) : then())
  const learn = () => (next.id === id ? again() : go(`lesson/${next.id}`))
  const last = at === screens.length - 1
  const forward = () => { window.scrollTo(0, 0); setAt(at + 1) }
  const out = <Buttons last={last} streak={!!report.streak} retry={report.retry} polish={report.polish} game={!!lessonById(id)?.game} forward={forward} learn={leave(learn)} home={leave(() => go(''))} again={leave(again)} />
  return <>
    {screens[at] === 'stats' ? <Stats report={report} day={day} out={out} /> : screens[at] === 'section' ? <SectionScreen report={report} out={out} blocked={!!next.blocked} /> : <StreakScreen report={report} day={day} out={out} />}
    {meet && coach && <UnlockSheet coach={coach} onClose={meet} />}
  </>
}
interface ScreenProps { report: Report; out: ReactNode }

function Buttons({ last, streak, retry, polish, game, forward, learn, home, again }: { last: boolean; streak: boolean; retry: boolean; polish: boolean; game: boolean; forward: () => void; learn: () => void; home: () => void; again: () => void }) {
  // Retrying waits until after the streak, so the day's celebration is never skipped.
  const now = retry && !streak
  const redo = polish && <button className="btn gold" onClick={again}>{game ? 'Play it again for gold' : 'Retake it for a perfect score'}</button>
  if (!last) return <div className="stack">{now && <button className="btn" onClick={again}>Try again with new questions</button>}<button className={`btn ${now ? 'alt' : ''}`} onClick={forward}>Continue</button>{!streak && redo}</div>
  if (streak) return <div className="stack"><button className="btn" onClick={home}>See you tomorrow!</button><button className="btn alt" onClick={retry ? again : learn}>{retry ? 'Try that legend again' : 'Keep learning'}</button>{redo}</div>
  return <div className="stack"><button className="btn" onClick={retry ? again : learn}>{retry ? 'Try again with new questions' : 'Keep going'}</button>{redo}<button className="btn alt" onClick={home}>Done for now</button></div>
}

function Stats({ report, day, out }: ScreenProps & { day: string }) {
  const sound = useStore((s) => s.settings.sound)
  const { result, tiles, retry, section } = report
  const legend = result.id.endsWith('-legend'), { clean, saved } = report, game = lessonById(result.id)?.game, pro = isPro(useStore())
  const [counting, setCounting] = useState(false)
  const [copied, setCopied] = useState('')
  useEffect(() => { play('chime', sound); const t = setTimeout(() => setCounting(true), 900); return () => clearTimeout(t) }, [sound])
  const landed = useLanding(tiles.from, tiles.from + tiles.total, counting)
  const accuracy = useCount(result.accuracy, true, 900)
  const why = [`${tiles.base} for the lesson`, tiles.clean ? `${tiles.clean} for no chombos` : '', tiles.goals ? `${tiles.goals} for daily goals` : ''].filter(Boolean).join(', ')
  const share = `Mahjong Nook Daily #${dayNumber(day)} | ${result.accuracy}% | ${clean ? 'No chombos' : `${result.chombos} ${result.chombos === 1 ? 'chombo' : 'chombos'}`}`
  const copy = async () => { try { await navigator.clipboard.writeText(share); setCopied('Copied. Paste it in your group chat.') } catch { setCopied(share) } }
  return (
    <main className="page finish pinned">
      {!retry && <div className="confetti" aria-hidden>{CONFETTI.map((t, i) => <img key={i} src={asset(`tiles/${t}.png`)} alt="" style={{ left: `${(i * 37 + 5) % 94}%`, animationDelay: `${(i * 0.17) % 1.1}s`, width: 22 + (i % 3) * 8 }} />)}</div>}
      <div className="cheer"><CoachImg pose={retry ? 'thinking' : 'celebrating'} /></div>
      <h1>{retry ? 'So close!' : legend ? 'Legendary!' : game ? (result.won ? 'Mahjong!' : clean ? 'Beautifully played!' : 'Good game!') : clean ? 'No chombos!' : 'Nice work!'}</h1>
      <p className="center">{retry ? `${result.chombos} ${result.chombos === 1 ? 'chombo' : 'chombos'} this time. A legendary lesson needs a clean table, so try again with new questions.` : legend ? `You finished ${section!.section.title} without missing a thing.` : game ? `${result.right} of your ${result.answers.length} choices were good ones. ${clean ? `At ${GAME_GOAL}% or better, that's a gold lesson${result.won || game.stop ? '' : ', whoever won the hand'}.` : `Reach ${GAME_GOAL}% accuracy to turn this lesson gold${game.stop ? '' : '. Winning the hand doesn\'t matter'}.`}` : clean ? 'A perfect lesson. Not one wrong answer.' : 'Every lesson makes the next one easier.'}</p>
      <dl className="stats">
        <div><dt>Time</dt><dd>{clock(result.seconds)}</dd></div>
        <div><dt>Accuracy</dt><dd>{accuracy}%</dd></div>
        <div className={result.chombos ? '' : 'good'}><dt>Chombos</dt><dd>{result.chombos}</dd></div>
        <div className="earn"><dt>Nook Tiles</dt><dd><CoachTile />+{landed - tiles.from}</dd></div>
      </dl>
      <section className="landing"><TileTray tiles={landed} from={tiles.from} /><p role="status"><b>{trayNews(tiles.from, landed, tiles.from + tiles.total)}</b></p><p className="fine">{why}</p></section>
      {!pro && saved.to > saved.from && <p className="earned"><strong>+${saved.to - saved.from}</strong><span><b>You just earned ${saved.to - saved.from} off the full unlock!</b> That's ${saved.to} so far{saved.to < MOST_OFF ? `, out of a possible $${MOST_OFF}` : ', the most there is'}.</span></p>}
      <section className="panel"><h2>Today's goals</h2><GoalList goals={report.goals} grow /></section>
      {result.id === 'daily' && <p className="center"><button className="link" onClick={() => void copy()}>Copy my daily score to share</button><span role="status" className="fine">{copied}</span></p>}
      {out}
    </main>
  )
}

function SectionScreen({ report, out, blocked }: ScreenProps & { blocked: boolean }) {
  const s = useStore()
  const [wall, setWall] = useState(false)
  const { section, next, before, after } = report.section!
  const list = lessonsOf(section)
  const todo = list.find((l) => !s.marks[l.id] || (l.legend && !after.passed))
  const finished = after.passed && !before.passed
  const off = discount(s.marks)
  const mark = s.marks[`${section.id}-legend`]
  return (
    <main className="page finish">
      <div className="cheer"><CoachImg pose={finished ? 'celebrating' : 'pointing'} /></div>
      <h1>{finished ? 'Section complete!' : section.title}</h1>
      <p className="center">{after.mastered ? 'Every lesson perfect. This section is truly yours.' : after.passed ? `${after.perfect} of ${after.total} lessons perfect. Replay the others any time for a clean sweep.` : `${after.done} of ${after.total} lessons done, ${after.perfect} perfect.`}</p>
      <section className="panel">
        <LessonTiles section={section} fresh={report.result.id} />
        <Bar label="Section progress" from={before.passed ? before.total : before.done} value={after.passed ? after.total : after.done} max={after.total} />
      </section>
      {!after.passed && todo && <p className="center">Next lesson: <b>{todo.title}</b>{todo.legend && mark ? `. After ${LEGEND_TRIES} tries the next section opens either way (${mark.tries} so far).` : ''}</p>}
      {next && <div className={`path coming ${after.passed ? '' : 'later'}`}><img src={asset(`tiles/${next.tile}.png`)} alt="" /><span><small>{after.passed ? 'Now open' : 'After this section'}</small><b>{next.title}</b><small>{next.subtitle}</small></span></div>}
      {!next && after.passed && <p className="center">That's the whole path. Come play a hand with me.</p>}
      {blocked && after.passed && <><p className="center">That's the end of the free path{off ? `, and you've earned $${off} off the rest` : ''}. A new daily deal is always free.</p><button className="link center" onClick={() => setWall(true)}>See the full unlock</button></>}
      {out}
      {wall && <Paywall reason="Six more sections cover turns, calling, free jokers, dead hands, smart pivots and your first real table." onClose={() => setWall(false)} />}
    </main>
  )
}

const CHEER = ['Day one. The hardest one is done!', 'Two in a row. Something is starting here.', 'Three days. That counts as a habit.', 'Four days. The tiles are starting to know you.', 'Five days. Look at you go.', 'Six days! Come back tomorrow, I\'m saving you something.', 'A whole week. This is for you.']

function StreakScreen({ report, day, out }: ScreenProps & { day: string }) {
  const s = useStore()
  const { from, to, treat } = report.streak!
  const [up, setUp] = useState(false)
  const [opened, setOpened] = useState(false)
  useEffect(() => {
    play('build', s.settings.sound)
    const t = setTimeout(() => { setUp(true); play('chime', s.settings.sound) }, 1100)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const open = () => { setOpened(true); play('chime', s.settings.sound) }
  const start = report.tiles.from + report.tiles.total
  const landed = useLanding(start, start + treat, opened)
  return (
    <main className="page finish streak-up">
      <div className={`flip ${up ? 'up' : ''}`} role="img" aria-label={`${to} days in a row`}>
        <img src={asset('tiles/blank.png')} alt="" /><b className="old" aria-hidden>{from}</b><b className="new" aria-hidden>{to}</b>
      </div>
      <h1>{to === 1 ? 'day in a row' : 'days in a row'}</h1>
      <div className="panel"><WeekStrip days={weekStrip(Object.keys(s.days), day)} pop={up} /></div>
      {!opened && <><div className="cheer small"><CoachImg pose="celebrating" /></div><p className="center">{CHEER[(to - 1) % 7]}</p></>}
      {treat > 0 && (opened ? <><p className="treat open" role="status"><CoachTile /><b>+{treat} Nook Tiles</b></p><section className="landing"><TileTray tiles={landed} from={start} /><p role="status"><b>{trayNews(start, landed, start + treat)}</b></p></section></>
        : <button className="treat" onClick={open}><img src={asset('tiles/blank.png')} alt="" /><b>Turn over your mystery tile</b></button>)}
      {out}
    </main>
  )
}
