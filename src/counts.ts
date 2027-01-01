// Totals only: "a board was made", "someone opened this store". No names, no IDs, no cookies, nothing about who.
const quietKey = 'cura-do-not-count';
type Signals = Navigator & { globalPrivacyControl?: boolean };

export const isQuiet = (): boolean => {
  try {
    const signals = navigator as Signals;
    return /^(?:localhost|127\.|\[::1\])/.test(location.hostname) || signals.globalPrivacyControl === true || signals.doNotTrack === '1' || localStorage.getItem(quietKey) === '1';
  } catch { return true; }
};
// Anyone can switch themselves off in Settings. A browser that asks not to be tracked is left out already.
export const isLeftOut = (): boolean => { try { return localStorage.getItem(quietKey) === '1'; } catch { return false; } };
export const setLeftOutOfTotals = (out: boolean) => { try { if (out) localStorage.setItem(quietKey, '1'); else localStorage.removeItem(quietKey); } catch { /* storage is blocked, so nothing is counted anyway */ } };
// The owner's own browser is left out after opening the admin page.
export const leaveOutThisBrowser = () => { try { localStorage.setItem(quietKey, '1'); } catch { /* storage is blocked */ } };
export const quietHeader = (): Record<string, string> => isQuiet() ? { 'X-Cura-Quiet': '1' } : {};

export type CountName = 'visit' | 'board_made' | 'template_used' | 'store_click' | 'price_check' | 'share_copied' | 'sign_in' | 'guest_locked' | 'save_failed' | 'crash' | 'bought' | 'removed' | 'pair';
export function count(name: CountName, link?: string, kind = '') {
  if (isQuiet()) return;
  let detail = kind;
  try { if (link) detail = new URL(link).hostname; } catch { /* no store name */ }
  try { void fetch('/api/count', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, detail }) }).catch(() => {}); } catch { /* counting must never get in the way */ }
}
// Something broke on screen. Only the kind of error is counted, never what was on the canvas.
export const countCrashes = () => window.addEventListener('error', event => { if (event.error instanceof Error) count('crash', undefined, event.error.name.toLowerCase()); });
export const openStore = (url: string) => { count('store_click', url); window.open(url, '_blank', 'noopener,noreferrer'); };
// Ordinary links to a store are counted here, wherever they are on the page.
export const countStoreLinks = () => document.addEventListener('click', event => {
  const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[target="_blank"]') : null;
  if (link && !event.defaultPrevented && link.origin !== location.origin && /^https?:$/.test(link.protocol) && link.hostname !== 'www.exchangerate-api.com') count('store_click', link.href);
});
