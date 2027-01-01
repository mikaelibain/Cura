import type { Board, Item } from './App';
import { asWord, isPrivate, pairOf, typeOf } from './productLabels.mjs';

// Notices what was bought, removed and put side by side, and adds it to the group totals as words from Cura's own lists.
// Nothing is kept on the device and nothing says who: each report is one word, such as "bought, curl cream".
export type Report = (name: 'bought' | 'removed' | 'pair', detail: string) => void;
type Product = { type: string; brand: string; bought: boolean };
type Snapshot = { products: Map<string, Product>; boards: Map<string, string[]>; ids: Set<string> };

// Reading a name takes a moment, and a canvas can hold 500, so each name is read once.
const read = new Map<string, { type: string; brand: string } | null>();
const wordsOf = (item: Item) => {
  const key = `${item.title}\n${item.brand}`;
  if (read.size > 2000) read.clear();
  if (!read.has(key)) read.set(key, isPrivate(item.title, item.brand) ? null : { type: typeOf(item.title), brand: asWord(item.brand) });
  return read.get(key)!;
};
const ready = (item: Item) => !item.placeholder && !item.isLoading && Boolean(item.title) && wordsOf(item) !== null;
const snapshot = (board: Board): Snapshot => ({
  products: new Map(board.items.filter(ready).map(item => [item.id, { type: wordsOf(item)!.type, brand: item.brandManual ? '' : wordsOf(item)!.brand, bought: Boolean(item.bought) }])),
  boards: new Map(board.outfits.map(outfit => [outfit.id, outfit.itemIds])),
  ids: new Set(board.items.map(item => item.id)),
});
const pairsOn = (members: string[], products: Map<string, Product>) => {
  const types = [...new Set(members.map(id => products.get(id)?.type ?? '').filter(Boolean))], pairs = new Set<string>();
  types.forEach((one, place) => types.slice(place + 1).forEach(other => pairs.add(pairOf(one, other))));
  return pairs;
};
const PAIRS_A_BOARD = 24, PAIRS_A_MESSAGE = 8, CLEARED = 4;

export function watchShopping(report: Report, settle = 30_000) {
  let base: Snapshot | null = null, latest: Snapshot | null = null, timer: ReturnType<typeof setTimeout> | undefined;
  const told = new Map<string, Set<string>>(), counted = new Set<string>();
  const known = (id: string) => { let pairs = told.get(id); if (!pairs) told.set(id, pairs = new Set()); return pairs; };
  const remember = (id: string, from: Snapshot) => { const pairs = known(id); for (const pair of pairsOn(from.boards.get(id)!, from.products)) pairs.add(pair); };

  // Everything is compared once things have been quiet for a moment, so a slip that was undone is never counted.
  const flush = () => {
    clearTimeout(timer); timer = undefined;
    if (!base || !latest || base === latest) return;
    const before = base, now = latest;
    base = latest;
    const tell = (name: 'bought' | 'removed', id: string, product: Product) => { if (counted.has(name + id) || !(product.type || product.brand)) return; counted.add(name + id); report(name, `${product.type}|${product.brand}`); };
    for (const [id, product] of now.products) if (product.bought && before.products.get(id)?.bought === false) tell('bought', id, product);
    // Clearing a canvas or deleting a whole board says nothing about one product.
    const gone = [...before.products].filter(([id]) => !now.ids.has(id)), homes = new Map([...before.boards].flatMap(([id, members]) => members.map(member => [member, id] as const)));
    if (gone.length < CLEARED) for (const [id, product] of gone) { const home = homes.get(id); if (!product.bought && (!home || now.boards.has(home))) tell('removed', id, product); }
    const fresh: string[] = [];
    for (const [id, members] of now.boards) {
      const pairs = known(id);
      for (const pair of pairsOn(members, now.products)) if (!pairs.has(pair) && pairs.size < PAIRS_A_BOARD) { pairs.add(pair); fresh.push(pair); }
    }
    for (let at = 0; at < fresh.length; at += PAIRS_A_MESSAGE) report('pair', fresh.slice(at, at + PAIRS_A_MESSAGE).join('|'));
  };

  const start = (board: Board) => { flush(); base = latest = snapshot(board); for (const id of base.boards.keys()) remember(id, base); };
  return {
    /** The boards came from somewhere else, such as another tab, which counts its own changes. */
    start,
    see(board: Board) {
      if (!base || !latest) { start(board); return; }
      const next = snapshot(board);
      // A whole board that appears at once was copied, duplicated or brought back. Nobody put those products together here.
      for (const [id, members] of next.boards) if (!latest.boards.has(id) && members.length > 1 && members.every(member => !latest!.ids.has(member) && next.products.has(member))) remember(id, next);
      latest = next;
      timer ??= setTimeout(flush, settle);
    },
    flush,
  };
}
