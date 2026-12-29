import type { Grade } from '../engine/coach_scorer'

export type CoachId = 'magoo' | 'owl' | 'otter'
export interface Coach {
  id: CoachId
  /** Shown everywhere in the app. Change it here and nowhere else. */
  name: string
  style: string
  hello: string
  /** Said before each explanation, in turn, so the same line never comes twice running. */
  cheers: Record<Grade, string[]>
  unlock?: { stat: 'lessons' | 'hands'; need: number; text: string }
}
export const COACHES: Coach[] = [
  {
    id: 'magoo', name: 'Magoo', style: 'Cheerful and quick with a hint', hello: "There you are! I saved you a seat.",
    cheers: {
      Best: ['Yes!', 'Nice!', 'Just what I would do.', 'You got it!', 'Look at you!', 'Yes, yes, yes!', "That's the one!", 'Ears up for that one!'], Strong: ['Nice one!', 'Good thinking!', 'I like it.'],
      Okay: ['Not bad at all.', 'That works.', "It'll do nicely."], Suboptimal: ['Ooh, sneaky one.', 'So close.', 'Hmm, let me show you.'], Mistake: ["That's a trap! Let's look.", 'That one gets everybody.', "No harm done. Here's why.", 'Good try. Look again with me.'],
    },
  },
  {
    id: 'owl', name: 'Owl', style: 'Patient, precise, loves counting tiles', hello: 'Good to see you. Shall we take our time?', unlock: { stat: 'lessons', need: 5, text: 'Finish 5 lessons' },
    cheers: {
      Best: ['Beautifully reasoned.', 'Quite right.', 'Precisely.', 'Correct.', 'Well counted.', 'Yes, exactly so.', 'Very wise.'], Strong: ['A sound choice.', 'Well considered.', 'Sensible.'],
      Okay: ['Reasonable, though not ideal.', 'Acceptable.', 'A fair choice.'], Suboptimal: ['Let us count that again.', 'Look a little longer.', 'Not quite the best.'], Mistake: ['A common slip. Here is why.', 'Let us slow down.', 'Not this time.', 'An easy one to miss.'],
    },
  },
  {
    id: 'otter', name: 'Otter', style: 'Easygoing, never in a hurry', hello: 'Hey, friend. Tea first, then tiles?', unlock: { stat: 'hands', need: 3, text: 'Finish 3 full hands' },
    cheers: {
      Best: ['Smooth. Perfect.', 'Yeah!', 'Nice and easy.', 'There it is.', 'Lovely.', "Couldn't do it better.", 'Oh, very nice.'], Strong: ['Lovely, that floats.', 'Good one.', 'Nicely done.'],
      Okay: ["That'll do.", 'Fair enough.', 'Works for me.'], Suboptimal: ['Hmm, a little splashy.', 'Almost, friend.', 'Easy does it.'], Mistake: ['Whoops! Happens to all of us.', "No worries. Here's the thing.", 'Slippery one, that.', "Shake it off. Let's look."],
    },
  },
]
export const cheerFor = (c: Coach, grade: Grade, turn: number) => c.cheers[grade][turn % c.cheers[grade].length]
export const coachById = (id: CoachId) => COACHES.find((c) => c.id === id) ?? COACHES[0]
