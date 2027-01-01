import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { placeBoardCard } from '../src/canvas/geometry.ts';

const read = path => readFileSync(new URL('../src/' + path, import.meta.url), 'utf8');
const app = read('App.tsx'), css = read('canvas/touch.css');
const bar = app.slice(app.indexOf('touch-bar'), app.indexOf('<div className="zoom-controls canvas-toolbar" aria-label'));

test('a touch screen opens locked unless there is nothing to protect, and only Edit unlocks it', () => {
  assert.match(app, /if \(initialRole !== 'creator' \|\| !touchScreen\) return initialRole === 'creator';/);
  assert.match(app, /return waiting \|\| !\(items\.length \|\| outfits\.length \|\| sections\?\.length\);/);
  assert.match(bar, /onClick=\{startEditing\}/);
  assert.match(bar, /onClick=\{stopEditing\}>Done</);
  assert.match(app, /const startEditing = \(\) => \{\s*if \(account\?\.readOnly\) \{ account\.onSignIn\(\); return; \}/);
  for (const guarded of ['selectBoard = (boardId', 'selectSection = (id']) assert.match(app.slice(app.indexOf('const ' + guarded)), /^[^\n]*\n\s*if \(!editingMode\) return;/);
});

test('there is no Pan or Select tool on a touch screen: one finger moves the canvas until something is picked', () => {
  assert.doesNotMatch(bar, /setNavigationMode|setCanvasMode|>Pan<|>Select</);
  assert.match(app, /fingerPans = \(event: React\.PointerEvent, picked: boolean\) => event\.pointerType === 'touch' && \(multiSelectMode \|\| !picked\)/);
  assert.equal(app.match(/if \(fingerPans\(/g).length, 4, 'products, boards, text and sections');
});

test('one tap never opens the paste bar; holding or tapping twice does, in edit mode only', () => {
  const calls = [...app.matchAll(/[^\n]*openPasteAt\(event\.clientX, event\.clientY\)[^\n]*/g)].map(match => match[0]);
  assert.ok(calls.length >= 4);
  for (const call of calls.filter(line => line.includes('isSecondTap') || line.includes('opensOnPrimaryTouch'))) assert.match(call, /editingMode/);
  assert.equal(calls.some(line => line.includes('opensOnPrimaryTouch') && !line.includes('isSecondTap')), false);
  assert.match(app, /if \(isSecondTap\(event\.clientX, event\.clientY\)\) openStore\(url\);/);
});

test('bigger products on phones are only drawn bigger, so nothing is measured or saved differently', () => {
  const phone = css.slice(css.indexOf('/* ---- Phones'));
  assert.match(phone, /\.sticker[^{]*\{ scale: 1\.1;/);
  assert.match(phone, /\.sticker-meta \{ scale: 1\.12;/);
  assert.doesNotMatch(phone, /\.sticker[^{]*\{[^}]*(?:font-size|width|height|padding):/);
});

test('a guest whose week is over sees their own boards as they left them, and still cannot change them', () => {
  assert.match(app, /account\?\.readOnly && !devToolsEnabled \? initialBoards\.creator : initialBoards\[initialRole\]/);
  assert.match(app, /const initialRole = devToolsEnabled \|\| account\?\.readOnly \? 'visitor' : 'creator';/);
  assert.match(app, /setBoardSystem = \(update: \(b:Board\)=>Board, auto = false\) => \{ if \(devViewRef\.current !== 'visitor'\)/);
  assert.match(app, /if \(devView !== 'creator'\) return;/, 'nothing is written to storage from this view');
});

test('on a phone a board grows downwards, because a wider one makes everything smaller', () => {
  const frame = { x: 0, y: 0, width: 325, height: 413 }, page = { x: 0, y: 0, width: 4000, height: 4000 };
  const there = [{ x: 45, y: 110, width: 120, height: 230 }, { x: 180, y: 110, width: 120, height: 230 }], card = { x: 100, y: 300, width: 120, height: 190 };
  const phone = placeBoardCard(frame, card, page, there, { header: 92, keepNarrow: true });
  assert.equal(phone.frame.width, 325);
  assert.ok(phone.frame.height > 413);
});

test('two size reports in a row are both measured against the view just chosen', () => {
  const refit = app.slice(app.indexOf('const refit = ('), app.indexOf('refitRef.current = refit;'));
  assert.match(refit, /showFrame\(frame\);[\s\S]*viewportRef\.current = frame\.view;/);
});

test('a tab with nothing new never saves over another tab, and keeps up with it', () => {
  assert.match(app, /if\(hasNews\(\)\)\{window\.localStorage\.setItem\(boardKey/);
  assert.match(app, /flushSync\(\(\) => dispatchHistory\(\{ type: 'reset', board: newer, heard: true \}\)\)/);
  assert.equal(app.match(/localStorage\.setItem\(boardKey/g).length, 1, 'boards are saved in one place only');
  assert.match(app, /addEventListener\('storage', keepUp\)/);
});
