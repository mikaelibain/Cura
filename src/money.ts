/** "CA$250" already names its currency; "$250" needs the code after it. */
export const moneyWithCode = (written: string, code: string) => /[A-Z]{2}/.test(written) ? written : `${written} ${code}`;

/** How far a board is under or over its budget. Items without a price are said out loud, never counted as free. */
export function budgetGap(budget: number, total: { amount: number; missing: number; conversionMissing: boolean }, code: string, write: (amount: number) => string): string {
  if (total.conversionMissing || !/^[A-Z]{3}$/.test(code)) return '';
  const gap = Math.round((budget - total.amount) * 100) / 100;
  const unpriced = total.missing ? ` · ${total.missing} without a price` : '';
  return gap < 0 ? ` · ${write(-gap)} over budget${unpriced}` : ` · ${write(gap)} left${unpriced}`;
}

const BY_REGION: Record<string, string> = {
  CA: 'CAD', US: 'USD', GB: 'GBP', AU: 'AUD', NZ: 'NZD', IN: 'INR', JP: 'JPY', KR: 'KRW', CN: 'CNY', HK: 'HKD', SG: 'SGD', CH: 'CHF', SE: 'SEK', NO: 'NOK', DK: 'DKK', MX: 'MXN', BR: 'BRL', ZA: 'ZAR', NG: 'NGN', AE: 'AED',
  JM: 'JMD', TT: 'TTD', BB: 'BBD', AG: 'XCD', DM: 'XCD', GD: 'XCD', KN: 'XCD', LC: 'XCD', VC: 'XCD',
  AT: 'EUR', BE: 'EUR', DE: 'EUR', ES: 'EUR', FI: 'EUR', FR: 'EUR', GR: 'EUR', IE: 'EUR', IT: 'EUR', NL: 'EUR', PT: 'EUR',
};
/** The currency of the country in the browser's language setting ("en-CA"). Nothing is looked up or sent. */
export function homeCurrency(languages: readonly string[] | undefined): string {
  const region = languages?.map((language) => language.split('-')[1]?.toUpperCase()).find(Boolean);
  return (region && BY_REGION[region]) || 'USD';
}
