# Status: v0.1.0

## Build & Stack
- React 19, TypeScript 5.6, Vite 4.5, Zustand, Vitest, `vite-plugin-pwa`, Capacitor 5. Pinned for Node 16.
- `npm run dev` (tester tools on), `npm run build` (release, tester tools stripped and verified), `npm run build:tester`.
- GitHub Pages: `.github/workflows/deploy-pages.yml` tests, builds and publishes `main` to https://topher-christopher.github.io/mahjong-nook/

## Latest Build
- 18-hand Core Patterns card with a validator that expands all 206 concrete lines (`src/engine/card.test.ts`).
- Rules engine: 152 tiles, optional blanks, both Charlestons, blind passes, courtesy, calls, joker swaps, dead hands.
- Coach scorer and move judge, Free Play vs 3 bots with undo, and Coach Review of the 3-4 biggest moments.
- Hands-won tracker on the Practice Card, and goals (`src/engine/goals.ts`): pick any live hand from the Card during a hand, see the coach's pick beside it, switch or drop any time. The coach also suggests goals after 10 finished hands.
- Closest hands stay on the table with your tiles bright and missing ones faded (`src/ui/NearHands.tsx`, `fillLine` in `coach_scorer.ts`); Details lists them in words. Phones show one hand while a discard is offered, in landscape, and after 20 discards.
- Tabs have one job each. Home: daily, a hand, and one suggestion from `nextUp` (never a locked one); first-time players get the four free lessons first (`basicsLeft`, skipped by `knows`). Learn: Lessons and Practice (drills, weekly check-in, real-table tips). Card: closest hands first during a hand. Coach: coach and Settings.
- Sounds are soft piano made in code from one five-note scale, so any overlap is in harmony (`src/platform/sound.ts`).
- Daily Coach (same tiles for everyone), 12 drills, 10 lessons, Weekly Check-In, streak with one rest day a week.
- Three coaches with unlocks; browser and web-app icons follow the coach. Native icon code is in place but untested on a device.

## Not Done
- 27 tile faces are stand-ins built from the painted tiles by `tools/compose_tiles.py`; final paintings can replace them (see `docs/RELEASE.md`).
- Store purchases, native iOS and Android projects.

## Key Registries / Asset Paths
- Card: `src/assets/data/practice_card_v1.json`. Drills: `drills_v1.json`. Lessons: `lessons_v1.json`.
- Art: originals in `art/source/`, sprites in `public/assets/{tiles,table,coach,ui}/`, icons in `public/icons/` and `art/app-icons/`.
- Coaches: `src/config/coaches.ts`. Price: `src/config/pricing.ts`. Scoring weights: `WEIGHTS` in `coach_scorer.ts`.
- Saved data: `localStorage` key `mahjong-nook`, defined in `src/store.ts`.

## src/
```
App.tsx, main.tsx, index.css, store.ts
assets/data/   practice_card_v1, drills_v1, lessons_v1
config/        coaches, pricing
engine/        tiles, rng, card, coach_scorer, judge, game, challenge, goals, generate, content, calendar (+ tests)
platform/      appIcon, purchase, sound, tester
screens/       Home, Learn, Daily, Drills, CheckIn, Play, CardScreen, CoachScreen, TesterPanel
ui/            kit, Rack, TableInfo, HandLine, NearHands, ChallengeView, Sheets
```
