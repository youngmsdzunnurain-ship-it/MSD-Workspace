'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const demo = require('../transactions/transactions-demo.js');

test('demo supplies sample records for three selectable months', () => {
  assert.equal(demo.months().length, 3);
  assert.equal(demo.records.length, 32);
  assert.ok(demo.months().every(item => item.count > 0));
});

test('demo month selection returns only that month and resets pagination safely', async () => {
  const api = demo.createDemoAPI();
  const result = await api.fetchTransactions({ month: '2026-10', page: 1, perPage: 20 });
  assert.equal(result.data.month, '2026-10');
  assert.equal(result.data.pagination.total, 4);
  assert.ok(result.data.transactions.every(item => item.created_at.startsWith('2026-10')));
});

test('demo pagination supports next and previous page data', async () => {
  const api = demo.createDemoAPI();
  const first = await api.fetchTransactions({ initial: true, perPage: 20 });
  const second = await api.fetchTransactions({ month: '2026-11', page: 2, perPage: 20 });
  assert.equal(first.data.transactions.length, 20);
  assert.equal(first.data.pagination.has_next, true);
  assert.equal(second.data.transactions.length, 5);
  assert.equal(second.data.pagination.has_prev, true);
});

test('demo details return full report fields for a selected reference', async () => {
  const api = demo.createDemoAPI();
  const result = await api.getTransactionDetails('SKY-DEMO-00001');
  assert.equal(result.data.transaction.reference, 'SKY-DEMO-00001');
  assert.equal(result.data.transaction.note.startsWith('DEMO RECORD'), true);
  assert.equal(Object.hasOwn(result.data.transaction.user, 'user_id'), false);
  assert.equal(result.data.transaction.user.name, 'Amina Yusuf');
});

test('demo details reject unknown references', async () => {
  const api = demo.createDemoAPI();
  await assert.rejects(api.getTransactionDetails('missing'), /not found/i);
});
