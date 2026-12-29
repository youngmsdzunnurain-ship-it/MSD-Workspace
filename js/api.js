(() => {
  const API = {
    dashboard: '/api/admin/dashboard',
    contributions: '/api/contributions',
    systemVariables: '/api/SystemVariables',
    deletedAccounts: '/api/admin/deleted-accounts',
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
