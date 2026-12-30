# Mahjong Nook: working rules

Cozy American Mahjong trainer. A coach explains why each move was good or not. React 19, TypeScript, Vite 4.5, wrapped with Capacitor for the stores. No backend and no accounts; progress lives in `localStorage`.

## Permanent rules

1. **No LLM or network calls for coaching.** Every hint, grade and explanation comes from `src/engine/coach_scorer.ts` and the templates in `src/engine/judge.ts`, offline.
2. **No peeking.** Coach and bots receive only a `PublicView` (own rack, exposures, discards, wall count). Never pass `GameState` into the scorer, and never add a hidden-tile field to `PublicView`.
3. **Artwork only from `public/assets/`** (`tiles`, `table`, `coach`, `ui`). Never invent icons or tile art. A missing tile face shows a plain labeled rectangle with its expected file name.
4. **Original card only.** Never add hands copied from the National Mah Jongg League or any other published card. Keep the non-affiliation disclaimer on the card screen.
5. **Tester tools never reach the stores.** Anything that skips the paywall sits behind `TESTER` (`src/platform/tester.ts`). `npm run build` fails if it reaches the bundle. For early access only, the live site uses `npm run build:early`, which has the free/paid switch but not the tester panel.
6. **The app never fakes a purchase.** `src/platform/purchase.ts` reports "unavailable" until a store is connected.
7. **Coach names live only in `src/config/coaches.ts`.**
8. **STATUS.md:** read it first; overwrite it, never append; keep it under 60 lines.

## Working notes

- Commands: `npm run dev`, `npm test`, `npm run build`, `npm run build:tester`, `npm run check`.
- New art: put originals in `art/source/`, then run `python3 tools/slice_art.py <part>` (needs pillow, numpy, scipy). After re-slicing a coach, run `node tools/clean_edges.mjs` and open the page it prints once: it removes the pale fringe.
- `python3 tools/compose_tiles.py [face]` rebuilds the 27 stand-in tile faces from the painted ones (also needs fonttools, brotli). It overwrites those PNGs, so never run it for a face that has a real painting.
- `tools/tile_sets.py [set[:face]]` cuts and composes the extra tile designs from `art/source/tiles_<set>.jpg` into `public/assets/tiles/<set>/`. It overwrites them, painted or not. Set names and order live only in `src/config/tileSets.ts`.
- Engine functions are pure and return new state; undo depends on that.
- A stretch goal narrows the coach to one hand (`new Table(view, undefined, goal)`). A move that gives the goal up is judged by the whole card, and bots never see the goal.
- Curated drills are tested against the coach. If a weight change flips an answer, fix the drill or the weight, not the test.
- Check UI at 390×844, 844×390 and 1180×820.
