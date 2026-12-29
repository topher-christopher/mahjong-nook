# Status: v0.2.0 (learning path)

## Build & Stack
- React 19, TypeScript 5.6, Vite 4.5, Zustand, Vitest, `vite-plugin-pwa`, Capacitor 5. Pinned for Node 16.
- `npm run dev` (tester tools on), `npm run build` (release, tester tools stripped and verified), `npm run build:tester`.
- GitHub Pages: `.github/workflows/deploy-pages.yml` tests, builds and publishes `main` to https://topher-christopher.github.io/mahjong-nook/ using `npm run build:early`, which has the free/paid switch.

## Latest Build
- One learning path replaces Learn, the 3-Minute Coach, the drill list and the Weekly Check-In: 10 sections, 48 lessons (`path_v1.json`, `src/engine/path.ts`). The first 4 sections are free.
- Lessons mix teaching, authored questions, the 12 drills and seeded question makers (`src/engine/questions.ts`), so replays always differ. Later sections bring earlier ideas back; missed ideas return at the end of the lesson.
- A wrong answer is a chombo. Each section ends in a legendary lesson that needs none; after 3 finished tries the next section opens anyway. It can also be used to skip ahead.
- After the open path: the daily deal (same for everyone, always free), then extra practice aimed at the weakest skill.
- `Finish.tsx`: stats and goals, then section progress, then the streak flip (first lesson of the day only). Every 7th day has a treat.
- Rewards (`src/engine/progress.ts`): Nook Tiles build 152-tile sets and never limit play; 3 daily goals; discount of $1 for finishing the free path plus $1 per flawless free section.
- What's sticking (Path tab) reads every lesson answer.
- Tabs: Home, Path, Play, Hands, Coach. `Ready.tsx` counts down to about April 1 for the next official card.
- "Full version" switch in Coach > Settings on dev, tester and live-site builds. Remove it from the live site at launch.
- Old saves keep streak days, wins, check-in scores and coaches; old lesson ticks are dropped.
- 18-hand card, rules engine, coach scorer, Free Play with undo, goals and Coach Review are unchanged.

## Not Done
- New sounds (`right`, `wrong`, `chime`, `build` in `sound.ts`) have not been judged by ear on a phone.
- 27 tile faces are stand-ins; no painted bag or chest for the 7th-day treat (see `docs/RELEASE.md`).
- Store purchases, one store product per discount price, native iOS and Android projects.

## Key Registries / Asset Paths
- Card: `src/assets/data/practice_card_v1.json`. Drills: `drills_v1.json`. Path: `path_v1.json`.
- Art: originals in `art/source/`, sprites in `public/assets/{tiles,table,coach,ui}/`, icons in `public/icons/` and `art/app-icons/`.
- Coaches: `src/config/coaches.ts`. Price: `src/config/pricing.ts`. Scoring weights: `WEIGHTS` in `coach_scorer.ts`.
- Saved data: `localStorage` key `mahjong-nook`, version 2, defined in `src/store.ts`.

## src/
```
App.tsx, main.tsx, index.css, store.ts
assets/data/   practice_card_v1, drills_v1, path_v1
config/        coaches, pricing
engine/        tiles, rng, card, coach_scorer, judge, game, challenge, goals, generate, questions, content, path, progress, calendar (+ tests)
platform/      appIcon, purchase, sound, tester
screens/       Home, PathScreen, Lesson, Finish, Ready, Play, CardScreen, CoachScreen, TesterPanel
ui/            kit, Rack, TableInfo, HandLine, NearHands, ChallengeView, TileQuestions, LessonTiles, Sheets
```
