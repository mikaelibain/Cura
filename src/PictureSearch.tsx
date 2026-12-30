import { useEffect, useState } from 'react';

type Picture = { title: string; image: string; thumbnail: string; source: string };

// Asked once per visit: the button only appears when the server has search switched on.
let available: Promise<boolean> | null = null;
const searchIsOn = () => available ??= fetch('/api/picture-search')
  .then((response) => (response.ok ? response.json() : null))
  .then((data) => data?.available === true)
  .catch(() => false);

const proxied = (url: string) => `/api/image-proxy?url=${encodeURIComponent(url)}`;

export function PictureSearch({ productName, onPick }: { productName: string; onPick: (imageUrl: string) => void }) {
  const [on, setOn] = useState(false);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [pictures, setPictures] = useState<Picture[]>([]);
  const [status, setStatus] = useState('');
  useEffect(() => { let live = true; void searchIsOn().then((value) => { if (live) setOn(value); }); return () => { live = false; }; }, []);
  if (!on) return null;

  const search = async () => {
    if (query.trim().length < 2) return;
    setStatus('Searching…');
    setPictures([]);
    try {
      const response = await fetch(`/api/picture-search?q=${encodeURIComponent(query.trim().slice(0, 100))}`, { signal: AbortSignal.timeout(12_000) });
      const data = await response.json();
      if (!response.ok) { setStatus(data?.error ?? 'Search is unavailable right now.'); return; }
      setPictures(data.results ?? []);
      setStatus(data.results?.length ? 'Tap a picture to use it.' : 'No pictures found. Try other words.');
    } catch { setStatus('Search is unavailable right now.'); }
  };

  // Some stores refuse to hand over the full picture, so the search preview is used then.
  const pick = (picture: Picture) => {
    setStatus('Adding picture…');
    const test = new Image();
    test.onload = () => { onPick(picture.image); setOpen(false); };
    test.onerror = () => { onPick(picture.thumbnail); setOpen(false); };
    test.src = proxied(picture.image);
  };

  if (!open) return <div className="picture-search"><button type="button" onClick={() => { setOpen(true); setQuery(productName.slice(0, 100)); setStatus(''); setPictures([]); }}>Find a picture</button></div>;
  return <div className="picture-search">
    <div className="picture-search-bar">
      <input type="search" aria-label="Search for a picture" value={query} maxLength={100} onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); void search(); } }} />
      <button type="button" onClick={() => void search()}>Search</button>
      <button type="button" aria-label="Close picture search" onClick={() => setOpen(false)}>×</button>
    </div>
    <p className="modal-note" role="status">{status}</p>
    {!!pictures.length && <div className="picture-search-grid">{pictures.map((picture) => <button type="button" key={picture.image} title={picture.source} onClick={() => pick(picture)}>
      <img src={proxied(picture.thumbnail)} alt={picture.title || 'Search result'} loading="lazy" />
    </button>)}</div>}
  </div>;
}
