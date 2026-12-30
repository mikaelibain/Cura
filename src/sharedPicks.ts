import type { PublicShareItem, PublicShareSnapshot } from './publicShare.mjs';

export type PickGroup = { id: string; name: string; total?: string; picks: PublicShareItem[] };

// Top to bottom, then left to right. Cards at about the same height count as one row.
const readingOrder = <T extends { rect: { x: number; y: number; height: number } }>(things: readonly T[]): T[] => {
  const rows: T[][] = [];
  for (const thing of [...things].sort((a, b) => a.rect.y - b.rect.y)) {
    const row = rows[rows.length - 1];
    if (row && thing.rect.y - row[0].rect.y < row[0].rect.height / 2) row.push(thing);
    else rows.push([thing]);
  }
  return rows.flatMap((row) => row.sort((a, b) => a.rect.x - b.rect.x));
};

/** The shared products as a list a phone can read, under the board each one sits on. */
export function groupPicks(snapshot: Pick<PublicShareSnapshot, 'boards' | 'items'>): PickGroup[] {
  const boards = readingOrder(snapshot.boards);
  const groups: PickGroup[] = boards.map((board) => ({ id: board.id, name: board.name, total: board.total, picks: [] }));
  const loose: PublicShareItem[] = [];
  for (const item of readingOrder(snapshot.items)) {
    if (item.placeholder || !(item.name || item.imageUrl || item.link)) continue;
    const x = item.rect.x + item.rect.width / 2, y = item.rect.y + item.rect.height / 2;
    const on = boards.findIndex(({ rect }) => x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height);
    if (on < 0) loose.push(item); else groups[on].picks.push(item);
  }
  const filled = groups.filter((group) => group.picks.length);
  if (loose.length) filled.push({ id: 'loose', name: filled.length ? 'More picks' : '', picks: loose });
  return filled;
}
