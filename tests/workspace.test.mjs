import test from 'node:test';
import assert from 'node:assert/strict';
import { cameraReach, frameCanvas, fromPageCorner, growPage, makeWay, movedByHand, needsTidying, settleResize, settleZoom, showBoard, tidyUnits, unitsAt, workArea } from '../src/canvas/workspace.ts';
import { changeHistory, initialHistory } from '../src/boardHistory.ts';
import { overlaps, union } from '../src/canvas/geometry.ts';
import { sanitizeShareSnapshot } from '../src/publicShare.mjs';

const rect = (x, y, width, height) => ({ x, y, width, height });
const MAX = { width: 12000, height: 12000 }, page = { width: 1800, height: 1400 };
const content = units => union(units.map(unit => unit.rect));
const clashes = units => units.flatMap((a, i) => units.slice(i + 1).filter(b => overlaps(a.rect, b.rect, -1)).map(b => a.id + '/' + b.id));
// The canvas in the report: four boards, one of them wide and one of them tall.
const four = [{ id: 'board:work', rect: rect(20, 24, 325, 413) }, { id: 'board:make', rect: rect(388, 30, 257, 477) }, { id: 'board:skin', rect: rect(20, 524, 650, 304) }, { id: 'board:hair', rect: rect(712, 40, 483, 783) }];
const laptop = rect(24, 65, 1867, 814);
const onScreen = (units, { view, offsets }) => unitsAt(units, offsets).map(({ id, rect: r }) => ({ id, rect: rect(view.x + r.x * view.zoom, view.y + r.y * view.zoom, r.width * view.zoom, r.height * view.zoom) }));
const across = (units, area, spare = 1) => units.filter(({ rect: r }) => r.x < area.x - spare || r.x + r.width > area.x + area.width + spare).map(unit => unit.id);

// A fixed sequence, so a failure can be repeated.
const random = seed => () => (seed = (seed * 48271) % 2147483647) / 2147483647;
function scattered(next, count) {
  const units = [];
  for (let tries = 0; units.length < count && tries < 4000; tries++) {
    const r = rect(Math.round(next() * 4000), Math.round(next() * 3000), 150 + Math.round(next() * 500), 150 + Math.round(next() * 600));
    if (units.every(unit => !overlaps(unit.rect, r))) units.push({ id: 'board:' + units.length, rect: r });
  }
  return units;
}

test('things can go anywhere on screen when zoomed out, on every side', () => {
  const seen = rect(-700, -300, 3200, 2400), area = workArea(page, seen, content(four), MAX);
  assert.deepEqual(area, seen);
  assert.deepEqual(workArea(page, rect(200, 100, 400, 300), content(four), MAX), rect(0, 0, 1800, 1400), 'the page is always usable, also when zoomed in');
  const huge = workArea(page, rect(-50000, -50000, 100000, 100000), content(four), MAX);
  assert.ok(content(four).x + content(four).width - huge.x <= MAX.width && huge.x + huge.width - content(four).x <= MAX.width, 'never wider than can be saved and shared');
});

test('the page grows towards wherever something was put, and keeps what is in use', () => {
  assert.equal(growPage(page, content(four), MAX), page);
  assert.deepEqual(growPage(page, rect(-700, 10, 900, 100), MAX), { x: -700, width: 2500, height: 1400 });
  assert.deepEqual(growPage(page, rect(10, 10, 100, 3000), MAX), { width: 1800, height: 3010 });
  const far = growPage({ x: -9000, width: 10800, height: 1400 }, rect(100, 0, 4000, 100), MAX);
  assert.ok(far.width <= MAX.width && (far.x ?? 0) <= 100 && (far.x ?? 0) + far.width >= 4100, 'gives up empty page first');
});

test('nothing moves while there is room', () => {
  assert.deepEqual(tidyUnits(four, { width: 1175, height: 804 }), {});
  assert.deepEqual(tidyUnits([], { width: 10, height: 10 }), {});
});

