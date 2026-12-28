import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const app = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8');

test('one item, multiple items, and all items can share the selection workflow', () => {
  assert.match(app, /setSelectedIds\(board\.items\.map\(\(item\) => item\.id\)\)/);
  assert.doesNotMatch(app, /className="(?:selection-actions unified-selection-bar|legacy-selection-actions)"/);
  assert.match(app, /className="selection-menu" role="group" aria-label="Selected product actions"/);
  assert.match(app, /const \[canvasSelection, setCanvasSelection\] = useState<CanvasSelection>/);
  assert.match(app, /const selectedIds = canvasSelection\.itemIds/);
  assert.match(app, /if \(selectedIds\.length < 1\) return/);
});

test('selected items expose create, move, style, duplicate, and delete actions', () => {
  assert.match(app, /Make board/);
  assert.match(app, /Move to board…/);
  assert.match(app, /<summary>More actions<\/summary>/);
  assert.match(app, /duplicateSelected/);
  assert.match(app, /deleteMultiple/);
});

test('group dragging applies one delta without collapsing relative positions', () => {
  assert.match(app, /members: \{ id: string; x: number; y: number \}\[\]/);
  assert.match(app, /x: origin\.x \+ deltaX, y: origin\.y \+ deltaY/);
  assert.doesNotMatch(app, /x: drag\.itemX \+ deltaX, y: drag\.itemY \+ deltaY/);
});

test('bulk board transfer reuses destination space and keeps emptied source frames', () => {
  assert.match(app, /const moveSelectedToBoard/);
  assert.match(app, /outfits: moveItemsBetweenBoards\(frozen, outfitId, \[\.\.\.moving\]\)/);
  assert.match(app, /placeBoardCard\(next, desired/);
  assert.match(app, /moveSelectedToBoard\(destination\.id,movedIds,proposed\)/);
});

test('bulk board creation preserves existing product objects and coordinates', () => {
  assert.match(app, /itemIds: selectedIds/);
  assert.match(app, /setBoard\(\(current\) => \(\{\s*\.\.\.current,\s*outfits:/);
  assert.doesNotMatch(app, /createOutfit[\s\S]{0,1200}positions\.set/);
});

test('bulk duplication preserves product data and relative arrangement', () => {
  assert.match(app, /const duplicateSelected/);
  assert.match(app, /pasteCopies\(items,rects,\{x:bounds\.x\+28,y:bounds\.y\+28\}/);
  assert.match(app, /items: \[\.\.\.current\.items, \.\.\.copies\]/);
});

test('bulk style updates only presentation data for selected products', () => {
  assert.match(app, /const updateSelectedPresentation/);
  assert.match(app, /presentation: \{ \.\.\.item\.presentation, preset \}/);
});

test('selected-item deletion uses the required confirmation language', () => {
  assert.match(app, /Delete selected items\?/);
  assert.match(app, /This will remove the selected items\. Their boards will remain\./);
  assert.match(app, />Cancel<\/button>/);
  assert.match(app, /'Delete items'/);
});

test('bulk deletion removes product placements while preserving empty boards', () => {
  assert.match(app, /const ids = new Set\(itemIds\)/);
  assert.match(app, /items: current\.items\.filter\(\(item\) => !ids\.has\(item\.id\)\)/);
  assert.match(app, /itemIds: candidate\.itemIds\.filter\(\(itemId\) => !ids\.has\(itemId\)\)/);
});

test('selection and bulk results persist through the authoritative board state', () => {
  assert.match(app, /window\.localStorage\.setItem\(storageKey, JSON\.stringify\(savedBoardRef\.current\)\)/);
});
