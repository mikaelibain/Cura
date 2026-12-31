import { useEffect, useState } from 'react';
import { listCopies, plainError, type Copy } from './cloud';

// Earlier versions of the open canvas. Going back keeps the current one in the list first.
export function Versions({ canvasId, onRestore }: { canvasId: string; onRestore: (copy: Copy) => Promise<void> }) {
  const [copies, setCopies] = useState<Copy[] | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { let ended = false; listCopies(canvasId).then(found => { if (!ended) setCopies(found); }, failed => { if (!ended) { setCopies([]); setError(plainError(failed)); } }); return () => { ended = true; }; }, [canvasId]);
  return <>
    <p>Cura keeps up to 10 earlier versions while you work. Going back swaps the whole canvas. The version you have now is kept in this list.</p>
    <p className="account-error" role="alert">{error}</p>
    {copies === null ? <p role="status">Looking…</p> : copies.length === 0 ? <p>None yet. The first is kept once you have worked on this canvas for a while.</p> : <ul className="account-trash">{copies.map(copy => <li key={copy.id}>
      <span><strong>{new Date(copy.saved_at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</strong><small>{copy.boards} board{copy.boards === 1 ? '' : 's'}, {copy.products} product{copy.products === 1 ? '' : 's'}{copy.names ? `: ${copy.names}` : ''}</small></span>
      <button type="button" disabled={busy} onClick={async () => { setBusy(true); setError(''); try { await onRestore(copy); } catch (failed) { setError(plainError(failed)); setBusy(false); } }}>Go back to this</button></li>)}</ul>}
  </>;
}