test('with a little less room, boards come inwards by using up the gaps and keep their sides', () => {
  const spread = [{ id: 'a', rect: rect(-900, 0, 300, 400) }, { id: 'b', rect: rect(0, 40, 300, 400) }, { id: 'c', rect: rect(1600, 0, 300, 400) }];
  const shown = unitsAt(spread, tidyUnits(spread, { width: 1400, height: 900 }));
  assert.equal(content(shown).width, 1400);
  assert.deepEqual(shown.map(unit => unit.rect.y), [0, 40, 0]);
  assert.ok(shown[0].rect.x + 300 < shown[1].rect.x && shown[1].rect.x + 300 < shown[2].rect.x);
  const share = (units, i) => (units[i].rect.x - units[0].rect.x) / (units[2].rect.x - units[0].rect.x);
  assert.ok(Math.abs(share(spread, 1) - share(shown, 1)) < .01, 'the middle one keeps its place between the outer two');
});

test('with much less room, boards go into rows that are read in the same order', () => {
  const row = Array.from({ length: 6 }, (_, i) => ({ id: 'b' + i, rect: rect(i * 340, i % 2 * 20, 300, 400) }));
  const shown = unitsAt(row, tidyUnits(row, { width: 1000, height: 5000 }));
  assert.deepEqual(shown.map(unit => unit.rect.x), [0, 324, 648, 0, 324, 648]);
  assert.ok(shown.slice(3).every((unit, i) => unit.rect.y === shown[i].rect.y + 424), 'each is directly under the one above');
  const column = unitsAt(row, tidyUnits(row, { width: 310, height: 5000 }));
  assert.ok(column.every((unit, i) => unit.rect.x === 0 && (!i || unit.rect.y > column[i - 1].rect.y)));
});

test('thousands of random canvases: no overlaps, inside the width, and the saved places never change', () => {
  const next = random(20261231);
  for (let round = 0; round < 400; round++) {
    const units = scattered(next, 2 + Math.floor(next() * 14)), before = JSON.stringify(units), widest = Math.max(...units.map(unit => unit.rect.width));
    for (const width of [4500, 2600, 1500, 900, 600, 320]) {
      const offsets = tidyUnits(units, { width, height: 700 }), shown = unitsAt(units, offsets);
      assert.deepEqual(clashes(shown), [], `round ${round} at ${width}`);
      assert.ok(content(shown).width <= Math.max(width, widest) + 1, `round ${round} at ${width}`);
      assert.equal(needsTidying(units, offsets), false);
      const held = unitsAt(units, tidyUnits(units, { width, height: 700 }, [], { id: units[Math.floor(next() * units.length)].id, at: { x: next() * 2000 - 500, y: next() * 1000 - 200 } }));
      assert.deepEqual(clashes(held), [], `round ${round} at ${width}, zooming in on one`);
      assert.ok(content(held).width <= Math.max(width, widest) + 1);
    }
    assert.equal(JSON.stringify(units), before);
  }
});

test('a section travels with everything in it, and boards laid on each other stay together', () => {
  const units = [...four, { id: 'section:s', rect: rect(4, 4, 660, 510) }], group = ['section:s', 'board:work', 'board:make'];
  const offsets = tidyUnits(units, { width: 700, height: 600 }, [group]);
  assert.deepEqual(offsets['board:work'], offsets['section:s']);
  assert.deepEqual(offsets['board:make'], offsets['section:s']);
  const stack = [{ id: 'x', rect: rect(0, 0, 300, 300) }, { id: 'y', rect: rect(60, 60, 300, 300) }, { id: 'z', rect: rect(900, 0, 300, 300) }], apart = tidyUnits(stack, { width: 400, height: 400 });
  assert.deepEqual(apart.x, apart.y);
  assert.notDeepEqual(apart.x, apart.z);
});

test('every window from a large screen to a small phone shows whole boards without overlaps', () => {
  for (let width = 2560; width >= 320; width -= 20) {
    const screen = width <= 600 ? 'phone' : width <= 1024 ? 'tablet' : 'desktop', side = screen === 'phone' ? 8 : 24, area = rect(side, 100, width - side * 2, 700);
    const frame = frameCanvas({ units: four }, area, { maxZoom: 1.2, minZoom: .02, screen }), shown = onScreen(four, frame);
    assert.deepEqual(clashes(shown), [], width + 'px');
    assert.deepEqual(across(shown, rect(0, 0, width, 1)), [], width + 'px');
    if (width > 1024) assert.ok(shown.every(({ rect: r }) => r.y >= area.y && r.y + r.height <= area.y + area.height), width + 'px shows everything at once');
    if (width >= 1300) assert.deepEqual(frame.offsets, {}, width + 'px shows the saved arrangement itself');
  }
});

