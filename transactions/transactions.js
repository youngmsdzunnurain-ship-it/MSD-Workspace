(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const Core = window.SkyleLightTransactionCore;
  // Keep this aligned with the Admin Portal's deployed login route.
  const LOGIN_URL = '/login.html';
  const state = {
    month: '',
    page: 1,
    perPage: 20,
    pagination: null,
    months: [],
    transactions: [],
    historyRequest: 0,
    detailRequest: 0,
    activeReference: '',
    accessDenied: false
  };

  const list = $('transaction-list');
  const monthSelect = $('month-select');
  const notice = $('transactions-notice');
  const pagination = $('pagination');
  const refreshButton = $('refresh-transactions');
  const modal = $('details-modal');
  const receiptContent = $('receipt-content');
  const printButton = $('print-details');

  function setNotice(message, kind = 'error', retryAction = null) {
    notice.replaceChildren();
    const text = document.createElement('span');
    text.textContent = message;
    notice.append(text);
    if (typeof retryAction === 'function') {
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'button button-secondary notice-retry';
      retry.textContent = 'Retry';
      retry.addEventListener('click', retryAction);
      notice.append(retry);
    }
    notice.className = 'notice ' + kind;
    notice.hidden = false;
  }

  function clearNotice() {
    notice.hidden = true;
    notice.textContent = '';
    notice.className = 'notice';
  }

  function initials(name) {
    return String(name || 'Administrator').trim().split(/\s+/)
      .slice(0, 2).map(part => part[0] || '').join('').toUpperCase() || 'A';
  }

  function handleAuthError(error) {
    const code = String(error?.code || '').toLowerCase();
    const message = String(error?.message || '').toLowerCase();
    const isLogin = error?.httpStatus === 401 ||
      ['login', 'unregcognized device', 'device signed out'].includes(code.toLowerCase()) ||
      message.includes('session expired') ||
      message.includes('device signed out');

    if (isLogin) {
      window.location.assign(LOGIN_URL);
      return true;
    }

    const denied = error?.httpStatus === 403 &&
      (code === 'page-access-denied' || message.includes('page-access-denied'));

    if (denied) {
      state.accessDenied = true;
      state.transactions = [];
      state.months = [];
      state.pagination = null;
      monthSelect.replaceChildren();
      monthSelect.disabled = true;
      $('transaction-count').textContent = 'Access restricted';
      pagination.hidden = true;
      renderState('access', error.message || 'You do not have permission to view transaction monitoring.');
      setNotice(error.message || 'Access denied. Contact an administrator if you believe this is incorrect.', 'error');
      return true;
    }

    return false;
  }

  function renderState(kind, message) {
    list.setAttribute('aria-busy', 'false');
    list.classList.remove('is-loading');
    list.replaceChildren();
    const wrap = document.createElement('div');
    wrap.className = 'list-state ' + kind + '-state';

    if (kind === 'loading') {
      const spinner = document.createElement('span');
      spinner.className = 'spinner';
      spinner.setAttribute('aria-hidden', 'true');
      wrap.append(spinner);
    } else if (kind === 'access') {
      const icon = document.createElement('i');
      icon.className = 'fa-solid fa-lock';
      icon.setAttribute('aria-hidden', 'true');
      wrap.append(icon);
    } else if (kind === 'empty') {
      const icon = document.createElement('i');
      icon.className = 'fa-regular fa-folder-open';
      icon.setAttribute('aria-hidden', 'true');
      wrap.append(icon);
    } else {
      const icon = document.createElement('i');
      icon.className = 'fa-solid fa-triangle-exclamation';
      icon.setAttribute('aria-hidden', 'true');
      wrap.append(icon);
    }

    const heading = document.createElement('strong');
    heading.textContent = kind === 'empty' ? 'No transactions in this month'
      : kind === 'access' ? 'Transaction monitoring unavailable'
      : kind === 'loading' ? 'Loading transactions'
      : 'Unable to load transactions';
    const detail = document.createElement('p');
    detail.textContent = message;
    wrap.append(heading, detail);

    if (kind === 'error') {
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'button button-primary';
      retry.textContent = 'Retry';
      retry.addEventListener('click', () => loadHistory({ initial: !state.month }));
      wrap.append(retry);
    }

    list.append(wrap);
  }

  function appendText(parent, tag, className, value) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.textContent = String(value ?? '');
    parent.append(node);
    return node;
  }

  function statusBadge(status) {
    const badge = document.createElement('span');
    badge.className = 'transaction-status ' + Core.statusClass(status);
    badge.textContent = Core.hasDisplayValue(status) ? String(status) : 'Unknown';
    return badge;
  }

  function renderMonths() {
    const months = [...state.months];
    if (state.month && !months.some(item => item.month === state.month)) {
      months.push({ month: state.month, count: 0 });
    }

    monthSelect.replaceChildren();
    months.forEach(item => {
      if (!item || !/^\d{4}-(0[1-9]|1[0-2])$/.test(String(item.month || ''))) return;
      const option = document.createElement('option');
      option.value = item.month;
      option.textContent = Core.monthLabel(item.month) + ' (' + Number(item.count || 0).toLocaleString('en-NG') + ')';
      monthSelect.append(option);
    });

    if (state.month && ![...monthSelect.options].some(option => option.value === state.month)) {
      const option = document.createElement('option');
      option.value = state.month;
      option.textContent = Core.monthLabel(state.month);
      monthSelect.append(option);
    }

    monthSelect.value = state.month;
    monthSelect.disabled = state.accessDenied || monthSelect.options.length === 0;
  }

  function renderTransactions() {
    list.replaceChildren();
    list.classList.remove('is-loading');
    list.setAttribute('aria-busy', 'false');
    $('transaction-count').textContent =
      Number(state.pagination?.total || 0).toLocaleString('en-NG') +
      ' transaction' + (Number(state.pagination?.total || 0) === 1 ? '' : 's') +
      ' in ' + Core.monthLabel(state.month);

    if (!state.transactions.length) {
      renderState('empty', 'There are no recorded transactions for ' + Core.monthLabel(state.month) + '. Choose another month to continue browsing.');
      return;
    }

    state.transactions.forEach(transaction => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'transaction-row';
      row.setAttribute('aria-label', 'View ' + (transaction.type || 'transaction') + ' report');

      const incoming = String(transaction.direction || '').toLowerCase() === 'in';
      const direction = document.createElement('span');
      direction.className = 'direction-icon ' + (incoming ? 'in' : 'out');
      const icon = document.createElement('i');
      icon.className = incoming ? 'fa-solid fa-arrow-down-left' : 'fa-solid fa-arrow-up-right';
      icon.setAttribute('aria-hidden', 'true');
      direction.append(icon);

      const main = document.createElement('span');
      main.className = 'transaction-main';
      appendText(main, 'span', 'transaction-type', transaction.type || 'Transaction');
      appendText(main, 'span', 'transaction-description', transaction.description || 'No description provided');
      if (Core.isAirtimeOrData(transaction.type) && Core.hasDisplayValue(transaction.recipient_phone) &&
          !String(transaction.description || '').includes(String(transaction.recipient_phone))) {
        appendText(main, 'span', 'transaction-recipient', 'Recipient: ' + transaction.recipient_phone);
      }
      appendText(main, 'span', 'transaction-date', Core.formatDateTime(transaction.created_at));

      const amount = appendText(row, 'span', 'transaction-amount ' + (incoming ? 'in' : 'out'),
        Core.formatSignedAmount(transaction.signed_amount));
      amount.setAttribute('aria-label', (incoming ? 'Incoming ' : 'Outgoing ') + amount.textContent);

      row.append(direction, main, statusBadge(transaction.status));
      // Put amount before status for the compact desktop row.
      row.insertBefore(amount, row.lastChild);
      row.addEventListener('click', () => openDetails(transaction.reference));
      list.append(row);
    });
  }

  function renderPagination() {
    const pageInfo = state.pagination;
    if (!pageInfo) {
      pagination.hidden = true;
      return;
    }
    pagination.hidden = Number(pageInfo.total || 0) === 0;
    $('pagination-summary').textContent =
      'Page ' + Number(pageInfo.page || 1) + ' of ' + Number(pageInfo.total_pages || 1) +
      ' · ' + Number(pageInfo.total || 0).toLocaleString('en-NG') + ' records';
    $('previous-page').disabled = !pageInfo.has_prev;
    $('next-page').disabled = !pageInfo.has_next;
  }

  async function loadHistory({ initial = false, month = state.month, page = state.page } = {}) {
    if (state.accessDenied) return;
    const requestId = ++state.historyRequest;
    refreshButton.disabled = true;
    monthSelect.disabled = true;
    list.setAttribute('aria-busy', 'true');
    if (!state.transactions.length || initial) {
      renderState('loading', 'Retrieving the latest transaction history securely.');
    } else {
      list.classList.add('is-loading');
      const indicator = document.createElement('div');
      indicator.className = 'list-refresh-indicator';
      const spinner = document.createElement('span');
      spinner.className = 'spinner';
      spinner.setAttribute('aria-hidden', 'true');
      const label = document.createElement('span');
      label.textContent = 'Updating transaction history…';
      indicator.append(spinner, label);
      list.prepend(indicator);
    }
    clearNotice();

    try {
      const result = await window.SkyleLightAPI.fetchTransactions({
        initial,
        month,
        page,
        perPage: state.perPage
      });
      if (requestId !== state.historyRequest) return;

      const data = result?.data;
      if (!data || !Array.isArray(data.transactions) || !data.pagination || !data.month) {
        throw new Error('The server returned an incomplete transaction history response.');
      }

      state.month = String(data.month);
      state.page = Number(data.pagination.page || 1);
      state.pagination = data.pagination;
      state.transactions = data.transactions;
      if (Array.isArray(data.months)) state.months = data.months;

      renderMonths();
      renderTransactions();
      renderPagination();
      $('history-subtitle').textContent =
        'Showing the latest records for ' + Core.monthLabel(state.month) + '. Select a month or page to continue.';
    } catch (error) {
      if (requestId !== state.historyRequest) return;
      if (handleAuthError(error)) return;
      list.classList.remove('is-loading');
      list.querySelector('.list-refresh-indicator')?.remove();
      monthSelect.value = state.month;
      monthSelect.disabled = !state.months.length;
      if (!state.transactions.length) {
        const message = (!error.httpStatus || error.code === 'NON_JSON_RESPONSE')
        ? 'Could not reach the server, please try again.'
        : (error.message || 'Could not load transactions. Please try again.');
      renderState('error', message);
      } else {
        const retryable = !error.httpStatus || error.httpStatus >= 500 ||
          error.code === 'NON_JSON_RESPONSE';
        const message = (!error.httpStatus || error.code === 'NON_JSON_RESPONSE')
          ? 'Could not reach the server, please try again.'
          : (error.message || 'Could not load transactions. Please try again.');
        setNotice(message, 'error', retryable
          ? () => loadHistory({ month: state.month, page: state.page })
          : null);
      }
    } finally {
      if (requestId === state.historyRequest) {
        refreshButton.disabled = false;
        monthSelect.disabled = state.accessDenied || !monthSelect.options.length;
        list.setAttribute('aria-busy', 'false');
      }
    }
  }

  function field(label, value, full = false) {
    if (!Core.hasDisplayValue(value)) return null;
    const item = document.createElement('div');
    item.className = 'receipt-field' + (full ? ' full' : '');
    appendText(item, 'span', '', label);
    appendText(item, 'strong', '', value);
    return item;
  }

  function section(title, iconName) {
    const node = document.createElement('section');
    node.className = 'receipt-section';
    const heading = document.createElement('h2');
    const icon = document.createElement('i');
    icon.className = 'fa-solid ' + iconName;
    icon.setAttribute('aria-hidden', 'true');
    heading.append(icon, document.createTextNode(title));
    node.append(heading);
    return node;
  }

  function addField(container, label, value, full = false) {
    const item = field(label, value, full);
    if (item) container.append(item);
  }

  function renderReceipt(transaction) {
    receiptContent.replaceChildren();
    $('receipt-reference').textContent = transaction.reference || 'Reference unavailable';

    const summary = section('Transaction summary', 'fa-receipt');
    const highlight = document.createElement('div');
    highlight.className = 'receipt-highlight';
    appendText(highlight, 'span', '', 'Transaction amount');
    appendText(highlight, 'strong', '', Core.formatSignedAmount(transaction.signed_amount));
    summary.append(highlight);

    const summaryGrid = document.createElement('div');
    summaryGrid.className = 'receipt-summary';
    addField(summaryGrid, 'Transaction reference', transaction.reference);
    if (Core.hasDisplayValue(transaction.status)) {
      const statusField = document.createElement('div');
      statusField.className = 'receipt-field';
      appendText(statusField, 'span', '', 'Transaction status');
      statusField.append(statusBadge(transaction.status));
      summaryGrid.append(statusField);
    }
    addField(summaryGrid, 'Transaction date', Core.formatDateTime(transaction.created_at));
    addField(summaryGrid, 'Transaction type', transaction.type);
    addField(summaryGrid, 'Description', transaction.description, true);
    summary.append(summaryGrid);
    receiptContent.append(summary);

    const parties = section('Transaction parties', 'fa-users');
    const partiesGrid = document.createElement('div');
    partiesGrid.className = 'receipt-grid';
    if (transaction.sender) {
      addField(partiesGrid, 'Sender name', transaction.sender.name);
      addField(partiesGrid, 'Sender account', transaction.sender.account);
      addField(partiesGrid, 'Sender bank', transaction.sender.bank);
    }
    if (transaction.receiver) {
      addField(partiesGrid, 'Receiver name', transaction.receiver.name);
      const receiverAccount = transaction.receiver.account;
      const sameAsRecipientPhone = Core.isAirtimeOrData(transaction.type) &&
        Core.hasDisplayValue(transaction.recipient_phone) &&
        String(receiverAccount) === String(transaction.recipient_phone);
      if (!sameAsRecipientPhone) addField(partiesGrid, 'Receiver account / phone', receiverAccount);
      addField(partiesGrid, 'Receiver bank', transaction.receiver.bank);
    }
    if (Core.isAirtimeOrData(transaction.type)) {
      addField(partiesGrid, 'Recipient phone number', transaction.recipient_phone);
    }
    if (partiesGrid.children.length) {
      parties.append(partiesGrid);
      receiptContent.append(parties);
    }

    const account = transaction.user;
    if (account) {
      const owner = section('Account owner', 'fa-user-shield');
      const ownerGrid = document.createElement('div');
      ownerGrid.className = 'receipt-grid';
      addField(ownerGrid, 'User ID', account.user_id);
      addField(ownerGrid, 'Name', account.name);
      addField(ownerGrid, 'Phone', account.phone);
      addField(ownerGrid, 'Email', account.email);
      if (ownerGrid.children.length) {
        owner.append(ownerGrid);
        receiptContent.append(owner);
      }
    }

    const extra = section('Other transaction details', 'fa-circle-info');
    const extraGrid = document.createElement('div');
    extraGrid.className = 'receipt-grid';
    const feeValue = Number(transaction.fee);
    addField(extraGrid, 'Fee', Core.hasDisplayValue(transaction.fee) && Number.isFinite(feeValue)
      ? '₦' + new Intl.NumberFormat('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(feeValue)
      : null);
    addField(extraGrid, 'Wallet', transaction.wallet);
    addField(extraGrid, 'Channel', transaction.channel);
    addField(extraGrid, 'Note', transaction.note, true);
    if (extraGrid.children.length) {
      extra.append(extraGrid);
      receiptContent.append(extra);
    }

    printButton.disabled = false;
  }

  function showReceiptError(message, retryable = false) {
    receiptContent.replaceChildren();
    const box = document.createElement('div');
    box.className = 'receipt-error';
    const icon = document.createElement('i');
    icon.className = 'fa-solid fa-circle-exclamation';
    icon.setAttribute('aria-hidden', 'true');
    const text = document.createElement('p');
    text.textContent = message;
    box.append(icon, text);
    if (retryable) {
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'button button-primary';
      retry.textContent = 'Retry';
      retry.addEventListener('click', () => fetchDetails(state.activeReference));
      box.append(retry);
    }
    receiptContent.append(box);
    printButton.disabled = true;
  }

  function openDetails(reference) {
    if (!Core.hasDisplayValue(reference)) return;
    state.activeReference = String(reference);
    modal.hidden = false;
    document.body.classList.add('details-open');
    $('receipt-reference').textContent = state.activeReference;
    receiptContent.replaceChildren();
    const loading = document.createElement('div');
    loading.className = 'receipt-loading';
    const spinner = document.createElement('span');
    spinner.className = 'spinner';
    spinner.setAttribute('aria-hidden', 'true');
    const label = document.createElement('span');
    label.textContent = 'Loading complete transaction report…';
    loading.append(spinner, label);
    receiptContent.append(loading);
    printButton.disabled = true;
    $('close-details').focus();
    fetchDetails(state.activeReference);
  }

  async function fetchDetails(reference) {
    const requestId = ++state.detailRequest;
    printButton.disabled = true;
    try {
      const result = await window.SkyleLightAPI.getTransactionDetails(reference);
      if (requestId !== state.detailRequest) return;
      const transaction = result?.data?.transaction;
      if (!transaction || typeof transaction !== 'object') {
        throw new Error('The server did not return this transaction report.');
      }
      renderReceipt(transaction);
    } catch (error) {
      if (requestId !== state.detailRequest) return;
      if (handleAuthError(error)) {
        closeDetails();
        return;
      }
      const retryable = !error.httpStatus || error.httpStatus >= 500 ||
        error.code === 'NON_JSON_RESPONSE';
      const message = (!error.httpStatus || error.code === 'NON_JSON_RESPONSE')
        ? 'Could not reach the server, please try again.'
        : (error.message || 'Could not load this transaction report.');
      showReceiptError(message, retryable);
    }
  }

  function closeDetails() {
    state.detailRequest++;
    modal.hidden = true;
    document.body.classList.remove('details-open');
    state.activeReference = '';
  }

  monthSelect.addEventListener('change', () => {
    const nextMonth = monthSelect.value;
    if (!nextMonth || nextMonth === state.month) return;
    loadHistory({ month: nextMonth, page: 1 });
  });

  $('previous-page').addEventListener('click', () => {
    if (state.pagination?.has_prev) {
      loadHistory({ month: state.month, page: Number(state.pagination.page) - 1 });
    }
  });

  $('next-page').addEventListener('click', () => {
    if (state.pagination?.has_next) {
      loadHistory({ month: state.month, page: Number(state.pagination.page) + 1 });
    }
  });

  refreshButton.addEventListener('click', () => {
    loadHistory({ initial: !state.month, month: state.month, page: state.page });
  });

  $('close-details').addEventListener('click', closeDetails);
  $('print-details').addEventListener('click', () => {
    if (!printButton.disabled) window.print();
  });

  modal.addEventListener('click', event => {
    if (event.target === modal) closeDetails();
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !modal.hidden) closeDetails();
  });

  loadHistory({ initial: true });
})();
