import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { guestStatus, hasWork } from '../src/account/guest.ts';
import { CanvasSync, sameCanvas } from '../src/account/sync.ts';
import { describe, whatDiffers } from '../src/account/versionWords.ts';

const DAY = 86_400_000, wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const make = (save, updates = []) => new CanvasSync({ revision: 1, save, onUpdate: u => updates.push(u.state), onDirty: () => {}, delay: 5, retry: 5 });

test('guest boards: 7 days to edit, 7 more to look, then removed', () => {
  const start = Date.UTC(2026, 11, 30);
  const phase = days => guestStatus(start, start + days * DAY).phase;
  assert.equal(guestStatus(null).phase, 'none');
  assert.deepEqual([0, 1.5, 4.9, 5, 6.9, 7, 13.9, 14].map(phase), ['open', 'open', 'open', 'reminder', 'reminder', 'locked', 'locked', 'expired']);
  assert.equal(guestStatus(start, start + 5 * DAY).daysLeft, 2);
  assert.equal(guestStatus(start + 90 * DAY, start).phase, 'open', 'a wrong clock never locks early');
});

test('an empty canvas has nothing to keep', () => {
  for (const empty of [null, {}, { items: [], outfits: [] }, { items: 'x' }]) assert.equal(hasWork(empty), false);
  assert.equal(hasWork({ items: [], outfits: [{}] }), true);
});

test('field order does not make two canvases different', () => {
  assert.ok(sameCanvas({ a: 1, b: [{ c: 2, d: null }] }, { b: [{ d: null, c: 2 }], a: 1 }));
  assert.ok(!sameCanvas({ a: [1, 2] }, { a: [2, 1] }));
  assert.ok(!sameCanvas({ a: 1 }, { a: 1, b: 0 }));
});

test('quick edits are sent together, and edits during a save are sent after it', async () => {
  const sent = [];
  const sync = make(async (data, revision) => { sent.push([data.n, revision]); await wait(15); return { kind: 'saved', revision: revision + 1 }; });
  sync.change({ n: 1 }); sync.change({ n: 2 }); await wait(12); sync.change({ n: 3 });
  assert.equal(await sync.flush(), true);
  assert.deepEqual(sent, [[2, 1], [3, 2]]);
});

test('a clash stops saving until the person chooses', async () => {
  const updates = []; let calls = 0;
  const sync = make(async () => { calls += 1; return calls === 1 ? { kind: 'changed-elsewhere', revision: 7, data: { n: 'other' } } : { kind: 'saved', revision: 8 }; }, updates);
  sync.change({ n: 'mine' });
  assert.equal(await sync.flush(), false);
  sync.change({ n: 'mine 2' }); await wait(20);
  assert.equal(calls, 1); assert.equal(updates.at(-1), 'clash');
  sync.overwrite(7); assert.equal(await sync.flush(), true); assert.equal(sync.revision, 8);
});

test('a rename elsewhere moves the revision on without touching the canvas', async () => {
  const sent = []; const sync = make(async (data, revision) => { sent.push(revision); return { kind: 'saved', revision: revision + 1 }; });
  sync.caughtUp(4); assert.equal(sync.revision, 4); assert.equal(sync.dirty, false);
  sync.change({ n: 1 }); sync.caughtUp(9); assert.equal(sync.revision, 4, 'unsaved edits keep their starting point');
  assert.equal(await sync.flush(), true); assert.deepEqual(sent, [4]); assert.deepEqual(sync.stored, { n: 1 });
});

test('two versions are told apart by the boards that differ', () => {
  const item = (id, more = {}) => ({ id, title: id, price: 10, x: 1, y: 1, ...more }), outfit = (id, name, itemIds, more = {}) => ({ id, name, itemIds, budget: null, customLeft: 0, customTop: 0, ...more });
  const a = { items: [item('1'), item('2')], outfits: [outfit('s', 'Skin', ['1']), outfit('h', 'Hair', ['2'])] };
  assert.equal(describe(a), '2 boards, 2 products'); assert.equal(describe(null), '0 boards, 0 products');
  const moved = structuredClone(a); moved.outfits[0].customLeft = 500; moved.items[0].x = 400; moved.items[1].fxSnapshot = { rates: {} };
  assert.equal(whatDiffers(a, moved), 'Only where things sit is different.');
  const priced = structuredClone(moved); priced.items[1].price = 12; assert.equal(whatDiffers(a, priced), 'Different: Hair.');
  const fewer = { items: a.items, outfits: [a.outfits[0]] }; assert.equal(whatDiffers(fewer, a), 'Different: Hair and products outside boards.');
  const many = { items: [], outfits: ['A', 'B', 'C', 'D'].map(name => outfit(name, name, [])) }; assert.equal(whatDiffers(many, { items: [], outfits: [] }), 'Different: A, B and 2 more.');
});

test('a save whose answer was lost is not a clash', async () => {
  const sync = make(async () => ({ kind: 'changed-elsewhere', revision: 2, data: { b: 1, a: 1 } }));
  sync.change({ a: 1, b: 1, c: undefined });
  assert.equal(await sync.flush(), true); assert.equal(sync.revision, 2);
});

test('offline edits wait and are sent when the connection returns', async () => {
  let online = false; const updates = [];
  const sync = make(async () => online ? { kind: 'saved', revision: 2 } : { kind: 'offline' }, updates);
  sync.change({ n: 1 }); assert.equal(await sync.flush(), false); assert.equal(updates.at(-1), 'offline');
  online = true; sync.retryNow(); await wait(20); assert.equal(sync.dirty, false); sync.stop();
});

test('only public Supabase values are in the project, and the page may reach that address', () => {
  const config = readFileSync('src/account/config.ts', 'utf8'), url = config.match(/https:\/\/[a-z]+\.supabase\.co/)[0];
  assert.doesNotMatch(config, /['"]sb_secret_|eyJ[A-Za-z0-9_-]{10}/);
  assert.match(readFileSync('worker/index.js', 'utf8'), new RegExp(`connect-src 'self' ${url};`));
});
