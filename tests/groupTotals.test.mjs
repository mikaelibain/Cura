import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isPair, isPrivate, isType, kindOf, labelsOf, pairOf, typeOf } from '../src/productLabels.mjs';
import { changeOf, monthsOf, rising, trendsOf } from '../src/account/trends.ts';
import { watchShopping } from '../src/shoppingTotals.ts';

test('labels describe the product, from its name', () => {
  assert.deepEqual(labelsOf('Curl Defining Cream for 4C Hair, Silicone-Free'), [['type', 'curl-cream'], ['hair_type', 'coily'], ['hair_type', 'curly'], ['format', 'cream'], ['claim', 'silicone-free']]);
  assert.deepEqual(labelsOf('Kayali Vanilla 28 Eau de Parfum'), [['type', 'perfume'], ['scent', 'vanilla']]);
  assert.deepEqual(labelsOf('Flock-Pattern Mesh Dress'), [['type', 'dress']]);
  for (const [title, type, kind] of [['Soft Pinch Liquid Blush', 'blush', 'makeup'], ['Matte Revolution Pillow Talk', 'lipstick', 'makeup'], ['COSRX Advanced Snail 96 Mucin Power Essence', 'toner', 'skincare'], ['Satin Bonnet', 'hair-accessory', 'haircare'], ['Pattern Leave-In Conditioner', 'leave-in-conditioner', 'haircare'], ['Table', '', 'home']]) { assert.equal(typeOf(title), type, title); assert.equal(kindOf(title), kind, title); }
  assert.deepEqual(labelsOf(''), []); assert.equal(typeOf(null), '');
});

