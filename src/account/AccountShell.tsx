import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { Session } from '@supabase/auth-js';
import { VersionChoice, type Choice } from './VersionChoice';
import { App, storageKey, type AccountSlots, type Board } from '../App';
import type { CanvasTemplate } from '../templates';
import { freshQuotaState, registerFreeAccount } from '../importQuota';
import { MAX_CANVASES, TURNSTILE_SITE_KEY } from './config';
import { BotCheck } from './BotCheck';
import { Versions } from './Versions';
import { count, quietHeader } from '../counts';
import { loadSavedLinks, mergeSavedLinks, removeSavedLink, savedLinksKey, writeSavedLinks } from '../savedLinks';
import { CloudError, auth, authHeader, createCanvas, deleteAccount, downloadEverything, forgetLink, keepCopy, listSavedLinks, loadCopy, saveLinks, eraseCanvas, eraseDeletedBoard, listCanvases, listDeletedBoards, loadCanvas, plainError, renameCanvas, restoreCanvas, saveCanvas, sessionKey, trashCanvas, type CanvasRow, type Copy, type DeletedBoard } from './cloud';
import { guestStatus, hasWork } from './guest';
import { CanvasSync, sameCanvas, type SyncUpdate } from './sync';
import { Dialog } from './Dialog';
import { openFeedback } from '../Feedback';
import './account.css';

const guestClockKey = 'cura-guest-since-v1';
const guestNoteKey = 'cura-guest-note-v1';
const cachePrefix = 'cura-canvas:';
const lastCanvasKey = 'cura-last-canvas-v1';
const quotaKey = 'cura-import-quota-v1';
const adultKey = 'cura-adult-v1';
const sharesKey = 'cura-published-shares-v1';
const empty = { items: [], outfits: [] };

const read = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key: string, value: string) => { try { localStorage.setItem(key, value); return true; } catch { return false; } };
const drop = (key: string) => { try { localStorage.removeItem(key); } catch { /* storage is blocked */ } };
const readJson = <T,>(key: string): T | null => { try { return JSON.parse(read(key) ?? 'null') as T | null; } catch { return null; } };
const day = (value: Date | string | null) => value ? new Date(value).toLocaleDateString(undefined, { month: 'long', day: 'numeric' }) : '';
const dropGuest = () => [storageKey, `${storageKey}:v54-backup`, `${storageKey}:before-shared-copy`, guestClockKey, guestNoteKey].forEach(drop);
const dropAccountCopies = () => { try { Object.keys(localStorage).filter(key => key.startsWith(cachePrefix)).forEach(drop); } catch { /* storage is blocked */ } drop(lastCanvasKey); };

type CopyInfo = { user: string; name: string; revision: number; dirty: boolean };
type Cloud = { user: string; email: string; rows: CanvasRow[]; id: string; name: string };
type Dialog = 'sign-in' | 'rename' | 'new' | 'delete' | 'trash' | 'full' | 'leave' | 'versions' | null;
// What was open here when a newer version from somewhere else took its place.
type Before = { user: string; at: number; which: 'here' | 'other'; data: Board; /** Still on the canvas, waiting for an answer. */ open: boolean; /** Never reached the account. */ unsaved?: boolean };
const KEEP_BEFORE = 7 * 86_400_000;
// A canvas is never swapped while somebody is typing, holding something or has something open.
let pressed = false;
const typingIn = (at: Element | null) => at instanceof HTMLElement && (at.isContentEditable || at.matches('textarea, input:not([type=range], [type=checkbox], [type=radio], [type=button])') && (at as HTMLInputElement).value !== '');
const inTheMiddle = () => pressed || typingIn(document.activeElement) || Boolean(document.querySelector('dialog[open], [aria-modal="true"]'));

// A native dialog keeps the keyboard inside it, closes with Escape and gives focus back.
function SignIn({ onClose }: { onClose: () => void }) {
  const [email, setEmail] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState(''), [sent, setSent] = useState(false), [proof, setProof] = useState(''), [round, setRound] = useState(0);
  // Asked once in each browser. Cura is for adults.
  const [adult, setAdult] = useState(() => read(adultKey) === '1');
  const adultOnly = () => { if (adult) { write(adultKey, '1'); return true; } setError('Cura is for adults. Tick the box if you are 18 or older.'); return false; };
  const back = `${window.location.origin}/`;
  const google = async () => {
    if (!adultOnly()) return;
    setBusy(true); setError('');
    const { error: failed } = await auth.signInWithOAuth({ provider: 'google', options: { redirectTo: back } });
    if (failed) { setBusy(false); setError('Google sign-in did not open. Please try again.'); }
  };
  const mail = async (event: FormEvent) => {
    event.preventDefault();
    if (!adultOnly()) return;
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) { setError('Enter your email address.'); return; }
    if (TURNSTILE_SITE_KEY && !proof) { setError('Wait for the quick check below to finish, then try again.'); return; }
    setBusy(true); setError('');
    const { error: failed } = await auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: back, ...(proof ? { captchaToken: proof } : {}) } });
    setBusy(false); setProof(''); setRound(value => value + 1); // each check works once
    if (!failed) setSent(true);
    else setError(failed.status === 429 ? 'Too many emails were sent. Wait a while, or use Google.' : 'The email could not be sent. Check the address, or use Google.');
  };
  if (sent) return <Dialog title="Check your email" onClose={onClose}>
    <p>We sent a sign-in link to <strong>{email.trim()}</strong>. Open it on this device, in this same browser.</p>
    <button type="button" className="account-main" onClick={onClose}>OK</button>
    <button type="button" className="account-quiet" onClick={() => setSent(false)}>Use another address</button>
  </Dialog>;
  return <Dialog title="Keep your boards" onClose={onClose}>
    <p>Sign in to save them, open them on any device and have more than one canvas.</p>
    <label className="account-check"><input type="checkbox" checked={adult} onChange={event => { setAdult(event.target.checked); setError(''); }} /><span>I am 18 or older</span></label>
    <button type="button" className="account-choice" disabled={busy} onClick={() => void google()}><GoogleMark /> Continue with Google</button>
    <div className="account-or">or</div>
    <form onSubmit={event => void mail(event)} noValidate>
      <label className="sr-only" htmlFor="account-email">Email address</label>
      <input id="account-email" type="email" autoComplete="email" inputMode="email" placeholder="Email address" value={email} aria-invalid={Boolean(error)} aria-describedby="account-email-error" onChange={event => setEmail(event.target.value)} />
      <p id="account-email-error" className="account-error" role="alert">{error}</p>
      {TURNSTILE_SITE_KEY && <BotCheck key={round} siteKey={TURNSTILE_SITE_KEY} onProof={setProof} />}
      <button type="submit" className="account-main" disabled={busy}>Email me a sign-in link</button>
    </form>
    <button type="button" className="account-quiet" onClick={onClose}>Not now</button>
    <p className="account-fine">No password needed. What is on your canvas now comes with you. By signing in you agree to the <a href="/terms.html" target="_blank" rel="noopener">terms</a> and <a href="/privacy.html" target="_blank" rel="noopener">privacy page</a>. Cura keeps you signed in on this browser until you sign out.</p>
  </Dialog>;
}

