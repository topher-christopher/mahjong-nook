import { useState } from 'react'
import { priceAfter } from '../config/pricing'
import { SECTIONS, FREE_SECTIONS, LESSON_COUNT } from '../engine/path'
import { MOST_OFF, discount } from '../engine/progress'
import { buyFoundingUnlock, restorePurchases, type PurchaseResult } from '../platform/purchase'
import { useStore } from '../store'
import { CoachSays, Sheet } from './kit'
import { DollarList } from './Savings'

const GAMES = SECTIONS.flatMap((s) => s.lessons).filter((l) => l.game && !l.game.stop).length

export function Paywall({ onClose, reason }: { onClose: () => void; reason: string }) {
  const set = useStore((s) => s.set)
  const off = discount(useStore((s) => s.marks))
  const [note, setNote] = useState('')
  const finish = (r: PurchaseResult) => {
    if (r === 'purchased') { set({ pro: true }); onClose() }
    else if (r === 'unavailable') setNote("Purchases aren't available in this version yet. You haven't been charged.")
  }
  return (
    <Sheet title="Pay once, learn for good" onClose={onClose}>
      <CoachSays pose="pointing"><p>{reason}</p></CoachSays>
      <ul className="ticks"><li>All {SECTIONS.length} sections: {LESSON_COUNT} lessons, including {GAMES} full games with your coach</li><li>Coach review after every Free Play hand</li><li>Your progress so far comes with you</li></ul>
      <div className="note"><p>{off ? <><b>You've earned ${off} off</b> by learning{off < MOST_OFF ? `, out of a possible $${MOST_OFF}` : ''}.</> : <>The free lessons can earn you <b>up to ${MOST_OFF} off</b>.</>}</p>{off < MOST_OFF && <details><summary>How each dollar is earned</summary><DollarList /></details>}</div>
      <button className="btn" onClick={() => void buyFoundingUnlock(off).then(finish)}>Unlock everything for {off > 0 && <s>{priceAfter(0)}</s>} {priceAfter(off)}</button>
      <button className="link center" onClick={() => void restorePurchases().then(finish)}>Restore purchase</button>
      {note && <p role="status" className="note">{note}</p>}
      <p className="fine">One payment. No subscription and no ads. The first {FREE_SECTIONS} sections, the daily deal, Free Play and Hands to Win stay free.</p>
    </Sheet>
  )
}
