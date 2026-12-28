import assert from 'node:assert/strict';
import test from 'node:test';
import { fitPillText } from '../src/textFit.ts';
const measure = (value) => value.length * 10;
test('a pill grows for longer wording and stays bounded for unbroken text', () => {
  const short = fitPillText('starter pack', measure, 21, 1, 735);
  const long = fitPillText('my favourite beauty essentials', measure, 21, 1, 735);
  assert.ok(long.width > short.width);
  const wrapped = fitPillText('x'.repeat(160), measure, 21, 1, 735);
  assert.ok(wrapped.width <= 735 - 48);
  assert.ok(wrapped.height > long.height);
});
test('font metrics and padding scale with the authored board rather than browser zoom', () => {
  const normal = fitPillText('starter pack', measure, 21, 1, 735);
  const half = fitPillText('starter pack', measure, 21, .5, 367.5);
  assert.equal(half.width, normal.width / 2);
  assert.equal(half.height, normal.height / 2);
  const empty = fitPillText('', measure, 21, 1, 735);
  assert.ok(Number.isFinite(empty.width) && empty.height > 0);
});

test('rectangles and speech bubbles grow for paragraphs, long words and font changes', async () => {
  const { fitFramedText } = await import('../src/textFit.ts');
  for (const frame of ['rectangle', 'bubble']) {
    const short = fitFramedText('Date', measure, 20, 1, 735, frame);
    const long = fitFramedText('This is a much longer label that needs room', measure, 20, 1, 735, frame);
    assert.ok(long.width > short.width);
    const paragraphs = fitFramedText('First line\nSecond line\nThird line', measure, 20, 1, 735, frame, 1.4);
    assert.ok(paragraphs.height >= 3 * 20 * 1.4 + 15);
    const wrapped = fitFramedText('x'.repeat(500), measure, 20, 1, 735, frame);
    assert.ok(wrapped.width <= 687 && wrapped.height > paragraphs.height);
    const bigger = fitFramedText('Date', (s) => measure(s) * 2, 40, 1, 735, frame);
    assert.ok(bigger.width > short.width && bigger.height > short.height);
    const half = fitFramedText('Date', measure, 20, .5, 367.5, frame);
    assert.equal(half.width, short.width / 2);
    assert.equal(half.height, short.height / 2);
  }
});
