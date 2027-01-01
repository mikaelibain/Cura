import type { Board } from '../App';
import { sameCanvas } from './sync.ts';

// Plain words for telling two versions of one canvas apart.
const many = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;
export const describe = (size: Board | { boards: number; products: number } | null | undefined) => size && 'boards' in size
  ? `${many(size.boards, 'board')}, ${many(size.products, 'product')}` : `${many(size?.outfits?.length ?? 0, 'board')}, ${many(size?.items?.length ?? 0, 'product')}`;

// Where things sit and what Cura notes by itself say nothing about what somebody changed.
const QUIET = new Set(['x', 'y', 'scale', 'zIndex', 'customLeft', 'customTop', 'customWidth', 'customHeight', 'headerLayout', 'fxSnapshot', 'priceCheckedAt', 'isLoading', 'importStatus']);
const content = (value: unknown): unknown => Array.isArray(value) ? value.map(content)
  : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).filter(([key]) => !QUIET.has(key)).map(([key, part]) => [key, content(part)])) : value;

const short = (name: string) => name.length > 24 ? `${name.slice(0, 23).trimEnd()}…` : name || 'a board without a name';

/** The boards that are not the same in both, by the name on screen. */
export function whatDiffers(shown: Board, hidden: Board): string {
  const parts = (board: Board) => {
    const items = new Map((board.items ?? []).map(item => [item.id, item])), inside = new Set((board.outfits ?? []).flatMap(outfit => outfit.itemIds));
    return { boards: new Map((board.outfits ?? []).map(outfit => [outfit.id, { name: outfit.name, all: content([outfit, outfit.itemIds.map(id => items.get(id))]) }])), loose: content([...items.values()].filter(item => !inside.has(item.id))) };
  };
  const a = parts(shown), b = parts(hidden), names: string[] = [];
  for (const id of new Set([...a.boards.keys(), ...b.boards.keys()])) if (!sameCanvas(a.boards.get(id)?.all, b.boards.get(id)?.all)) names.push(short((a.boards.get(id) ?? b.boards.get(id))!.name));
  if (!sameCanvas(a.loose, b.loose)) names.push('products outside boards');
  if (!names.length) return 'Only where things sit is different.';
  const more = names.length - 2;
  return `Different: ${more > 0 ? `${names.slice(0, 2).join(', ')} and ${more} more` : names.join(' and ')}.`;
}
