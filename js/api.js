(() => {
  const API = {
    dashboard: '/api/admin/dashboard',
    contributions: '/api/contributions',
    systemVariables: '/api/SystemVariables',
    transactions: '/api/transactions',
    market: null
  };

  async function post(url, action, extra = {}, options = {}) {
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
      const error = new Error(
        'The API returned a non-JSON response (HTTP ' + response.status + ').'
      );
      error.httpStatus = response.status;
      error.code = 'NON_JSON_RESPONSE';
      throw error;
    }

    if (!result || typeof result !== 'object' || Array.isArray(result)) {
      const error = new Error('The server returned an invalid response.');
      error.httpStatus = response.status;
      error.code = 'INVALID_RESPONSE';
      throw error;
    }

    const status = String(result.status || '').toLowerCase();
    const applicationFailed =
      ['error', 'failed', 'failure'].includes(status) ||
      result.success === false ||
      result.ok === false;

    const failed = options.strictSuccess
      ? result.status !== 'success' || !response.ok
      : applicationFailed || (!response.ok && status !== 'pending');

    if (failed) {
      const error = new Error(
        result.message || result.error ||
        ('Request failed (HTTP ' + response.status + ').')
      );
      error.httpStatus = response.status;
      error.code = result.error || '';
      error.response = result;
      throw error;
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

    createSystemVariable(type, value, uses) {
      return post(API.systemVariables, 'new-variable', { type, value, uses });
    },

    editSystemVariable(id, type, value, uses) {
      return post(API.systemVariables, 'edit-variable', { id, type, value, uses });
    },

    deleteSystemVariable(id) {
      return post(API.systemVariables, 'delete-variable', { id });
    },

    fetchTransactions(options = {}) {
      const extra = window.SkyleLightTransactionCore
        ? window.SkyleLightTransactionCore.historyOptions(options)
        : (options.initial ? {} : {
          month: options.month,
          page: options.page || 1,
          perPage: options.perPage || 20
        });

      return post(API.transactions, 'fetch-transactions', extra, {
        strictSuccess: true
      });
    },

    getTransactionDetails(reference) {
      return post(API.transactions, 'fetch-transaction-details', {
        reference
      }, {
        strictSuccess: true
      });
    },

    getRecords(section) {
      const endpoint = API[section];
      if (!endpoint) {
        throw new Error(section + ' API endpoint has not been confirmed.');
      }
      if (section === 'contributions') {
        return this.getContributionData();
      }
      return post(endpoint, 'fetch-records');
    }
  };
})();
