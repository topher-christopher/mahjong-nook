// Spell out import.meta.env each time: the build can only strip these when it sees the full name.
/** The free/paid switch in Settings. On in dev, the tester build and the early live site; never in `npm run build`, which the stores use. tools/check_release.mjs verifies that. */
export const TESTER: boolean = import.meta.env.DEV || import.meta.env.MODE === 'tester' || import.meta.env.MODE === 'early'
/** The full tester panel (dates, resets, sample progress). Never on the live site. */
export const TESTER_PANEL: boolean = import.meta.env.DEV || import.meta.env.MODE === 'tester'
