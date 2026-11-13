(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.FeedbackSupportAPI = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  const ENDPOINT = '/api/feedback';
  const AUTH_CODES = new Set(['NOT_LOGGED_IN', 'DEVICE_NOT_RECOGNIZED', 'DEVICE_SIGNED_OUT']);

  function createClient(options = {}) {
    const fetchImpl = options.fetchImpl || (typeof fetch === 'function' ? fetch.bind(globalThis) : null);
    const getDeviceId = options.getDeviceId || (() => {
      if (!globalThis.Device || typeof globalThis.Device.getId !== 'function') {
        throw new Error('The SkyleLight device identifier service is unavailable.');
      }
      return globalThis.Device.getId();
    });
    const onUnauthorized = options.onUnauthorized || (() => {
      if (typeof globalThis.SkyleLightAuth?.redirectToSignIn === 'function') {
        globalThis.SkyleLightAuth.redirectToSignIn();
      } else if (typeof window !== 'undefined') {
        // Match the existing Admin Dashboard's authenticated-page redirect.
        window.location.href = '/admin-login';
      }
    });

    async function request(action, payload = {}) {
      if (!fetchImpl) throw new Error('Fetch is not available in this browser.');
      const response = await fetchImpl(ENDPOINT, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'X-Client': 'web'
        },
        body: JSON.stringify({ action, deviceId: getDeviceId(), ...payload })
      });

      let result;
      try {
        result = await response.json();
      } catch {
        const error = response.status >= 500
          ? new Error('The service is temporarily unavailable. Please try again.')
          : new Error('The feedback service returned an invalid response. Please try again.');
        error.code = response.status >= 500 ? 'SERVER_ERROR' : 'INVALID_JSON';
        error.status = response.status;
        throw error;
      }

      const code = result?.code ||
        (typeof result?.error === 'string' ? result.error : result?.error?.code) || null;
      if (response.status === 401 && AUTH_CODES.has(code)) {
        onUnauthorized(code);
        const error = new Error(result?.message || 'Your session has expired. Please sign in again.');
        error.code = code;
        error.status = 401;
        throw error;
      }

      const apiStatus = String(result?.status || '').toLowerCase();
      if (!response.ok || result?.success === false || ['error', 'failed'].includes(apiStatus)) {
        const message = response.status >= 500
          ? 'The service is temporarily unavailable. Please try again.'
          : (result?.message || 'We could not complete that request. Please try again.');
        const error = new Error(message);
        error.code = code || 'REQUEST_FAILED';
        error.status = response.status;
        throw error;
      }
      return result;
    }

    return {
      request,
      feedback: {
        list: params => request('fetch-feedback-list', params),
        details: feedbackId => request('fetch-feedback-details', { feedbackId }),
        updateStatus: (feedbackId, status) => request('update-feedback-status', { feedbackId, status }),
        summary: () => request('fetch-feedback-summary')
      },
      tickets: {
        list: params => request('fetch-ticket-list', params),
        details: ticketReference => request('fetch-ticket-details', { ticketReference }),
        update: (ticketReference, status, responseText) => request('update-ticket-status', {
          ticketReference,
          status,
          ...(responseText === undefined ? {} : { response: responseText })
        }),
        summary: () => request('fetch-ticket-summary')
      }
    };
  }

  return { ENDPOINT, AUTH_CODES, createClient };
});