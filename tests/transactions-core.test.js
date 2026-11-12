'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../transactions/transactions-core.js');

test('formats incoming signed amounts with a plus sign and naira symbol', () => {
  assert.equal(core.formatSignedAmount(4000), '+₦4,000.00');
});

test('formats outgoing signed amounts with a minus sign from signed_amount', () => {
  assert.equal(core.formatSignedAmount(-2000), '-₦2,000.00');
});

test('formats zero without inventing a direction', () => {
  assert.equal(core.formatSignedAmount(0), '₦0.00');
});

test('does not turn missing signed amounts into a false zero balance', () => {
  assert.equal(core.formatSignedAmount(null), '—');
  assert.equal(core.formatSignedAmount(undefined), '—');
  assert.equal(core.formatSignedAmount(''), '—');
});

test('uses distinct classes for known statuses and neutral styling for unknown values', () => {
  assert.equal(core.statusClass('Successful'), 'successful');
  assert.equal(core.statusClass('Pending'), 'pending');
  assert.equal(core.statusClass('Failed'), 'failed');
  assert.equal(core.statusClass('Cancelled'), 'cancelled');
  assert.equal(core.statusClass('Reversed by provider'), 'unknown');
});

test('initial history request omits month, page and page size', () => {
  assert.deepEqual(core.historyOptions({ initial: true }), {});
});

test('month and page requests carry the exact backend field names', () => {
  assert.deepEqual(
    core.historyOptions({ month: '2026-10', page: 2, perPage: 20 }),
    { month: '2026-10', page: 2, perPage: 20 }
  );
});

test('hides null and empty report values but retains zero', () => {
  assert.equal(core.hasDisplayValue(null), false);
  assert.equal(core.hasDisplayValue(''), false);
  assert.equal(core.hasDisplayValue('   '), false);
  assert.equal(core.hasDisplayValue(0), true);
});

test('recognises airtime and data transaction types', () => {
  assert.equal(core.isAirtimeOrData('Airtime'), true);
  assert.equal(core.isAirtimeOrData('Mobile Data'), true);
  assert.equal(core.isAirtimeOrData('Transfer'), false);
});

test('formats a valid YYYY-MM month label', () => {
  assert.equal(core.monthLabel('2026-11'), 'November 2026');
  assert.equal(core.monthLabel('invalid'), 'invalid');
});

test('formats backend date-time without treating it as UTC', () => {
  const value = core.formatDateTime('2026-11-08 14:32:10');
  assert.match(value, /8/);
  assert.doesNotMatch(value, /Invalid Date/);
});
