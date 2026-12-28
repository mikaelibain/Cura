import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { revealCameraRect } from '../src/viewportTransform.ts';

const area = { x: 24, y: 120, width: 342, height: 560 };
const view = { x: 0, y: 0, zoom: 1 };
const onScreen = (rect, camera) => {
  const left = camera.x + rect.x * camera.zoom, top = camera.y + rect.y * camera.zoom;
  return left >= area.x - 1 && top >= area.y - 1
    && left + rect.width * camera.zoom <= area.x + area.width + 1
    && top + rect.height * camera.zoom <= area.y + area.height + 1;
};

test('a card that is already on screen leaves the camera alone', () => {
  assert.equal(revealCameraRect({ x: 40, y: 140, width: 190, height: 260 }, area, view), view);
});

test('a card placed off screen is brought into view without zooming in', () => {
  for (const rect of [{ x: 900, y: 140, width: 190, height: 260 }, { x: -500, y: -90, width: 190, height: 260 }, { x: 40, y: 2000, width: 190, height: 260 }]) {
    const next = revealCameraRect(rect, area, view);
    assert.equal(next.zoom, 1);
    assert.ok(onScreen(rect, next), JSON.stringify(rect));
  }
});

test('a card too large for the screen zooms out until it fits', () => {
  const rect = { x: 500, y: 500, width: 800, height: 900 };
  const next = revealCameraRect(rect, area, view);
  assert.ok(next.zoom < 1);
  assert.ok(onScreen(rect, next));
});

test('the add button shows on an empty board and touch screens get touch wording', () => {
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(css, /\.board\.is-empty \.canvas-toolbar > \.canvas-add \{ display: none; \}/);
  assert.match(app, /className="hint-touch">Tap \+ Add to paste a product link</);
  assert.match(app, /className="canvas-item-options"/);
});
