import { useEffect, useState } from 'react';
import { Dialog } from './account/Dialog';

const OPEN = 'cura-open-feedback';
export const FEEDBACK_LENGTH = 1500;
export const openFeedback = () => window.dispatchEvent(new Event(OPEN));

// Mounted once, so it stays open when the menu it was opened from closes.
export function Feedback() {
  const [open, setOpen] = useState(false), [text, setText] = useState(''), [email, setEmail] = useState(''), [state, setState] = useState<'idle' | 'busy' | 'sent'>('idle'), [error, setError] = useState('');
  useEffect(() => { const show = () => { setState('idle'); setError(''); setOpen(true); }; window.addEventListener(OPEN, show); return () => window.removeEventListener(OPEN, show); }, []);
  if (!open) return null;
  const close = () => setOpen(false);
  const send = async () => {
    if (!text.trim()) { setError('Write a few words first.'); return; }
    setState('busy'); setError('');
    try {
      const answer = await fetch('/api/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, email }) });
      if (!answer.ok) throw new Error((await answer.json().catch(() => null))?.error);
      setText(''); setEmail(''); setState('sent');
    } catch (failed) { setState('idle'); setError(failed instanceof Error && failed.message && !/fetch|network/i.test(failed.message) ? failed.message : 'That did not send. Check your connection and try again.'); }
  };
  if (state === 'sent') return <Dialog title="Thank you" onClose={close}><p role="status">Your message was sent.</p><button type="button" className="account-main" onClick={close}>Done</button></Dialog>;
  return <Dialog title="Send feedback" onClose={close}>
    <p>Something broken, confusing or missing? Tell us. Your boards are not sent with it.</p>
    <form noValidate onSubmit={event => { event.preventDefault(); void send(); }}>
      <label htmlFor="feedback-text">Your message</label>
      <textarea id="feedback-text" rows={5} maxLength={FEEDBACK_LENGTH} autoFocus value={text} aria-invalid={Boolean(error)} aria-describedby="feedback-error" onChange={event => setText(event.target.value)} placeholder="What happened, and on which phone or browser?" />
      <label htmlFor="feedback-email">Your email, only if you want an answer</label>
      <input id="feedback-email" type="email" inputMode="email" autoComplete="email" maxLength={200} value={email} onChange={event => setEmail(event.target.value)} />
      <p id="feedback-error" className="account-error" role="alert">{error}</p>
      <button type="submit" className="account-main" disabled={state === 'busy'}>{state === 'busy' ? 'Sending…' : 'Send'}</button>
      <button type="button" className="account-quiet" onClick={close}>Cancel</button>
    </form>
  </Dialog>;
}
