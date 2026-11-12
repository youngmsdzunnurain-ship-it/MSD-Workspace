'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

function loadApi(fetchImpl) {
  const window = {
    Device: { getId: () => 'test-device-123' },
    SkyleLightTransactionCore: {
      historyOptions(options) {
        if (options.initial) return {};
        return {
          month: options.month,
          page: options.page,
          perPage: options.perPage
        };
      }
    }
  };
  const context = {
    window,
    fetch: fetchImpl,
    JSON,
    String,
    Error
  };
  const source = fs.readFileSync(
    path.join(__dirname, '../js/api.js'),
    'utf8'
  );
  vm.runInNewContext(source, context);
  return window.SkyleLightAPI;
}

function response(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => typeof body === 'string' ? body : JSON.stringify(body)
  };
}

test('initial transaction request omits month and uses the documented headers', async () => {
  let captured;
  const api = loadApi(async (url, options) => {
    captured = { url, options };
    return response(200, { status: 'success', error: 'none', data: {} });
  });

  await api.fetchTransactions({ initial: true });

  assert.equal(captured.url, '/api/transactions');
  assert.equal(captured.options.method, 'POST');
  assert.equal(captured.options.credentials, 'include');
  assert.equal(captured.options.headers['Content-Type'], 'application/json');
  assert.equal(captured.options.headers['X-Client'], 'web');
  assert.deepEqual(JSON.parse(captured.options.body), {
    action: 'fetch-transactions',
    deviceId: 'test-device-123'
  });
});

test('month and pagination request uses exact backend field names', async () => {
  let captured;
  const api = loadApi(async (_url, options) => {
    captured = JSON.parse(options.body);
    return response(200, { status: 'success', error: 'none', data: {} });
  });

  await api.fetchTransactions({
    month: '2026-10',
    page: 2,
    perPage: 20
  });

  assert.deepEqual(captured, {
    action: 'fetch-transactions',
    deviceId: 'test-device-123',
    month: '2026-10',
    page: 2,
    perPage: 20
  });
});

test('transaction details request sends the selected reference', async () => {
  let captured;
  const api = loadApi(async (_url, options) => {
    captured = JSON.parse(options.body);
    return response(200, { status: 'success', error: 'none', data: { transaction: {} } });
  });

  await api.getTransactionDetails('SLTXN123');

  assert.deepEqual(captured, {
    action: 'fetch-transaction-details',
    deviceId: 'test-device-123',
    reference: 'SLTXN123'
  });
});

test('HTTP 403 Page-Access-Denied is rejected with its status and code', async () => {
  const api = loadApi(async () => response(403, {
    status: 'forbidden',
    error: 'Page-Access-Denied',
    message: 'You do not have access.'
  }));

  await assert.rejects(
    api.fetchTransactions({ initial: true }),
    error => error.httpStatus === 403 &&
      error.code === 'Page-Access-Denied' &&
      error.message === 'You do not have access.'
  );
});

test('non-success envelope is rejected even when HTTP status is 200', async () => {
  const api = loadApi(async () => response(200, {
    status: 'failed',
    error: 'TRANSACTION-NOT-FOUND',
    message: 'Transaction not found.'
  }));

  await assert.rejects(
    api.getTransactionDetails('missing'),
    error => error.code === 'TRANSACTION-NOT-FOUND'
  );
});

test('non-JSON backend response is identified for the retry message', async () => {
  const api = loadApi(async () => response(500, '<html>Server error</html>'));

  await assert.rejects(
    api.fetchTransactions({ initial: true }),
    error => error.httpStatus === 500 && error.code === 'NON_JSON_RESPONSE'
  );
});
