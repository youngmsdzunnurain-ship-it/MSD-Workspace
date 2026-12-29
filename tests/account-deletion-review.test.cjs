'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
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



test('review pages preserve the approved Deleted Accounts watermark and page canvas', () => {
  const css = fs.readFileSync(path.join(__dirname, '../account-deletion-review/account-deletion-review.css'), 'utf8');
  assert.match(css, /background-size:\s*min\(78vw,\s*1050px\)\s*auto/);
  assert.match(css, /opacity:\s*\.10/);
  assert.match(css, /background-color:\s*rgba\(244,\s*248,\s*250,\s*\.68\)/);
  assert.doesNotMatch(css, /body::before\s*\{[^}]*opacity:\s*\.045/s);
});

test('review sidebar follows the approved mobile drawer breakpoint and controls', () => {
  const css = fs.readFileSync(path.join(__dirname, '../account-deletion-review/account-deletion-review.css'), 'utf8');
  const js = fs.readFileSync(path.join(__dirname, '../account-deletion-review/account-deletion-review.js'), 'utf8');
  assert.match(css, /@media\s*\(max-width:\s*1024px\)[\s\S]*?\.sidebar\s*\{\s*transform:\s*translateX\(-100%\)/);
  assert.match(css, /\.sidebar\.is-open\s*\{\s*transform:\s*translateX\(0\)/);
  assert.ok(js.includes("$('sidebarToggle')"));
  assert.ok(js.includes("$('sidebarClose')"));
  assert.ok(js.includes("$('sidebarScrim')"));
  assert.match(js, /addEventListener\('keydown'/);
});


test('request overview uses clear reviewer-facing language', () => {
  const html = fs.readFileSync(path.join(__dirname, '../account-deletion-review/index.html'), 'utf8');
  assert.match(html, /Cases available for review/);
  assert.match(html, /Minimum 30-day period/);
  assert.match(html, /Available to authorised privacy reviewers/);
  assert.doesNotMatch(html, /Returned by backend|Eligibility is backend determined|Role and permission checked|Backend source/);
});

test('review pages include complete private admin metadata', () => {
  for (const file of ['index.html', 'request.html', 'settlement.html']) {
    const html = fs.readFileSync(path.join(__dirname, '../account-deletion-review', file), 'utf8');
    assert.match(html, /<meta name="description"/);
    assert.match(html, /<meta name="robots" content="noindex,nofollow"/);
    assert.match(html, /<meta name="viewport"/);
    assert.match(html, /<meta name="theme-color"/);
  }
});

test('review stylesheet has no escaped newline text that invalidates CSS rules', () => {
  const css = fs.readFileSync(path.join(__dirname, '../account-deletion-review/account-deletion-review.css'), 'utf8');
  assert.doesNotMatch(css, /\\n/);
  assert.match(css, /\.review-main\s*\{\s*background-color:\s*rgba\(244,\s*248,\s*250,\s*\.68\)/);
});

test('API client exposes every requested review workflow operation', () => {
  const api = fs.readFileSync(path.join(__dirname, '../js/api.js'), 'utf8');
  for (const method of [
    'getAccountDeletionReviewPermissions', 'getEligibleDeletionRequests',
    'getDeletionFirstReview', 'getDeletionConsentTemplate',
    'dispatchDeletionConsent', 'getDeletionConsentDocuments',
    'uploadDeletionConsentDocument', 'getCfoSettlementReview',
    'settleDeletionRequest'
  ]) assert.ok(api.includes(method), method + ' is missing from the shared API client');
});


test('failed consent-history retrieval is not presented as an empty history', () => {
  const js = fs.readFileSync(path.join(__dirname, '../account-deletion-review/account-deletion-review.js'), 'utf8');
  assert.match(js, /Document history unavailable/);
  assert.doesNotMatch(js, /else renderDocuments\(\{records:\[\]\}\)/);
});

test('changing the selected consent file resets its upload idempotency key', () => {
  const js = fs.readFileSync(path.join(__dirname, '../account-deletion-review/account-deletion-review.js'), 'utf8');
  assert.match(js, /uploadFingerprint/);
  assert.match(js, /state\.uploadKey\s*=\s*''/);
});
