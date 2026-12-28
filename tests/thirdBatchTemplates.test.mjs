import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { instantiateTemplate, thirdBatchTemplates } from '../src/templates.ts';

const expectedSheets = [...Array.from({ length: 10 }, (_, index) => `T${index + 23}`), 'T48', ...Array.from({ length: 6 }, (_, index) => `T${index + 33}`)];
const asset = (path) => new URL(`../public${path}`, import.meta.url);

test('the third batch contains the seventeen requested independently editable templates', () => {
  assert.deepEqual(thirdBatchTemplates.map((template) => template.tags[0]), expectedSheets);
  assert.equal(new Set(thirdBatchTemplates.map((template) => template.id)).size, 17);
  for (const template of thirdBatchTemplates) {
    const created = instantiateTemplate(template, { x: 120, y: 160 });
    const board = created.outfits[0];
    assert.notEqual(board.locked, true);
    assert.ok(created.items.length >= 4, template.id);
    assert.ok(created.items.every((item) => item.locked && item.imageUrl && !item.placeholder), template.id);
    assert.ok(board.elements.some((element) => element.type === 'text'), template.id);
    assert.ok(board.elements.every((element) => element.locked), template.id);
    for (const child of template.boards[0].children) {
      if (child.kind === 'placeholder') assert.ok(existsSync(asset(child.initialImageUrl)), child.initialImageUrl);
      if (child.kind === 'decoration') assert.ok(existsSync(asset(child.imageUrl)), child.imageUrl);
    }
    assert.ok(existsSync(asset(template.preview.imageUrl)), template.preview.imageUrl);
  }
});

test('reference sheets never become flattened board backgrounds', () => {
  for (const template of thirdBatchTemplates) {
    const background = template.boards[0].presentation.backgroundImage;
    assert.ok(!background || background.endsWith('/background.svg'), template.id);
    if (background) {
      const svg = readFileSync(asset(background), 'utf8');
      assert.doesNotMatch(svg, /<image\b|<text\b/);
    }
  }
});

test('special typography keeps its geometry and responsive text frames', () => {
  const bySheet = (tag) => thirdBatchTemplates.find((template) => template.tags.includes(tag));
  const texts = (tag) => bySheet(tag).boards[0].children.filter((child) => child.kind === 'text');
  assert.equal(texts('T24').find((child) => child.id.endsWith('-title')).textCurve, 'arch');
  assert.equal(texts('T31').find((child) => child.id.endsWith('-date')).textFrame, 'rectangle');
  assert.equal(texts('T37').find((child) => child.id.endsWith('-bubble')).textFrame, 'bubble');
  assert.equal(texts('T37').find((child) => child.id.endsWith('-bubble')).textFrameFill, '#0789ff');
  assert.ok(texts('T32').some((child) => Math.abs(child.rotation) >= 80));
  assert.ok(texts('T34').every((child) => Number.isFinite(child.fontSize) && Number.isFinite(child.letterSpacing) && Number.isFinite(child.rotation)));
});

test('the beauty tree uses a clean decoration with separate cosmetic products', () => {
  const template = thirdBatchTemplates.find((entry) => entry.tags.includes('T23'));
  const children = template.boards[0].children;
  assert.equal(children.filter((child) => child.kind === 'placeholder').length, 7);
  const tree = children.find((child) => child.id === 't23-tree');
  assert.equal(tree.kind, 'decoration');
  assert.equal(tree.imageUrl, '/template-assets/third-batch/t23/tree-clean.png');
});
