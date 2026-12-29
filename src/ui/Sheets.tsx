import { useState } from 'react'
import { priceAfter } from '../config/pricing'
import { SECTIONS, FREE_SECTIONS, LESSON_COUNT } from '../engine/path'
import { discount } from '../engine/progress'
import { buyFoundingUnlock, restorePurchases, type PurchaseResult } from '../platform/purchase'
import { useStore } from '../store'
import { CoachSays, Sheet } from './kit'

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
      <ul className="ticks"><li>All {SECTIONS.length} sections: {LESSON_COUNT} lessons, with new questions every time</li><li>Coach review after every Free Play hand</li><li>Your progress so far comes with you</li></ul>
      <p className="note">{off ? <><b>You've earned ${off} off</b> by learning. {off < 5 && 'Perfect more of the free sections for up to $5 off.'}</> : 'Finish the free sections for $1 off, or play every lesson in them perfectly for $5 off.'}</p>
      <button className="btn" onClick={() => void buyFoundingUnlock(off).then(finish)}>Unlock everything for {off > 0 && <s>{priceAfter(0)}</s>} {priceAfter(off)}</button>
      <button className="link center" onClick={() => void restorePurchases().then(finish)}>Restore purchase</button>
      {note && <p role="status" className="note">{note}</p>}
      <p className="fine">One payment. No subscription and no ads. The first {FREE_SECTIONS} sections, the daily deal, Free Play and Hands to Win stay free.</p>
    </Sheet>
  )
}
