import test from 'node:test';
import assert from 'node:assert/strict';
import { addsPastBoardLimit, MAX_BOARD_ITEMS } from '../src/canvas/boardLimit.ts';

const state = (count, extra = {}) => {
  const items = Array.from({ length: count }, (_, i) => ({ id: 'i' + i }));
  return { items, outfits: [{ id: 'b', itemIds: items.map(item => item.id) }], ...extra };
};

test('a board takes 50 products and no more', () => {
  assert.equal(MAX_BOARD_ITEMS, 50);
  assert.equal(addsPastBoardLimit(state(49), state(50)), false);
  assert.equal(addsPastBoardLimit(state(50), state(51)), true);
});

test('a board already over the limit can still be edited and emptied', () => {
  assert.equal(addsPastBoardLimit(state(60), state(60)), false);
  assert.equal(addsPastBoardLimit(state(60), state(59)), false);
  assert.equal(addsPastBoardLimit(state(60), state(61)), true);
});

test('empty template spots do not count, and filling one does', () => {
  const before = state(51);
  before.items[0] = { id: 'i0', placeholder: { label: 'Top' } };
  assert.equal(addsPastBoardLimit(state(10), before), false);
  assert.equal(addsPastBoardLimit(before, state(51)), true);
});

test('loose products on the canvas are not part of any board', () => {
  const many = { items: Array.from({ length: 80 }, (_, i) => ({ id: 'x' + i })), outfits: [] };
  assert.equal(addsPastBoardLimit({ items: [], outfits: [] }, many), false);
});
