// The most products one board can hold. Change this number to change the limit.
export const MAX_BOARD_ITEMS = 50;
export const BOARD_FULL_MESSAGE = `A board holds up to ${MAX_BOARD_ITEMS} products. Start a new board to add more.`;

type Countable = { items: { id: string; placeholder?: unknown }[]; outfits: { id: string; itemIds: string[] }[] };

const productCounts = (state: Countable) => {
  const empty = new Set(state.items.filter((item) => item.placeholder).map((item) => item.id));
  return new Map(state.outfits.map((outfit) => [outfit.id, outfit.itemIds.filter((id) => !empty.has(id)).length]));
};

// True when a change would push a board past the limit. A board that is already over it can still be edited and emptied.
export function addsPastBoardLimit(before: Countable, after: Countable, limit = MAX_BOARD_ITEMS): boolean {
  if (before.items === after.items && before.outfits === after.outfits) return false;
  if (after.outfits.every((outfit) => outfit.itemIds.length <= limit)) return false;
  const earlier = productCounts(before);
  return [...productCounts(after)].some(([id, count]) => count > limit && count > (earlier.get(id) ?? 0));
}
