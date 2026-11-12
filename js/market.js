(() => {
  const search = document.getElementById('market-search');
  const grid = document.getElementById('vtu-service-grid');
  const noResults = document.getElementById('vtu-no-results');

  const historyRows = document.getElementById('vtu-history-rows');
  const historyCount = document.getElementById('vtu-history-count');

  function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    })[char]);
  }


  // Expose a safe hand-off point for the backend integration.

  if (!search || !grid || !noResults) {
    console.error('VTU Market: Required market search elements were not found.');
    return;
  }

  const cards = Array.from(grid.querySelectorAll('.vtu-service-card'));

  function filterServices() {
    const query = search.value.trim().toLowerCase();
    let visibleCount = 0;

    cards.forEach(card => {
      const searchableText = (
        (card.dataset.search || '') + ' ' + card.textContent
      ).toLowerCase();

      const matches = searchableText.includes(query);
      card.hidden = !matches;
      if (matches) visibleCount++;
    });

    noResults.hidden = visibleCount !== 0;
  }

  search.addEventListener('input', filterServices);

  if (window.SkyleLightAPI?.getAdminDetails) {
    window.SkyleLightAPI.getAdminDetails()
      .then(data => {
        if (typeof window.setAdminIdentity === 'function') {
          window.setAdminIdentity(data.admin || data.data || data);
        }
      })
      .catch(() => {
        // Keep the market usable if admin details are unavailable.
      });
  }

  filterServices();

  console.info('VTU Market ready:', cards.length, 'service categories.');
})();
