import test from 'node:test';
import assert from 'node:assert/strict';
import { groupPicks } from '../src/sharedPicks.ts';

const at = (id, x, y, more = {}) => ({ id, name: id, rect: { x, y, width: 100, height: 200 }, ...more });
const board = (id, x, y) => ({ id, name: id, rect: { x, y, width: 400, height: 300 }, elements: [] });

test('shared picks are listed by board in reading order, then the loose ones', () => {
  const groups = groupPicks({
    boards: [board('evening', 0, 400), board('morning', 0, 0)],
    items: [at('loose', 900, 900), at('second', 200, 40), at('night', 20, 450), at('first', 20, 60)],
  });
  assert.deepEqual(groups.map((group) => [group.name, group.picks.map((pick) => pick.id)]),
    [['morning', ['first', 'second']], ['evening', ['night']], ['More picks', ['loose']]]);
});

test('empty slots are left out and a canvas with no boards has no heading', () => {
  const groups = groupPicks({ boards: [], items: [at('kept', 0, 0), at('slot', 200, 0, { placeholder: true })] });
  assert.deepEqual(groups.map((group) => [group.name, group.picks.map((pick) => pick.id)]), [['', ['kept']]]);
  assert.deepEqual(groupPicks({ boards: [board('empty', 0, 0)], items: [] }), []);
});
