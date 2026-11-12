(function (root, factory) {
  const core = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = core;
  } else {
    root.SkyleLightTransactionCore = core;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const amountFormatter = new Intl.NumberFormat('en-NG', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

  const statusClasses = {
    successful: 'successful',
    pending: 'pending',
    failed: 'failed',
    cancelled: 'cancelled'
  };

  function formatSignedAmount(signedAmount) {
    if (signedAmount === null || signedAmount === undefined || signedAmount === '') return '—';
    const value = Number(signedAmount);
    if (!Number.isFinite(value)) return '—';
    if (value > 0) return '+₦' + amountFormatter.format(value);
    if (value < 0) return '-₦' + amountFormatter.format(Math.abs(value));
    return '₦' + amountFormatter.format(0);
  }

  function statusClass(status) {
    const key = String(status ?? '').trim().toLowerCase();
    return statusClasses[key] || 'unknown';
  }

  function monthLabel(month) {
    const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(String(month || ''));
    if (!match) return String(month || 'Unknown month');
    const date = new Date(Number(match[1]), Number(match[2]) - 1, 1);
    return new Intl.DateTimeFormat('en-NG', {
      month: 'long',
      year: 'numeric'
    }).format(date);
  }

  function formatDateTime(value) {
    const raw = String(value ?? '').trim();
    if (!raw) return '—';
    const match = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(raw);
    if (!match) return raw;
    const date = new Date(
      Number(match[1]),
      Number(match[2]) - 1,
      Number(match[3]),
      Number(match[4]),
      Number(match[5]),
      Number(match[6] || 0)
    );
    if (Number.isNaN(date.getTime())) return raw;
    return new Intl.DateTimeFormat('en-NG', {
      dateStyle: 'medium',
      timeStyle: 'short'
    }).format(date);
  }

  function hasDisplayValue(value) {
    return value !== null &&
      value !== undefined &&
      String(value).trim() !== '';
  }

  function historyOptions({ month, page = 1, perPage = 20, initial = false } = {}) {
    if (initial) return {};
    return {
      month: String(month || ''),
      page: Number(page),
      perPage: Number(perPage)
    };
  }

  function isAirtimeOrData(type) {
    return /\b(airtime|data)\b/i.test(String(type || ''));
  }

  return Object.freeze({
    formatSignedAmount,
    statusClass,
    monthLabel,
    formatDateTime,
    hasDisplayValue,
    historyOptions,
    isAirtimeOrData
  });
});
