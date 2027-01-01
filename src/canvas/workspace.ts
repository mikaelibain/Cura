import type { Board, Item, Outfit } from '../App';
import { clampCameraToPage, type ViewportTransform } from '../viewportTransform.ts';
import { clamp, overlaps, union, type Point, type Rect } from './geometry.ts';

/**
 * How the canvas answers to zooming and to the size of the window.
 *
 * There is one saved arrangement. When the space on screen gets too small for it, boards are
 * shown closer together, and then in rows. That is only a way of showing them: the saved places
 * come back when there is room again. Moving a board by hand while they are shown that way
 * makes what is on screen the new saved arrangement, so nothing jumps after it is let go.
 */

/** Something that moves as one piece: a board with its products, a section, or a loose product. */
export type Unit = { id: string; rect: Rect; loose?: boolean };
/** How far each unit is drawn from its saved place. */
export type Offsets = Readonly<Record<string, Point>>;
export type Page = { x?: number; y?: number; width: number; height: number };
type Size = { width: number; height: number };
export type Arranged = { offsets: Offsets; page?: Page; room?: Size };

export const NOT_ARRANGED: Arranged = { offsets: {} };
export const boardUnit = (id: string) => `board:${id}`;
export const itemUnit = (id: string) => `item:${id}`;
export const sectionUnit = (id: string) => `section:${id}`;
export const isArranged = (arranged?: Arranged) => Boolean(arranged && Object.keys(arranged.offsets).length);

const BOARD_GAP = 24;
const LOOSE_GAP = 12;
/** Below this, names and prices are too small to read, so the canvas scrolls instead. */
export const READING_ZOOM = .45;
/** Past 100% somebody is looking closely at one thing, so nothing around it moves. */
const roomAt = (zoom: number) => Math.min(zoom, 1);

const pageRect = (page: Page): Rect => ({ x: page.x ?? 0, y: page.y ?? 0, width: page.width, height: page.height });