test('zooming in keeps every board on screen from side to side, and what is under the pointer stays there', () => {
  const spread = [{ ...four[0], rect: { ...four[0].rect, x: -900 } }, four[1], four[2], { ...four[3], rect: { ...four[3].rect, x: 1700 } }];
  const view = { x: 700, y: 80, zoom: .693 }, anchor = { x: view.x + 500 * .693, y: view.y + 200 * .693 };
  const closer = { zoom: 1, x: anchor.x - 500, y: anchor.y - 200 }, frame = settleZoom({ units: spread }, {}, closer, laptop, anchor), shown = onScreen(spread, frame);
  assert.deepEqual(across(shown, laptop), []);
  assert.deepEqual(clashes(shown), []);
  const held = shown.find(unit => unit.id === 'board:make').rect;
  assert.ok(Math.abs(held.x - (closer.x + 388)) < 1, 'the board under the pointer did not move');
  // Back out again: exactly where they were saved.
  assert.deepEqual(settleZoom({ units: spread }, frame.offsets, { ...view, zoom: .6 }, laptop, anchor).offsets, {});
  assert.deepEqual(settleZoom({ units: four }, frame.offsets, { x: 0, y: 0, zoom: .6 }, laptop, anchor).offsets, {});
});

test('past 100% nothing shuffles while somebody looks closely', () => {
  const at = zoom => settleZoom({ units: four }, {}, { x: 0, y: 0, zoom }, rect(24, 65, 700, 700), { x: 300, y: 300 }).offsets;
  assert.deepEqual(at(1.3), at(1));
  assert.deepEqual(at(2), at(1));
});

test('resizing there and back again ends exactly where it began, whatever happened in between', () => {
  const next = random(77);
  for (let round = 0; round < 200; round++) {
    const units = scattered(next, 2 + Math.floor(next() * 10)), zoom = .2 + next() * 1.6, view = { zoom, x: laptop.x - next() * 1500 * zoom, y: laptop.y - next() * 900 * zoom };
    const rest = { view, area: laptop, offsets: {} };
    for (const width of [1400, 900, 500, 340]) {
      const area = rect(24, 100, width - 48, 700), frame = settleResize({ units }, rest, area);
      assert.deepEqual(clashes(onScreen(units, frame)), []);
      assert.ok(frame.view.zoom <= zoom + 1e-9, 'a smaller window never zooms in');
      assert.ok([frame.view.x, frame.view.y, frame.view.zoom].every(Number.isFinite));
    }
    assert.deepEqual(settleResize({ units }, rest, laptop), { view, offsets: {} });
  }
});

test('the camera may put everything anywhere on screen, but never lose it', () => {
  const reach = cameraReach(page, rect(100, 100, 400, 300), { width: 1000, height: 800 }, .5);
  assert.deepEqual(reach, rect(-1500, -1200, 3600, 2900));
  assert.deepEqual(cameraReach(page, null, { width: 1000, height: 800 }, 1), rect(0, 0, 1800, 1400));
});

const item = (id, x, y, more = {}) => ({ id, title: id, x, y, scale: 1, cardSize: { width: 100, height: 160 }, ...more });
const board = (id, x, y, itemIds) => ({ id, name: id, itemIds, customLeft: x, customTop: y, customWidth: 300, customHeight: 300 });
const saved = { canvasSize: page, items: [item('a1', 20, 100), item('b1', 420, 100), item('loose', 900, 20)], outfits: [board('a', 0, 0, ['a1']), board('b', 400, 0, ['b1'])], sections: [] };
const unitsOf = source => [...source.outfits.map(o => ({ id: 'board:' + o.id, rect: rect(o.customLeft, o.customTop, o.customWidth, o.customHeight) })), ...source.items.filter(i => !source.outfits.some(o => o.itemIds.includes(i.id))).map(i => ({ id: 'item:' + i.id, loose: true, rect: rect(i.x, i.y, i.cardSize.width, i.cardSize.height) }))];
const narrow = () => changeHistory(initialHistory(saved), { type: 'arrange', arranged: { offsets: tidyUnits(unitsOf(saved), { width: 320, height: 600 }), page: { width: 1800, height: 1400 } } });
const edit = (state, update, group = 1) => changeHistory(state, { type: 'edit', group, update, unitsOf });
const places = source => [...source.outfits.map(o => [o.id, o.customLeft, o.customTop]), ...source.items.map(i => [i.id, i.x, i.y])];

