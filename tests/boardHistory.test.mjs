import test from 'node:test';
import assert from 'node:assert/strict';
import { initialHistory, changeHistory } from '../src/boardHistory.ts';

test('a drag is one undo step and redo restores its final position', () => {
  const initial = { items: [{id: 'a', x: 0}], outfits: [] };
  let state = initialHistory(initial);
  for (const x of [1, 2, 3]) state = changeHistory(state, { type: 'edit', group: 1, update: b => ({...b, items: [{id: 'a', x}]}) });
  const undone = changeHistory(state, { type: 'undo' });
  assert.deepEqual(undone.board, initial);
  assert.deepEqual(changeHistory(undone, {type: 'redo'}).board, state.board);
  const reset = changeHistory(state, {type: 'reset', board: {items: [], outfits: []}});
  assert.equal(changeHistory(reset, {type: 'undo'}), reset);
});

test('a new edit after undo clears redo and history retains fifty checkpoints', () => {
  let state = initialHistory({items: [], outfits: []});
  for (let i=0; i<60; i++) state = changeHistory(state, {type:'edit', group:i, update:b=>({...b, collectionId:String(i)})});
  assert.equal(state.past.length, 50);
  state = changeHistory(state, {type:'undo'});
  state = changeHistory(state, {type:'edit', group:61, update:b=>({...b, collectionId:'new'})});
  assert.equal(state.future.length, 0);
});
