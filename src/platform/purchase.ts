/**
 * Seam for StoreKit and Google Play Billing. Until a store is connected this always reports
 * "unavailable" so the app can never pretend a payment happened.
 */
export type PurchaseResult = 'purchased' | 'cancelled' | 'unavailable'
export const buyFoundingUnlock = async (): Promise<PurchaseResult> => 'unavailable'
export const restorePurchases = async (): Promise<PurchaseResult> => 'unavailable'
