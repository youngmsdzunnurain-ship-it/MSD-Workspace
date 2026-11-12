(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const body = $('variables-body');
  const count = $('variable-count');
  const notice = $('notice');
  const modal = $('variable-modal');
  const form = $('variable-form');
  const saveButton = $('save-variable');
  const deleteModal = $('delete-modal');
  const deleteButton = $('confirm-delete');

  let variables = [];
  let editingId = null;
  let deletingId = null;
  let noticeTimer = null;

  function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    })[char]);
  }

  function showNotice(message, kind = 'success') {
    clearTimeout(noticeTimer);
    notice.textContent = message;
    notice.className = `notice ${kind}`;
    notice.hidden = false;
    noticeTimer = setTimeout(() => {
      notice.hidden = true;
    }, 5000);
  }

  function checkResponse(result) {
    const status = String(result?.status || '').toLowerCase();

    if (
      result?.success === false ||
      ['error', 'failed', 'failure'].includes(status)
    ) {
      throw new Error(
        result.message || result.error || 'The request failed.'
      );
    }

    return result;
  }

  function extractRows(result) {
    checkResponse(result);

    const candidates = [
      result?.variables,
      result?.data?.variables,
      result?.data?.records,
      result?.data?.results,
      result?.data,
      result?.records,
      result?.results
    ];

    if (Array.isArray(result)) return result;

    const rows = candidates.find(Array.isArray);

    if (!rows) {
      throw new Error(
        result?.message ||
        'Unexpected API response. The variables list was not found.'
      );
    }

    return rows;
  }

  function renderRows() {
    count.textContent =
      `${variables.length} variable${variables.length === 1 ? '' : 's'}`;

    if (variables.length === 0) {
      body.innerHTML = `
        <tr>
          <td colspan="5" class="empty">
            No system variables found. Select “New Variable” to add one.
          </td>
        </tr>`;
      return;
    }

    body.innerHTML = variables.map((item, index) => `
      <tr>
        <td>${index + 1}</td>
        <td>${escapeHTML(item.type)}</td>
        <td>${escapeHTML(item.value)}</td>
        <td>${escapeHTML(item.uses)}</td>
        <td>
          <div class="row-actions">
            <button
              class="icon-button"
              type="button"
              data-edit="${escapeHTML(item.id)}"
              aria-label="Edit ${escapeHTML(item.type)}"
              title="Edit variable">✎</button>
            <button
              class="icon-button delete"
              type="button"
              data-delete="${escapeHTML(item.id)}"
              aria-label="Delete ${escapeHTML(item.type)}"
              title="Delete variable">⌫</button>
          </div>
        </td>
      </tr>
    `).join('');
  }

  async function loadVariables() {
    const refresh = $('refresh-variables');
    refresh.disabled = true;
    count.textContent = 'Loading variables…';
    body.innerHTML = `
      <tr><td colspan="5" class="empty">Loading variables…</td></tr>`;

    try {
      const result = await window.SkyleLightAPI.getSystemVariables();
      variables = extractRows(result);
      renderRows();
    } catch (error) {
      variables = [];
      count.textContent = 'Unable to load variables';
      body.innerHTML = `
        <tr>
          <td colspan="5" class="empty">
            Could not load variables. Select Refresh to try again.
          </td>
        </tr>`;
      showNotice(error.message || 'Unable to load variables.', 'error');
    } finally {
      refresh.disabled = false;
    }
  }

  function openModal(item = null) {
    editingId = item ? item.id : null;
    form.reset();

    $('modal-title').textContent =
      item ? 'Edit Variable' : 'New Variable';

    $('modal-description').textContent = item
      ? 'Update the configuration details below.'
      : 'Enter the details for your new system variable.';

    $('modal-icon').textContent = item ? '✎' : '＋';
    saveButton.textContent = item ? 'Save Changes' : 'Create Variable';

    if (item) {
      form.elements.namedItem('type').value = item.type ?? '';
      form.elements.namedItem('value').value = item.value ?? '';
      form.elements.namedItem('uses').value = item.uses ?? '';
    }

    modal.hidden = false;

    requestAnimationFrame(() => {
      modal.classList.add('open');
      $('variable-type').focus();
    });
  }

  function closeModal() {
    modal.classList.remove('open');

    setTimeout(() => {
      modal.hidden = true;
    }, 220);
  }

  function openDelete(item) {
    deletingId = item.id;
    $('delete-target').textContent =
      `${item.type} — ${item.value}`;

    deleteModal.hidden = false;

    requestAnimationFrame(() => {
      deleteModal.classList.add('open');
      deleteButton.focus();
    });
  }

  function closeDelete() {
    deleteModal.classList.remove('open');

    setTimeout(() => {
      deleteModal.hidden = true;
    }, 220);

    deletingId = null;
  }

  $('add-variable').addEventListener('click', () => openModal());
  $('refresh-variables').addEventListener('click', loadVariables);

  document.querySelectorAll('[data-close]').forEach(button => {
    button.addEventListener('click', closeModal);
  });

  document.querySelectorAll('[data-delete-close]').forEach(button => {
    button.addEventListener('click', closeDelete);
  });

  modal.addEventListener('click', event => {
    if (event.target === modal) closeModal();
  });

  deleteModal.addEventListener('click', event => {
    if (event.target === deleteModal) closeDelete();
  });

  body.addEventListener('click', event => {
    const editButton = event.target.closest('[data-edit]');
    const removeButton = event.target.closest('[data-delete]');

    if (editButton) {
      const item = variables.find(
        row => String(row.id) === editButton.dataset.edit
      );
      if (item) openModal(item);
      return;
    }

    if (removeButton) {
      const item = variables.find(
        row => String(row.id) === removeButton.dataset.delete
      );
      if (item) openDelete(item);
    }
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!form.reportValidity()) return;

    const type = form.elements.namedItem('type').value.trim();
    const value = form.elements.namedItem('value').value.trim();
    const uses = form.elements.namedItem('uses').value.trim();

    if (!type || !value || !uses) {
      showNotice('Please complete all three fields.', 'error');
      return;
    }

    const isEditing = editingId !== null;
    const id = editingId;

    saveButton.disabled = true;
    saveButton.textContent = 'Saving…';

    try {
      const result = isEditing
        ? await window.SkyleLightAPI.editSystemVariable(
            id, type, value, uses
          )
        : await window.SkyleLightAPI.createSystemVariable(
            type, value, uses
          );

      checkResponse(result);
      closeModal();
      showNotice(
        result.message ||
        (isEditing ? 'Variable updated.' : 'Variable created.')
      );

      await loadVariables();
    } catch (error) {
      showNotice(error.message || 'Could not save variable.', 'error');
    } finally {
      saveButton.disabled = false;
      saveButton.textContent = isEditing
        ? 'Save Changes'
        : 'Create Variable';
    }
  });

  deleteButton.addEventListener('click', async () => {
    if (deletingId === null) return;

    const id = deletingId;
    deleteButton.disabled = true;
    deleteButton.textContent = 'Deleting…';

    try {
      const result =
        await window.SkyleLightAPI.deleteSystemVariable(id);

      checkResponse(result);
      closeDelete();
      showNotice(result.message || 'Variable deleted.');

      await loadVariables();
    } catch (error) {
      showNotice(error.message || 'Could not delete variable.', 'error');
    } finally {
      deleteButton.disabled = false;
      deleteButton.textContent = 'Delete Variable';
    }
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      if (!modal.hidden) closeModal();
      if (!deleteModal.hidden) closeDelete();
    }
  });

  loadVariables();
})();
