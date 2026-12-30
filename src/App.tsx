import { useEffect } from 'react'
import { applyAppIcon } from './platform/appIcon'
import { TESTER_PANEL } from './platform/tester'
import { inPlay, useStore } from './store'
import { CoachImg, Design, asset, go, useRoute } from './ui/kit'
import { Home } from './screens/Home'
import { LessonPlayer } from './screens/Lesson'
import { PathScreen } from './screens/PathScreen'
import { ReadyScreen } from './screens/Ready'
import { PlayScreen } from './screens/Play'
import { CardScreen } from './screens/CardScreen'
import { CoachScreen } from './screens/CoachScreen'
import { TesterPanel } from './screens/TesterPanel'

const TABS = [['', 'Home', 'bam_1'], ['path', 'Path', 'flower'], ['play', 'Play', 'joker'], ['card', 'Hands', 'dragon_soap'], ['coach', 'Coach', '']] as const

export default function App() {
  const route = useRoute()
  const coach = useStore((s) => s.coach)
  const design = useStore(inPlay)
  useEffect(() => { void applyAppIcon(coach) }, [coach])
  useEffect(() => { window.scrollTo(0, 0) }, [route])
  const [name, arg] = route.split('/')
  const focus = ['lesson', 'table', 'ready'].includes(name)
  return (
    <Design.Provider value={design}><div className={`app ${focus ? 'focus' : ''}`}>
      {name === 'path' ? <PathScreen view={arg} /> : name === 'lesson' ? <LessonPlayer key={arg} id={arg} /> : name === 'ready' ? <ReadyScreen />
        : name === 'play' || name === 'table' ? <PlayScreen atTable={name === 'table'} /> : name === 'card' ? <CardScreen /> : name === 'coach' ? <CoachScreen settings={arg === 'settings'} /> : <Home />}
      {!focus && <nav className="tabs" aria-label="Main">{TABS.map(([to, label, tile]) => (
        <button key={to} aria-current={name === to ? 'page' : undefined} onClick={() => go(to)}>
          {tile ? <img src={asset(`tiles/${tile}.png`)} alt="" /> : <CoachImg pose="welcome" />}<span>{label}</span>
        </button>))}</nav>}
      {TESTER_PANEL && <TesterPanel />}
    </div></Design.Provider>
  )
}
