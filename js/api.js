(() => {
  const API = {
    dashboard: '/api/admin/dashboard',
    contributions: '/api/contributions',
    systemVariables: '/api/SystemVariables',
    deletedAccounts: '/api/admin/deleted-accounts',
    accountDeletionReview: '/api/admin/account-deletion-review',
    market: null
  };

  async function post(url, action, extra = {}) {
    const response = await fetch(url, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'X-Client': 'web'
      },
      body: JSON.stringify({
        action,
        deviceId: window.Device.getId(),
        ...extra
      })
    });

    const raw = await response.text();
    let result;

    try {
      result = JSON.parse(raw);
    } catch {
      throw new Error(`The API returned a non-JSON response (HTTP ${response.status}).`);
    }

    const status = String(result.status || '').toLowerCase();
    const applicationFailed =
      ['error', 'failed', 'failure'].includes(status) ||
      result.success === false ||
      result.ok === false;

    if (applicationFailed || (!response.ok && status !== 'pending')) {
      throw new Error(
        result.message || result.error ||
        `Request failed (HTTP ${response.status}).`
      );
    }

    return result;
  }

  window.SkyleLightAPI = {
    endpoints: API,

    getAdminDetails() {
      return post(API.dashboard, 'fetch-admin-details');
    },

    getContributionData(page = 1, limit = 10) {
      return post(API.contributions, 'get-contribution-data', { page, limit });
    },

    prepareContribution(amount) {
      return post(API.contributions, 'prepare-contribution', { amount });
    },

    submitContribution(amount, idempotency_key) {
      return post(API.contributions, 'submit-contribution', {
        amount,
        idempotency_key
      });
    },

    getSystemVariables() {
      return post(API.systemVariables, 'get-variables');
    },

    getDeletedAccountRecords(type, page = 1, limit = 1000) {
      const action = type === 'customer'
        ? 'fetch-deleted-customer-records'
        : 'fetch-deleted-admin-records';
      return post(API.deletedAccounts, action, { page, limit });
    },

    getDeletedAccountAudit(type, id) {
      const action = type === 'customer'
        ? 'fetch-customer-deletion-audit'
        : 'fetch-admin-deletion-audit';
      return post(API.deletedAccounts, action, { id });
    },

    getAccountDeletionReviewPermissions() {
      return post(API.accountDeletionReview, 'fetch-review-permissions');
    },

    getEligibleDeletionRequests(page = 1, limit = 25) {
      return post(API.accountDeletionReview, 'fetch-eligible-deletion-requests', { page, limit });
    },

    getDeletionFirstReview(requestId) {
      return post(API.accountDeletionReview, 'fetch-deletion-first-review', { request_id: requestId });
    },

    getDeletionConsentTemplate(requestId) {
      return post(API.accountDeletionReview, 'fetch-deletion-consent-template', { request_id: requestId });
    },

    dispatchDeletionConsent(requestId, templateId, templateVersion, idempotencyKey) {
      return post(API.accountDeletionReview, 'dispatch-deletion-consent', {
        request_id: requestId,
        template_id: templateId,
        template_version: templateVersion,
        idempotency_key: idempotencyKey
      });
    },

    getDeletionConsentDocuments(requestId) {
      return post(API.accountDeletionReview, 'fetch-deletion-consent-documents', { request_id: requestId });
    },

    uploadDeletionConsentDocument(requestId, file, idempotencyKey, onProgress) {
      return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        const form = new FormData();
        form.append('action', 'upload-deletion-consent-document');
        form.append('deviceId', window.Device.getId());
        form.append('request_id', requestId);
        form.append('document', file);
        form.append('idempotency_key', idempotencyKey);
        xhr.open('POST', API.accountDeletionReview, true);
        xhr.withCredentials = true;
        xhr.setRequestHeader('Accept', 'application/json');
        xhr.setRequestHeader('X-Client', 'web');
        xhr.setRequestHeader('Idempotency-Key', idempotencyKey);
        xhr.upload.addEventListener('progress', event => {
          if (event.lengthComputable && typeof onProgress === 'function') {
            onProgress(Math.round((event.loaded / event.total) * 100));
          }
        });
        xhr.addEventListener('load', () => {
          let result;
          try { result = JSON.parse(xhr.responseText); }
          catch (_) { reject(new Error('The API returned a non-JSON upload response (HTTP ' + xhr.status + ').')); return; }
          const status = String(result.status || '').toLowerCase();
          if (!xhr.status || xhr.status >= 400 || ['error', 'failed', 'failure'].includes(status) || result.success === false || result.ok === false) {
            reject(new Error(result.message || result.error || 'Document upload failed (HTTP ' + xhr.status + ').'));
            return;
          }
          resolve(result);
        });
        xhr.addEventListener('error', () => reject(new Error('Network error while uploading the consent document.')));
        xhr.addEventListener('abort', () => reject(new Error('Consent document upload was cancelled.')));
        xhr.send(form);
      });
    },

    getCfoSettlementReview(requestId) {
      return post(API.accountDeletionReview, 'fetch-cfo-settlement-review', { request_id: requestId });
    },

    settleDeletionRequest(requestId, secretKey, idempotencyKey) {
      return post(API.accountDeletionReview, 'settle-deletion-request', {
        request_id: requestId,
        secret_key: secretKey,
        idempotency_key: idempotencyKey
      });
    },

    createSystemVariable(type, value, uses) {
      return post(API.systemVariables, 'new-variable', { type, value, uses });
    },

    editSystemVariable(id, type, value, uses) {
      return post(API.systemVariables, 'edit-variable', { id, type, value, uses });
    },

    deleteSystemVariable(id) {
      return post(API.systemVariables, 'delete-variable', { id });
    },

    getRecords(section) {
      const endpoint = API[section];
      if (!endpoint) {
        throw new Error(`${section} API endpoint has not been confirmed.`);
      }
      if (section === 'contributions') {
        return this.getContributionData();
      }
      return post(endpoint, 'fetch-records');
    }
  };
})();
