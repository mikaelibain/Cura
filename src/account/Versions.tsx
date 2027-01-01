import { useEffect, useState } from 'react';
import type { Board } from '../App';
import { listCopies, plainError, type Copy } from './cloud';
import { describe } from './versionWords';

// Earlier versions of the open canvas. Going back keeps the current one in the list first.
const when = (value: string | number) => new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function Versions({ canvasId, onRestore, before, onRestoreBefore }: { canvasId: string; onRestore: (copy: Copy) => Promise<void>; before: { at: number; which: 'here' | 'other'; data: Board } | null; onRestoreBefore: () => Promise<void> }) {
  const [copies, setCopies] = useState<Copy[] | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { let ended = false; listCopies(canvasId).then(found => { if (!ended) setCopies(found); }, failed => { if (!ended) { setCopies([]); setError(plainError(failed)); } }); return () => { ended = true; }; }, [canvasId]);
  const go = async (work: () => Promise<void>) => { setBusy(true); setError(''); try { await work(); } catch (failed) { setError(plainError(failed)); setBusy(false); } };
  const aside = before && <li key="aside"><span><strong>{before.which === 'here' ? 'What you had here' : 'The other changes'}</strong><small>Set aside {when(before.at)}. {describe(before.data)}</small></span>
    <button type="button" disabled={busy} onClick={() => void go(onRestoreBefore)}>Go back to this</button></li>;
  const older = copies?.findIndex(copy => before && new Date(copy.saved_at).getTime() <= before.at) ?? -1, place = older < 0 ? copies?.length ?? 0 : older;
  const list = (copies ?? []).map(copy => <li key={copy.id}>
    <span><strong>{when(copy.saved_at)}</strong><small>{describe({ boards: copy.boards, products: copy.products })}{copy.names ? `: ${copy.names}` : ''}</small></span>
    <button type="button" disabled={busy} onClick={() => void go(() => onRestore(copy))}>Go back to this</button></li>);
  return <>
    <p>Cura keeps up to 10 earlier versions while you work. Going back swaps the whole canvas. The version you have now is kept in this list.</p>
    <p className="account-error" role="alert">{error}</p>
    {copies === null ? <p role="status">Looking…</p> : !list.length && !aside ? <p>None yet. The first is kept once you have worked on this canvas for a while.</p>
      : <ul className="account-trash">{list.slice(0, place)}{aside}{list.slice(place)}</ul>}
  </>;
}
