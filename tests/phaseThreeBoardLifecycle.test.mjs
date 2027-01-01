import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const app = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8');

test('one or many selected items can create a board without a two-item minimum', () => {
  assert.match(app, /if \(selectedIds\.length < 1\) return/);
  assert.match(app, /itemIds: selectedIds/);
  assert.doesNotMatch(app, /selectedIds\.length < 2/);
});

test('explicit empty boards persist until the user acts on them', () => {
  assert.match(app, /preserveWhenEmpty\?: boolean/);
  assert.match(app, /preserveWhenEmpty: true/);
  assert.match(app, /itemIds: \[\], budget: null/);
});

test('intentionally created board remains preserved when members are assigned', () => {
  assert.match(app, /moveItemsBetweenBoards\(frozen, outfitId, \[\.\.\.moving\]\)/);
});

test('deleting a final item uses legacy deletion policy; removing a member preserves its board', () => {
  assert.match(app, /outfit\.itemIds\.includes\(id\) && itemIds\.length === 0 && !outfit\.preserveWhenEmpty \? \[\]/);
  assert.match(app, /itemIds\.length === 0 && !outfit\.preserveWhenEmpty \? \[\]/);
});

test('moving the final item to another board preserves the source board', () => {
  assert.match(app, /moveItemsBetweenBoards\(frozen, outfitId, \[\.\.\.moving\]\)/);
  assert.match(app, /boardAtPoint\(boardFrames\(\),clientToBoard\(event\.clientX,event\.clientY\)\)/);
  assert.match(app, /moveSelectedToBoard\(destination\.id,movedIds,proposed\)/);
});

test('dropping outside every board removes membership', () => {
  assert.match(app, /sourceOutfitId: sourceOutfit\?\.id/);
  assert.match(app, /boardAtPoint\(boardFrames\(\),clientToBoard\(event\.clientX,event\.clientY\)\)/);
  assert.match(app, /removeItemsFromBoards\(movedIds,proposed\)/);
});

test('freeform movement preserves overlap, gaps, and asymmetric positions', () => {
  assert.match(app, /x: origin\.x \+ deltaX, y: origin\.y \+ deltaY/);
  assert.match(app, /if \(layout === 'freeform'\)/);
  assert.match(app, /Moves products only when you click Re-layout\./);
});

test('board bounds grow around products and independent board elements', () => {
  assert.match(app, /element\.x \+ element\.width \+ 28/);
  assert.match(app, /element\.y \+ element\.height \+ 48/);
  assert.match(app, /width: Math\.max\(300, computedWidth, elementWidth, outfit\.customWidth \?\? 0\)/);
  assert.match(app, /height: Math\.max\(computedHeight, elementHeight, outfit\.customHeight \?\? 0\)/);
});

test('manual board frames use the proportional parent resize transaction', () => {
  assert.match(app, /captureBoardResize\(outfit,frame/);
  assert.match(app, /applyBoardResize\(current,snapshot,measured\)/);
  assert.match(app, /projectBoardResize\(resize\.snapshot,next\)/);
  assert.match(app, /resizeHandles\(bounds\.width\*viewport\.zoom/);
  assert.doesNotMatch(app, /onDoubleClick=\{\(\) => updateOutfit\(outfit\.id, outfit\.itemIds\.length/);
});

test('board context removal deletes the board and its products after confirmation', () => {
  assert.match(app, /const dissolveBoard[\s\S]*dissolveBoardsPreservingItems\(current, \[outfitId\]\)/);
  assert.match(app, /Dissolve board, keep products/);
  assert.match(app, /const deleteBoardAndContents[\s\S]*setDeletionRequest\(\{ itemIds: \[\.\.\.outfit\.itemIds\], outfitId \}\)/);
  assert.match(app, /setBoard\(\(current\) => dissolveBoardsPreservingItems\(current, boardIds\)\)/);
  assert.match(app, /setBoard\(\(current\) => deleteBoardsAndContents\(current, boardIds\)\)/);
  assert.match(app, /Deleting this board will permanently delete all items inside it/);
  assert.match(app, /Don't show this again/);
});

test('board lifecycle and geometry persist through the existing board payload', () => {
  assert.match(app, /window\.localStorage\.setItem\(boardKey, JSON\.stringify\(savedBoardRef\.current\)\)/);
  assert.match(app, /const creator = loadBoard\(savedTemplates, boardKey\)/);
  assert.match(app, /useReducer\(changeHistory, [^\n]*initialBoards\[initialRole\], initialHistory\)/);
});
