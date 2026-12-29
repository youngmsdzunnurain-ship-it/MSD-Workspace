(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.SkyleLightDeletionCore = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  function maskSensitive(value, allowed) {
    if (value === null || value === undefined || value === '') return '—';
    const raw = String(value);
    if (allowed) return raw;
    const visible = raw.slice(-4);
    const hiddenLength = Math.max(4, raw.length - visible.length);
    return '•'.repeat(hiddenLength) + visible;
  }

  function canDispatchConsent(template, permitted, reviewed) {
    return !!template && !!(template.template_id || template.id) && permitted === true && reviewed === true;
  }

  function canSettle(settlement) {
    return !!settlement && settlement.can_settle === true;
  }

  function isAccountFrozen(dispatchResult) {
    return !!dispatchResult &&
      dispatchResult.dispatch_success === true &&
      dispatchResult.account_frozen === true;
  }

  function paymentState(value) {
    const key = String(value || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
    const states = {
      pending: 'Pending',
      processing: 'Processing',
      successful: 'Successful',
      success: 'Successful',
      failed: 'Failed',
      failure: 'Failed',
      reconciliation_required: 'Reconciliation required'
    };
    return states[key] || 'Unknown';
  }

  function isConsentDocumentFile(file) {
    if (!file || typeof file.name !== 'string') return false;
    const name = file.name.toLowerCase();
    const mime = String(file.type || '').toLowerCase();
    return name.endsWith('.pdf') ||
      name.endsWith('.doc') ||
      name.endsWith('.docx') ||
      mime === 'application/pdf' ||
      mime === 'application/msword' ||
      mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  }

  function hasPermission(permissions, key) {
    return !!permissions && permissions[key] === true;
  }

  return Object.freeze({
    maskSensitive,
    canSettle,
    canDispatchConsent,
    isAccountFrozen,
    paymentState,
    isConsentDocumentFile,
    hasPermission
  });
});
