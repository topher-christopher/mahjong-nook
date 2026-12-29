import type { Grade } from '../engine/coach_scorer'

export type CoachId = 'magoo' | 'owl' | 'otter'
export interface Coach {
  id: CoachId
  /** Shown everywhere in the app. Change it here and nowhere else. */
  name: string
  style: string
  hello: string
  cheers: Record<Grade, string>
  unlock?: { stat: 'lessons' | 'hands'; need: number; text: string }
}
export const COACHES: Coach[] = [
  {
    id: 'magoo', name: 'Magoo', style: 'Cheerful and quick with a hint', hello: "There you are! I saved you a seat.",
    cheers: { Best: 'Yes! Just what I would do.', Strong: 'Nice one!', Okay: 'Not bad at all.', Suboptimal: 'Ooh, sneaky one.', Mistake: "That's a trap! Let's look." },
  },
  {
    id: 'owl', name: 'Owl', style: 'Patient, precise, loves counting tiles', hello: 'Good to see you. Shall we take our time?', unlock: { stat: 'lessons', need: 5, text: 'Finish 5 lessons' },
    cheers: { Best: 'Beautifully reasoned.', Strong: 'A sound choice.', Okay: 'Reasonable, though not ideal.', Suboptimal: 'Let us count that again.', Mistake: 'A common slip. Here is why.' },
  },
  {
    id: 'otter', name: 'Otter', style: 'Easygoing, never in a hurry', hello: 'Hey, friend. Tea first, then tiles?', unlock: { stat: 'hands', need: 3, text: 'Finish 3 Free Play hands' },
    cheers: { Best: 'Smooth. Perfect.', Strong: 'Lovely, that floats.', Okay: "That'll do.", Suboptimal: 'Hmm, a little splashy.', Mistake: 'Whoops! Happens to all of us.' },
  },
]
export const coachById = (id: CoachId) => COACHES.find((c) => c.id === id) ?? COACHES[0]
