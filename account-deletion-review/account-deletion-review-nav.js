(() => {
  'use strict';
  const link = document.getElementById('accountDeletionReviewNav');
  if (!link || !window.SkyleLightAPI?.getAccountDeletionReviewPermissions) return;
  window.SkyleLightAPI.getAccountDeletionReviewPermissions().then(response => {
    const data = response && response.data && typeof response.data === 'object' ? response.data : (response || {});
    const permissions = data.permissions || data.viewer_permissions || {};
    link.hidden = !(permissions.can_review_deletion_requests === true || permissions.can_review_cfo_settlements === true);
  }).catch(() => { link.hidden = true; });
})();
