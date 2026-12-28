import { useEffect } from 'react'
import { applyAppIcon } from './platform/appIcon'
import { TESTER } from './platform/tester'
import { useStore } from './store'
import { CoachImg, asset, go, useRoute } from './ui/kit'
import { Home } from './screens/Home'
import { LearnScreen, LessonPlayer } from './screens/Learn'
import { DailyScreen } from './screens/Daily'
import { DrillList, DrillPlayer } from './screens/Drills'
import { CheckInScreen } from './screens/CheckIn'
import { PlayScreen } from './screens/Play'
import { CardScreen } from './screens/CardScreen'
import { CoachScreen } from './screens/CoachScreen'
import { TesterPanel } from './screens/TesterPanel'

const TABS = [['', 'Home', 'bam_1'], ['learn', 'Learn', 'flower'], ['play', 'Play', 'joker'], ['card', 'Card', 'dragon_soap'], ['coach', 'Coach', '']] as const

export default function App() {
  const route = useRoute()
  const coach = useStore((s) => s.coach)
  useEffect(() => { void applyAppIcon(coach) }, [coach])
  useEffect(() => { window.scrollTo(0, 0) }, [route])
  const [name, arg] = route.split('/')
  const focus = ['daily', 'lesson', 'drill', 'checkin', 'table'].includes(name)
  return (
    <div className={`app ${focus ? 'focus' : ''}`}>
      {name === 'learn' ? <LearnScreen view={arg} /> : name === 'lesson' ? <LessonPlayer key={arg} id={arg} /> : name === 'daily' ? <DailyScreen />
        : name === 'drills' ? <DrillList /> : name === 'drill' ? <DrillPlayer key={arg} id={arg} /> : name === 'checkin' ? <CheckInScreen />
        : name === 'play' || name === 'table' ? <PlayScreen atTable={name === 'table'} /> : name === 'card' ? <CardScreen /> : name === 'coach' ? <CoachScreen settings={arg === 'settings'} /> : <Home />}
      {!focus && <nav className="tabs" aria-label="Main">{TABS.map(([to, label, tile]) => (
        <button key={to} aria-current={(name === 'drills' ? 'learn' : name) === to ? 'page' : undefined} onClick={() => go(to)}>
          {tile ? <img src={asset(`tiles/${tile}.png`)} alt="" /> : <CoachImg pose="welcome" />}<span>{label}</span>
        </button>))}</nav>}
      {TESTER && <TesterPanel />}
    </div>
  )
}