const GoogleMark = () => <svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true"><path fill="#4285f4" d="M17.6 9.2c0-.6-.1-1.200-.2-1.700H9v3.400h4.800a4.100 4.100 0 0 1-1.800 2.700v2.300h2.900c1.700-1.600 2.700-3.900 2.700-6.700Z" /><path fill="#34a853" d="M9 18c2.400 0 4.500-.8 6-2.200l-2.900-2.200a5.400 5.400 0 0 1-8.100-2.900H1v2.300A9 9 0 0 0 9 18Z" /><path fill="#fbbc05" d="M4 10.700a5.400 5.400 0 0 1 0-3.400V5H1a9 9 0 0 0 0 8.100l3-2.400Z" /><path fill="#ea4335" d="M9 3.600c1.300 0 2.500.5 3.400 1.300L15 2.300A9 9 0 0 0 1 5l3 2.300a5.400 5.400 0 0 1 5-3.700Z" /></svg>;

function NameForm({ title, start, action, onClose, onDone }: { title: string; start: string; action: string; onClose: () => void; onDone: (name: string) => Promise<void> }) {
  const [name, setName] = useState(start), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  return <Dialog title={title} onClose={onClose}><form onSubmit={async event => {
    event.preventDefault();
    if (!name.trim()) { setError('Give it a name.'); return; }
    setBusy(true); setError('');
    try { await onDone(name.trim()); } catch (failed) { setError(plainError(failed)); setBusy(false); }
  }}>
    <label className="sr-only" htmlFor="canvas-name">Canvas name</label>
    <input id="canvas-name" value={name} maxLength={80} autoFocus autoComplete="off" placeholder="Canvas name" onFocus={event => event.target.select()} onChange={event => setName(event.target.value)} />
    <p className="account-error" role="alert">{error}</p>
    <button type="submit" className="account-main" disabled={busy}>{action}</button>
  </form><button type="button" className="account-quiet" onClick={onClose}>Cancel</button></Dialog>;
}

function Trash({ cloud, onClose, onCanvases, onRestoreBoard }: { cloud: Cloud; onClose: () => void; onCanvases: () => Promise<void>; onRestoreBoard: (board: DeletedBoard) => Promise<void> }) {
  const [boards, setBoards] = useState<DeletedBoard[] | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const refresh = useCallback(() => listDeletedBoards(cloud.id).then(setBoards, failed => { setBoards([]); setError(plainError(failed)); }), [cloud.id]);
  useEffect(() => { void refresh(); }, [refresh]);
  const act = async (work: () => Promise<unknown>) => { setBusy(true); setError(''); try { await work(); } catch (failed) { setError(plainError(failed)); } setBusy(false); };
  const canvases = cloud.rows.filter(entry => entry.deleted_at);
  const erase = (name: string, work: () => Promise<unknown>) => { if (window.confirm(`Delete "${name}" for good? This cannot be undone.`)) void act(work); };
  return <Dialog title="Recently deleted" onClose={onClose}>
    <p>Kept for up to 30 days: your newest 5 canvases and 50 boards.</p>
    <p className="account-error" role="alert">{error}</p>
    {canvases.length > 0 && <><h3>Canvases</h3><ul className="account-trash">{canvases.map(entry => <li key={entry.id}><span><strong>{entry.name}</strong><small>Deleted {day(entry.deleted_at)}</small></span>
      <button type="button" disabled={busy} onClick={() => void act(async () => { await restoreCanvas(entry.id); await onCanvases(); })}>Restore</button>
      <button type="button" className="danger" disabled={busy} onClick={() => erase(entry.name, async () => { await eraseCanvas(entry.id); await onCanvases(); })}>Delete</button></li>)}</ul></>}
    <h3>Boards from “{cloud.name}”</h3>
    {boards === null ? <p role="status">Looking…</p> : boards.length === 0 ? <p>None.</p> : <ul className="account-trash">{boards.map(entry => { const name = entry.board.name || 'Untitled board'; return <li key={entry.board_id}><span><strong>{name}</strong><small>Deleted {day(entry.deleted_at)}</small></span>
      <button type="button" disabled={busy} onClick={() => void act(() => onRestoreBoard(entry))}>Restore</button>
      <button type="button" className="danger" disabled={busy} onClick={() => erase(name, async () => { await eraseDeletedBoard(cloud.id, entry.board_id); await refresh(); })}>Delete</button></li>; })}</ul>}
    <button type="button" className="account-main" onClick={onClose}>Done</button>
  </Dialog>;
}

