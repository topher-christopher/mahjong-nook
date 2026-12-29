/**
 * Seam for StoreKit and Google Play Billing. Until a store is connected this always reports
 * "unavailable" so the app can never pretend a payment happened.
 */
export type PurchaseResult = 'purchased' | 'cancelled' | 'unavailable'
/** `off` is the discount the player earned, so the store can charge the matching product. */
export const buyFoundingUnlock = async (_off: number): Promise<PurchaseResult> => 'unavailable'
export const restorePurchases = async (): Promise<PurchaseResult> => 'unavailable'
