import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import test from 'node:test';
import { nextTenTemplates, instantiateTemplate } from '../src/templates.ts';
const asset = (path) => new URL(`../public${path}`, import.meta.url);
const bySheet = (number) => nextTenTemplates.find((t) => t.tags.includes(`T${number}`));

test('the exact second batch instantiates independently with attached products and editable typography', () => {
  assert.deepEqual(nextTenTemplates.map((t) => t.tags[0]), ['T11','T12','T15','T16','T17','T18','T19','T20','T21','T22']);
  for (const template of nextTenTemplates) {
    const instance = instantiateTemplate(template, {x:200,y:300});
    const duplicate = instantiateTemplate(template, {x:0,y:0});
    const board = instance.outfits[0];
    assert.ok(instance.items.length >= 5);
    assert.notEqual(board.locked, true);
    assert.ok(instance.items.every((item) => item.locked && item.imageUrl && !item.placeholder));
    assert.ok(instance.items.every((item) => item.sourceUrl === '' && item.price === null));
    assert.equal(board.presentation.defaultItemPresentation.showPrice, false);
    assert.equal(board.presentation.defaultItemPresentation.showName, false);
    if (!template.tags.includes('T22')) assert.ok(board.elements.some((el) => el.type === 'text' && el.fontFamily));
    assert.ok(board.elements.every((el) => el.locked));
    assert.ok(duplicate.items.every((item) => !instance.items.some((old) => old.id === item.id)));
    for (const child of template.boards[0].children) {
      if (child.kind === 'placeholder') {
        assert.ok(existsSync(asset(child.initialImageUrl)), child.label);
        assert.ok(child.x >= 0 && child.y >= 0);
        assert.ok(child.x + child.width <= template.bounds.width + .001, child.label);
        assert.ok(child.y + child.imageHeight <= template.bounds.height + .001, child.label);
      } else if (child.kind === 'decoration') assert.ok(existsSync(asset(child.imageUrl)));
    }
  }
});

test('Christmas basket products are separate records and its basket and button are not baked into a background', () => {
  const template = bySheet(12);
  const instance = instantiateTemplate(template, {x:0,y:0});
  assert.equal(instance.items.length, 9);
  assert.equal(template.boards[0].presentation.backgroundImage, undefined);
  const basket = template.boards[0].children.find((c) => c.id === 't12-basket');
  const svg = readFileSync(asset(basket.imageUrl), 'utf8');
  assert.doesNotMatch(svg, /<image|<text/);
  assert.ok(instance.outfits[0].elements.some((el) => el.content === 'AMAZON FINDINGS' && el.textFrame === 'pill'));
});

test('all ten corporate numbers attach to their matching products, including number ten', () => {
  const instance = instantiateTemplate(bySheet(15), {x:0,y:0});
  assert.equal(instance.items[0].title, 'Vintage watch');
  assert.equal(instance.items[9].title, 'Succulent plant');
  assert.deepEqual(instance.items.map((item) => item.templateMarker.content), ['(01)','(02)','(03)','(04)','(05)','(06)','(07)','(08)','(09)','(10)']);
  assert.ok(instance.outfits[0].elements.every((el) => !/^\(\d+\)$/.test(el.content ?? '')));
});

test('the bag heading is editable and rotated labels and arrows retain their transforms', () => {
  const instance = instantiateTemplate(bySheet(17), {x:0,y:0});
  assert.ok(instance.items.find((item) => item.title === 'Suede shoulder bag').imageUrl.endsWith('bag-blank.png'));
  assert.ok(instance.outfits[0].elements.some((el) => el.content === 'WHAT’S IN\nMY BAG' && el.zIndex === 3));
  assert.ok(instance.outfits[0].elements.some((el) => el.type === 'image' && el.rotation));
  const summer = instantiateTemplate(bySheet(18), {x:0,y:0});
  assert.ok(summer.outfits[0].elements.some((el) => el.content === 'Sunglasses' && el.rotation === 28));
});

test('the home edit has attached numbers and generated backgrounds contain no reference imagery', () => {
  const cosy = instantiateTemplate(bySheet(19), {x:0,y:0});
  assert.deepEqual(cosy.items.map((item) => item.title), ['Beaded ceramic bowl','Burgundy candle','Good Morning mug','UGG slippers','Reed diffuser']);
  assert.deepEqual(cosy.items.map((item) => item.templateMarker.content), ['(01)','(02)','(03)','(04)','(05)']);
  for (const template of nextTenTemplates) {
    const bg=template.boards[0].presentation.backgroundImage;
    if (bg) assert.doesNotMatch(readFileSync(asset(bg),'utf8'), /<image|<text/);
  }
});