function CanvasMenu({ label, children }: { label: string; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => { if (event.target instanceof Node && !box.current?.contains(event.target)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.stopPropagation(); setOpen(false); button.current?.focus(); } };
    document.addEventListener('pointerdown', outside, true); document.addEventListener('keydown', escape, true);
    return () => { document.removeEventListener('pointerdown', outside, true); document.removeEventListener('keydown', escape, true); };
  }, [open]);
  return <div className="account-menu" ref={box}>
    <button ref={button} type="button" className="canvas-menu-button" aria-expanded={open} aria-label={`${label}: canvas menu`} onClick={() => setOpen(current => !current)}><span>{label}</span><svg viewBox="0 0 12 8" aria-hidden="true"><path d="m1.500 1.500 4.500 4.500 4.500-4.500" /></svg></button>
    {open && <div className="account-popover">{children(() => setOpen(false))}</div>}
  </div>;
}

function LeaveForm({ email, onClose, onDone }: { email: string; onClose: () => void; onDone: () => Promise<void> }) {
  const [typed, setTyped] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  return <Dialog title="Delete your account?" onClose={onClose}>
    <p>This deletes the account for <strong>{email}</strong> and every canvas in it, for good. The links you shared stop working on every device. It cannot be undone. Download your data first if you want a copy.</p>
    <form onSubmit={async event => {
      event.preventDefault();
      if (typed.trim().toLowerCase() !== 'delete') { setError('Type the word delete to confirm.'); return; }
      setBusy(true); setError('');
      try { await onDone(); } catch (failed) { setError(plainError(failed)); setBusy(false); }
    }}>
      <label htmlFor="account-delete">Type <strong>delete</strong> to confirm</label>
      <input id="account-delete" autoComplete="off" autoCapitalize="none" value={typed} onChange={event => setTyped(event.target.value)} />
      <p className="account-error" role="alert">{error}</p>
      <button type="submit" className="account-main danger" disabled={busy}>Delete my account</button>
    </form><button type="button" className="account-quiet" onClick={onClose}>Cancel</button>
  </Dialog>;
}

function AccountButton({ email, status, onSignIn, onSignOut, onDownload, onLeave }: { email: string | null; status: string; onSignIn: () => void; onSignOut: () => void; onDownload: () => void; onLeave: () => void }) {
  const [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (event: Event) => { if (event instanceof KeyboardEvent ? event.key === 'Escape' : event.target instanceof Node && !box.current?.contains(event.target)) setOpen(false); };
    document.addEventListener('pointerdown', outside, true); document.addEventListener('keydown', outside, true);
    return () => { document.removeEventListener('pointerdown', outside, true); document.removeEventListener('keydown', outside, true); };
  }, [open]);
  const name = email === null ? 'Sign in' : 'Account';
  return <div className="account-menu account-end" ref={box}>
    <button type="button" className={`account-button ${email === null ? '' : 'signed-in'}`} aria-label={name} title={name} aria-expanded={email === null ? undefined : open} onClick={() => email === null ? onSignIn() : setOpen(current => !current)}>
      <span>{name}</span><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4.500 20c.8-4 3.700-6 7.500-6s6.700 2 7.500 6" /></svg>
    </button>
    {open && email !== null && <div className="account-popover">
      <p className="account-who"><strong>{email}</strong><small role="status">{status}</small></p>
      <a href="/help.html" target="_blank" rel="noopener">Help</a>
      <a href="/privacy.html" target="_blank" rel="noopener">Privacy</a>
      <button type="button" onClick={() => { setOpen(false); openFeedback(); }}>Send feedback</button>
      <button type="button" onClick={() => { setOpen(false); onDownload(); }}>Download my data</button>
      <button type="button" onClick={() => { setOpen(false); onLeave(); }}>Delete my account</button>
      <hr />
      <button type="button" onClick={() => { setOpen(false); onSignOut(); }}>Sign out</button>
    </div>}
  </div>;
}

const STATUS: Record<SyncUpdate['state'], string> = {
  saved: 'Everything is saved to your account', saving: 'Saving…', offline: 'Offline. Saved on this device for now',
  refused: 'Not saved online', clash: 'Waiting for you to choose a version', gone: 'This canvas was deleted on another device', 'signed-out': 'Sign in again to save online',
};

// Read once, before the sign-in library tidies the address bar.
const arrival = new URLSearchParams(window.location.search);
const cameFromSignIn = arrival.has('code') || arrival.has('error_description') || /error_description=/.test(window.location.hash);

