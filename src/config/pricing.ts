/** One price, once. The store listing sets the real price; this is the display fallback. */
const FULL = 14.99
/** Dollars off come from `discount` in src/engine/progress.ts. Each price needs its own store product. */
export const priceAfter = (off: number) => `$${(FULL - off).toFixed(2)}`
export const FREE_REVIEWS_PER_DAY = 1
