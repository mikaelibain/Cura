import assert from 'node:assert/strict';
import test from 'node:test';
import { horizontalScrollWidth } from '../src/viewportTransform.ts';
test('a distant new template cannot be pushed off screen by the native scrollbar limit', () => {
  for (const zoom of [.02, .25, .54, 1, 2]) {
    const viewport = { x: -8500, y: 0, zoom };
    const width = horizontalScrollWidth(viewport, 1363);
    assert.ok(width - 1363 >= -viewport.x);
  }
});
test('scrollbar retains the ordinary canvas range near the origin', () => {
  assert.equal(horizontalScrollWidth({x:0,y:0,zoom:1}, 1363), 5200);
});