export function AccountShell({ savedTemplates }: { savedTemplates: CanvasTemplate[] }) {
  const [cloud, setCloudState] = useState<Cloud | null>(null);
  const cloudRef = useRef<Cloud | null>(null);
  const setCloud = (next: Cloud | null) => { cloudRef.current = next; setCloudState(next); };
  // While this is set nothing can be edited, so a canvas is never swapped under someone's hands.
  const [opening, setOpening] = useState<string | null>(() => read(sessionKey) || cameFromSignIn ? 'Opening your canvas…' : null);
  const [epoch, setEpoch] = useState(0);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [notice, setNotice] = useState('');
  const [sync, setSync] = useState<SyncUpdate>({ state: 'saved', revision: 0 });
  // Set when this canvas was also changed somewhere else, until the person says which version to keep.
  const [choice, setChoiceState] = useState<Choice | null>(null), choiceRef = useRef<Choice | null>(null);
  const setChoice = (next: Choice | null) => { choiceRef.current = next; setChoiceState(next); };
  const [choosing, setChoosing] = useState(false), copied = useRef<Board | null>(null);
  const [retry, setRetry] = useState(false);
  const engine = useRef<CanvasSync | null>(null);
  const userRef = useRef<string | null>(null);
  const busy = useRef<Promise<void>>(Promise.resolve());
  const session = useRef<AccountSlots['session']>({ open: true, flush: () => {} });
  const [guestSince, setGuestSince] = useState<number | null>(() => {
    if (!hasWork(readJson<Board>(storageKey))) return null;
    const saved = Number(read(guestClockKey) || NaN), since = Number.isFinite(saved) ? Math.min(saved, Date.now()) : Date.now();
    write(guestClockKey, String(since));
    return since;
  });
  const [now, setNow] = useState(() => Date.now());
  const guest = guestStatus(guestSince, now);
  const [noteSeen, setNoteSeen] = useState(() => read(guestNoteKey) ?? '');

  // Stops the canvas on screen, keeping its last edit, before another one replaces it.
  const closeCanvas = () => { if (session.current.open) session.current.flush(); session.current.open = false; session.current = { open: true, flush: () => {} }; };
  const cacheKey = (id: string) => cachePrefix + id;
  const infoKey = (id: string) => `${cachePrefix}${id}:info`;
  const beforeKey = (id: string) => `${cachePrefix}${id}:before`;
  const dropBefore = (stale: (before: Before | null, key: string) => boolean) => { try { for (const key of Object.keys(localStorage)) if (key.startsWith(cachePrefix) && key.endsWith(':before') && stale(readJson<Before>(key), key)) drop(key); } catch { /* storage is blocked */ } };

  const mount = (user: Session['user'], rows: CanvasRow[], target: { id: string; name: string; revision: number }, data: unknown, dirty = false) => {
    closeCanvas();
    engine.current?.stop();
    const previous = cloudRef.current?.id;
    if (previous && previous !== target.id && !readJson<CopyInfo>(infoKey(previous))?.dirty) { drop(cacheKey(previous)); drop(infoKey(previous)); }
    const note = (isDirty: boolean, revision: number) => write(infoKey(target.id), JSON.stringify({ user: user.id, name: target.name, revision, dirty: isDirty } satisfies CopyInfo));
    if (data !== undefined && !write(cacheKey(target.id), JSON.stringify(data))) {
      // Room for the canvas itself matters more than room for what it replaced.
      dropBefore((before, key) => key !== beforeKey(target.id) && !before?.unsaved);
      if (!write(cacheKey(target.id), JSON.stringify(data))) throw new Error('This browser has no room to open the canvas.');
    }
    note(dirty, target.revision);
    write(lastCanvasKey, target.id);
    const next = new CanvasSync({
      revision: target.revision, data: dirty ? undefined : data, save: (board, revision) => saveCanvas(target.id, board, revision), onDirty: note,
      onUpdate: update => { if (engine.current !== next) return; setSync(update); if (update.state === 'refused') count('save_failed'); if (update.state === 'clash' && update.remote) setChoice({ showing: 'here', hidden: update.remote.data as Board, waiting: update.remote.revision }); },
    });
    engine.current = next;
    setSync({ state: 'saved', revision: target.revision });
    setChoice(null);
    setCloud({ user: user.id, email: user.email ?? 'Signed in', rows, id: target.id, name: target.name });
    setEpoch(value => value + 1);
    if (dirty) next.change(readJson(cacheKey(target.id)));
  };

  const showCanvas = async (user: Session['user'], rows: CanvasRow[], id: string) => {
    const info = readJson<CopyInfo>(infoKey(id)), kept = readJson<Board>(cacheKey(id));
    const remote = await loadCanvas(id);
    if (!remote || remote.deleted_at) throw new Error('That canvas is no longer there.');
    const target = { id, name: remote.name, revision: remote.revision };
    // Edits that never reached the account (closed while offline) are sent now. If the account moved on meanwhile, the person chooses.
    if (info?.dirty && info.user === user.id && kept) mount(user, rows, { ...target, revision: info.revision }, undefined, true);
    else mount(user, rows, target, remote.data);
    // The page was closed or reloaded before the person had answered.
    const before = readJson<Before>(beforeKey(id));
    if (before?.open && before.user === user.id && !sameCanvas(before.data, readJson(cacheKey(id)))) setChoice({ showing: before.which === 'here' ? 'other' : 'here', hidden: before.data });
  };

  // One version is on screen and the other stays one tap away, also after a reload. Says whether this browser had room for it.
  const putAside = (id: string, user: string, which: Before['which'], data: Board, unsaved = false) => {
    const text = JSON.stringify({ user, at: Date.now(), which, data, open: true, unsaved } satisfies Before), probe = `${cachePrefix}room`;
    // Edits on the canvas itself must still fit afterwards.
    const fits = () => { const roomy = write(beforeKey(id), text) && write(probe, 'x'.repeat(200_000)); drop(probe); return roomy; };
    if (fits()) return true;
    dropBefore((before, key) => key !== beforeKey(id) && !before?.unsaved);
    if (fits()) return true;
    drop(beforeKey(id));
    return false;
  };
  const unsavedAside = () => { let found = false; dropBefore(before => { found ||= Boolean(before?.open && before.unsaved); return false; }); return found; };

  const oneAtATime = (work: () => Promise<void>) => { const next = busy.current.then(work, work); busy.current = next.catch(() => {}); return next; };
  const withLock = async <T,>(work: () => Promise<T>): Promise<T> => navigator.locks ? await navigator.locks.request('cura-open-account', work) as T : work();

  const openAccount = (user: Session['user']) => oneAtATime(async () => {
    if (userRef.current === user.id) { engine.current?.signedInAgain(); return; }
    if (userRef.current) leaveAccount();
    setRetry(false); setDialog(null); setOpening('Opening your canvas…');
    try {
      await withLock(async () => {
        if (!cloudRef.current) closeCanvas();
        // On a shared computer, never show one person's copies to the next.
        try { for (const key of Object.keys(localStorage)) if (key.startsWith(cachePrefix) && key.endsWith(':info') && readJson<CopyInfo>(key)?.user !== user.id) { drop(key); drop(key.slice(0, -5)); } } catch { /* storage is blocked */ }
        dropBefore(before => before?.user !== user.id || !(Date.now() - before.at < KEEP_BEFORE) && !(before.open && before.unsaved));
        let rows = await listCanvases(), live = rows.filter(entry => !entry.deleted_at), open: string | undefined;
        const mine = readJson<Board>(storageKey);
        if (hasWork(mine)) {
          if (live.length >= MAX_CANVASES) setDialog('full');
          else {
            try {
              const made = await createCanvas(live.length ? 'From this device' : 'My canvas', mine);
              dropGuest(); setGuestSince(null); open = made.id; rows = [made, ...rows]; live = [made, ...live];
              setNotice(live.length > 1 ? 'Your boards from this device are now a canvas in your account.' : 'Your boards are saved to your account.');
            } catch (failed) {
              if (plainError(failed).startsWith('You seem')) throw failed;
              setNotice(`${plainError(failed)} Your boards from before are still on this device.`);
            }
          }
        }
        if (!live.length) { const made = await createCanvas('My canvas', empty); rows = [made, ...rows]; live = [made]; }
        await syncLinks().catch(() => {});
        const last = read(lastCanvasKey);
        await showCanvas(user, rows, open ?? live.find(entry => entry.id === last)?.id ?? live[0].id);
        const quota = { ...freshQuotaState(), ...readJson<object>(quotaKey) };
        write(quotaKey, JSON.stringify(registerFreeAccount(quota)));
        setEpoch(value => value + 1);
        userRef.current = user.id;
        if (cameFromSignIn) count('sign_in');
        void claimLinks();
      });
    } catch (failed) {
      const last = read(lastCanvasKey), info = last ? readJson<CopyInfo>(infoKey(last)) : null;
      if (last && info?.user === user.id && read(cacheKey(last))) {
        // No connection: carry on with the copy on this device.
        userRef.current = user.id;
        mount(user, [], { id: last, name: info.name, revision: info.revision }, undefined, info.dirty);
      } else { setRetry(true); setNotice(plainError(failed)); }
    } finally { setOpening(null); }
  });

  // Links shared from this browser before signing in join the account, so they can be managed from any device.
  const claimLinks = async (): Promise<boolean> => {
    const links = (readJson<{ id: string; secret: string }[]>(sharesKey) ?? []).filter(link => link.secret);
    if (!links.length) return true;
    const answer = await fetch('/api/shares/claim', { method: 'POST', headers: { 'Content-Type': 'application/json', ...quietHeader(), ...await authHeader() }, body: JSON.stringify({ links: links.slice(0, 50).map(({ id, secret }) => ({ id, secret })) }) }).catch(() => null);
    return Boolean(answer?.ok) && links.length <= 50;
  };

  // Links to other people's boards: what was saved here joins the account, then the account's list is used.
  const syncLinks = async () => {
    const here = loadSavedLinks(), account = await listSavedLinks(), { missing } = mergeSavedLinks(here, account);
    if (missing.length) await saveLinks(missing.slice(0, Math.max(0, 200 - account.length)));
    writeSavedLinks(mergeSavedLinks([], missing.length ? await listSavedLinks() : account).all);
  };

  const leaveAccount = (message = '') => {
    if (session.current.open) session.current.open = false;
    session.current = { open: true, flush: () => {} };
    engine.current?.stop(); engine.current = null; userRef.current = null;
    dropAccountCopies();
    drop(savedLinksKey);
    const quota = readJson<object>(quotaKey);
    if (quota) write(quotaKey, JSON.stringify({ ...quota, tier: 'guest' }));
    const waiting = hasWork(readJson<Board>(storageKey));
    setGuestSince(waiting ? Number(read(guestClockKey)) || Date.now() : null);
    setCloud(null); setDialog(null); setChoice(null); setNotice(message); setEpoch(value => value + 1);
  };

  useEffect(() => {
    let ended = false;
    const { data } = auth.onAuthStateChange((event, current) => {
      // The library is still busy inside this callback, so the work starts just after it.
      setTimeout(() => {
        if (ended) return;
        if (current && (event === 'SIGNED_IN' || event === 'INITIAL_SESSION')) void openAccount(current.user);
        else if (event === 'SIGNED_OUT' && userRef.current) {
          // Edits that are not online yet stay here until the person signs in again.
          if (engine.current?.dirty || engine.current && unsavedAside()) engine.current.signedOut(); else leaveAccount('You are signed out.');
        }
        else if (event === 'INITIAL_SESSION') {
          setOpening(null);
          if (cameFromSignIn) { setNotice('That sign-in did not finish. The link may be old, used already, or opened in another browser. Please try again.'); window.history.replaceState(null, '', window.location.pathname); }
        }
      }, 0);
    });
    return () => { ended = true; data.subscription.unsubscribe(); };
  }, []);

  useEffect(() => { if (!opening && !cloud && guest.phase === 'locked') count('guest_locked'); }, [guest.phase, opening, cloud]);

  // Boards kept past the 14 days are removed.
  useEffect(() => {
    if (opening || cloud || guest.phase !== 'expired') return;
    session.current.open = false; session.current = { open: true, flush: () => {} };
    dropGuest(); setGuestSince(null); setEpoch(value => value + 1);
    setNotice('Your earlier boards were removed after 14 days without an account.');
  }, [guest.phase, opening, cloud]);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    const timer = window.setInterval(tick, 60_000);
    let checked = 0;
    // Coming back to the tab: show what another device saved, and offer what was here. Edits made here are never replaced.
    const back = () => {
      if (document.visibilityState === 'hidden') { if (engine.current?.dirty) void engine.current.flush(); return; }
      tick();
      engine.current?.retryNow();
      const here = cloudRef.current;
      if (!here || !userRef.current || Date.now() - checked < 15_000 || inTheMiddle() || importingHere()) return;
      checked = Date.now();
      void oneAtATime(async () => {
        const rows = await listCanvases().catch(() => null), sync = engine.current;
        if (!rows || !sync || cloudRef.current?.id !== here.id) return;
        const mine = rows.find(entry => entry.id === here.id);
        setCloud({ ...cloudRef.current!, rows, name: mine?.name ?? here.name });
        if (sync.dirty || !mine || mine.deleted_at || mine.revision <= sync.revision) return;
        const remote = await loadCanvas(here.id).catch(() => null), { data: { session: current } } = await auth.getSession();
        if (!remote || remote.deleted_at || !current) return;
        session.current.flush();
        if (sync.dirty || engine.current !== sync || remote.revision <= sync.revision) return;
        // Another tab on this computer has edits that are still on their way.
        if (readJson<CopyInfo>(infoKey(here.id))?.dirty) { await showCanvas(current.user, rows, here.id).catch(() => {}); return; }
        if (sameCanvas(sync.stored, remote.data)) { sync.caughtUp(remote.revision); return; }
        if (inTheMiddle() || importingHere()) { checked = 0; return; }
        const shown = session.current.read?.(), undecided = choiceRef.current;
        // Still deciding while yet another change arrives: what was here first is still what was here.
        const hidden = undecided?.showing === 'other' ? undecided.hidden : shown;
        // Another tab on this computer saved it: the two simply keep up with each other.
        const nextDoor = !undecided && readJson<CopyInfo>(infoKey(here.id))?.revision === remote.revision;
        const unsaved = Boolean(undecided && readJson<Before>(beforeKey(here.id))?.unsaved);
        mount(current.user, rows, { id: here.id, name: remote.name, revision: remote.revision }, remote.data);
        if (nextDoor) return;
        if (!hidden || sameCanvas(hidden, remote.data)) { drop(beforeKey(here.id)); return; }
        putAside(here.id, current.user.id, 'here', hidden, unsaved);
        setChoice({ showing: 'other', hidden });
      });
    };
    // A computer that stayed open beside the phone never lost focus, so touching it counts as coming back.
    const touched = () => { if (Date.now() - checked > 45_000) back(); };
    const press = () => { pressed = true; }, release = () => { pressed = false; touched(); };
    const online = () => engine.current?.retryNow();
    document.addEventListener('visibilitychange', back); window.addEventListener('focus', back); window.addEventListener('online', online); window.addEventListener('pointerdown', press, true); window.addEventListener('pointerup', release, true); window.addEventListener('pointercancel', release, true);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', back); window.removeEventListener('focus', back); window.removeEventListener('online', online); window.removeEventListener('pointerdown', press, true); window.removeEventListener('pointerup', release, true); window.removeEventListener('pointercancel', release, true); };
  }, []);

  useEffect(() => { if (!notice || retry) return; const timer = window.setTimeout(() => setNotice(''), 9000); return () => window.clearTimeout(timer); }, [notice, retry]);

  // A product that is still being fetched would never arrive if the canvas were swapped under it.
  function importingHere() { return Boolean(session.current.read?.().items.some(item => item.isLoading)); }
  const currentUser = async () => { const { data } = await auth.getSession(); if (!data.session) throw new Error('signed out'); return data.session.user; };
  // Everything on screen reaches the account before another canvas opens. If it cannot, it stays on this device and is sent next time.
  const settle = async () => { session.current.flush(); await engine.current?.flush(); };
  const refreshRows = async () => { const rows = await listCanvases(); if (cloudRef.current) setCloud({ ...cloudRef.current, rows }); return rows; };

  const switchTo = (id: string) => oneAtATime(async () => {
    if (cloudRef.current?.id === id) return;
    setOpening('Opening…');
    try { await settle(); await showCanvas(await currentUser(), await refreshRows(), id); } catch (failed) { setNotice(plainError(failed)); }
    setOpening(null);
  });
  const addCanvas = async (name: string) => { await settle(); const made = await createCanvas(name, empty); setDialog(null); mount(await currentUser(), [made, ...cloudRef.current!.rows], made, empty); };
  const rename = async (name: string) => {
    const [changed] = await renameCanvas(cloudRef.current!.id, name);
    if (!changed) throw new Error('missing');
    setCloud({ ...cloudRef.current!, name, rows: cloudRef.current!.rows.map(entry => entry.id === changed.id ? changed : entry) }); setDialog(null);
  };
  const removeCanvas = () => oneAtATime(async () => {
    setDialog(null); setOpening('One moment…');
    try {
      await settle();
      const gone = cloudRef.current!, user = await currentUser();
      await trashCanvas(gone.id);
      let rows = await listCanvases(), live = rows.filter(entry => !entry.deleted_at);
      if (!live.length) { const made = await createCanvas('My canvas', empty); rows = [made, ...rows]; live = [made]; }
      await showCanvas(user, rows, live[0].id);
      setNotice(`"${gone.name}" is in Recently deleted for up to 30 days.`);
    } catch (failed) { setNotice(plainError(failed)); }
    setOpening(null);
  });
  const restoreBoard = async (entry: DeletedBoard) => {
    await settle();
    const here = cloudRef.current!, board = readJson<Board>(cacheKey(here.id));
    if (!board) throw new Error('missing');
    const have = new Set(board.items.map(item => item.id));
    const next = { ...board, outfits: [...board.outfits.filter(outfit => outfit.id !== entry.board_id), entry.board], items: [...board.items, ...entry.items.filter(item => !have.has(item.id))] };
    mount(await currentUser(), here.rows, { id: here.id, name: here.name, revision: engine.current!.revision }, next, true);
    setDialog(null); setNotice('The board is back on your canvas.');
  };
  const goBackTo = async (copy: Copy) => {
    await settle();
    const here = cloudRef.current!;
    if (engine.current?.dirty) throw new Error('unsaved');
    const data = await loadCopy(copy.id);
    if (!data) throw new Error('missing');
    await keepCopy(here.id);
    mount(await currentUser(), here.rows, { id: here.id, name: here.name, revision: engine.current!.revision }, data, true);
    const before = readJson<Before>(beforeKey(here.id));
    if (before) write(beforeKey(here.id), JSON.stringify({ ...before, open: false } satisfies Before));
    setDialog(null); setNotice('This is the earlier version. The one you had is in the list too.');
  };
  // Runs one answer. Every answer first makes sure the version leaving the screen is kept somewhere.
  const answer = (work: (here: Cloud, now: Choice, shown: Board, user: Session['user']) => Promise<void>) => oneAtATime(async () => {
    const now = choiceRef.current;
    if (!cloudRef.current || !now) return;
    setChoosing(true);
    try {
      session.current.flush();
      const user = await currentUser();
      if (now.waiting === undefined) {
        await engine.current?.flush();
        if (choiceRef.current !== now) return; // it changed once more, and the bar now says so
        if (engine.current?.dirty) throw new CloudError('offline', 0);
      }
      const shown = session.current.read?.() ?? readJson<Board>(cacheKey(cloudRef.current.id));
      if (shown) await work(cloudRef.current, now, shown, user);
    } catch (failed) { setNotice(plainError(failed)); } finally { setChoosing(false); }
  });
  const showVersion = () => answer(async (here, now, shown, user) => {
    const target = { id: here.id, name: here.name, revision: now.waiting ?? engine.current!.revision };
    // Changes that were never online must not exist only in this tab.
    if (!putAside(here.id, user.id, now.showing, shown, now.waiting !== undefined) && now.waiting !== undefined) throw new CloudError('no_room', 400);
    if (now.waiting !== undefined) mount(user, here.rows, target, now.hidden);
    else {
      // One copy of the other device's version is enough, however often someone looks back and forth.
      if (now.showing === 'other' && !sameCanvas(copied.current, shown)) { await keepCopy(here.id); copied.current = shown; }
      mount(user, here.rows, target, now.hidden, true);
    }
    setChoice({ showing: now.showing === 'here' ? 'other' : 'here', hidden: shown });
  });
  // After a clash, what is on screen replaces the newer version, which goes to Earlier versions first.
  const keepShown = async (here: Cloud, now: Choice, shown: Board) => { if (now.waiting !== undefined) { await keepCopy(here.id); engine.current?.overwrite(now.waiting, shown); } };
  const closeChoice = (here: Cloud, message: string, forget = false) => {
    const before = readJson<Before>(beforeKey(here.id));
    if (before && !forget) write(beforeKey(here.id), JSON.stringify({ ...before, open: false } satisfies Before)); else drop(beforeKey(here.id));
    setChoice(null); setNotice(message);
  };
  const finishChoice = () => answer(async (here, now, shown, user) => {
    await keepShown(here, now, shown);
    if (now.showing === 'here') putAside(here.id, user.id, 'other', now.hidden);
    closeChoice(here, 'Done. The other version is in Earlier versions, in the canvas menu.');
  });
  const keepBoth = () => answer(async (here, now, shown) => {
    const made = await createCanvas(`${here.name.slice(0, 60)} (other version)`, now.hidden);
    setCloud({ ...here, rows: [made, ...here.rows] });
    await keepShown(here, now, shown);
    closeChoice(here, `Both are kept. The other one is “${made.name}” in the canvas menu.`, true);
  });
  const goBackToBefore = async () => {
    await settle();
    const here = cloudRef.current!, before = readJson<Before>(beforeKey(here.id));
    if (engine.current?.dirty || !before) throw new Error('unsaved');
    await keepCopy(here.id);
    mount(await currentUser(), here.rows, { id: here.id, name: here.name, revision: engine.current!.revision }, before.data, true);
    drop(beforeKey(here.id));
    setDialog(null); setNotice('This is the version that was set aside. The one you had is in the list too.');
  };
  const signOut = () => oneAtATime(async () => {
    session.current.flush();
    setOpening('Saving before you sign out…');
    const done = await engine.current?.flush() ?? true;
    setOpening(null);
    if ((!done || unsavedAside()) && !window.confirm('Some changes are not saved online yet. Signing out now removes them from this device. Sign out anyway?')) return;
    // The account now holds the shared links, so the next person on this computer should not see them.
    if (await claimLinks()) drop(sharesKey);
    leaveAccount('You are signed out. Your boards are safe in your account.');
    await auth.signOut({ scope: 'local' });
  });

  const download = async () => {
    setNotice('Collecting your data…');
    try {
      await settle();
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([JSON.stringify(await downloadEverything(), null, 2)], { type: 'application/json' }));
      link.download = 'my-cura-data.json'; link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 5000);
      setNotice('Your data was downloaded as a file.');
    } catch (failed) { setNotice(plainError(failed)); }
  };
  const leaveForGood = async () => {
    engine.current?.pause();
    try {
      // First the shared links, while the account can still prove they are its own. If that fails, nothing is deleted.
      await claimLinks();
      const answer = await fetch('/api/shares/mine', { method: 'DELETE', headers: await authHeader() });
      if (!answer.ok && answer.status !== 503) throw new Error('links');
      await deleteAccount();
    } catch (failed) { engine.current?.resume(); throw failed; }
    drop(sharesKey);
    leaveAccount('Your account and everything in it is deleted, and your shared links have stopped working.');
    await auth.signOut({ scope: 'local' });
  };

  const live = cloud?.rows.filter(entry => !entry.deleted_at) ?? [];
  const boardCount = (() => { const kept = readJson<Board>(cloud ? cacheKey(cloud.id) : storageKey); return kept?.outfits?.length ?? 0; });
  const boardsLabel = () => { const count = boardCount(); return `${count} board${count === 1 ? '' : 's'}`; };
  const account: AccountSlots = {
    notes: null,
    boardKey: cloud ? cacheKey(cloud.id) : storageKey,
    readOnly: !cloud && guest.phase === 'locked',
    session: session.current,
    onSignIn: () => setDialog('sign-in'),
    authHeader,
    onForgetLink: id => { removeSavedLink(id); if (cloudRef.current) void forgetLink(id).catch(failed => setNotice(plainError(failed))); },
    onSaved: (board, edited) => {
      if (cloudRef.current) { if (edited) engine.current?.change(board); return; }
      if (!hasWork(board)) { if (edited || guestSince !== null) { drop(guestClockKey); drop(guestNoteKey); setNoteSeen(''); setGuestSince(null); } return; }
      if (guestSince === null) { const since = Date.now(); write(guestClockKey, String(since)); setNow(since); setGuestSince(since); }
    },
    menu: <CanvasMenu label={cloud?.name ?? 'My canvas'}>{close => cloud ? <>
      {live.map(entry => <button type="button" key={entry.id} className={entry.id === cloud.id ? 'is-current' : ''} aria-current={entry.id === cloud.id || undefined} onClick={() => { close(); void switchTo(entry.id); }}><span>{entry.id === cloud.id ? cloud.name : entry.name}</span><small>{entry.id === cloud.id ? boardsLabel() : `Edited ${day(entry.updated_at)}`}</small></button>)}
      <hr />
      <button type="button" disabled={live.length >= MAX_CANVASES} onClick={() => { close(); setDialog('new'); }}><span>+ New canvas</span><small>{live.length} of {MAX_CANVASES}</small></button>
      <button type="button" onClick={() => { close(); setDialog('rename'); }}>Rename</button>
      <button type="button" onClick={() => { close(); setDialog('delete'); }}>Delete this canvas</button>
      <button type="button" onClick={() => { close(); void refreshRows().catch(() => {}); void settle(); setDialog('trash'); }}>Recently deleted</button>
      <button type="button" onClick={() => { close(); setOpening('One moment…'); void settle().finally(() => { setOpening(null); setDialog('versions'); }); }}>Earlier versions</button>
    </> : <>
      <div className="account-row is-current"><span>My canvas</span><small>{boardsLabel()}</small></div>
      <hr />
      <button type="button" onClick={() => { close(); setDialog('sign-in'); }}><span>+ New canvas</span><small>Sign in</small></button>
      <p>You can add lots of boards here. Sign in to have more canvases.</p>
      <button type="button" onClick={() => { close(); openFeedback(); }}>Send feedback</button>
      <p><a href="/help.html" target="_blank" rel="noopener">Help</a> · <a href="/privacy.html" target="_blank" rel="noopener">Privacy</a> · <a href="/terms.html" target="_blank" rel="noopener">Terms</a></p>
    </>}</CanvasMenu>,
    button: <AccountButton email={cloud?.email ?? null} status={sync.message ?? STATUS[sync.state]} onSignIn={() => setDialog('sign-in')} onSignOut={() => void signOut()} onDownload={() => void download()} onLeave={() => setDialog('leave')} />,
  };

  const guestNote = !cloud && !opening && !retry && (guest.phase === 'locked' || ((guest.phase === 'open' || guest.phase === 'reminder') && noteSeen !== guest.phase));
  const trouble = cloud && ['refused', 'gone', 'signed-out'].includes(sync.state) && dialog === null;
  account.notes = <div className="account-notes">
      {cloud && choice && <VersionChoice choice={choice} shown={session.current.read?.() ?? readJson<Board>(cacheKey(cloud.id))} busy={choosing} canKeepBoth={live.length < MAX_CANVASES} onShow={() => void showVersion()} onDone={() => void finishChoice()} onBoth={() => void keepBoth()} />}
      {notice && <div className="account-note" role="status"><span>{notice}</span>{retry ? <button type="button" onClick={() => { setNotice(''); void currentUser().then(openAccount, () => { setRetry(false); setDialog('sign-in'); }); }}>Try again</button> : <button type="button" className="plain" aria-label="Close message" onClick={() => setNotice('')}>×</button>}</div>}
      {trouble && <div className="account-note is-warning" role="alert"><span>{sync.message ?? `${STATUS[sync.state]}.`}</span>{sync.state === 'signed-out' && <button type="button" onClick={() => setDialog('sign-in')}>Sign in</button>}</div>}
      {guestNote && <div className={`account-note ${guest.phase === 'open' ? '' : 'is-warning'}`} role="status">
        <span>{guest.phase === 'locked' ? 'Your 7 days without an account are up.' : guest.phase === 'reminder' ? `${guest.daysLeft} day${guest.daysLeft === 1 ? '' : 's'} left to edit without an account.` : `You can edit here until ${day(guest.editUntil)}.`}
          <small>{guest.phase === 'locked' ? `You can still look at your boards until ${day(guest.keepUntil)}. Sign in to keep and edit them.` : <>Your boards are only on this device<span className="long">, and some browsers clear them sooner. Sign in to keep them</span>.</>}</small></span>
        <button type="button" onClick={() => setDialog('sign-in')}>Keep them</button>
        {guest.phase !== 'locked' && <button type="button" className="plain" aria-label="Close message" onClick={() => { setNoteSeen(guest.phase); write(guestNoteKey, guest.phase); }}>×</button>}
      </div>}
    </div>;
  if (opening) return <main className="shared-intro account-opening"><section><span className="share-wordmark">cura.</span><p role="status">{opening}</p></section></main>;
  return <>
    <App key={`${cloud?.id ?? 'guest'}-${epoch}-${account.readOnly}`} savedTemplates={savedTemplates} account={account} />
    {dialog === 'sign-in' && <SignIn onClose={() => setDialog(null)} />}
    {dialog === 'new' && <NameForm title="New canvas" start="" action="Create" onClose={() => setDialog(null)} onDone={addCanvas} />}
    {dialog === 'rename' && cloud && <NameForm title="Rename canvas" start={cloud.name} action="Save" onClose={() => setDialog(null)} onDone={rename} />}
    {dialog === 'delete' && cloud && <Dialog title={`Delete “${cloud.name}”?`} onClose={() => setDialog(null)}><p>It moves to Recently deleted, where you can bring it back for up to 30 days. Links you shared keep working.</p><button type="button" className="account-main danger" onClick={() => void removeCanvas()}>Delete canvas</button><button type="button" className="account-quiet" onClick={() => setDialog(null)}>Cancel</button></Dialog>}
    {dialog === 'versions' && cloud && <Dialog title="Earlier versions" onClose={() => setDialog(null)}><Versions canvasId={cloud.id} onRestore={goBackTo} before={readJson<Before>(beforeKey(cloud.id))} onRestoreBefore={goBackToBefore} /><button type="button" className="account-main" onClick={() => setDialog(null)}>Close</button></Dialog>}
    {dialog === 'trash' && cloud && <Trash cloud={cloud} onClose={() => setDialog(null)} onCanvases={async () => { await refreshRows(); }} onRestoreBoard={restoreBoard} />}
    {dialog === 'leave' && cloud && <LeaveForm email={cloud.email} onClose={() => setDialog(null)} onDone={leaveForGood} />}
    {dialog === 'full' && <Dialog title="Your 5 canvases are full" onClose={() => setDialog(null)}><p>The boards you made on this device before signing in are still here. Delete a canvas, then sign out and in again to bring them into your account.</p><button type="button" className="account-main" onClick={() => setDialog(null)}>OK</button></Dialog>}
  </>;
}
