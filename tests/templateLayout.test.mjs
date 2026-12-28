import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeLayeredTemplates } from '../src/templateLayout.mjs';
import { instantiateTemplate, starterTemplates } from '../src/templates.ts';

test('saved number layers migrate into the corresponding product without losing edits or scale', () => {
  const before = { items: [{ id: 'i', title: 'My edited brush', x: 160, y: 260, scale: .5 }], outfits: [{
    id: 'b', name: 'Pink Girl', customLeft: 100, customTop: 200, itemIds: ['i'], presentation: { layeredTemplate: true },
    elements: [{ id: 'n', type: 'text', content: '(01)', x: 50, y: 55, width: 20, height: 12, fontSize: 8.5 },
      { id: 't', type: 'text', content: 'Pink Girl', x: 10, y: 10, width: 100, height: 30 }],
  }] };
  const next = normalizeLayeredTemplates(before);
  assert.deepEqual(next.items[0].templateMarker, { content: '(01)', x: -20, y: -10, width: 40, height: 24, fontSize: 17 });
  assert.equal(next.items[0].title, 'My edited brush');
  assert.equal(next.outfits[0].elements.length, 1);
  assert.equal(next.outfits[0].presentation.hasAuthoredTitle, true);
  assert.equal(before.outfits[0].elements.length, 2);
  assert.deepEqual(normalizeLayeredTemplates(next), next);
});

test('every Pink Girl number belongs to its image item and survives independent position and scale edits', () => {
  const template = starterTemplates.find((entry) => entry.id === 'pink-girl');
  const instance = instantiateTemplate(template, { x: 0, y: 0 });
  assert.equal(instance.outfits[0].elements.length, 5);
  assert.ok(instance.outfits[0].elements.every((element) => !/^\(\d+\)$/.test(element.content)));
  assert.deepEqual(instance.items.map((item) => item.templateMarker.content), ['(01)', '(02)', '(03)', '(04)', '(05)', '(06)']);
  const item = instance.items[0];
  const copy = JSON.parse(JSON.stringify(item));
  copy.x += 100; copy.scale = .5;
  assert.equal(copy.x + copy.templateMarker.x * copy.scale, item.x + 100 + item.templateMarker.x * .5);
  assert.equal(copy.templateMarker.fontSize * copy.scale, 8.5);
});
