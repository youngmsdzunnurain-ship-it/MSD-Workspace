'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../account-deletion-review/account-deletion-review-core.js');

test('sensitive identifiers are masked unless the backend grants visibility', () => {
  assert.equal(core.maskSensitive('12345678901', false), '•••••••8901');
  assert.equal(core.maskSensitive('12345678901', true), '12345678901');
});

test('settlement action is available only when backend explicitly permits it', () => {
  assert.equal(core.canSettle({ can_settle: true }), true);
  assert.equal(core.canSettle({ can_settle: false }), false);
  assert.equal(core.canSettle({ validation_complete: true, payment_eligible: true }), false);
  assert.equal(core.canSettle(null), false);
});

test('account is shown frozen only on explicit backend confirmation', () => {
  assert.equal(core.isAccountFrozen({ dispatch_success: true, account_frozen: true }), true);
  assert.equal(core.isAccountFrozen({ dispatch_success: true, account_frozen: false }), false);
  assert.equal(core.isAccountFrozen({ status: 'success' }), false);
});

test('payment states are normalised to supported labels', () => {
  assert.equal(core.paymentState('reconciliation_required'), 'Reconciliation required');
  assert.equal(core.paymentState('processing'), 'Processing');
  assert.equal(core.paymentState('unknown-state'), 'Unknown');
});

test('consent upload accepts supported Word and PDF documents only', () => {
  assert.equal(core.isConsentDocumentFile({ name: 'consent.pdf', type: 'application/pdf' }), true);
  assert.equal(core.isConsentDocumentFile({ name: 'consent.docx', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }), true);
  assert.equal(core.isConsentDocumentFile({ name: 'script.exe', type: 'application/octet-stream' }), false);
});

test('payment state labels cover all backend payment outcomes', () => {
  assert.equal(core.paymentState('pending'), 'Pending');
  assert.equal(core.paymentState('processing'), 'Processing');
  assert.equal(core.paymentState('successful'), 'Successful');
  assert.equal(core.paymentState('failed'), 'Failed');
  assert.equal(core.paymentState('reconciliation_required'), 'Reconciliation required');
});

test('frontend permission checks require explicit boolean grants', () => {
  assert.equal(core.hasPermission({ can_review_deletion_requests: true }, 'can_review_deletion_requests'), true);
  assert.equal(core.hasPermission({ can_review_deletion_requests: 'true' }, 'can_review_deletion_requests'), false);
  assert.equal(core.hasPermission({}, 'can_review_deletion_requests'), false);
});

test('consent dispatch requires a valid template, permission and reviewer acknowledgement', () => {
  assert.equal(core.canDispatchConsent({ template_id: 'template-1' }, true, true), true);
  assert.equal(core.canDispatchConsent({ template_id: 'template-1' }, true, false), false);
  assert.equal(core.canDispatchConsent({ template_id: 'template-1' }, false, true), false);
  assert.equal(core.canDispatchConsent({}, true, true), false);
});