test('showing boards in rows changes nothing that is saved, and cannot be undone by accident', () => {
  const state = narrow();
  assert.equal(state.board, saved);
  assert.equal(state.past.length, 0);
  const shown = showBoard(state.board, state.arranged);
  assert.deepEqual(clashes(unitsOf(shown)), []);
  assert.ok(content(unitsOf(shown)).width <= 320);
  const moved = shown.outfits[1].customTop - saved.outfits[1].customTop;
  assert.equal(shown.items[1].y - saved.items[1].y, moved, 'products go with their board');
});

test('an ordinary change made while boards are in rows leaves every saved place alone', () => {
  const state = edit(narrow(), now => ({ ...now, items: now.items.map(i => i.id === 'b1' ? { ...i, title: 'New name' } : i) }));
  assert.equal(state.board.items[1].title, 'New name');
  assert.deepEqual(places(state.board), places(saved));
  assert.equal(state.board.items[0], saved.items[0], 'what was not touched is the same object');
  const nudged = edit(narrow(), now => ({ ...now, items: now.items.map(i => i.id === 'b1' ? { ...i, x: i.x + 30, scale: 1.2 } : i) }));
  assert.equal(nudged.board.items[1].x, 450, 'a change inside a board lands in the right place');
});

test('a new board added while boards are in rows stays where it was put and takes nobody else\'s saved place', () => {
  const before = narrow(), shown = showBoard(before.board, before.arranged), bottom = content(unitsOf(shown));
  const state = edit(before, now => ({ ...now, outfits: [...now.outfits, board('c', 0, bottom.y + bottom.height + 24, [])] }));
  const after = showBoard(state.board, state.arranged);
  assert.deepEqual([after.outfits[2].customLeft, after.outfits[2].customTop], [0, bottom.y + bottom.height + 24]);
  assert.deepEqual(places(state.board).filter(([id]) => id !== 'c'), places(saved));
  assert.deepEqual(clashes(unitsOf(state.board)), []);
  // A product taken out of its board, too.
  const out = edit(before, now => ({ ...now, items: now.items.map(i => i.id === 'b1' ? { ...i, x: 10, y: 1200 } : i), outfits: now.outfits.map(o => o.id === 'b' ? { ...o, itemIds: [] } : o) }));
  assert.deepEqual([showBoard(out.board, out.arranged).items[1].x, showBoard(out.board, out.arranged).items[1].y], [10, 1200]);
  assert.deepEqual(clashes(unitsOf(out.board)), []);
});

test('moving a board by hand saves what is on screen, and undo brings back the same picture', () => {
  const before = narrow(), picture = places(showBoard(before.board, before.arranged));
  const move = by => now => ({ ...now, outfits: now.outfits.map(o => o.id === 'b' ? { ...o, customLeft: o.customLeft + by } : o), items: now.items.map(i => i.id === 'b1' ? { ...i, x: i.x + by } : i) });
  let state = edit(edit(before, move(10), 5), move(15), 5);
  assert.deepEqual(state.arranged.offsets, {});
  assert.deepEqual(places(state.board), picture.map(([id, x, y]) => [id, x + (id === 'b' || id === 'b1' ? 25 : 0), y]));
  state = changeHistory(state, { type: 'system', update: now => ({ ...now, items: now.items.map(i => ({ ...i, checked: true })) }) });
  const undone = changeHistory(state, { type: 'undo' });
  assert.deepEqual(places(undone.board), places(saved));
  assert.deepEqual(places(showBoard(undone.board, undone.arranged)), picture);
  const redone = changeHistory(undone, { type: 'redo' });
  assert.deepEqual(places(showBoard(redone.board, redone.arranged)), places(state.board));
  const off = changeHistory(edit(before, move(40), 6), { type: 'call-off', group: 6 });
  assert.deepEqual(places(off.board), places(saved));
  assert.deepEqual(places(showBoard(off.board, off.arranged)), picture);
  assert.equal(changeHistory(edit(initialHistory(saved), move(40), 6), { type: 'call-off', group: 6 }).board.outfits[1].customLeft, 440, 'only for boards that were in rows');
});

