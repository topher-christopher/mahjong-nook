import { useState } from 'react'
import { FOUNDING_PRICE } from '../config/pricing'
import { CARD } from '../engine/card'
import { buyFoundingUnlock, restorePurchases, type PurchaseResult } from '../platform/purchase'
import { useStore } from '../store'
import { CoachSays, Sheet } from './kit'

export function BridgeSheet({ onClose }: { onClose: () => void }) {
  return (
    <Sheet title="Ready for your real table?" onClose={onClose}>
      <CoachSays pose="celebrating"><p>You already know more than you think. Here's how to walk in feeling ready.</p></CoachSays>
      <h3>Same families, different lines</h3>
      <p>Most groups play from an official card that changes every year. Our nine families (evens, odds, runs, like numbers, winds and dragons, and more) are the same kinds of pattern, so you'll know how to read a new card even when its lines are different.</p>
      <h3>Before you go</h3>
      <ul><li>Ask which card and year your group uses, then buy that one. Large print is worth it.</li><li>Buy from the card's publisher or a seller you trust.</li><li>Ask about house rules, such as blanks.</li><li>Name each tile aloud when you discard it.</li></ul>
      <p className="fine">{CARD.disclaimer} No official league hands are included in this app.</p>
    </Sheet>
  )
}

export function Paywall({ onClose, reason }: { onClose: () => void; reason: string }) {
  const set = useStore((s) => s.set)
  const [note, setNote] = useState('')
  const finish = (r: PurchaseResult) => {
    if (r === 'purchased') { set({ pro: true }); onClose() }
    else if (r === 'unavailable') setNote("Purchases aren't available in this version yet. You haven't been charged.")
  }
  return (
    <Sheet title="Pay once, learn for good" onClose={onClose}>
      <CoachSays pose="pointing"><p>{reason}</p></CoachSays>
      <ul className="ticks"><li>All 10 lessons and all 12 drills</li><li>Coach review after every Free Play hand</li><li>A new Weekly Check-In every week</li></ul>
      <button className="btn" onClick={() => void buyFoundingUnlock().then(finish)}>Unlock everything for {FOUNDING_PRICE}</button>
      <button className="link center" onClick={() => void restorePurchases().then(finish)}>Restore purchase</button>
      {note && <p role="status" className="note">{note}</p>}
      <p className="fine">One payment. No subscription and no ads. The daily coach, Free Play and the Practice Card stay free.</p>
    </Sheet>
  )
}
