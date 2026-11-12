(() => {
  'use strict';

  const $ = (selector) => document.querySelector(selector);
  let currency = 'NGN';
  let shareholderName = 'Shareholder';
  let adminDisplayName = 'Administrator';
  let adminProfileUrl = '';
  let historyItems = [];
  let submission = null;
  let isLoading = false;
  let isSubmitting = false;

  const money = (amount) => {
    const value = Number(amount);
    if (!Number.isFinite(value)) return '—';

    try {
      return new Intl.NumberFormat('en-NG', {
        style: 'currency',
        currency,
        maximumFractionDigits: 2
      }).format(value);
    } catch {
      return `${currency} ${value.toLocaleString()}`;
    }
  };

  const safe = (value) => String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char]);

  const dateText = (value) => {
    if (!value) return '—';
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? String(value)
      : date.toLocaleDateString('en-GB', {
          day: '2-digit', month: 'short', year: 'numeric'
        });
  };

  const statusInfo = (value) => {
    const status = String(value || 'pending').toLowerCase();

    if (['success', 'successful', 'completed', 'paid'].includes(status)) {
      return { label: 'Successful', css: 'success' };
    }
    if (['failed', 'failure', 'error'].includes(status)) {
      return { label: 'Failed', css: 'failed' };
    }
    if (['cancelled', 'canceled'].includes(status)) {
      return { label: 'Cancelled', css: 'cancelled' };
    }
    return { label: 'Pending', css: 'pending' };
  };

  function showMessage(message, kind = 'info') {
    const notice = $('#contribution-notice');
    if (!notice) return;

    notice.className = `notice ${kind}`;
    notice.replaceChildren();

    const icon = document.createElement('i');
    icon.className = kind === 'error'
      ? 'fa-solid fa-circle-exclamation'
      : kind === 'success'
        ? 'fa-solid fa-circle-check'
        : 'fa-solid fa-circle-info';

    const text = document.createElement('span');
    text.textContent = message;

    notice.append(icon, text);
    notice.hidden = false;
  }

  function setButtonBusy(button, busy, busyText, normalText) {
    if (!button) return;
    button.disabled = busy;
    button.setAttribute('aria-busy', String(busy));
    button.innerHTML = busy
      ? `<i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> ${busyText}`
      : normalText;
  }

  function syncShareholderAvatar() {
    const avatar = $('#admin-avatar');
    if (!avatar) return;

    const initials = adminDisplayName
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map(part => part.charAt(0))
      .join('')
      .toUpperCase() || 'A';

    avatar.replaceChildren();

    if (!adminProfileUrl) {
      avatar.textContent = initials;
      return;
    }

    const image = document.createElement('img');
    image.src = adminProfileUrl;
    image.alt = `${adminDisplayName} profile photo`;
    image.className = 'admin-avatar-photo';
    image.onerror = () => {
      image.remove();
      avatar.textContent = initials;
    };
    avatar.appendChild(image);
  }

  async function loadAdminAvatar() {
    syncShareholderAvatar();

    if (!window.SkyleLightAPI?.getAdminDetails) return;

    try {
      const response = await window.SkyleLightAPI.getAdminDetails();
      const admin = response?.admin || response?.data || response;

      if (!admin || response?.success === false) return;

      const name = admin.name || admin.admin_name || admin.full_name;
      const photo = admin.profile_url || admin.avatar_url ||
        admin.profile_image;

      if (name) adminDisplayName = String(name).trim();
      adminProfileUrl = typeof photo === 'string' ? photo.trim() : '';

      syncShareholderAvatar();
    } catch (error) {
      console.warn('Could not load administrator profile photo.', error);
      syncShareholderAvatar();
    }
  }

  window.syncShareholderAvatar = syncShareholderAvatar;

  function renderProfile(profile = {}) {
    shareholderName =
      profile.name || profile.full_name || profile.shareholder_name || 'Shareholder';

    $('#shareholder-heading').textContent = shareholderName;
    $('#shareholder-role').textContent =
      profile.role || 'Shareholder account';

    const sharesOwned = profile.shares;
    const ownershipPercent = profile.share_percent;
    const shareValue = profile.share_value;

    $('#shareholder-shares').textContent =
      `Shares owned: ${sharesOwned == null || sharesOwned === '' ? '—' : Number(sharesOwned).toLocaleString()}`;

    $('#shareholder-percent').textContent =
      `Ownership: ${ownershipPercent == null || ownershipPercent === '' ? '—' : `${ownershipPercent}%`}`;

    $('#shareholder-value').textContent =
      `Share value: ${shareValue == null || shareValue === '' ? '—' : money(shareValue)} ` +
      `${profile.share_currency || currency}`;



    $('#contribution-currency').textContent = currency;

    const photo = $('#shareholder-photo');
    const initials = $('#shareholder-initials');
    const displayPhoto = profile.photo;

    if (displayPhoto) {
      photo.src = displayPhoto;
      photo.hidden = false;
      initials.hidden = true;
      photo.onerror = () => {
        photo.hidden = true;
        initials.hidden = false;
      };
    } else {
      photo.removeAttribute('src');
      photo.hidden = true;
      initials.hidden = false;
    }

    initials.textContent = shareholderName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map(part => part.charAt(0))
      .join('')
      .toUpperCase() || 'SH';

    // Sync the top avatar after the profile photo and initials are ready.
    syncShareholderAvatar();
  }

  function renderSummary(summary = {}) {
    $('#total-contributions').textContent =
      money(summary.total_contributed ?? 0);

    $('#pending-contributions').textContent =
      money(summary.pending ?? 0);

    const last = summary.last_contribution;

    if (last && typeof last === 'object') {
      $('#last-contribution').textContent = money(last.amount);
      $('#last-contribution-date').textContent =
        dateText(last.date || last.created_at);
    } else if (last != null && last !== '') {
      $('#last-contribution').textContent = money(last);
      $('#last-contribution-date').textContent = 'Latest contribution';
    } else {
      $('#last-contribution').textContent = '—';
      $('#last-contribution-date').textContent = 'No recent contribution';
    }
  }


  function renderContributionCharts(items) {
    const trend = document.getElementById('contribution-trend-chart');
    const statusChart = document.getElementById('contribution-status-chart');
    const legend = document.getElementById('contribution-status-legend');
    if (!trend || !statusChart || !legend) return;

    const records = Array.isArray(items) ? items : [];
    const statusOf = item => {
      const value = String(item.status || '').toLowerCase();
      if (['successful', 'success', 'completed', 'paid'].includes(value)) return 'successful';
      if (['failed', 'failure', 'error'].includes(value)) return 'failed';
      if (['cancelled', 'canceled'].includes(value)) return 'cancelled';
      return 'pending';
    };

    const validDate = item => {
      const raw = item.date || item.created_at;
      if (!raw) return null;
      const date = new Date(raw);
      return Number.isNaN(date.getTime()) ? null : date;
    };

    if (!records.length) {
      trend.innerHTML = '<div class="chart-empty-state"><span class="chart-empty-icon"><i class="fa-solid fa-chart-column"></i></span><strong>No contribution trends yet</strong><p>Your monthly chart will appear when contribution records are available.</p></div>';
      statusChart.innerHTML = '<div class="donut-empty"><span class="donut-empty-number">0</span><span>records</span></div>';
      legend.innerHTML = '<p class="chart-empty">No transaction statuses to display yet.</p>';
      return;
    }

    const now = new Date();
    const months = [];
    for (let offset = 5; offset >= 0; offset--) {
      const date = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      months.push({
        key: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`,
        label: date.toLocaleDateString('en', { month: 'short' }),
        total: 0
      });
    }

    records.forEach(item => {
      if (statusOf(item) !== 'successful') return;
      const date = validDate(item);
      const amount = Number(item.amount);
      if (!date || !Number.isFinite(amount) || amount < 0) return;
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      const month = months.find(entry => entry.key === key);
      if (month) month.total += amount;
    });

    const max = Math.max(...months.map(month => month.total), 0);
    if (max === 0) {
      trend.innerHTML = '<div class="chart-empty-state"><span class="chart-empty-icon"><i class="fa-solid fa-chart-column"></i></span><strong>No successful contributions in this period</strong><p>Monthly bars will appear when successful records are available for the last six months.</p></div>';
    } else {
      trend.innerHTML = `<div class="bar-chart">${months.map(month => {
        const height = month.total > 0 ? Math.max(7, month.total / max * 100) : 4;
        const ratio = max > 0 ? month.total / max : 0;
        const colour = month.total <= 0 ? 'zero' : ratio >= 0.7 ? 'high' : ratio >= 0.35 ? 'medium' : 'low';
        return `<div class="bar-column"><div class="bar-value">${month.total > 0 ? safe(money(month.total)) : ''}</div><div class="bar-track"><div class="bar-fill bar-fill--${colour}" style="height:${height}%" title="${safe(month.label)}: ${safe(money(month.total))}"></div></div><span class="bar-month">${safe(month.label)}</span></div>`;
      }).join('')}</div><div class="chart-footnote"><span><i></i> Successful contributions</span><span>Last 6 months</span></div>`;
    }

    const counts = { successful: 0, pending: 0, failed: 0, cancelled: 0 };
    records.forEach(item => counts[statusOf(item)]++);
    const entries = [
      { key: 'successful', label: 'Successful', color: '#16834b' },
      { key: 'pending', label: 'Pending', color: '#d99116' },
      { key: 'failed', label: 'Failed', color: '#d64545' },
      { key: 'cancelled', label: 'Cancelled', color: '#8491a5' }
    ].filter(entry => counts[entry.key] > 0);

    const total = entries.reduce((sum, entry) => sum + counts[entry.key], 0);
    let position = 0;
    const stops = entries.map(entry => {
      const start = position;
      position += counts[entry.key] / total * 100;
      return `${entry.color} ${start}% ${position}%`;
    });
    const gradient = stops.length ? `conic-gradient(${stops.join(', ')})` : '#e8edf5';

    statusChart.innerHTML = `<div class="donut-wrap"><div class="donut-graphic" style="background:${gradient}"><div class="donut-hole"><strong>${total}</strong><span>records</span></div></div></div>`;
    legend.innerHTML = entries.map(entry => {
      const percent = Math.round(counts[entry.key] / total * 100);
      return `<div class="legend-row"><span class="legend-name"><i style="background:${entry.color}"></i>${entry.label}</span><strong>${counts[entry.key]} <small>${percent}%</small></strong></div>`;
    }).join('');
  }

  function renderHistory(items = []) {
    historyItems = Array.isArray(items) ? items : [];
    renderContributionCharts(historyItems);

    const query = ($('#contribution-search')?.value || '')
      .trim()
      .toLowerCase();

    const filtered = historyItems.filter(item =>
      [
        item.date,
        item.reference,
        item.amount,
        statusInfo(item.status).label
      ].some(value => String(value ?? '').toLowerCase().includes(query))
    );

    const body = $('#contribution-rows');

    if (!filtered.length) {
      const message = historyItems.length
        ? 'No contributions match your search.'
        : 'No contributions yet. Make your first contribution above.';

      body.innerHTML =
        `<tr><td colspan="4" class="empty-state">${safe(message)}</td></tr>`;

      $('#contribution-count').textContent = historyItems.length
        ? 'No matching records'
        : 'No contributions recorded';

      return;
    }

    body.innerHTML = filtered.map(item => {
      const status = statusInfo(item.status);

      return `<tr>
        <td data-label="Date">${safe(dateText(item.date || item.created_at))}</td>
        <td data-label="Reference">${safe(item.reference || '—')}</td>
        <td data-label="Amount">${safe(money(item.amount))}</td>
        <td data-label="Status">
          <span class="status-badge ${safe(status.css)}">${safe(status.label)}</span>
        </td>
      </tr>`;
    }).join('');

    $('#contribution-count').textContent =
      `${filtered.length} record${filtered.length === 1 ? '' : 's'}`;
  }


  async function loadContributions() {
    if (isLoading) return;
    isLoading = true;

    setButtonBusy(
      $('#refresh-contributions'), true, 'Refreshing…',
      '<i class="fa-solid fa-rotate"></i> Refresh'
    );

    showMessage('Loading your contribution information…');

    try {
      const response = await window.SkyleLightAPI.getContributionData(1, 50);

      if (!response || response.status !== 'success') {
        throw new Error(response?.message || 'Unable to load contribution information.');
      }

      const data = response.data || {};
      const profile = data.shareholder || {};
      const summary = data.summary || {};
      const history = data.history || {};

      currency = profile.currency || currency;
      renderProfile(profile);
      renderSummary(summary);
      renderHistory(history.items || []);

      showMessage(
        data.has_contributions === false
          ? 'Your account is ready. You have not made any contributions yet.'
          : 'Contribution information loaded successfully.',
        'success'
      );


    } catch (error) {
      renderSummary({});
      renderHistory([]);
      showMessage(
        error.message || 'Could not load contribution information. Please try again.',
        'error'
      );


      if (!historyItems.length) {
        $('#contribution-rows').innerHTML =
          '<tr><td colspan="4" class="empty-state">Unable to load history. Please refresh and try again.</td></tr>';
        $('#contribution-count').textContent = 'History unavailable';
      }
    } finally {
      isLoading = false;
      setButtonBusy(
        $('#refresh-contributions'), false, '',
        '<i class="fa-solid fa-rotate"></i> Refresh'
      );
    }
  }

  function validateAmount() {
    const input = $('#contribution-amount');
    const error = $('#amount-error');
    const amount = Number(input.value);

    if (!input.value.trim() || !Number.isFinite(amount) || amount <= 0) {
      error.textContent = 'Enter a valid amount greater than zero.';
      input.setAttribute('aria-invalid', 'true');
      return null;
    }

    if (!Number.isFinite(Math.round(amount * 100) / 100)) {
      error.textContent = 'Enter a valid amount.';
      input.setAttribute('aria-invalid', 'true');
      return null;
    }

    error.textContent = '';
    input.removeAttribute('aria-invalid');
    return Math.round(amount * 100) / 100;
  }

  function createIdempotencyKey() {
    if (window.crypto?.randomUUID) {
      return window.crypto.randomUUID().replace(/-/g, '');
    }

    const bytes = new Uint8Array(24);
    window.crypto.getRandomValues(bytes);

    return Array.from(bytes, byte =>
      byte.toString(16).padStart(2, '0')
    ).join('');
  }

  function closeConfirmation() {
    $('#contribution-confirmation').hidden = true;
    submission = null;
    isSubmitting = false;

    const button = $('#confirm-contribution');
    button.disabled = false;
    button.innerHTML = 'Confirm contribution';
  }

  async function prepareContribution(event) {
    event.preventDefault();

    if (isSubmitting) return;

    const amount = validateAmount();
    if (amount === null) return;

    const button = $('#prepare-contribution');
    setButtonBusy(
      button, true, 'Checking…',
      '<i class="fa-solid fa-arrow-right"></i> Continue'
    );

    try {
      const response =
        await window.SkyleLightAPI.prepareContribution(amount);

      if (!response || response.status !== 'success') {
        throw new Error(
          response?.message || 'Unable to prepare this contribution.'
        );
      }

      const data = response.data || {};
      const preparedAmount = Number(data.amount ?? amount);

      if (!Number.isFinite(preparedAmount) || preparedAmount <= 0) {
        throw new Error('The server returned an invalid contribution amount.');
      }

      submission = {
        amount: preparedAmount,
        key: createIdempotencyKey()
      };

      $('#confirm-name').textContent =
        data.name || shareholderName;

      $('#confirm-amount').textContent =
        `${data.currency || currency} ${money(preparedAmount).replace(
          new RegExp(`^${currency}\\s*`), ''
        )}`;

      $('#contribution-confirmation').hidden = false;
      showMessage('Review the amount before confirming your contribution.');
      $('#contribution-confirmation').scrollIntoView({
        behavior: 'smooth',
        block: 'nearest'
      });
    } catch (error) {
      showMessage(
        error.message || 'Could not prepare the contribution. Please try again.',
        'error'
      );
    } finally {
      setButtonBusy(
        button, false, '',
        '<i class="fa-solid fa-arrow-right"></i> Continue'
      );
    }
  }

  async function confirmContribution() {
    if (!submission || isSubmitting) return;

    isSubmitting = true;

    const button = $('#confirm-contribution');
    button.disabled = true;
    button.innerHTML =
      '<i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> Submitting…';

    showMessage('Submitting your contribution request…');

    try {
      const response = await window.SkyleLightAPI.submitContribution(
        submission.amount,
        submission.key
      );

      if (!response ||
          !['success', 'pending'].includes(response.status)) {
        throw new Error(
          response?.message || 'The contribution could not be confirmed.'
        );
      }

      if (response.status === 'success') {
        closeConfirmation();
        $('#contribution-amount').value = '';
        showMessage(
          response.message || 'Your contribution request was submitted.',
          'success'
        );
        $('#contribution-notice')?.scrollIntoView({
          behavior: 'smooth',
          block: 'center'
        });
        await loadContributions();
      } else {
        // Keep the same key so a retry cannot create a duplicate request.
        button.disabled = false;
        button.textContent = 'Retry same request';
        showMessage(
          response.message ||
          'The result is still pending. Retry this same request or refresh before starting another.',
          'info'
        );
      }
    } catch (error) {
      // Preserve the amount and idempotency key for a safe retry.
      button.disabled = false;
      button.textContent = 'Retry same request';
      showMessage(
        `${error.message || 'Submission could not be confirmed.'} You can retry this same request without creating a new one.`,
        'error'
      );
      $('#contribution-notice')?.scrollIntoView({
        behavior: 'smooth',
        block: 'center'
      });
    } finally {
      isSubmitting = false;
    }
  }

  function exportHistory() {
    const rows = [
      ['Date', 'Reference', 'Amount', 'Status'],
      ...historyItems.map(item => [
        dateText(item.date || item.created_at),
        item.reference || '',
        item.amount ?? '',
        statusInfo(item.status).label
      ])
    ];

    const csv = rows.map(row =>
      row.map(value =>
        `"${String(value ?? '').replace(/"/g, '""')}"`
      ).join(',')
    ).join('\r\n');

    const blob = new Blob(['\uFEFF', csv], {
      type: 'text/csv;charset=utf-8;'
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'skylelight-contributions.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  function init() {
    $('#refresh-contributions')?.addEventListener(
      'click', loadContributions
    );

    $('#contribution-form')?.addEventListener(
      'submit', prepareContribution
    );

    $('#contribution-amount')?.addEventListener('input', () => {
      $('#amount-error').textContent = '';
      $('#contribution-amount').removeAttribute('aria-invalid');
    });

    $('#cancel-confirmation')?.addEventListener(
      'click', closeConfirmation
    );

    $('#confirm-contribution')?.addEventListener(
      'click', confirmContribution
    );

    $('#contribution-search')?.addEventListener(
      'input', () => renderHistory(historyItems)
    );

    $('#export-contributions')?.addEventListener(
      'click', exportHistory
    );

    loadAdminAvatar();
    loadContributions();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }

  })();
