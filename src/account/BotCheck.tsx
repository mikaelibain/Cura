import { useEffect, useRef, useState } from 'react';

type Turnstile = { render: (box: HTMLElement, options: Record<string, unknown>) => string; remove: (id: string) => void };
declare global { interface Window { turnstile?: Turnstile } }

let loading: Promise<Turnstile> | null = null;
const load = () => loading ??= new Promise<Turnstile>((resolve, reject) => {
  const script = document.createElement('script');
  script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
  script.onload = () => window.turnstile ? resolve(window.turnstile) : reject(new Error('missing'));
  script.onerror = () => { loading = null; script.remove(); reject(new Error('blocked')); };
  document.head.append(script);
});

// Cloudflare's check that a person, not a program, is asking for a sign-in email.
export function BotCheck({ siteKey, onProof }: { siteKey: string; onProof: (proof: string) => void }) {
  const box = useRef<HTMLDivElement>(null), [failed, setFailed] = useState(false);
  useEffect(() => {
    let id = '', ended = false;
    load().then(tool => {
      if (ended || !box.current) return;
      id = tool.render(box.current, { sitekey: siteKey, size: 'flexible', theme: 'light', callback: onProof, 'expired-callback': () => onProof(''), 'error-callback': () => { onProof(''); setFailed(true); } });
    }).catch(() => { if (!ended) setFailed(true); });
    return () => { ended = true; if (id) window.turnstile?.remove(id); };
  }, [siteKey, onProof]);
  return <><div ref={box} className="account-bot" />{failed && <p className="account-error" role="alert">The bot check could not load. Use Google, or try again later.</p>}</>;
}