test('a background update while boards are in rows never moves anything', () => {
  const state = changeHistory(edit(narrow(), now => ({ ...now, note: 1 })), { type: 'system', update: now => ({ ...now, items: now.items.map(i => ({ ...i, price: 5 })) }) });
  for (const each of [state.board, ...state.past]) { assert.deepEqual(places(each), places(saved)); assert.equal(each.items[0].price, 5); }
});

test('a board is moved by hand only when all of it goes, not when it is resized or edited', () => {
  const change = update => movedByHand(saved, update(structuredClone(saved)));
  assert.equal(change(b => b), false);
  assert.equal(change(b => { b.outfits[0].customWidth += 50; b.outfits[0].customLeft -= 50; return b; }), false);
  assert.equal(change(b => { b.items[0].x += 5; return b; }), false);
  assert.equal(change(b => { b.items[2].x += 5; return b; }), true);
  assert.equal(change(b => { b.items[2].x += 5; b.items[2].scale = 2; return b; }), false);
  assert.equal(change(b => { b.outfits[0].customTop += 5; b.items[0].y += 5; return b; }), true);
});

test('a canvas that grew to the left is shared from its own corner, inside the limits for shared pages', () => {
  const wide = fromPageCorner({ ...saved, canvasSize: { x: -700, y: -50, width: 2500, height: 1450 }, outfits: [board('a', -700, -50, ['a1']), saved.outfits[1]], items: [item('a1', -680, 50), ...saved.items.slice(1)] });
  assert.deepEqual(wide.canvasSize, { width: 2500, height: 1450 });
  assert.deepEqual(places(wide).slice(0, 3), [['a', 0, 0], ['b', 1100, 50], ['a1', 20, 100]]);
  assert.equal(fromPageCorner(saved), saved);
  const shared = sanitizeShareSnapshot({ version: 1, title: 't', page: wide.canvasSize, boards: wide.outfits.map(o => ({ id: o.id, name: o.name, rect: rect(o.customLeft, o.customTop, 300, 300), elements: [] })), items: [], sections: [] });
  assert.deepEqual(shared.boards[0].rect, rect(0, 0, 300, 300));
});

test('a board that grows moves its neighbours aside, and they pass it on, without any overlap', () => {
  const next = random(4242);
  for (let round = 0; round < 300; round++) {
    const units = scattered(next, 3 + Math.floor(next() * 14)), one = units[Math.floor(next() * units.length)], before = one.rect;
    const grown = units.map(unit => unit === one ? { ...unit, rect: { ...before, width: before.width + Math.round(next() * 400), height: before.height + Math.round(next() * 400) } } : unit);
    const offsets = makeWay(grown, one.id, before), after = unitsAt(grown, offsets);
    assert.deepEqual(clashes(after), [], `round ${round}`);
    assert.equal(offsets[one.id], undefined);
    assert.ok(Object.values(offsets).every(({ x, y }) => x >= 0 && y >= 0), 'only ever to the right or down');
  }
  assert.deepEqual(makeWay(four, 'board:work', four[0].rect), {}, 'nothing moves when nothing grew');
  const wide = four.map(unit => unit.id === 'board:work' ? { ...unit, rect: { ...unit.rect, width: 600 } } : unit);
  assert.equal(makeWay(wide, 'board:work', four[0].rect, [], new Set(['board:make']))['board:make'], undefined, 'a locked board stays');
});

// The canvas in the second report: the biggest board was far down, and Makeup left a hole under Skincare.
const report = [{ id: 'work', rect: rect(20, 24, 374, 946) }, { id: 'skin', rect: rect(440, 20, 724, 387) }, { id: 'make', rect: rect(444, 451, 710, 480) }, { id: 'hair', rect: rect(1190, 28, 604, 890) }];
const size = unit => unit.rect.width * unit.rect.height;

