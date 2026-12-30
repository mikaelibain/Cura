import test from 'node:test';
import assert from 'node:assert/strict';
import { budgetGap, homeCurrency, moneyWithCode } from '../src/money.ts';
import { summarizeProductCosts } from '../src/priceSnapshot.ts';

const write = (amount) => '$' + amount.toFixed(2);
const item = (price, currency = 'CAD') => ({ price, currency });

test('a currency is named once', () => {
  assert.equal(moneyWithCode('CA$250', 'CAD'), 'CA$250');
  assert.equal(moneyWithCode('$250', 'USD'), '$250 USD');
});

test('cents add up exactly, so a board on budget is not called over', () => {
  const total = summarizeProductCosts([item(0.1), item(0.2)], 'CAD');
  assert.equal(total.amount, 0.3);
  assert.equal(budgetGap(0.3, total, 'CAD', write), ' · $0.00 left');
});

test('the budget line says how much is left or over', () => {
  const total = summarizeProductCosts([item(42), item(24), item(189.99), item(31.5)], 'CAD');
  assert.equal(budgetGap(250, total, 'CAD', write), ' · $37.49 over budget');
  assert.equal(budgetGap(300, total, 'CAD', write), ' · $12.51 left');
});

test('items with no price are mentioned, and nothing is claimed without rates', () => {
  const total = summarizeProductCosts([item(10), item(null)], 'CAD');
  assert.equal(budgetGap(50, total, 'CAD', write), ' · $40.00 left · 1 without a price');
  assert.equal(budgetGap(50, summarizeProductCosts([item(10, 'EUR')], 'CAD'), 'CAD', write), '');
});

test('the starting currency follows the browser country', () => {
  assert.equal(homeCurrency(['en-CA', 'en']), 'CAD');
  assert.equal(homeCurrency(['en', 'en-GD']), 'XCD');
  assert.equal(homeCurrency(['fr-FR']), 'EUR');
  assert.equal(homeCurrency(['en']), 'USD');
  assert.equal(homeCurrency(undefined), 'USD');
});
