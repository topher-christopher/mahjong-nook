# Before release

## Tile art
Every tile face has artwork. These 27 are stand-ins, assembled from the painted tiles by `tools/compose_tiles.py`:

- Dots and Craks: 1-4 and 6-9
- Bams: 2-9
- Winds: `wind_n` `wind_w` `wind_s`

The numerals and the letters N, W and S are shaped with the Fraunces font (SIL Open Font License). To replace any face with a real painting, save it over the PNG in `public/assets/tiles/` (transparent, 264 × 340), and don't run the script for that face again.

The seven extra designs in `public/assets/tiles/<set>/` have the same 27 stand-ins, made by `tools/tile_sets.py` (WebP, 264 × 340).

Still not painted: a tile back, and a bag or chest for the seventh-day treat (it uses the plain `blank.png` tile for now, see `Finish.tsx`).

## At launch
Delete the `npm run build:early` step from `.github/workflows/deploy-pages.yml`, or anyone can unlock the full version on the website. Store builds must use `npm run build`.

## Store builds
1. App Store uploads need Xcode 26 or later. That needs a newer macOS than 14.7, or a cloud Mac build service.
2. Use a newer Node and upgrade Capacitor and `@capacitor-community/app-icon` together, then run `npx cap add ios` and `npx cap add android`.
3. App icons: use `art/app-icons/magoo_icon_1024.png` as the primary icon, and register the other two as alternates named exactly `owl` and `otter`. Follow the plugin's iOS and Android setup steps, then test switching on real devices.
4. Connect StoreKit and Play Billing in `src/platform/purchase.ts` including Restore. Learners earn $0 to $5 off (`discount` in `src/engine/progress.ts`), so make six non-consumable products at $9.99 down to $4.99 that all unlock the same thing. `buyFoundingUnlock(off)` gets the dollars off; charge the matching one, and let Restore accept any of them.
5. Listen to the piano sounds on real phones, above all the right-answer notes and the end-of-lesson chime. They are made in code (`src/platform/sound.ts`), so there is nothing to license.

## Legal checks (ask a trademark and copyright lawyer)
- The name "Magoo", in the app and in any marketing.
- A clearance search for "Mahjong Nook".
- The 18 practice hands and the disclaimer.
- Keep other companies' names (Duolingo, Chess.com, NMJL) out of the title, subtitle, keywords and ads.