test('products that say something private about a person are never counted', () => {
  for (const title of ['Acne Foaming Cleanser', 'Minoxidil 5% Foam', 'Maternity Leggings', 'Pregnancy Test', 'Prenatal Vitamins', 'Menstrual Cup', 'Latex Condoms', 'Chiffon Hijab', 'Gold Cross Necklace', 'Holy Bible', 'Pride Flag', 'Slimming Tea', 'CBD Oil', 'Plus Size Dress', 'Newborn Onesie', 'Chest Binder']) { assert.ok(isPrivate(title), title); assert.deepEqual(labelsOf(title), [], title); }
  for (const title of ['Baby Pink Lip Gloss', 'Christian Dior Sauvage', 'Better Than Sex Mascara', 'Orgasm Blush', 'Crossbody Bag', 'Cherry Blossom Body Mist', 'Rose Gold Watch']) assert.ok(!isPrivate(title), title);
  // No label says who a product is for beyond the hair it suits.
  assert.doesNotMatch(readFileSync(new URL('../src/productLabels.mjs', import.meta.url), 'utf8'), /\['(?:black|white|asian|hispanic|women|men|female|male|ethnic)/i);
});

test('a pair is the same either way round, and only known types are pairs', () => {
  assert.equal(pairOf('styling-gel', 'curl-cream'), 'curl-cream.styling-gel'); assert.equal(pairOf('serum', 'serum'), '');
  assert.ok(isPair('curl-cream.styling-gel')); assert.ok(isType('serum'));
  for (const bad of ['styling-gel.curl-cream', 'serum', 'serum.serum', 'jane.smith', 'a.b.c', '']) assert.ok(!isPair(bad), bad);
});

const item = (id, title, more = {}) => ({ id, title, brand: 'Brand ' + id, ...more }), outfit = (id, ...itemIds) => ({ id, name: id, itemIds });
const watcher = () => { const told = [], shop = watchShopping((name, detail) => told.push(`${name} ${detail}`), 1e6); return { told, shop, turn: board => { shop.see(board); shop.flush(); return told.splice(0); } }; };

test('bought, removed and put side by side are counted once, and a slip that was undone never', () => {
  const { shop, told, turn } = watcher(), cream = item('1', 'Curl Cream'), gel = item('2', 'Styling Gel'), own = item('3', 'Perfume', { brandManual: true });
  assert.deepEqual(turn({ items: [cream, own], outfits: [outfit('a', '1')] }), [], 'what was already there is not news');
  assert.deepEqual(turn({ items: [cream, own, { ...gel, title: '', isLoading: true }], outfits: [outfit('a', '1', '2')] }), []);
  assert.deepEqual(turn({ items: [cream, own, gel], outfits: [outfit('a', '1', '2')] }), ['pair curl-cream.styling-gel']);
  assert.deepEqual(turn({ items: [cream, own, gel], outfits: [outfit('a', '1')] }), []);
  assert.deepEqual(turn({ items: [cream, own, gel], outfits: [outfit('a', '1', '2')] }), [], 'the same board counts a pair once');
  const bought = { items: [{ ...cream, bought: true }, { ...own, bought: true }, gel], outfits: [outfit('a', '1', '2')] };
  shop.see(bought); shop.see({ items: [cream, own, gel], outfits: [outfit('a', '1', '2')] }); shop.flush(); assert.deepEqual(told.splice(0), [], 'ticked by mistake');
  assert.deepEqual(turn(bought), ['bought curl-cream|brand-1', 'bought perfume|'], 'a brand somebody typed is left out');
  shop.see({ items: bought.items.slice(0, 2), outfits: [outfit('a', '1')] }); shop.see(bought); shop.flush(); assert.deepEqual(told.splice(0), [], 'removed and undone');
  assert.deepEqual(turn({ items: bought.items.slice(0, 2), outfits: [outfit('a', '1')] }), ['removed styling-gel|brand-2']);
  assert.deepEqual(turn({ items: [], outfits: [outfit('a')] }), [], 'something bought is not rejected');
});

test('copies, whole boards and private products are left out', () => {
  const { turn } = watcher(), few = [item('1', 'Serum'), item('2', 'Toner'), item('3', 'Blush'), item('4', 'Mascara')];
  turn({ items: [], outfits: [] });
  assert.deepEqual(turn({ items: few, outfits: [outfit('copy', '1', '2', '3', '4')] }), [], 'a copied board');
  const more = [...few, item('5', 'Lip Oil')]; assert.equal(turn({ items: more, outfits: [outfit('copy', '1', '2', '3', '4', '5')] })[0].split('|').length, 4, 'something added to it is real');
  assert.deepEqual(turn({ items: more.slice(4), outfits: [outfit('copy', '5')] }), [], 'clearing many at once');
  turn({ items: [item('6', 'Serum')], outfits: [outfit('b', '6')] });
  assert.deepEqual(turn({ items: [], outfits: [] }), [], 'deleting a board with its product');
  turn({ items: [item('7', 'Acne Serum'), item('8', 'Toner')], outfits: [outfit('c', '8')] });
  assert.deepEqual(turn({ items: [item('7', 'Acne Serum', { bought: true }), item('8', 'Toner')], outfits: [outfit('c', '7', '8')] }), []);
});

test('the admin page compares shares, so growth of Cura itself does not look like a trend', () => {
  const row = (month, name, detail, total) => ({ month, name, detail, total }), now = '2027-01-01', was = '2026-12-01';
  const rows = [row(now, 'saves', 'all', 2000), row(was, 'saves', 'all', 1000), row(now, 'type', 'serum', 150), row(was, 'type', 'serum', 100), row(now, 'type', 'lip-oil', 200), row(was, 'type', 'lip-oil', 50), row(now, 'pair', 'serum.toner', 30)];
  assert.deepEqual(monthsOf(rows), [now, was]);
  const of = detail => trendsOf(rows, now).find(entry => entry.detail === detail);
  assert.equal(of('serum').share, .075); assert.equal(of('serum').before, .1); assert.equal(of('serum.toner').share, null);
  assert.deepEqual(rising(rows, now).map(entry => entry.detail), ['lip-oil'], 'more serums were saved, but a smaller share');
  assert.deepEqual(rising(rows.map(entry => ({ ...entry, total: entry.total / 10 })), now), [], 'too few saves to call it a trend');
  assert.deepEqual(trendsOf([], ''), []); assert.deepEqual(rising([], ''), [], 'nothing loaded yet');
  const weeks = (...saves) => saves.map(value => ({ week: '', joined: 0, visits: 0, saves: value }));
  assert.equal(changeOf(weeks(100, 120, 3), 'saves'), 'up 20% on the week before'); assert.equal(changeOf(weeks(2, 9, 3), 'saves'), 'too few to compare'); assert.equal(changeOf([], 'saves'), 'too few to compare');
});
