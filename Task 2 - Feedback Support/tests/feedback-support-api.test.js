'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createClient, ENDPOINT } = require('../feedback-support-api.js');

function setup(response = { ok: true, status: 200, json: async () => ({ success: true }) }) {
  const calls = [];
  const client = createClient({
    fetchImpl: async (url, config) => {
      calls.push({ url, config });
      return response;
    },
    getDeviceId: () => 'device-test-123',
    onUnauthorized: code => calls.push({ unauthorized: code })
  });
  return { client, calls };
}

test('posts every action to the shared endpoint with the required headers and device id', async () => {
  const { client, calls } = setup();
  await client.feedback.summary();
  assert.equal(calls[0].url, ENDPOINT);
  assert.equal(calls[0].config.method, 'POST');
  assert.equal(calls[0].config.credentials, 'include');
  assert.equal(calls[0].config.headers['Content-Type'], 'application/json');
  assert.equal(calls[0].config.headers['X-Client'], 'web');
  assert.deepEqual(JSON.parse(calls[0].config.body), {
    action: 'fetch-feedback-summary',
    deviceId: 'device-test-123'
  });
});

test('uses feedback and ticket actions with their documented identifiers', async () => {
  const { client, calls } = setup();
  await client.feedback.details(42);
  await client.tickets.details('SL-TKT-204');
  assert.deepEqual(JSON.parse(calls[0].config.body), {
    action: 'fetch-feedback-details', deviceId: 'device-test-123', feedbackId: 42
  });
  assert.deepEqual(JSON.parse(calls[1].config.body), {
    action: 'fetch-ticket-details', deviceId: 'device-test-123', ticketReference: 'SL-TKT-204'
  });
});

test('does not send an empty response field when updating a ticket status', async () => {
  const { client, calls } = setup();
  await client.tickets.update('SL-TKT-204', 'In Progress');
  assert.deepEqual(JSON.parse(calls[0].config.body), {
    action: 'update-ticket-status', deviceId: 'device-test-123',
    ticketReference: 'SL-TKT-204', status: 'In Progress'
  });
});

test('preserves response text when it is explicitly supplied', async () => {
  const { client, calls } = setup();
  await client.tickets.update('SL-TKT-204', 'Resolved', 'We have fixed this.');
  assert.equal(JSON.parse(calls[0].config.body).response, 'We have fixed this.');
});

test('invokes the sign-in handoff for documented authentication failures', async () => {
  const { client, calls } = setup({
    ok: false, status: 401,
    json: async () => ({ success: false, code: 'DEVICE_SIGNED_OUT', message: 'Please sign in.' })
  });
  await assert.rejects(client.feedback.summary(), error => error.code === 'DEVICE_SIGNED_OUT');
  assert.deepEqual(calls.find(call => call.unauthorized), { unauthorized: 'DEVICE_SIGNED_OUT' });
});

test('surfaces backend error codes and messages', async () => {
  const { client } = setup({
    ok: false, status: 422,
    json: async () => ({ success: false, code: 'RESPONSE_REQUIRED', message: 'A response is required.' })
  });
  await assert.rejects(client.tickets.update('SL-TKT-204', 'Closed'), error =>
    error.code === 'RESPONSE_REQUIRED' && error.message === 'A response is required.'
  );
});

test('recognizes backend error codes returned as a string in error', async () => {
  const { client } = setup({
    ok: false, status: 422,
    json: async () => ({ success: false, error: 'RESPONSE_REQUIRED', message: 'A response is required.' })
  });
  await assert.rejects(client.tickets.update('SL-TKT-204', 'Closed'), error =>
    error.code === 'RESPONSE_REQUIRED' && error.message === 'A response is required.'
  );
});

test('uses a generic retry message for server errors', async () => {
  const { client } = setup({
    ok: false, status: 500,
    json: async () => ({ success: false, code: 'INTERNAL_ERROR', message: 'SQL details must not be exposed.' })
  });
  await assert.rejects(client.feedback.summary(), error =>
    error.status === 500 &&
    error.code === 'INTERNAL_ERROR' &&
    error.message === 'The service is temporarily unavailable. Please try again.'
  );
});


test('keeps invalid server-error responses generic and retryable', async () => {
  const { client } = setup({
    ok: false, status: 500,
    json: async () => { throw new Error('Unexpected token from HTML error page'); }
  });
  await assert.rejects(client.feedback.summary(), error =>
    error.status === 500 &&
    error.code === 'SERVER_ERROR' &&
    error.message === 'The service is temporarily unavailable. Please try again.'
  );
});
