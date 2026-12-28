/** True in `npm run dev` and `npm run build:tester`, never in a release build. tools/check_release.mjs verifies that. */
export const TESTER: boolean = import.meta.env.DEV || import.meta.env.MODE === 'tester'
