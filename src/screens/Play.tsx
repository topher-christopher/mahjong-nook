import { useEffect, useMemo, useState } from 'react'
import { cheerFor, coachById, type Coach } from '../config/coaches'
import { Table, canPass, isDead, jokerSwaps, liveGoal, rankCalls, rankDiscards, rankPasses, suggest, winningLine } from '../engine/coach_scorer'
import {
  PASSES, SEAT_NAMES, YOU, advance, answerClaim, averageAccuracy, courtesy, declareMahjong, discard, newGame, passTiles, publicView, reorderRack, reviewMoments, takeJoker, useBlank as tradeBlank, voteSecond, waitingOnYou,
  type Difficulty, type GameState, type MoveLog,
} from '../engine/game'
import { CARD, handById, lineByKey } from '../engine/card'
import type { Challenge } from '../engine/challenge'
import { GOALS_AFTER, goalStatus, recordHand, stretchOffer, winCount } from '../engine/goals'
import { awayText, callLabel, groupName, lineName } from '../engine/judge'
import { BLANK, JOKER, listNames, sortTiles, tileName } from '../engine/tiles'
import { play, type Sound } from '../platform/sound'
import { TESTER } from '../platform/tester'
import { finishHand } from '../engine/progress'
import { goalsReady, newlyUnlocked, reviewsLeft, todayKey, useStore } from '../store'
import { ChallengeView } from '../ui/ChallengeView'
import { CoachImg, CoachSays, Page, Sheet, TileFace, TileRow, Toggle, asset, go, markKinds, poseFor, poseForScore } from '../ui/kit'
import { LineTiles } from '../ui/HandLine'
import { NearHands, NeedList } from '../ui/NearHands'
import { Rack } from '../ui/Rack'
import { Paywall } from '../ui/Sheets'
import { Discards, exposureKinds } from '../ui/TableInfo'
import { CardList } from './CardScreen'
import { UnlockSheet } from './CoachScreen'

export function PlayScreen({ atTable }: { atTable: boolean }) {
  const game = useStore((s) => s.game)
  return atTable && game ? <TableScreen g={game} /> : <Setup />
}

function Setup() {
  const s = useStore()
  const ready = goalsReady(s)
  const deal = () => {
    const game = newGame({ seed: `${Date.now()}-${s.handNo}`, difficulty: s.settings.difficulty, blanks: s.settings.blanks })
    const offer = ready && s.settings.goals ? stretchOffer(publicView(game), s, game.seed, TESTER && s.tester.goals) : null
    s.set({ game: { ...game, offer }, handNo: s.handNo + 1 }); useStore.setState({ history: [] }); play('roll', s.settings.sound); go('table')
  }
  const levels: [Difficulty, string, string][] = [['easy', 'Easy', 'Relaxed players who miss things'], ['medium', 'Medium', 'Solid players with the odd slip'], ['hard', 'Hard', 'They always find their best move']]
  return (
    <Page title="Free Play">
      <CoachSays pose="welcome"><p>This is the real game: a full hand against three opponents. They follow the same rules you do and never see your tiles.</p></CoachSays>
      {s.game && s.game.phase !== 'over' && <button className="btn" onClick={() => go('table')}>Resume your hand</button>}
      <div className="stack">{levels.map(([id, name, text]) => <button key={id} className="choice" aria-pressed={s.settings.difficulty === id} onClick={() => s.setting({ difficulty: id })}><b>{name}</b><small>{text}</small></button>)}</div>
      <button className={`btn ${s.game && s.game.phase !== 'over' ? 'alt' : ''}`} onClick={deal}>Deal a new hand</button>
      <section className="panel"><Toggle label="Tips during a hand" note="The coach's advice and your closest hands" on={s.settings.wheels} set={(v) => s.setting({ wheels: v })} /><Toggle label="Sounds" note="Soft piano notes as you play" on={s.settings.sound} set={(v) => { s.setting({ sound: v }); play('chord', v) }} /><Toggle label="House blanks" note="An optional rule: six extra tiles. On your turn, trade one for any discard except a joker" on={s.settings.blanks > 0} set={(v) => s.setting({ blanks: v ? 6 : 0 })} />
        {ready && <Toggle label="Suggest stretch goals" on={s.settings.goals} set={(v) => s.setting({ goals: v })} />}
        <p className="fine">{ready ? "When your tiles suit it, I'll sometimes suggest a hand you haven't won yet. You can always say no." : `I'll start suggesting stretch goals after ${GOALS_AFTER} finished hands. You've finished ${s.hands.played}.`} To choose your own goal, tap Details or Card during a hand.</p></section>
      <p className="quiet center">{s.hands.played} hands finished, {s.hands.won} won</p>
      <button className="link center" onClick={() => go('card')}>{winCount(s.wins)} of {CARD.hands.length} card hands won</button>
    </Page>
  )
}

