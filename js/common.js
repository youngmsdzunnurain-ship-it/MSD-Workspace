(() => {
  const sidebar = document.getElementById('sidebar');
  document.getElementById('menu-toggle')?.addEventListener('click', () => {
    if (!sidebar) return;
    if (window.matchMedia('(max-width: 640px)').matches) {
      sidebar.classList.remove('collapsed');
      sidebar.classList.toggle('open');
    } else {
      sidebar.classList.remove('open');
      sidebar.classList.toggle('collapsed');
    }
  });

  const initials = name => String(name || 'Administrator').trim().split(/\s+/).slice(0, 2).map(part => part[0] || '').join('').toUpperCase() || 'A';
  window.setAdminIdentity = data => {
    if (!data) return;
    // The contributions page uses the shareholder profile as its identity.
    // Do not let the generic admin identity overwrite its avatar or name.
    if (
      document.body?.dataset.page === 'contributions' &&
      typeof window.syncShareholderAvatar === 'function'
    ) {
      window.syncShareholderAvatar();
      return;
    }

    const name = data.name || data.admin_name || data.full_name;
    if (name) {
      const label = document.getElementById('admin-name');
      const avatar = document.getElementById('admin-avatar');
      if (label) label.textContent = name;
      if (avatar) avatar.textContent = initials(name);
    }
  };

  window.showNotice = (id, message, kind = '') => {
    const node = document.getElementById(id);
    if (!node) return;
    node.className = `notice ${kind}`.trim();
    node.replaceChildren();
    const icon = document.createElement('i');
    icon.className = kind === 'error' ? 'fa-solid fa-circle-exclamation' : kind === 'success' ? 'fa-solid fa-circle-check' : 'fa-solid fa-circle-info';
    const text = document.createElement('span');
    text.textContent = message;
    node.append(icon, text);
  };

  window.exportTableCSV = (tableId, filename) => {
    const table = document.getElementById(tableId);
    if (!table) return;
    const rows = [...table.querySelectorAll('tr')].map(row => [...row.querySelectorAll('th,td')].map(cell => {
      const text = cell.innerText.trim().replace(/\s+/g, ' ');
      return `"${text.replace(/"/g, '""')}"`;
    }).join(','));
    const blob = new Blob([rows.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  };
})();
