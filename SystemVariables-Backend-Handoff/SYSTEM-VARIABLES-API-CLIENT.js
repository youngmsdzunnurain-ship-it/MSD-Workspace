/*
 * SYSTEM VARIABLES API CLIENT REFERENCE
 *
 * Reference extracted from the shared js/api.js.
 * This is documentation for backend integration.
 * Do not replace the shared API client with this file.
 */

const API = {
  systemVariables: '/api/SystemVariables'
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
    throw new Error(
      `The API returned a non-JSON response (HTTP ${response.status}).`
    );
  }

  const status = String(result.status || '').toLowerCase();

  if (
    ['error', 'failed', 'failure'].includes(status) ||
    result.success === false ||
    result.ok === false ||
    (!response.ok && status !== 'pending')
  ) {
    throw new Error(
      result.message || result.error ||
      `Request failed (HTTP ${response.status}).`
    );
  }

  return result;
}

const SystemVariablesAPI = {
  getSystemVariables() {
    return post(API.systemVariables, 'get-variables');
  },

  createSystemVariable(type, value, uses) {
    return post(API.systemVariables, 'new-variable', {
      type, value, uses
    });
  },

  editSystemVariable(id, type, value, uses) {
    return post(API.systemVariables, 'edit-variable', {
      id, type, value, uses
    });
  },

  deleteSystemVariable(id) {
    return post(API.systemVariables, 'delete-variable', { id });
  }
};