/** A coached-game lesson borrows the table: its own saved hand, no undo and no goals, and a few hints instead of endless ones. */
export interface TableLesson { title: string; coach: boolean; stop?: 'charleston'; hints: number; save: (g: GameState) => void; useHint: () => void; done: () => void }

export function TableScreen({ g, lesson }: { g: GameState; lesson?: TableLesson }) {
  const s = useStore()
  const { sound } = s.settings, wheels = lesson ? lesson.coach : s.settings.wheels
  const over = g.phase === 'over' || (lesson?.stop === 'charleston' && !['charleston', 'vote', 'courtesy'].includes(g.phase))
  const [picked, setPicked] = useState<number[]>([])
  const [blind, setBlind] = useState(0)
  const [sheet, setSheet] = useState<'card' | 'need' | 'blank' | null>(null)
  const [hint, setHint] = useState(false)
  const [review, setReview] = useState(false)
  const [wall, setWall] = useState(false)
  const [unlocked, setUnlocked] = useState<Coach | null>(null)

  const put = (next: GameState) => {
    const before = useStore.getState()
    if (lesson) lesson.save(next); else s.set({ game: next })
    if (next.phase === 'over' && g.phase !== 'over') {
      const { hands, wins, tried, counted } = recordHand(before, next.seed, next.result?.seat === YOU ? next.result.line!.hand.id : null)
      s.set({ hands, wins, tried, counted, ...(hands.played > before.hands.played ? finishHand(before, todayKey(before)) : {}) })
      const u = newlyUnlocked(before, useStore.getState())
      if (u) setUnlocked(u)
      play('chord', sound)
    }
  }
  /** Runs one of your moves and remembers the state before it for Undo. */
  const act = (f: () => GameState, noise: Sound = 'note') => {
    const next = f()
    if (!lesson) useStore.setState((st) => ({ history: [...st.history.slice(-59), g] }))
    setPicked([]); setBlind(0); setHint(false); play(noise, sound); put(next)
  }
  const undo = () => { const last = s.history[s.history.length - 1]; if (!last) return; useStore.setState({ history: s.history.slice(0, -1) }); setPicked([]); setHint(false); s.set({ game: { ...last, goal: g.goal, offer: g.goal ? null : last.offer } }) }
  const setGoal = (id: string | null) => { setHint(false); play('note', sound); s.pickGoal(id) }

  useEffect(() => {
    if (over || waitingOnYou(g)) return
    const t = setTimeout(() => { const n = advance(g); if (n.discards.length > g.discards.length) play('soft', sound); put(n) }, g.phase === 'draw' ? 260 : 620)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g])

  const view = useMemo(() => publicView(g), [g])
  const rack = g.racks[YOU]
  const yours = !over && g.phase === 'discard' && g.turn === YOU
  const step = PASSES[g.pass]
  const want = g.phase === 'charleston' ? 3 - blind : g.phase === 'courtesy' ? 3 : yours ? 1 : 0
  const win = useMemo(() => (yours ? winningLine(view.rack, g.exposures[YOU]) : null), [yours, view, g])
  const swaps = useMemo(() => (yours ? jokerSwaps(view) : []), [yours, view])
  const dead = useMemo(() => g.phase !== 'over' && g.exposures[YOU].length > 0 && isDead(view), [view, g])
  const goal = useMemo(() => liveGoal(view, g.goal), [view, g.goal])
  const status = useMemo(() => (g.phase === 'over' ? null : goalStatus(view, g.goal)), [view, g.goal, g.phase])
  const calls = useMemo(() => (g.phase === 'claim' && g.claim?.options.length ? rankCalls(view, g.claim.discard.tile.k, goal) : []), [g, view, goal])
  const anyCalls = useMemo(() => (goal && calls.length ? rankCalls(view, g.claim!.discard.tile.k) : calls), [goal, calls, view, g])
  /** Your goal first, then your closest hands. Shown on every turn so nothing jumps around while you read. */
  const near = useMemo(() => {
    if (!wheels || g.offer || over) return []
    const close = suggest(view, 3), aim = status?.best
    return aim ? [aim, ...close.filter((e) => e.line.hand.id !== aim.line.hand.id)].slice(0, 3) : close
  }, [wheels, view, g.offer, over, status])
  const tip = useMemo(() => {
    if (!hint) return null
    if (g.phase === 'charleston') { const m = rankPasses(view, 3, new Table(view, undefined, goal))[0].move; return { kinds: m, text: `Try passing ${listNames(m)}.` } }
    if (yours) { const m = rankDiscards(view, new Table(view, undefined, goal))[0].move; return { kinds: [m], text: dead ? `${tileName(m)} is the safest throw.` : `${tileName(m)} costs you the least.` } }
    return null
  }, [hint, g, view, yours, dead, goal])

  if (review) return <Review g={g} onClose={() => { setReview(false); if (lesson) lesson.done(); else go('play') }} />

  const tap = (id: number) => {
    const t = rack.find((x) => x.id === id)!
    if (!want || (g.phase !== 'discard' && !canPass(t.k))) return
    play('note', sound)
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : want === 1 ? [id] : [...p, id].slice(-want)))
  }
  const marks = tip ? markKinds(rack.map((t) => t.k), [[tip.kinds, 'best']]) : rack.map((t) => (g.received.includes(t.id) || g.drawn === t.id ? 'new' as const : undefined))
  const last = g.log[g.log.length - 1]
  const lastDiscard = g.discards[g.discards.length - 1]
  const askHint = () => { if (lesson && !hint) lesson.useHint(); setHint(!hint) }
  const arrange = (ids: number[]) => { const next = reorderRack(g, ids); if (lesson) lesson.save(next); else s.set({ game: next }) }
  const openReview = () => {
    if (lesson) { setReview(true); return }
    if (reviewsLeft(s) <= 0) { setWall(true); return }
    const day = todayKey(s)
    if (reviewsLeft(s) !== Infinity) s.set({ reviews: { day, used: (s.reviews.day === day ? s.reviews.used : 0) + 1 } })
    setReview(true)
  }

  return (
    <main className={`table ${g.discards.length > 20 ? 'late' : ''}`}>
      <img className="side-art tea" src={asset('table/teacup.webp')} alt="" /><img className="side-art leaf" src={asset('table/eucalyptus.webp')} alt="" />
      <header className="tbar"><button className="link" onClick={() => go(lesson ? '' : 'play')}>Leave</button><span>{g.wall.length} tiles in the wall</span><button className="link" onClick={() => setSheet('card')}>Card</button></header>
      <div className="mat">
        <div className="foes">{[3, 2, 1].map((seat) => (
          <div key={seat} className={`foe ${g.turn === seat && !over ? 'turn' : ''}`}>
            <img src={asset('table/rail_top.webp')} alt="" /><b>{SEAT_NAMES[seat]}{g.east === seat ? ' (East)' : ''}</b><small>{g.racks[seat].length} tiles</small>
            {g.exposures[seat].map((e, i) => <TileRow key={i} size="s" kinds={exposureKinds(e)} />)}
          </div>))}</div>
        <Discards kinds={g.discards.map((d) => ({ k: d.tile.k, id: d.tile.id }))} last={lastDiscard?.tile.id} />
        {g.exposures[YOU].length > 0 && <div className="exposed mine"><b>Yours</b>{g.exposures[YOU].map((e, i) => <TileRow key={i} size="s" kinds={exposureKinds(e)} />)}</div>}
      </div>

      <div className="deck">
        <div className="event" role="status">
          {wheels && <CoachImg pose={tip ? 'pointing' : last && !hint && !over ? dead ? 'shrug' : poseFor(last.grade) : 'thinking'} />}
          <div><p>{g.phase === 'charleston' && !g.received.length ? `${step.name}. Choose three tiles to pass.` : over && g.phase !== 'over' ? "That's a whole Charleston. Let's see how you did." : g.event}</p>
            {dead && <p className="badge-dead">Dead hand: no line fits your face-up tiles</p>}
            {tip ? <p className="tip">{tip.text}</p> : dead ? <p className="tip">Play safe from here: throw tiles that are already on the table.{lesson ? '' : ' You can also undo.'}</p> : wheels && last && (!over || !!lesson?.stop) && <p className="tip"><b className={`grade g-${last.grade}`}>{last.grade}</b> {last.why}</p>}
            {g.offer && g.phase === 'charleston' && <div className="stretch">
              <p><b>Stretch goal?</b> {g.offer.name} is {g.offer.further ? 'only one tile further than' : 'just as close as'} {g.offer.closest}{s.wins[g.offer.hand] ? '' : ", and you haven't won with it yet"}.</p>
              <LineTiles line={lineByKey.get(g.offer.lineKey)!} />
              <p className="answers"><button className="link" onClick={() => setGoal(g.offer!.hand)}>Try it</button><button className="link" onClick={() => setGoal(null)}>Not now</button></p>
            </div>}
            {status && <div className="stretch">
              <p>{status.best ? !near.length && <><b>Goal:</b> {lineName(status.best)}, {awayText(status.best.need)}.</> : `${status.name} can't be finished now, so I'm back to coaching your closest hand.`}{status.pick && (status.behind > 0 || !status.best) && <> <b>Coach's pick:</b> {lineName(status.pick)}, {awayText(status.pick.need)}.{status.behind >= 3 ? ` That's ${status.behind} tiles closer, so it's a good time to switch.` : ''}</>}</p>
              <p className="answers">{status.pick && (status.behind > 0 || !status.best) && <button className="link" onClick={() => setGoal(status.pick!.line.hand.id)}>Switch</button>}<button className="link" onClick={() => setGoal(null)}>{status.best ? 'Drop goal' : 'OK'}</button></p>
            </div>}
            {g.result?.seat === YOU && g.result.line && <p className="tip">{g.goal === g.result.line.hand.id ? 'You made your stretch goal! ' : ''}{s.wins[g.result.line.hand.id] === 1 ? `First win with ${g.result.line.hand.name}. ` : ''}{winCount(s.wins)} of {CARD.hands.length} card hands won.</p>}
          </div>
        </div>

        {near.length > 0 && <NearHands hands={goal ? near.slice(0, 1) : near} goal={goal} view={view} onOpen={() => setSheet('need')} />}

        <div className="actions">
          {g.phase === 'charleston' && <>
            {step.blind && <fieldset className="seg"><legend>Blind</legend>{[0, 1, 2, 3].map((n) => <button key={n} type="button" aria-pressed={blind === n} onClick={() => { setBlind(n); setPicked((p) => p.slice(0, 3 - n)) }}>{n}</button>)}</fieldset>}
            <button className="btn" disabled={picked.length !== want} onClick={() => act(() => passTiles(g, picked, blind), 'roll')}>{step.name}: pass {picked.length + blind} of 3</button></>}
          {g.phase === 'vote' && <><button className="btn" onClick={() => act(() => voteSecond(g, true))}>Second Charleston</button><button className="btn alt" onClick={() => act(() => voteSecond(g, false))}>Stop here</button></>}
          {g.phase === 'courtesy' && <button className="btn" onClick={() => act(() => courtesy(g, picked), 'roll')}>{picked.length ? `Offer ${picked.length} across` : 'Skip the courtesy pass'}</button>}
          {g.phase === 'claim' && g.claim && <>
            <span className="offer"><TileFace k={g.claim.discard.tile.k} mark="new" /></span>
            {g.claim.canWin && <button className="btn" onClick={() => act(() => declareMahjong(g))}>Mahjong!</button>}
            {g.claim.options.map((option) => { const same = (c: typeof calls[number]) => c.move.type === 'call' && c.move.option.size === option.size; const r = calls.find(same); return <button key={option.size} className="btn alt" title={callLabel({ type: 'call', option }, g.claim!.discard.tile.k)} onClick={() => act(() => answerClaim(g, { type: 'call', option }))}>{`Call a ${groupName(option.size)}`}<small>{r?.pos.best ? `${awayText(r.pos.best.need)} after${option.jokers ? `, uses ${option.jokers} joker${option.jokers > 1 ? 's' : ''}` : ''}` : anyCalls.find(same)?.pos.best ? 'Gives up your goal' : 'Dead hand'}</small></button> })}
            <button className="btn alt" onClick={() => act(() => answerClaim(g, { type: 'pass' }))}>Let it go</button></>}
          {yours && <>
            {win && <button className="btn" onClick={() => act(() => declareMahjong(g))}>Mahjong!</button>}
            {swaps.map((sw) => <button key={`${sw.seat}-${sw.index}`} className="btn alt" onClick={() => act(() => takeJoker(g, sw))}>Trade {tileName(sw.k)} for a joker</button>)}
            {rack.some((t) => t.k === BLANK) && g.discards.some((d) => d.tile.k !== JOKER && d.tile.k !== BLANK) && <button className="btn alt" onClick={() => setSheet('blank')}>Trade a Blank</button>}
            <button className={`btn ${win ? 'alt' : ''}`} disabled={picked.length !== 1} onClick={() => act(() => discard(g, picked[0]))}>{picked.length ? `Discard ${tileName(rack.find((t) => t.id === picked[0])?.k ?? 0)}` : 'Choose a discard'}</button></>}
          {over && lesson && <><button className="btn" onClick={lesson.done}>See how you did</button>{!lesson.stop && <button className="btn alt" onClick={openReview}>Look back first</button>}</>}
          {over && !lesson && <><button className="btn" onClick={openReview} disabled={!g.log.length}>Coach review</button><button className="btn alt" onClick={() => go('play')}>New hand</button></>}
          {!over && !waitingOnYou(g) && <p className="quiet waiting">{SEAT_NAMES[g.turn]} {g.turn === YOU ? 'draw' : 'is playing'}</p>}
        </div>

        {g.result?.line && <div className="win-line"><LineTiles line={g.result.line} /></div>}
        <Rack tiles={rack} selected={picked} marks={marks} onTap={tap} onReorder={arrange} blocked={g.phase === 'charleston' || g.phase === 'courtesy' ? (t) => !canPass(t.k) : undefined} />
        <div className="tools">{!lesson && <button className="link" disabled={!s.history.length} onClick={undo}>Undo</button>}<button className="link" onClick={() => arrange(sortTiles(rack).map((t) => t.id))}>Sort</button>{(!lesson || lesson.coach) && <button className="link" disabled={!(yours || (g.phase === 'charleston' && !over)) || (!!lesson && !hint && !lesson.hints)} onClick={askHint}>{hint ? 'Hide hint' : lesson ? `Hint (${lesson.hints} left)` : 'Hint'}</button>}{!lesson && <button className="link" aria-pressed={wheels} onClick={() => s.setting({ wheels: !wheels })}>Tips {wheels ? 'on' : 'off'}</button>}</div>
      </div>

      {sheet === 'card' && <Sheet title="Practice Card" onClose={() => setSheet(null)}><p className="fine">{CARD.disclaimer}</p><CardList view={g.phase === 'over' ? null : view} goal={goal} onGoal={over || lesson ? undefined : (hand) => { setGoal(hand); if (hand) setSheet(null) }} /></Sheet>}
      {sheet === 'need' && <Sheet title="What you need" onClose={() => setSheet(null)}><NeedList hands={near} view={view} goal={goal} onGoal={lesson ? undefined : (hand) => { setGoal(hand); setSheet(null) }} /><button className="btn alt" onClick={() => setSheet('card')}>See all {CARD.hands.length} hands</button></Sheet>}
      {sheet === 'blank' && <Sheet title="Trade a Blank" onClose={() => setSheet(null)}><p>Choose any discard to take. Jokers can't be taken.</p><Discards kinds={g.discards.filter((d) => d.tile.k !== JOKER && d.tile.k !== BLANK).map((d) => ({ k: d.tile.k, id: d.tile.id }))} onPick={(id) => { act(() => tradeBlank(g, id)); setSheet(null) }} /></Sheet>}
      {wall && <Paywall reason="You've used today's free review. The full unlock reviews every hand you play." onClose={() => setWall(false)} />}
      {unlocked && <UnlockSheet coach={unlocked} onClose={() => setUnlocked(null)} />}
    </main>
  )
}

/** Rebuilds the exact question you faced so you can try it again. */
function replayOf(m: MoveLog): Challenge {
  const base = { id: m.when, title: m.goal ? `Goal: ${handById(m.goal).name}` : 'Try it again', view: m.view, goal: m.goal }
  if (m.kind === 'pass') return { ...base, skill: 'charleston', type: 'pass', blindAllowed: PASSES.some((p) => p.name === m.when && p.blind), prompt: `${m.when}. Which three would you pass now?` }
  if (m.kind === 'call') return { ...base, skill: 'calls', type: 'call', offered: m.offered!, from: Math.max(1, SEAT_NAMES.findIndex((n) => m.when.startsWith(n))), prompt: 'Same discard, second chance.' }
  return { ...base, skill: 'discard', type: 'discard', prompt: 'Same rack, second chance. What goes?' }
}

function Review({ g, onClose }: { g: GameState; onClose: () => void }) {
  const coach = coachById(useStore((s) => s.coach))
  const moments = useMemo(() => reviewMoments(g.log), [g])
  const [i, setI] = useState(-1)
  const [again, setAgain] = useState(false)
  const score = averageAccuracy(g.log)
  const pivots = g.log.filter((m) => m.pivot).length
  if (i < 0) return (
    <Page title="Coach review">
      <div className="felt result"><p>Coach Accuracy</p><strong>{score}%</strong><p>{pivots} smart {pivots === 1 ? 'pivot' : 'pivots'}</p></div>
      <CoachSays pose={poseForScore(score)}><p>{g.result?.seat === YOU ? 'Mahjong! ' : ''}{g.log.length} decisions this hand. Let's look at the {moments.length} that mattered most.</p></CoachSays>
      <button className="btn" onClick={() => setI(0)}>Show me</button><button className="link center" onClick={onClose}>Done</button>
    </Page>
  )
  const m = moments[i]
  const next = () => { setAgain(false); if (i + 1 < moments.length) setI(i + 1); else onClose() }
  if (again) return <Page title={m.when}><ChallengeView c={replayOf(m)} next={i + 1 < moments.length ? 'Next moment' : 'Finish review'} onDone={next} /></Page>
  const good = m.grade === 'Best' || m.grade === 'Strong'
  return (
    <Page title={m.when}>
      <progress max={moments.length} value={i + 1} aria-label={`Moment ${i + 1} of ${moments.length}`} />
      <Rack tiles={m.view.rack.map((k, id) => ({ k, id }))} marks={markKinds(m.view.rack, [[m.kind === 'call' ? [] : m.bestKinds, 'best'], [m.keep, 'keep']])} />
      {m.offered !== undefined && <div className="offer"><TileFace k={m.offered} mark="new" /><span>on offer</span></div>}
      <dl className="compare"><div><dt>You</dt><dd>{m.chosen}</dd></div>{!good && <div><dt>{coach.name}</dt><dd>{m.best}</dd></div>}</dl>
      <CoachSays pose={poseFor(m.grade)}><p><b className={`grade g-${m.grade}`}>{m.grade}</b> {m.pivot ? 'Smart pivot! ' : ''}{cheerFor(coach, m.grade, i)}</p><p>{m.why}</p>{m.goal && <p className="fine">Judged by your stretch goal, {handById(m.goal).name}.</p>}{m.note && <p className="takeaway">{m.note}</p>}</CoachSays>
      <button className="btn" onClick={next}>{i + 1 < moments.length ? 'Next moment' : 'Finish review'}</button>
      <button className="btn alt" onClick={() => setAgain(true)}>Replay this choice</button>
    </Page>
  )
}
