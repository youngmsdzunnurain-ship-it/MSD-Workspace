/* Standalone SkyleLight device identifier helper for the Feedback & Support preview. */
(function (root) {
  'use strict';
  const KEY = 'skylelight_device_id';
  function createId() {
    if (root.crypto && typeof root.crypto.randomUUID === 'function') return root.crypto.randomUUID();
    return 'dev-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }
  root.Device = root.Device || {
    getId() {
      let id = null;
      try { id = root.localStorage.getItem(KEY); } catch (_) {}
      if (!id) {
        id = createId();
        try { root.localStorage.setItem(KEY, id); } catch (_) {}
      }
      return id;
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