/** Everywhere something can be put right now: the page, and all of the canvas that is on screen. */
export function workArea(page: Page, seen: Rect | null, content: Rect | null, max: Size): Rect {
  const base = pageRect(page), wide = seen ? union([base, seen])! : base;
  if (!content) return wide;
  // The whole arrangement has to stay small enough to save and to share.
  const left = Math.max(wide.x, Math.min(base.x, content.x + content.width - max.width));
  const top = Math.max(wide.y, Math.min(base.y, content.y + content.height - max.height));
  const right = Math.min(wide.x + wide.width, Math.max(base.x + base.width, content.x + max.width));
  const bottom = Math.min(wide.y + wide.height, Math.max(base.y + base.height, content.y + max.height));
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** The page grows on whichever side something was put past its edge. */
export function growPage(page: Page, content: Rect | null, max: Size): Page {
  if (!content) return page;
  const axis = (start: number, size: number, from: number, length: number, limit: number): [number, number] => {
    let low = Math.min(start, from), high = Math.max(start + size, from + length);
    // Give up empty page on the far side before giving up any room that is in use.
    if (high - low > limit) low = Math.max(low, Math.min(from, high - limit));
    if (high - low > limit) high = Math.max(from + length, low + limit);
    return [low, high - low];
  };
  const base = pageRect(page);
  const [x, width] = axis(base.x, base.width, content.x, content.width, max.width);
  const [y, height] = axis(base.y, base.height, content.y, content.height, max.height);
  if (x === base.x && y === base.y && width === base.width && height === base.height) return page;
  return { ...(x ? { x } : {}), ...(y ? { y } : {}), width, height };
}

type Block = { ids: string[]; rect: Rect; loose: boolean };

/** Sections keep what is in them, and things laid on top of each other on purpose stay that way. */
function blocksOf(units: readonly Unit[], groups: readonly (readonly string[])[]): Block[] {
  const lead = units.map((_, index) => index), at = new Map(units.map((unit, index) => [unit.id, index]));
  const find = (index: number): number => lead[index] === index ? index : (lead[index] = find(lead[index]));
  const join = (a: number, b: number) => { lead[find(b)] = find(a); };
  for (const group of groups) {
    const known = group.flatMap(id => at.get(id) ?? []);
    for (const index of known.slice(1)) join(known[0], index);
  }
  for (let a = 0; a < units.length; a++) for (let b = a + 1; b < units.length; b++) {
    const p = units[a].rect, q = units[b].rect;
    if (!overlaps(p, q)) continue;
    const shared = (Math.min(p.x + p.width, q.x + q.width) - Math.max(p.x, q.x)) * (Math.min(p.y + p.height, q.y + q.height) - Math.max(p.y, q.y));
    if (shared > .25 * Math.min(p.width * p.height, q.width * q.height)) join(a, b);
  }
  const found = new Map<number, Block>();
  units.forEach((unit, index) => {
    const key = find(index), block = found.get(key);
    if (!block) found.set(key, { ids: [unit.id], rect: { ...unit.rect }, loose: Boolean(unit.loose) });
    else { block.ids.push(unit.id); block.rect = union([block.rect, unit.rect])!; block.loose = block.loose && Boolean(unit.loose); }
  });
  return [...found.values()];
}

const gapBetween = (a: Block, b: Block) => a.loose && b.loose ? LOOSE_GAP : BOARD_GAP;

/**
 * Bring everything inwards along one direction and keep its place relative to the edges.
 * Only empty space is used up, so nothing changes sides and nothing can overlap.
 * One of them can be held where it is, and then the rest close in around it.
 * Answers null when there is not enough empty space to use.
 */
function closeUp(blocks: readonly Block[], rects: readonly Rect[], room: number, across: boolean, hold?: { index: number; at: number }): number[] | null {
  const pos = (r: Rect) => across ? r.x : r.y, size = (r: Rect) => across ? r.width : r.height;
  const side = (r: Rect) => across ? r.y : r.x, breadth = (r: Rect) => across ? r.height : r.width;
  const order = rects.map((_, index) => index).sort((a, b) => pos(rects[a]) - pos(rects[b]) || side(rects[a]) - side(rects[b]));
  const start = Math.min(...rects.map(pos)), full = Math.max(...rects.map(r => pos(r) + size(r))) - start;
  const before = order.map((i, n) => order.slice(0, n).flatMap(j => {
    if (side(rects[i]) >= side(rects[j]) + breadth(rects[j]) || side(rects[j]) >= side(rects[i]) + breadth(rects[i])) return [];
    const gap = pos(rects[i]) - pos(rects[j]) - size(rects[j]);
    return [{ j, needs: size(rects[j]) + (gap < 0 ? LOOSE_GAP : Math.min(gap, gapBetween(blocks[i], blocks[j]))) }];
  }));
  const latest = rects.map(r => start + room - size(r)), first = rects.map(() => start);
  order.forEach((i, n) => { for (const { j, needs } of before[n]) first[i] = Math.max(first[i], first[j] + needs); });
  const makeWay = () => { for (let n = order.length - 1; n >= 0; n--) for (const { j, needs } of before[n]) latest[j] = Math.min(latest[j], latest[order[n]] - needs); };
  makeWay();
  if (order.some(i => first[i] > latest[i] + .5)) return null;
  // By default something a third of the way along stays a third of the way along.
  const along = (i: number) => { const slack = full - size(rects[i]); return slack > 0 ? start + (pos(rects[i]) - start) * (room - size(rects[i])) / slack : start; };
  const held = hold && rects[hold.index], at = hold ? clamp(hold.at, first[hold.index], Math.max(first[hold.index], latest[hold.index])) : 0;
  if (hold) { latest[hold.index] = at; makeWay(); }
  const wanted = (i: number) => {
    if (!hold || !held) return along(i);
    if (i === hold.index) return at;
    const end = pos(rects[i]) + size(rects[i]), heldEnd = pos(held) + size(held), left = pos(held) - start, right = start + full - heldEnd;
    if (end <= pos(held)) return left > 0 ? start + (pos(rects[i]) - start) * (at - start) / left : start;
    if (pos(rects[i]) >= heldEnd) return right > 0 ? start + room - size(rects[i]) - (start + full - end) * (start + room - at - size(held)) / right : along(i);
    return along(i);
  };
  const next = rects.map(pos);
  order.forEach((i, n) => {
    const earliest = Math.max(start, ...before[n].map(({ j, needs }) => next[j] + needs));
    next[i] = clamp(wanted(i), earliest, Math.max(earliest, latest[i]));
  });
  return next;
}

/** Left to right and then down, in the order the arrangement is read. */
function readingOrder(blocks: readonly Block[]): Block[] {
  const waiting = [...blocks].sort((a, b) => a.rect.y - b.rect.y || a.rect.x - b.rect.x), order: Block[] = [];
  while (waiting.length) {
    const first = waiting[0].rect;
    const row = waiting.filter(block => block.rect.y < first.y + first.height / 2);
    order.push(...row.sort((a, b) => a.rect.x - b.rect.x || a.rect.y - b.rect.y));
    for (const block of row) waiting.splice(waiting.indexOf(block), 1);
  }
  return order;
}

/** Fill the width, then carry on underneath, each one directly below what is above it. */
function inRows(blocks: readonly Block[], room: number, start: Point): Map<Block, Point> {
  const placed: { block: Block; rect: Rect }[] = [];
  let x = start.x, last: Block | null = null;
  for (const block of readingOrder(blocks)) {
    const { width, height } = block.rect;
    if (last) x += gapBetween(last, block);
    if (x > start.x && x + width > start.x + room + .5) x = start.x;
    const above = placed.filter(({ rect, block: other }) => { const gap = gapBetween(other, block); return rect.x < x + width + gap && rect.x + rect.width + gap > x; });
    const y = Math.max(start.y, ...above.map(({ rect, block: other }) => rect.y + rect.height + gapBetween(other, block)));
    placed.push({ block, rect: { x, y, width, height } });
    x += width; last = block;
  }
  return new Map(placed.map(({ block, rect }) => [block, { x: rect.x, y: rect.y }]));
}

/** Tops this close together are read as one row. */
const LEVEL = 40;
type Placed = { block: Block; rect: Rect };
const areaOf = ({ rect }: Block) => rect.width * rect.height;

/** Put each one in turn as high as it will go, so a gap beside or under something gets used. */
function stack(order: readonly Block[], room: number, start: Point): Placed[] {
  const placed: Placed[] = [];
  for (const block of order) {
    const { width, height } = block.rect;
    const free = (x: number, y: number) => placed.every(({ block: other, rect }) => {
      const gap = gapBetween(other, block) - .01;
      return rect.x >= x + width + gap || x >= rect.x + rect.width + gap || rect.y >= y + height + gap || y >= rect.y + rect.height + gap;
    });
    const columns = [start.x, ...placed.map(({ block: other, rect }) => rect.x + rect.width + gapBetween(other, block))].filter(x => x === start.x || x + width <= start.x + room + .5).sort((p, q) => p - q);
    const rows = [start.y, ...placed.map(({ block: other, rect }) => rect.y + rect.height + gapBetween(other, block))].sort((p, q) => p - q);
    let best: Point | null = null;
    for (const x of columns) {
      const y = rows.find(row => free(x, row))!;
      // Nearly as high and further to the left reads better than a little higher on the right.
      if (!best || y < best.y - LEVEL) best = { x, y };
    }
    placed.push({ block, rect: { x: best!.x, y: best!.y, width, height } });
  }
  return placed;
}

function* everyOrder<T>(list: readonly T[]): Generator<T[]> {
  if (list.length < 2) { yield [...list]; return; }
  for (let index = 0; index < list.length; index++) for (const rest of everyOrder([...list.slice(0, index), ...list.slice(index + 1)])) yield [list[index], ...rest];
}

/** Whatever stands alone in a row goes to the middle instead of leaving a hole on one side. */
function centreRows(placed: readonly Placed[], start: Point): Placed[] {
  const bands: Placed[][] = [];
  let bottom = -Infinity;
  for (const one of [...placed].sort((a, b) => a.rect.y - b.rect.y)) {
    const band = bands.at(-1);
    // Loose products keep their columns, also in a last row that is not full.
    if (band && (one.rect.y < bottom + BOARD_GAP - .5 || (one.block.loose && band.every(({ block }) => block.loose)))) band.push(one); else bands.push([one]);
    bottom = Math.max(bottom, one.rect.y + one.rect.height);
  }
  const widths = bands.map(band => Math.max(...band.map(({ rect }) => rect.x + rect.width)) - start.x), widest = Math.max(...widths);
  return bands.flatMap((band, index) => band.map(({ block, rect }) => ({ block, rect: { ...rect, x: rect.x + Math.round((widest - widths[index]) / 2) } })));
}

/** Two boards count as different sizes when one is at least this much larger. */
const LARGER = 1.15;

/**
 * The arrangement that suits this width best: the biggest board at the top, then down in size,
 * unless another order uses the gaps so much better that a good deal less scrolling is needed.
 */
function inBestRows(blocks: readonly Block[], room: number, start: Point): Map<Block, Point> {
  const reading = readingOrder(blocks), boards = reading.filter(block => !block.loose), loose = reading.filter(block => block.loose);
  // Loose products are all much the same size, so the order somebody put them in says more.
  if (!boards.length) return inRows(blocks, room, start);
  const biggest = Math.max(...boards.map(areaOf)), place = new Map(reading.map((block, index) => [block, index]));
  const judge = (order: readonly Block[]) => {
    const placed = stack(order, room, start), height = Math.max(...placed.map(({ rect }) => rect.y + rect.height)) - start.y;
    let wrong = 0, swaps = 0;
    for (const a of placed) for (const b of placed) {
      if (a.rect.y > b.rect.y + LEVEL && areaOf(a.block) > areaOf(b.block) * LARGER) wrong++;
      if ((a.rect.y > b.rect.y + LEVEL || (a.rect.y >= b.rect.y - LEVEL && a.rect.x > b.rect.x)) && place.get(a.block)! < place.get(b.block)!) swaps++;
    }
    const buried = placed.every(({ block, rect }) => rect.y > start.y + 1 || areaOf(block) * LARGER < biggest);
    return { placed, order, cost: height * (1 + wrong * .05 + swaps * .03 + (buried ? 10 : 0)) };
  };
  // Boards of nearly the same size keep the order they are read in.
  const by = (size: (block: Block) => number) => [...boards].sort((a, b) => Math.round(Math.log(size(b) / size(a)) / Math.log(LARGER)) || place.get(a)! - place.get(b)!);
  const better = (a: ReturnType<typeof judge>, b: ReturnType<typeof judge>) => b.cost < a.cost - .01 ? b : a;
  let best = judge(by(areaOf));
  if (boards.length <= 5) for (const order of everyOrder(boards)) best = better(best, judge(order));
  else if (boards.length <= 24) {
    for (const order of [by(block => block.rect.height), by(block => block.rect.width), boards]) best = better(best, judge(order));
    // Too many to try every order, so see whether trading two places helps.
    if (boards.length <= 10) for (let a = 0; a < boards.length; a++) for (let b = a + 1; b < boards.length; b++) {
      const order = [...best.order];
      [order[a], order[b]] = [order[b], order[a]];
      best = better(best, judge(order));
    }
  }
  const all = loose.length ? stack([...best.order, ...loose], room, start) : best.placed;
  return new Map(centreRows(all, start).map(({ block, rect }) => [block, { x: rect.x, y: rect.y }]));
}

/** Where each unit is shown when there is only this much room. Empty when everything already fits. */
export function tidyUnits(units: readonly Unit[], room: Size, groups: readonly (readonly string[])[] = [], hold?: { id: string; at: Point }): Offsets {
  const all = union(units.map(unit => unit.rect));
  if (!all || (all.width <= room.width + .5 && all.height <= room.height + .5)) return {};
  const blocks = blocksOf(units, groups);
  let next = blocks.map(block => block.rect);
  const index = hold ? blocks.findIndex(block => block.ids.includes(hold.id)) : -1, unit = hold && units.find(entry => entry.id === hold.id);
  const holding = (across: boolean) => unit && index >= 0 ? { index, at: across ? all.x + hold!.at.x - (unit.rect.x - blocks[index].rect.x) : all.y + hold!.at.y - (unit.rect.y - blocks[index].rect.y) } : undefined;
  if (all.width > room.width + .5) {
    const across = closeUp(blocks, next, room.width, true, holding(true));
    if (across) next = next.map((rect, index) => ({ ...rect, x: across[index] }));
    else {
      const rows = inBestRows(blocks, room.width, all);
      next = blocks.map(block => ({ ...block.rect, ...rows.get(block)! }));
    }
  }
  if (union(next)!.height > room.height + .5) {
    const down = closeUp(blocks, next, room.height, false, holding(false));
    if (down) next = next.map((rect, index) => ({ ...rect, y: down[index] }));
  }
  const offsets: Record<string, Point> = {};
  let moved = false;
  blocks.forEach((block, index) => {
    const offset = { x: Math.round(next[index].x - block.rect.x), y: Math.round(next[index].y - block.rect.y) };
    if (offset.x || offset.y) moved = true;
    for (const id of block.ids) offsets[id] = offset;
  });
  return moved ? offsets : {};
}

/**
 * A board grew because something was added to it. Whatever it would now cover moves aside by just
 * enough, to the right or down, and passes that on to whatever it meets in turn.
 */
export function makeWay(units: readonly Unit[], grown: string, before: Rect, groups: readonly (readonly string[])[] = [], fixed: ReadonlySet<string> = new Set()): Offsets {
  const after = units.find(unit => unit.id === grown)?.rect;
  if (!after || groups.some(group => group.includes(grown))) return {};
  const blocks = blocksOf(units.map(unit => unit.id === grown ? { ...unit, rect: before } : unit), groups), own = blocks.find(block => block.ids.includes(grown))!;
  if (own.ids.length > 1) return {};
  const now = new Map(blocks.map(block => [block, block === own ? after : block.rect])), queue = [{ block: own, was: before }];
  for (let turns = 0; queue.length && turns < 4000; turns++) {
    const { block, was } = queue.shift()!, here = now.get(block)!;
    for (const other of blocks) {
      const there = now.get(other)!;
      if (other === own || other === block || other.ids.some(id => fixed.has(id)) || !overlaps(here, there) || overlaps(was, there, -1)) continue;
      const gap = gapBetween(block, other), right = here.x + here.width + gap - there.x, down = here.y + here.height + gap - there.y;
      const beside = there.x >= was.x + was.width - 1, below = there.y >= was.y + was.height - 1;
      now.set(other, (beside === below ? right <= down : beside) ? { ...there, x: Math.round(there.x + right) } : { ...there, y: Math.round(there.y + down) });
      queue.push({ block: other, was: there });
    }
  }
  const offsets: Record<string, Point> = {};
  for (const [block, rect] of now) if (block !== own && (rect.x !== block.rect.x || rect.y !== block.rect.y)) for (const id of block.ids) offsets[id] = { x: rect.x - block.rect.x, y: rect.y - block.rect.y };
  return offsets;
}

export const unitsAt = (units: readonly Unit[], offsets: Offsets): Unit[] => units.map(unit => {
  const offset = offsets[unit.id];
  return offset ? { ...unit, rect: { ...unit.rect, x: unit.rect.x + offset.x, y: unit.rect.y + offset.y } } : unit;
});

/** True when a tidied view has things on top of each other that are apart in the saved one. */
export function needsTidying(units: readonly Unit[], offsets: Offsets): boolean {
  const shown = unitsAt(units, offsets);
  for (let a = 0; a < units.length; a++) for (let b = a + 1; b < units.length; b++)
    if (overlaps(shown[a].rect, shown[b].rect) && !overlaps(units[a].rect, units[b].rect)) return true;
  return false;
}

// ---------------------------------------------------------------- showing it, and saving what changed

const parentsOf = (outfits: readonly Outfit[]) => new Map(outfits.flatMap(outfit => outfit.itemIds.map(id => [id, outfit.id] as const)));

function shift(board: Board, offsets: Offsets, by: 1 | -1, page?: Page): Board {
  const parents = parentsOf(board.outfits);
  const offsetOf = (id: string) => { const offset = offsets[id]; return offset && (offset.x || offset.y) ? offset : null; };
  return {
    ...board,
    ...(page ? { canvasSize: page } : {}),
    items: board.items.map(item => {
      const parent = parents.get(item.id), offset = offsetOf(parent ? boardUnit(parent) : itemUnit(item.id));
      return offset ? { ...item, x: item.x + offset.x * by, y: item.y + offset.y * by } : item;
    }),
    outfits: board.outfits.map(outfit => {
      const offset = offsetOf(boardUnit(outfit.id));
      return !offset || (outfit.customLeft === undefined && outfit.customTop === undefined) ? outfit : {
        ...outfit,
        ...(outfit.customLeft === undefined ? {} : { customLeft: outfit.customLeft + offset.x * by }),
        ...(outfit.customTop === undefined ? {} : { customTop: outfit.customTop + offset.y * by }),
      };
    }),
    ...(board.sections ? { sections: board.sections.map(section => {
      const offset = offsetOf(sectionUnit(section.id));
      return offset ? { ...section, x: section.x + offset.x * by, y: section.y + offset.y * by } : section;
    }) } : {}),
  };
}

/** Put units somewhere else for good, each with everything that belongs to it. */
export const moveUnits = (board: Board, offsets: Offsets): Board => Object.keys(offsets).length ? shift(board, offsets, 1) : board;

/** The saved canvas as it is drawn right now. */
export const showBoard = (saved: Board, arranged?: Arranged): Board => isArranged(arranged) ? shift(saved, arranged!.offsets, 1, arranged!.page) : saved;

/** The same canvas measured from the corner of its page, for people who only look at it. */
export function fromPageCorner(board: Board): Board {
  const { x = 0, y = 0, width, height } = board.canvasSize ?? { width: 0, height: 0 };
  if (!x && !y) return board;
  const by = { x: -x, y: -y }, parents = parentsOf(board.outfits);
  const offsets = Object.fromEntries([...board.outfits.map(outfit => boardUnit(outfit.id)), ...board.items.flatMap(item => parents.has(item.id) ? [] : [itemUnit(item.id)]), ...(board.sections ?? []).map(section => sectionUnit(section.id))].map(id => [id, by]));
  return shift(board, offsets, 1, { width, height });
}

/** Whether somebody put a whole board, section or loose product somewhere else. */
export function movedByHand(before: Board, after: Board): boolean {
  const loose = (board: Board) => { const parents = parentsOf(board.outfits); return board.items.filter(item => !parents.has(item.id)); };
  const looseBefore = new Map(loose(before).map(item => [item.id, item]));
  if (loose(after).some(item => {
    const old = looseBefore.get(item.id);
    return old && old !== item && (old.x !== item.x || old.y !== item.y) && (old.scale ?? 1) === (item.scale ?? 1) && old.cardSize?.width === item.cardSize?.width && old.cardSize?.height === item.cardSize?.height;
  })) return true;
  const sections = new Map((before.sections ?? []).map(section => [section.id, section]));
  if ((after.sections ?? []).some(section => { const old = sections.get(section.id); return old && old !== section && (old.x !== section.x || old.y !== section.y) && old.width === section.width && old.height === section.height; })) return true;
  const items = new Map(before.items.map(item => [item.id, item])), later = new Map(after.items.map(item => [item.id, item]));
  const boards = new Map(before.outfits.map(outfit => [outfit.id, outfit]));
  return after.outfits.some(outfit => {
    const old = boards.get(outfit.id);
    if (!old || old.customWidth !== outfit.customWidth || old.customHeight !== outfit.customHeight) return false;
    const members = outfit.itemIds.flatMap(id => { const a = items.get(id), b = later.get(id); return a && b && old.itemIds.includes(id) ? [{ x: b.x - a.x, y: b.y - a.y }] : []; });
    const by = old.customLeft !== undefined && old.customTop !== undefined
      ? { x: (outfit.customLeft ?? 0) - old.customLeft, y: (outfit.customTop ?? 0) - old.customTop } : members[0];
    return Boolean(by && (by.x || by.y) && members.every(move => Math.abs(move.x - by.x) < .5 && Math.abs(move.y - by.y) < .5));
  });
}

type Kept = { board: Board; arranged: Arranged };
export type UnitsOf = (board: Board) => Unit[];

/** Turn a change made to what is on screen into a change to the saved canvas. */
export function keepBoard(saved: Board, shown: Board, next: Board, arranged: Arranged | undefined, options: { unitsOf?: UnitsOf; adopt?: boolean } = {}): Kept {
  if (!isArranged(arranged)) return { board: next, arranged: NOT_ARRANGED };
  if (next === shown) return { board: saved, arranged: arranged! };
  if (options.adopt !== false && movedByHand(shown, next)) return { board: next, arranged: NOT_ARRANGED };
  const offsets: Record<string, Point> = { ...arranged!.offsets };
  const parents = parentsOf(next.outfits);
  const present = [...next.outfits.map(outfit => boardUnit(outfit.id)), ...next.items.flatMap(item => parents.has(item.id) ? [] : [itemUnit(item.id)]), ...(next.sections ?? []).map(section => sectionUnit(section.id))];
  const fresh = present.filter(id => !offsets[id]);
  if (fresh.length) {
    // Something new stays where it was put on screen, and gets the nearest free place in the saved arrangement.
    const units = options.unitsOf?.(next) ?? [], rects = new Map(units.map(unit => [unit.id, unit.rect]));
    const taken = units.flatMap(unit => { const offset = offsets[unit.id]; return offset ? [{ ...unit.rect, x: unit.rect.x - offset.x, y: unit.rect.y - offset.y }] : []; });
    for (const id of fresh) {
      const rect = rects.get(id);
      if (!rect) { offsets[id] = { x: 0, y: 0 }; continue; }
      const place = nearestFree(rect, taken);
      offsets[id] = { x: Math.round(rect.x - place.x), y: Math.round(rect.y - place.y) };
      taken.push({ ...rect, x: rect.x - offsets[id].x, y: rect.y - offsets[id].y });
    }
  }
  const back = shift(next, offsets, -1);
  // Anything nobody touched is handed back exactly as it was saved.
  const parentsBefore = parentsOf(shown.outfits);
  const itemPlaces = new Map(shown.items.map((item, place) => [item, place])), boardPlaces = new Map(shown.outfits.map((outfit, place) => [outfit, place]));
  const items = next.items.map((item, place): Item => { const was = itemPlaces.get(item); return was !== undefined && parentsBefore.get(item.id) === parents.get(item.id) ? saved.items[was] : back.items[place]; });
  const outfits = next.outfits.map((outfit, place): Outfit => { const was = boardPlaces.get(outfit); return was !== undefined ? saved.outfits[was] : back.outfits[place]; });
  const page = next.canvasSize, seenPage = shown.canvasSize, savedPage = saved.canvasSize;
  const canvasSize = page === seenPage || !page ? savedPage
    : { ...(savedPage ?? page), width: Math.max(savedPage?.width ?? 0, (savedPage?.width ?? page.width) + page.width - (seenPage?.width ?? page.width)), height: Math.max(savedPage?.height ?? 0, (savedPage?.height ?? page.height) + page.height - (seenPage?.height ?? page.height)) };
  return { board: { ...back, items, outfits, canvasSize }, arranged: { ...arranged!, offsets } };
}

function nearestFree(rect: Rect, taken: readonly Rect[]): Point {
  const free = (x: number, y: number) => taken.every(other => !overlaps({ ...rect, x, y }, other, 11));
  if (free(rect.x, rect.y)) return rect;
  const xs = new Set([rect.x]), ys = new Set([rect.y]);
  for (const other of taken) {
    xs.add(other.x).add(other.x + other.width + BOARD_GAP).add(other.x - rect.width - BOARD_GAP);
    ys.add(other.y).add(other.y + other.height + BOARD_GAP);
  }
  let best: Point = { x: rect.x, y: Math.max(...taken.map(other => other.y + other.height)) + BOARD_GAP }, far = Math.hypot(0, best.y - rect.y);
  for (const x of xs) for (const y of ys) {
    if (x < 0 || y < 0) continue;
    const distance = Math.hypot(x - rect.x, y - rect.y);
    if (distance < far && free(x, y)) { best = { x, y }; far = distance; }
  }
  return best;
}

// ---------------------------------------------------------------- where the camera goes

export type Frame = { view: ViewportTransform; offsets: Offsets };
type Canvas = { units: readonly Unit[]; groups?: readonly (readonly string[])[] };

/** How much of the canvas the usable part of the screen can hold at a certain zoom. */
export const roomFor = (area: Rect, zoom: number): Size => ({ width: area.width / roomAt(zoom), height: area.height / roomAt(zoom) });
const onScreen = (rect: Rect, view: ViewportTransform): Rect => ({ x: view.x + rect.x * view.zoom, y: view.y + rect.y * view.zoom, width: rect.width * view.zoom, height: rect.height * view.zoom });
const within = (rect: Rect, area: Rect, spare = 2) => rect.x >= area.x - spare && rect.y >= area.y - spare && rect.x + rect.width <= area.x + area.width + spare && rect.y + rect.height <= area.y + area.height + spare;

/** Where the camera may look: anywhere on the page, or anywhere that keeps everything on screen. */
export function cameraReach(page: Page, content: Rect | null, area: Size, zoom: number): Rect {
  const base = pageRect(page), width = area.width / zoom, height = area.height / zoom;
  if (!content) return base;
  return union([base, content,
    ...(content.width <= width ? [{ ...content, x: content.x + content.width - width, width: width * 2 - content.width }] : []),
    ...(content.height <= height ? [{ ...content, y: content.y + content.height - height, height: height * 2 - content.height }] : [])])!;
}

/** Pull the camera back so what fits is wholly on screen, and what does not leaves no empty edge. */
const keepInView = (view: ViewportTransform, area: Rect, content: Rect | null) => content ? clampCameraToPage(view, area, content) : view;

/** Centred across. Centred down as well if it fits, and otherwise starting from the top. */
function placeView(content: Rect, area: Rect, zoom: number): ViewportTransform {
  const spare = area.height - content.height * zoom;
  return { zoom, x: area.x + (area.width - content.width * zoom) / 2 - content.x * zoom, y: area.y + (spare >= 0 ? spare / 2 : 0) - content.y * zoom };
}

const fits = (content: Rect, area: Rect, zoom: number) => content.width * zoom <= area.width + .5 && content.height * zoom <= area.height + .5;

function arrangeAt({ units, groups }: Canvas, area: Rect, zoom: number) {
  const offsets = tidyUnits(units, roomFor(area, zoom), groups);
  return { offsets, content: union(unitsAt(units, offsets).map(unit => unit.rect))!, zoom };
}

/** The largest zoom, between two limits, at which everything can be seen at once. */
function largestFit(canvas: Canvas, area: Rect, most: number, least: number) {
  // Nothing can fit above the zoom at which it would cover the whole screen, so start looking from there.
  const covered = blocksOf(canvas.units, canvas.groups ?? []).reduce((sum, { rect }) => sum + rect.width * rect.height, 0);
  for (let zoom = clamp(Math.sqrt(area.width * area.height / Math.max(1, covered)), least, most); zoom >= least - 1e-6; zoom = zoom > least && zoom * .96 < least ? least : zoom * .96) {
    const found = arrangeAt(canvas, area, zoom);
    if (fits(found.content, area, zoom)) return found;
    if (zoom === least) break;
  }
  return null;
}

/** A first look at the canvas, or all of it at once. */
export function frameCanvas(canvas: Canvas, fullArea: Rect, options: { maxZoom: number; minZoom: number; screen: 'phone' | 'tablet' | 'desktop'; whole?: boolean }): Frame | null {
  const all = union(canvas.units.map(unit => unit.rect));
  if (!all) return null;
  const edge = options.screen === 'phone' ? 0 : 8;
  const area = { x: fullArea.x + edge, y: fullArea.y + 8, width: Math.max(1, fullArea.width - edge * 2), height: Math.max(1, fullArea.height - 16) };
  const asSaved = Math.max(options.minZoom, Math.min(options.maxZoom, area.width / all.width, area.height / all.height));
  const saved: Frame = { offsets: {}, view: placeView(all, area, asSaved) };
  // The arrangement somebody made comes first, for as long as it can be read.
  if (asSaved >= READING_ZOOM && options.screen === 'desktop') return saved;
  if (asSaved >= Math.min(options.maxZoom, .75)) return saved;
  const most = options.screen === 'desktop' ? options.maxZoom : Math.min(1, options.maxZoom);
  if (options.whole || options.screen === 'desktop') {
    const best = largestFit(canvas, area, most, asSaved);
    return best && best.zoom >= asSaved * 1.25 ? { offsets: best.offsets, view: placeView(best.content, area, best.zoom) } : saved;
  }
  if (options.screen === 'tablet') {
    const best = largestFit(canvas, area, most, .6);
    if (best) return { offsets: best.offsets, view: placeView(best.content, area, best.zoom) };
  }
  // Small screens read down the page: as wide as the widest board, and scroll for the rest.
  const widest = Math.max(...canvas.units.map(unit => unit.rect.width));
  const closest = area.width < 440 ? most : Math.min(.8, most);
  const read = arrangeAt(canvas, area, clamp(area.width / widest, Math.min(READING_ZOOM, closest), closest));
  return { offsets: read.offsets, view: placeView(read.content, area, read.zoom) };
}

const nearestUnit = (units: readonly Unit[], point: Point): Unit | null => {
  let best: Unit | null = null, far = Infinity;
  for (const unit of units) {
    const r = unit.rect, distance = Math.hypot(Math.max(r.x - point.x, 0, point.x - r.x - r.width), Math.max(r.y - point.y, 0, point.y - r.y - r.height));
    if (distance < far) { best = unit; far = distance; }
  }
  return best;
};

/** After zooming: what is under the pointer stays under it, and the rest comes inwards or goes back out. */
export function settleZoom(canvas: Canvas, shown: Offsets, view: ViewportTransform, area: Rect, anchor: Point): Frame {
  if (!canvas.units.length) return { view, offsets: {} };
  const before = unitsAt(canvas.units, shown);
  const held = nearestUnit(before, { x: (anchor.x - view.x) / view.zoom, y: (anchor.y - view.y) / view.zoom })!;
  const offsets = tidyUnits(canvas.units, roomFor(area, view.zoom), canvas.groups, { id: held.id, at: { x: (view.x - area.x) / view.zoom + held.rect.x, y: (view.y - area.y) / view.zoom + held.rect.y } });
  const after = unitsAt(canvas.units, offsets);
  const landed = after[canvas.units.findIndex(unit => unit.id === held.id)];
  const next = { ...view, x: view.x + (held.rect.x - landed.rect.x) * view.zoom, y: view.y + (held.rect.y - landed.rect.y) * view.zoom };
  const content = union(after.map(unit => unit.rect))!;
  return { offsets, view: view.zoom <= 1 || fits(content, area, view.zoom) ? keepInView(next, area, content) : next };
}

/** What was on screen before the window started to change. Always worked out from here, so going back is exact. */
export type Rest = { view: ViewportTransform; area: Rect; offsets: Offsets };

/** After the window, or the screen's direction, has changed. */
export function settleResize(canvas: Canvas, rest: Rest, area: Rect, selected?: string | null): Frame {
  const { units } = canvas;
  if (!units.length) return { view: rest.view, offsets: {} };
  const before = unitsAt(units, rest.offsets), all = union(before.map(unit => unit.rect))!;
  const middle = { x: (rest.area.x + rest.area.width / 2 - rest.view.x) / rest.view.zoom, y: (rest.area.y + rest.area.height / 2 - rest.view.y) / rest.view.zoom };
  // A phone browser hiding its bars, or a notice closing, is not a new layout. Stay exactly where the person was.
  if (Math.abs(rest.area.width - area.width) < 2 && Math.abs(rest.area.height - area.height) < 140)
    return { offsets: rest.offsets, view: within(onScreen(all, rest.view), rest.area) ? keepInView(rest.view, area, all) : rest.view };
  const held = before.find(unit => unit.id === selected) ?? nearestUnit(before, middle)!;
  const seen = onScreen(held.rect, rest.view), wasWhole = within(seen, rest.area), sawAll = within(onScreen(all, rest.view), rest.area);
  const least = Math.min(rest.view.zoom, READING_ZOOM);
  let zoom = rest.view.zoom;
  if (zoom <= 1) zoom = Math.min(zoom, Math.max(least, area.width / Math.max(...units.map(unit => unit.rect.width))));
  // The board somebody was looking at stays whole, even when that takes a smaller zoom.
  if (wasWhole) zoom = Math.min(zoom, Math.max(Math.min(least, .3), Math.min(area.width / held.rect.width, area.height / held.rect.height)));
  const found = (sawAll && largestFit(canvas, area, zoom, Math.min(zoom, Math.max(least, zoom * .75)))) || arrangeAt(canvas, area, zoom);
  const { offsets, content } = found;
  zoom = found.zoom;
  // Keep the same share of empty space on each side, so the canvas glides instead of jumping.
  const share = (start: number, length: number, from: number, visible: number) => visible - length > 1 ? clamp((start - from) / (visible - length), 0, 1) : .5;
  if (sawAll) {
    const was = onScreen(all, rest.view), room = { width: area.width - content.width * zoom, height: area.height - content.height * zoom };
    return { offsets, view: { zoom,
      x: area.x + share(was.x, was.width, rest.area.x, rest.area.width) * room.width - content.x * zoom,
      y: area.y + (room.height >= 0 ? share(was.y, was.height, rest.area.y, rest.area.height) * room.height : 0) - content.y * zoom } };
  }
  // Somebody at the top of their canvas stays at the top, so no board starts with its name out of sight.
  const top = onScreen(all, rest.view).y;
  if (!selected && zoom <= 1 && isArranged({ offsets }) && top >= rest.area.y - 2 && top < rest.area.y + rest.area.height / 2) return { offsets, view: placeView(content, area, zoom) };
  const landed = unitsAt(units, offsets)[units.findIndex(unit => unit.id === held.id)].rect;
  const at = { x: (seen.x + seen.width / 2 - rest.area.x) / rest.area.width, y: (seen.y + seen.height / 2 - rest.area.y) / rest.area.height };
  const view = { zoom, x: area.x + at.x * area.width - (landed.x + landed.width / 2) * zoom, y: area.y + at.y * area.height - (landed.y + landed.height / 2) * zoom };
  const steady = wasWhole ? keepInView(view, area, landed) : view;
  return { offsets, view: zoom <= 1 || fits(content, area, zoom) ? keepInView(steady, area, content) : steady };
}