test('when there is little room the biggest board goes to the top, and the rest follow by size', () => {
  const at = width => Object.fromEntries(unitsAt(report, tidyUnits(report, { width, height: 700 })).map(unit => [unit.id, unit.rect]));
  const column = at(750);
  assert.deepEqual(Object.keys(column).sort((a, b) => column[a].y - column[b].y), ['hair', 'work', 'make', 'skin']);
  const middles = Object.values(column).map(one => one.x + one.width / 2);
  assert.ok(Math.max(...middles) - Math.min(...middles) <= 1, 'one under the other, all centred');
  const two = at(1150);
  assert.equal(two.hair.y, two.work.y, 'the two biggest share the top');
  assert.ok(two.make.y >= 890 && two.skin.y > two.make.y);
  const next = random(5150);
  for (let round = 0; round < 300; round++) {
    const units = scattered(next, 2 + Math.floor(next() * 9)), width = Math.max(...units.map(unit => unit.rect.width)) + Math.round(next() * 500), offsets = tidyUnits(units, { width, height: 500 });
    const shown = unitsAt(units, offsets), top = Math.min(...shown.map(unit => unit.rect.y));
    if (content(shown).width >= content(units).width - 1 || shown.every((unit, i) => unit.rect.y - top === units[i].rect.y - content(units).y)) continue;
    const first = Math.max(...shown.filter(unit => unit.rect.y < top + 2).map(size));
    if (content(shown).height > content(units).height) assert.ok(first * 1.16 >= Math.max(...units.map(size)), `round ${round}: a big board is at the top`);
  }
});

test('gaps are used, and boards of the same size keep the order they were put in', () => {
  const six = [['small', 0, 0, 300, 300], ['wide', 340, 0, 800, 300], ['tall', 1180, 0, 350, 900], ['big', 0, 340, 700, 700], ['e', 740, 340, 400, 330], ['f', 740, 710, 400, 330]].map(([id, ...r]) => ({ id, rect: rect(...r) }));
  const shown = unitsAt(six, tidyUnits(six, { width: 860, height: 700 })), one = id => shown.find(unit => unit.id === id).rect;
  assert.ok(one('e').x >= one('tall').x + 350 && one('f').x >= one('tall').x + 350 && one('f').y + 330 <= one('tall').y + 924, 'the small ones fill the space beside the tall one');
  const even = Array.from({ length: 7 }, (_, i) => ({ id: 'b' + i, rect: rect(i % 4 * 420, Math.floor(i / 4) * 520, 380, 470 + i % 3 * 12) })), pairs = unitsAt(even, tidyUnits(even, { width: 800, height: 700 }));
  const row = unit => Math.round(unit.rect.y / 500);
  assert.deepEqual([...pairs].sort((a, b) => row(a) - row(b) || a.rect.x - b.rect.x).map(unit => unit.id), ['b0', 'b1', 'b2', 'b3', 'b4', 'b5', 'b6']);
  const loose = Array.from({ length: 6 }, (_, i) => ({ id: 'p' + i, loose: true, rect: rect(i * 200, 0, 180, 250 + i * 30) })), grid = unitsAt(loose, tidyUnits(loose, { width: 380, height: 700 }));
  assert.deepEqual([...grid].sort((a, b) => a.rect.y - b.rect.y || a.rect.x - b.rect.x).map(unit => unit.id)[0], 'p0', 'loose products are left in their own order');
});

test('making the window smaller from the top of the canvas stays at the top, and going back is exact', () => {
  const rest = { view: { x: 216, y: 50, zoom: .836 }, area: laptop, offsets: {} };
  for (const width of [971, 800, 636, 420]) {
    const area = rect(24, 118, width - 48, 700), frame = settleResize({ units: report }, rest, area), shown = onScreen(report, frame);
    assert.ok(Math.abs(Math.min(...shown.map(unit => unit.rect.y)) - area.y) < 1, width + 'px starts at the top');
    assert.deepEqual(across(shown, area), [], width + 'px');
  }
  assert.deepEqual(settleResize({ units: report }, rest, laptop), { view: rest.view, offsets: {} });
});

test('even a hundred boards are arranged quickly', () => {
  const next = random(31), many = Array.from({ length: 100 }, (_, i) => ({ id: 'b' + i, rect: rect(i % 10 * 900, Math.floor(i / 10) * 900, 300 + next() * 500, 300 + next() * 500) })), start = performance.now();
  tidyUnits(many, { width: 1100, height: 700 });
  assert.ok(performance.now() - start < 400);
});
