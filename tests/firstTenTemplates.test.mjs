import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { firstTenTemplates, instantiateTemplate } from '../src/templates.ts';
const root = new URL('../public/', import.meta.url);
const asset = (url) => new URL(url.replace(/^\//, ''), root);

test('the ten references produce independent products, editable text and movable boards', () => {
  assert.equal(firstTenTemplates.length, 10);
  const instances = firstTenTemplates.map((template) => instantiateTemplate(template, { x: 100, y: 200 }));
  for (const [i, instance] of instances.entries()) {
    const board = instance.outfits[0];
    assert.ok(instance.items.length >= 6);
    assert.notEqual(board.locked, true);
    assert.equal(board.presentation.layeredTemplate, true);
    assert.equal(board.presentation.hasAuthoredTitle, true);
    assert.ok(board.elements.some((el) => el.type === 'text' && el.fontFamily));
    assert.ok(instance.items.every((item) => item.locked && item.imageUrl && !item.placeholder));
    assert.ok(board.elements.every((el) => el.locked));
    assert.equal(board.presentation.defaultItemPresentation.showPrice, false);
    assert.equal(board.presentation.defaultItemPresentation.showName, false);
    assert.ok(instance.items.every((item) => item.price === null && item.sourceUrl === ''));
    const other = instantiateTemplate(firstTenTemplates[i], { x: 0, y: 0 });
    assert.ok(other.items.every((item) => !instance.items.some((old) => old.id === item.id)));
    other.outfits[0].elements[0].content = 'My edit';
    assert.notEqual(instance.outfits[0].elements[0].content, 'My edit');
  }
});

test('all authored assets exist and no board uses a flattened reference as its background', () => {
  for (const template of firstTenTemplates) {
    assert.ok(existsSync(asset(template.preview.imageUrl)));
    const board = template.boards[0];
    if (board.presentation.backgroundImage) {
      const background = readFileSync(asset(board.presentation.backgroundImage), 'utf8');
      assert.doesNotMatch(background, /<image|<text/);
      assert.match(background, /<svg/);
    }
    for (const child of board.children) {
      if (child.kind === 'placeholder') {
        assert.ok(existsSync(asset(child.initialImageUrl)), child.label);
        assert.ok(child.x >= 0 && child.y >= 0);
        assert.ok(child.x + child.width <= board.width + .01);
        assert.ok(child.y + child.imageHeight <= board.height + .01);
      }
      if (child.kind === 'decoration') assert.ok(existsSync(asset(child.imageUrl)));
    }
  }
});

test('Coffee Girl numbers attach to the right products instead of remaining loose text', () => {
  const created = instantiateTemplate(firstTenTemplates[7], { x: 0, y: 0 });
  assert.deepEqual(created.items.map((item) => [item.title, item.templateMarker.content]), [
    ['Phone case', '(01)'], ['Iced coffee', '(02)'], ['Emi Jay hair clip', '(03)'],
    ['Naturium lip balm', '(04)'], ['Brown shoulder bag', '(05)'], ['Kérastase hair serum', '(06)'],
  ]);
  assert.ok(created.outfits[0].elements.every((el) => !/^\(\d+\)$/.test(el.content ?? '')));
});

test('the routine keeps its reference aspect ratio and its arrows are separate decorations', () => {
  const board = firstTenTemplates[1].boards[0];
  assert.ok(Math.abs(board.height / board.width - 2048 / 1152) < 1e-10);
  const instance = instantiateTemplate(firstTenTemplates[1], { x: 0, y: 0 });
  assert.equal(instance.outfits[0].elements.filter((el) => el.type === 'image').length, 6);
});
