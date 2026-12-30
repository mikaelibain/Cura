/** USD-base rates are captured once for each card; never overwrite the listing currency. */
export type RateSnapshot = { rates: Record<string, number>; asOf: string };
type PricedProduct = { price: number | null; currency: string; priceEstimated?: boolean; priceStale?: boolean; currencyAssumed?: boolean; fxSnapshot?: RateSnapshot };
export function snapshotRates(raw: unknown, asOf?: string): RateSnapshot | undefined {
  if (!raw || typeof raw !== 'object') return;
  const rates = Object.fromEntries(Object.entries(raw).filter(([code, n]) => /^[A-Z]{3}$/.test(code) && typeof n === 'number' && Number.isFinite(n) && n > 0)) as Record<string, number>;
  if (rates.USD !== 1) return;
  return { rates, asOf: asOf || new Date().toISOString() };
}
export function priceRate(item: Pick<PricedProduct, 'currency' | 'fxSnapshot'>, to: string, fallback?: Record<string, number>): number {
  const from = item.currency.toUpperCase(); to = to.toUpperCase();
  if (from === to) return 1;
  const rates = item.fxSnapshot?.rates ?? fallback;
  const source = rates?.[from], target = rates?.[to];
  return source && target && Number.isFinite(source) && Number.isFinite(target) && source > 0 && target > 0 ? target / source : NaN;
}
export function summarizeProductCosts(items: readonly PricedProduct[], preferred: string, fallback?: Record<string, number>) {
  let amount = 0, missing = 0, convertedCount = 0, estimated = false, conversionMissing = false;
  const nativeSubtotals: Record<string, number> = {};
  for (const item of items) {
    const {price, currency} = item;
    if (price === null || !Number.isFinite(price) || price < 0 || !/^[A-Z]{3}$/.test(currency)) { missing++; continue; }
    const rate = priceRate(item, preferred, fallback);
    estimated ||= Boolean(item.priceEstimated || item.priceStale || item.currencyAssumed || currency !== preferred && Number.isFinite(rate));
    if (!Number.isFinite(rate)) { conversionMissing = true; nativeSubtotals[currency] = (nativeSubtotals[currency] ?? 0) + price; continue; }
    amount += price * rate; convertedCount++;
  }
  return { amount: Math.round(amount * 100) / 100, missing, estimated, conversionMissing, convertedCount, nativeSubtotals };
}
