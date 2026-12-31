import { useState } from 'react';
import { Dialog } from './account/Dialog';
import { searchProducts, type Findable } from './findProducts';

export function FindProduct({ products, onPick, onClose }: { products: Findable[]; onPick: (id: string) => void; onClose: () => void }) {
  const [words, setWords] = useState('');
  const found = searchProducts(products, words), shown = found.slice(0, 30);
  return <Dialog title="Find a product" onClose={onClose}>
    <form role="search" onSubmit={event => { event.preventDefault(); if (shown[0]) onPick(shown[0].id); }}>
      <input type="search" autoFocus autoComplete="off" aria-label="Product, brand or board" placeholder="Product, brand or board" value={words} onChange={event => setWords(event.target.value)} />
    </form>
    <p role="status" className="account-fine">{found.length === 0 ? 'Nothing matches. Try fewer letters.' : `${found.length} product${found.length === 1 ? '' : 's'}${found.length > shown.length ? `, showing ${shown.length}` : ''}`}</p>
    {shown.length > 0 && <ul className="find-results">{shown.map(product => <li key={product.id}><button type="button" onClick={() => onPick(product.id)}>
      {product.image ? <img src={product.image} alt="" loading="lazy" onError={event => { event.currentTarget.style.visibility = 'hidden'; }} /> : <i aria-hidden="true" />}
      <span><strong>{product.title || 'Product'}</strong><small>{[product.brand, product.board || 'Not on a board'].filter(Boolean).join(' · ')}</small></span>
    </button></li>)}</ul>}
    <button type="button" className="account-quiet" onClick={onClose}>Close</button>
  </Dialog>;
}
