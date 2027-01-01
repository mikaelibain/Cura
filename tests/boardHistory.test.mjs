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

test('only real changes count as work, so an idle tab never has anything to save', () => {
  const start = initialHistory({items: [{id: 'a'}], outfits: []}), touch = b => ({...b, collectionId: 'x'});
  assert.equal(start.work, 0);
  const tidied = changeHistory(start, {type: 'system', update: touch, auto: true});
  assert.notEqual(tidied.board, start.board);
  assert.equal(tidied.work, 0, 'Cura tidying up by itself');
  assert.equal(changeHistory(tidied, {type: 'reset', board: {items: [], outfits: []}, heard: true}).work, 0, 'boards heard from another tab');
  assert.equal(changeHistory(start, {type: 'system', update: b => b}).work, 0, 'an update that changed nothing');
  const edited = changeHistory(start, {type: 'edit', group: 1, update: touch}), undone = changeHistory(edited, {type: 'undo'});
  assert.equal(edited.work, 1);
  assert.equal(undone.work, 2, 'undo has to be saved too');
  assert.equal(changeHistory(undone, {type: 'redo'}).work, 3);
  assert.equal(changeHistory(start, {type: 'system', update: touch}).work, 1, 'a product that finished loading');
});
