(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const params = new URLSearchParams(window.location.search);
  const isReportPage = document.body.dataset.page === 'deletion-audit-report';
  const PAGE_SIZE = 10;
  const ENDPOINTS = Object.freeze({
    customers: '/api/admin/deleted-accounts/customers',
    admins: '/api/admin/deleted-accounts/admins',
    customerReport: (id) => '/api/admin/deleted-accounts/customers/' + encodeURIComponent(id),
    adminReport: (id) => '/api/admin/deleted-accounts/admins/' + encodeURIComponent(id)
  });

  const state = {
    type: 'customer',
    records: { customer: [], admin: [] },
    page: 1,
    loading: { customer: false, admin: false },
    loaded: { customer: false, admin: false },
    error: { customer: null, admin: null }
  };

  const text = (value, fallback = '—') => {
    if (value === null || value === undefined || value === '') return fallback;
    if (typeof value === 'object') return fallback;
    return String(value);
  };
  const escapeHTML = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
  const first = (object, paths, fallback = null) => {
    for (const path of paths) {
      const value = path.split('.').reduce((current, key) => current == null ? undefined : current[key], object);
      if (value !== undefined && value !== null && value !== '') return value;
    }
    return fallback;
  };
  const formatDate = (value, withTime = false) => {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return text(value);
    return new Intl.DateTimeFormat('en-GB', withTime
      ? { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }
      : { day: '2-digit', month: 'short', year: 'numeric' }).format(date);
  };
  const formatMoney = (value, currency = 'NGN') => {
    if (value === null || value === undefined || value === '') return '—';
    const amount = Number(value);
    if (!Number.isFinite(amount)) return text(value);
    try {
      return new Intl.NumberFormat('en-NG', { style: 'currency', currency, maximumFractionDigits: 2 }).format(amount);
    } catch (_) {
      return currency + ' ' + amount.toLocaleString('en-NG');
    }
  };
  const statusClass = (value) => {
    const status = String(value || '').toLowerCase().replace(/[\s_]+/g, '-');
    if (['success', 'successful', 'completed', 'paid', 'cleared', 'revoked', 'approved', 'confirmed'].includes(status)) return 'success';
    if (['pending', 'processing', 'under-review', 'in-progress', 'awaiting'].includes(status)) return 'pending';
    if (['failed', 'failure', 'rejected', 'error', 'not-cleared', 'declined'].includes(status)) return 'failed';
    if (['not-required', 'not-applicable', 'n/a'].includes(status)) return 'not-required';
    return 'neutral';
  };
  const badge = (value) => {
    const label = text(value, 'Not supplied');
    return '<span class="status-badge ' + statusClass(value) + '">' + escapeHTML(label) + '</span>';
  };
  const canViewSensitive = (record) => record?.permissions?.can_view_sensitive === true ||
    record?.can_view_sensitive === true || record?.viewer_permissions?.view_sensitive_data === true;
  const maskEmail = (value) => {
    const raw = String(value || '');
    const at = raw.indexOf('@');
    if (at < 1) return raw ? '••••••' : '—';
    const name = raw.slice(0, at);
    return (name.slice(0, 1) || '•') + '••••@' + raw.slice(at + 1);
  };
  const maskPhone = (value) => {
    const raw = String(value || '');
    return raw.length < 5 ? '••••' : raw.slice(0, 3) + '••••' + raw.slice(-2);
  };
  const protectedValue = (value, kind, allowed) => {
    if (value == null || value === '') return '—';
    if (allowed) return text(value);
    if (kind === 'email') return maskEmail(value);
    if (kind === 'phone') return maskPhone(value);
    if (kind === 'sensitive') return 'Restricted by viewing permissions';
    return text(value);
  };

  async function requestJSON(url) {
    const headers = { Accept: 'application/json', 'X-Client': 'web' };
    if (window.Device && typeof window.Device.getId === 'function') headers['X-Device-Id'] = window.Device.getId();
    const response = await fetch(url, { method: 'GET', credentials: 'include', headers, cache: 'no-store' });
    const raw = await response.text();
    let payload;
    try { payload = raw ? JSON.parse(raw) : {}; }
    catch (_) { throw new Error('The server returned a non-JSON response (HTTP ' + response.status + ').'); }
    const status = String(payload?.status || '').toLowerCase();
    if (!response.ok || payload?.success === false || payload?.ok === false || ['error', 'failed', 'failure'].includes(status)) {
      if (response.status === 401 || response.status === 403) throw new Error('You are not authorised to view these deletion audit records.');
      throw new Error(payload?.message || payload?.error || 'The request failed (HTTP ' + response.status + ').');
    }
    return payload;
  }

  function extractRecords(payload) {
    if (Array.isArray(payload)) return payload;
    const candidates = [payload?.records, payload?.data?.records, payload?.data?.results, payload?.results, payload?.data, payload?.customers, payload?.admins];
    const records = candidates.find(Array.isArray);
    if (!records) {
      if (payload?.data && !Array.isArray(payload.data) && Object.keys(payload.data).length === 0) return [];
      throw new Error(payload?.message || 'The API response did not contain a records array.');
    }
    return records;
  }
  function recordId(record) {
    return first(record, ['id', 'deletion_id', 'request_id', 'audit_id', 'user_reference', 'user_id', 'admin_id', 'stable_user_id', 'reference'], '');
  }
  function customerReference(record) {
    return first(record, ['stable_user_reference', 'user_reference', 'stable_user_id', 'user_id', 'user_ref', 'reference'], 'Reference unavailable');
  }
  function deletionDate(record) {
    return first(record, ['actual_deletion_at', 'deleted_at', 'deletion_date', 'final_deleted_at', 'completed_at'], null);
  }
  function finalStatus(record) {
    return first(record, ['final_deletion_status', 'deletion_status', 'final_status', 'status'], null);
  }
  function settlementStatus(record) {
    return first(record, ['settlement_status', 'settlement.status', 'payment_status', 'settlement_outcome'], null);
  }
  function filteredRecords(type) {
    const query = $('recordSearch')?.value.trim().toLowerCase() || '';
    const status = $('statusFilter')?.value || '';
    return state.records[type].filter((record) => {
      const haystack = [record.user_reference, record.stable_user_reference, record.user_id, record.admin_name,
        record.full_name, record.email, record.deletion_reason, record.reason, record.request_id]
        .map((value) => String(value ?? '')).join(' ').toLowerCase();
      const recordStatus = String(type === 'customer' ? finalStatus(record) : first(record, ['final_deletion_status', 'deletion_status', 'status'], '')).toLowerCase();
      const matchesQuery = !query || haystack.includes(query);
      const matchesStatus = !status || (status === 'unknown' ? !recordStatus : recordStatus.includes(status));
      return matchesQuery && matchesStatus;
    });
  }

  function setRowsLoading(type) {
    const body = $(type === 'customer' ? 'customerRows' : 'adminRows');
    if (!body) return;
    const cols = type === 'customer' ? 5 : 9;
    body.innerHTML = '<tr><td colspan="' + cols + '"><div class="table-state"><span class="spinner"></span><strong>Loading ' +
      (type === 'customer' ? 'customer' : 'administrator') + ' deletion records</strong><small>Retrieving historical audit records…</small></div></td></tr>';
  }
  function setRowsError(type, message) {
    const body = $(type === 'customer' ? 'customerRows' : 'adminRows');
    if (!body) return;
    const cols = type === 'customer' ? 5 : 9;
    body.innerHTML = '<tr><td colspan="' + cols + '"><div class="table-state"><strong>Unable to load deletion records</strong><small>' +
      escapeHTML(message) + '</small><button class="button button-secondary" type="button" data-retry="' + type + '"><i class="fa-solid fa-rotate"></i> Try again</button></div></td></tr>';
  }
  function setRowsEmpty(type) {
    const body = $(type === 'customer' ? 'customerRows' : 'adminRows');
    const cols = type === 'customer' ? 5 : 9;
    body.innerHTML = '<tr><td colspan="' + cols + '"><div class="table-state"><i class="fa-regular fa-folder-open" style="font-size:1.4rem;color:var(--color-muted-soft)"></i><strong>No deletion records found</strong><small>' +
      (type === 'customer' ? 'No permanently deleted customer accounts were returned by the historical source.' : 'No permanently deleted administrator accounts were returned by the historical source.') +
      '</small></div></td></tr>';
  }
  function customerRow(record) {
    const ref = customerReference(record);
    const id = recordId(record);
    return '<tr><td><span class="reference-code" title="' + escapeHTML(ref) + '">' + escapeHTML(ref) + '</span></td>' +
      '<td class="tabular">' + escapeHTML(formatDate(deletionDate(record))) + '</td>' +
      '<td>' + badge(finalStatus(record)) + '</td><td>' + badge(settlementStatus(record)) + '</td>' +
      '<td class="action-col"><a class="report-link" href="report.html?type=customer&id=' + encodeURIComponent(id) + '"><i class="fa-solid fa-file-lines"></i> View Audit Report</a></td></tr>';
  }
  function adminRow(record) {
    const allowed = canViewSensitive(record);
    const name = first(record, ['full_name', 'admin_name', 'name', 'identity_snapshot.full_name'], 'Name not supplied');
    const email = first(record, ['email', 'admin_email', 'identity_snapshot.email'], null);
    const reason = first(record, ['deletion_reason', 'reason', 'original_reason'], 'Not supplied');
    const requestDate = first(record, ['request_timestamp', 'requested_at', 'request_date', 'created_at'], null);
    const sharesAtRequest = first(record, ['shares_at_request', 'request_shareholding', 'shares_on_request', 'shareholding_at_request'], null);
    const finalShares = first(record, ['final_shareholding', 'final_shares', 'shares_before_deletion', 'final_shares_checked'], null);
    const clearance = first(record, ['share_clearance_status', 'share_clearance', 'clearance_status'], null);
    const revocation = first(record, ['certificate_revocation_status', 'certificate_revocation.status', 'revocation_status'], null);
    const id = recordId(record);
    const identity = '<div class="identity-cell"><strong>' + escapeHTML(name) + '</strong><small>' + escapeHTML(protectedValue(email, 'email', allowed)) + '</small></div>';
    return '<tr><td>' + identity + '</td><td><span class="reason-preview">' + escapeHTML(reason) + '</span></td>' +
      '<td class="tabular">' + escapeHTML(formatDate(requestDate)) + '</td><td class="tabular">' + escapeHTML(text(sharesAtRequest)) + '</td>' +
      '<td class="tabular">' + escapeHTML(text(finalShares)) + '</td><td>' + badge(clearance) + '</td><td>' + badge(revocation) + '</td>' +
      '<td class="tabular">' + escapeHTML(formatDate(deletionDate(record))) + '</td>' +
      '<td class="action-col"><a class="report-link" href="report.html?type=admin&id=' + encodeURIComponent(id) + '"><i class="fa-solid fa-file-lines"></i> View Report</a></td></tr>';
  }
  function renderPagination(total) {
    const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    state.page = Math.min(state.page, pages);
    const nav = $('pagination');
    if (!nav) return;
    if (pages <= 1) { nav.innerHTML = ''; return; }
    const make = (label, page, disabled, current) => '<button class="page-button" type="button" data-page="' + page + '"' +
      (disabled ? ' disabled' : '') + (current ? ' aria-current="page"' : '') + '>' + label + '</button>';
    let html = make('<i class="fa-solid fa-chevron-left"></i>', state.page - 1, state.page === 1, false);
    const start = Math.max(1, state.page - 2);
    const end = Math.min(pages, start + 4);
    for (let page = start; page <= end; page++) html += make(page, page, false, page === state.page);
    html += make('<i class="fa-solid fa-chevron-right"></i>', state.page + 1, state.page === pages, false);
    nav.innerHTML = html;
  }
  function renderList(type) {
    const all = filteredRecords(type);
    const total = all.length;
    const start = (state.page - 1) * PAGE_SIZE;
    const pageItems = all.slice(start, start + PAGE_SIZE);
    const body = $(type === 'customer' ? 'customerRows' : 'adminRows');
    if (!body) return;
    if (!total) setRowsEmpty(type);
    else body.innerHTML = pageItems.map(type === 'customer' ? customerRow : adminRow).join('');
    $('resultSummary').textContent = total ? 'Showing ' + (start + 1) + '–' + Math.min(start + PAGE_SIZE, total) + ' of ' + total + ' records' : '0 records';
    renderPagination(total);
  }
  function updateCounts() {
    const customerCount = state.records.customer.length;
    const adminCount = state.records.admin.length;
    $('customerTotal').textContent = state.loaded.customer ? customerCount.toLocaleString('en-NG') : '—';
    $('adminTotal').textContent = state.loaded.admin ? adminCount.toLocaleString('en-NG') : '—';
    $('customerTabCount').textContent = state.loaded.customer ? customerCount.toLocaleString('en-NG') : '—';
    $('adminTabCount').textContent = state.loaded.admin ? adminCount.toLocaleString('en-NG') : '—';
  }
  async function loadRecords(type, force = false) {
    if (state.loading[type] || (state.loaded[type] && !force)) return;
    state.loading[type] = true;
    state.error[type] = null;
    setRowsLoading(type);
    if ($('listNotice')) $('listNotice').hidden = true;
    try {
      const payload = await requestJSON(type === 'customer' ? ENDPOINTS.customers : ENDPOINTS.admins);
      state.records[type] = extractRecords(payload);
      state.loaded[type] = true;
      state.page = 1;
      renderList(type);
    } catch (error) {
      state.error[type] = error.message || 'Unable to load records.';
      setRowsError(type, state.error[type]);
      if ($('listNotice')) {
        $('listNotice').textContent = state.error[type] + ' Check the configured frontend endpoint and administrator access.';
        $('listNotice').className = 'notice error';
        $('listNotice').hidden = false;
      }
    } finally {
      state.loading[type] = false;
      updateCounts();
    }
  }

  const CUSTOMER_SECTIONS = [
    { title: 'Customer identity & deletion request', icon: 'fa-id-card', fields: [
      ['Stable user identifier', ['stable_user_id', 'stable_user_reference', 'user_reference', 'user_id']],
      ['Identity snapshot', ['identity_snapshot', 'identity']],
      ['Request ID', ['request_id', 'deletion_request_id']],
      ['Submission date', ['submission_date', 'submitted_at', 'request_timestamp']],
      ['Original deletion reason', ['original_deletion_reason', 'deletion_reason', 'reason']]
    ]},
    { title: 'Waiting period & review', icon: 'fa-hourglass-half', fields: [
      ['30-day eligibility date', ['eligibility_date', 'eligible_after', 'thirty_day_eligibility_date']],
      ['Notification history', ['notification_history', 'notifications']],
      ['Reviewer identity', ['reviewer_identity', 'reviewer', 'reviewed_by']],
      ['First-review snapshot', ['first_review_snapshot', 'first_review']],
      ['First-review timestamp', ['first_review_at', 'first_review_timestamp']],
      ['Main balance at submission', ['main_balance_at_submission', 'submission_main_balance']],
      ['Bonus balance at submission', ['bonus_balance_at_submission', 'submission_bonus_balance']]
    ]},
    { title: 'Consent & account freeze', icon: 'fa-file-signature', fields: [
      ['Consent dispatch timestamp', ['consent_dispatched_at', 'consent_dispatch_timestamp']],
      ['Consent template version', ['consent_template_version', 'template_version']],
      ['Account-freeze timestamp', ['account_frozen_at', 'freeze_timestamp']],
      ['Main balance at consent dispatch', ['main_balance_at_consent', 'main_balance_at_consent_dispatch']],
      ['Bonus balance at consent dispatch', ['bonus_balance_at_consent', 'bonus_balance_at_consent_dispatch']],
      ['Consent document reference / hash', ['consent_document_reference', 'consent_document_hash', 'document_hash']]
    ]},
    { title: 'Document verification', icon: 'fa-file-circle-check', fields: [
      ['Extracted consent-form values', ['extracted_consent_values', 'consent_form_values']],
      ['Field-by-field verification', ['field_verification_results', 'verification_results']],
      ['Rejection history', ['rejection_history', 'rejections']],
      ['Resubmission history', ['resubmission_history', 'resubmissions']]
    ]},
    { title: 'Settlement information', icon: 'fa-money-bill-transfer', fields: [
      ['Settlement amount', ['settlement_amount', 'settlement.amount']],
      ['Settlement beneficiary snapshot', ['settlement_beneficiary_snapshot', 'beneficiary_snapshot']],
      ['CFO authorization identity', ['cfo_authorization_identity', 'cfo_authorized_by', 'cfo_identity']],
      ['CFO authorization timestamp', ['cfo_authorized_at', 'cfo_authorization_timestamp']],
      ['Monnify payment reference', ['monnify_payment_reference', 'payment_reference']],
      ['Payment amount', ['payment_amount', 'settlement.payment_amount']],
      ['Payment status', ['payment_status', 'settlement_status']],
      ['Payment confirmation details', ['payment_confirmation_details', 'payment_confirmation']],
      ['Settlement receipt / evidence reference', ['settlement_receipt_reference', 'settlement_evidence_reference', 'receipt_reference']]
    ]},
    { title: 'Final deletion & audit events', icon: 'fa-shield-halved', fields: [
      ['Final deletion approval identity', ['final_approval_identity', 'final_deletion_approved_by', 'final_approver']],
      ['Final approval timestamp', ['final_approval_at', 'final_approval_timestamp']],
      ['Actual deletion timestamp', ['actual_deletion_at', 'deleted_at', 'deletion_date']],
      ['Final user-notification email outcome', ['final_notification_email_outcome', 'final_email_outcome', 'notification_email_status']]
    ]}
  ];
  const ADMIN_SECTIONS = [
    { title: 'Administrator identity', icon: 'fa-user-shield', fields: [
      ['Full name', ['full_name', 'admin_name', 'identity_snapshot.full_name']],
      ['Email address', ['email', 'admin_email', 'identity_snapshot.email'], 'email'],
      ['Contact phone', ['phone', 'phone_number', 'contact_phone'], 'phone'],
      ['Other captured contact information', ['contact_information', 'identity_snapshot.contact_information'], 'sensitive']
    ]},
    { title: 'Deletion request', icon: 'fa-file-circle-exclamation', fields: [
      ['Request ID', ['request_id', 'deletion_request_id']],
      ['Original deletion reason', ['original_deletion_reason', 'deletion_reason', 'reason']],
      ['Request timestamp', ['request_timestamp', 'requested_at', 'created_at']],
      ['30-day waiting-period eligibility date', ['eligibility_date', 'eligible_after', 'thirty_day_eligibility_date']]
    ]},
    { title: 'Shareholding & clearance', icon: 'fa-chart-pie', fields: [
      ['Shares recorded at request', ['shares_at_request', 'request_shareholding', 'shares_on_request']],
      ['Final shares checked before deletion', ['final_shareholding', 'final_shares', 'shares_before_deletion']],
      ['Share-clearance notification status', ['share_clearance_notification_status', 'share_clearance_status', 'clearance_status']],
      ['Share-clearance notification timestamps', ['share_clearance_notifications', 'clearance_notification_history', 'notification_timestamps']]
    ]},
    { title: 'Share certificate records', icon: 'fa-certificate', fields: [
      ['Certificate existence', ['certificate_exists', 'share_certificate_exists']],
      ['Certificate identification details', ['certificate_details', 'certificate_number', 'certificate_id']],
      ['Certificate revocation outcome', ['certificate_revocation_status', 'certificate_revocation.status', 'revocation_outcome']],
      ['Revocation timestamp', ['certificate_revoked_at', 'revocation_timestamp']],
      ['No certificate required revocation', ['no_certificate_revocation_required', 'certificate_revocation_not_required']]
    ]},
    { title: 'Processing history & final deletion', icon: 'fa-list-check', fields: [
      ['Processing failures', ['processing_failures', 'failures']],
      ['Retry attempts', ['retry_attempts', 'retries']],
      ['Final deletion status', ['final_deletion_status', 'deletion_status', 'status']],
      ['Actual deletion timestamp', ['actual_deletion_at', 'deleted_at', 'deletion_date']]
    ]}
  ];

  function redactSensitiveObject(value, allowed) {
    if (allowed || value === null || value === undefined) return value;
    if (Array.isArray(value)) return value.map((item) => redactSensitiveObject(item, false));
    if (typeof value !== 'object') return value;
    const result = {};
    Object.entries(value).forEach(([key, child]) => {
      const normalized = key.toLowerCase().replace(/[\\s-]+/g, '_');
      if (/^(email|email_address|admin_email)$/.test(normalized)) result[key] = maskEmail(child);
      else if (/(phone|mobile|telephone)/.test(normalized)) result[key] = maskPhone(child);
      else if (/(account_number|bank_account|bvn|nin|national_id|card_number|secret|token|password)/.test(normalized)) result[key] = 'Restricted by viewing permissions';
      else result[key] = redactSensitiveObject(child, false);
    });
    return result;
  }
  function displayValue(value, fieldLabel, kind, allowed) {
    if (value === null || value === undefined || value === '') return 'Not supplied in audit snapshot';
    if (kind === 'email' || /email/i.test(fieldLabel)) return escapeHTML(protectedValue(value, 'email', allowed));
    if (kind === 'phone' || /phone|mobile/i.test(fieldLabel)) return escapeHTML(protectedValue(value, 'phone', allowed));
    if (kind === 'sensitive') return escapeHTML(protectedValue(value, 'sensitive', allowed));
    if (Array.isArray(value)) {
      if (!value.length) return 'No recorded entries';
      return '<ul class="audit-value-list">' + value.map((item) => '<li>' + escapeHTML(typeof item === 'object' ? JSON.stringify(redactSensitiveObject(item, allowed)) : item) + '</li>').join('') + '</ul>';
    }
    if (typeof value === 'object') {
      return '<pre class="audit-json">' + escapeHTML(JSON.stringify(redactSensitiveObject(value, allowed), null, 2)) + '</pre>';
    }
    if (/(timestamp|date| at$)/i.test(fieldLabel)) return escapeHTML(formatDate(value, true));
    if (/balance|amount|payment/i.test(fieldLabel) && typeof value === 'number') return escapeHTML(formatMoney(value));
    return escapeHTML(value);
  }
  function renderFieldTable(fields) {
    return '<dl class="audit-fields">' + fields.map(([label, paths, kind]) => {
      const value = first(reportRecord, paths, null);
      return '<div class="audit-field"><dt>' + escapeHTML(label) + '</dt><dd>' +
        displayValue(value, label, kind, canViewSensitive(reportRecord)) + '</dd></div>';
    }).join('') + '</dl>';
  }
  let reportRecord = null;
  function renderEvents(record) {
    const events = first(record, ['audit_events', 'events', 'audit_trail', 'history'], []);
    if (!Array.isArray(events) || !events.length) return '<p class="report-empty">No separate audit-event collection was supplied in this snapshot.</p>';
    const sorted = [...events].sort((a, b) => new Date(first(a, ['timestamp', 'created_at', 'event_at'], 0)) - new Date(first(b, ['timestamp', 'created_at', 'event_at'], 0)));
    return '<div class="audit-event-list">' + sorted.map((event) => {
      const title = first(event, ['event', 'event_type', 'action', 'title', 'description'], 'Audit event');
      const description = first(event, ['description', 'details', 'message'], '');
      const actor = first(event, ['actor_identity', 'actor_name', 'actor', 'performed_by'], null);
      const timestamp = first(event, ['timestamp', 'created_at', 'event_at'], null);
      return '<div class="audit-event"><span class="event-dot"></span><div><strong>' + escapeHTML(title) + '</strong><p>' +
        escapeHTML(description || (actor ? 'Actor: ' + actor : 'Recorded audit event')) + '</p>' +
        (actor ? '<p>Actor: ' + escapeHTML(actor) + '</p>' : '') + '</div><time>' + escapeHTML(formatDate(timestamp, true)) + '</time></div>';
    }).join('') + '</div>';
  }
  function renderReport(record, type) {
    reportRecord = record;
    const customer = type === 'customer';
    const sections = customer ? CUSTOMER_SECTIONS : ADMIN_SECTIONS;
    const ref = customer ? customerReference(record) : first(record, ['admin_reference', 'admin_id', 'request_id', 'id'], 'Administrator record');
    const name = first(record, ['full_name', 'admin_name', 'identity_snapshot.full_name'], null);
    const title = customer ? 'Customer Deletion Audit Report' : 'Administrator Deletion Audit Report';
    $('reportTitle').textContent = title;
    $('reportEyebrow').textContent = customer ? 'CUSTOMER ACCOUNT DELETION' : 'ADMINISTRATOR ACCOUNT DELETION';
    $('reportSubtitle').textContent = customer
      ? 'Historical consent, verification, settlement and final deletion evidence.'
      : 'Historical administrator identity, share clearance, certificate and deletion evidence.';
    document.title = title + ' | SkyleLight Admin';
    const status = customer ? finalStatus(record) : first(record, ['final_deletion_status', 'deletion_status', 'status'], null);
    const meta = [
      ['Record reference', ref],
      ['Actual deletion date', formatDate(deletionDate(record))],
      ['Final deletion status', text(status, 'Not supplied')]
    ];
    $('reportMeta').innerHTML = meta.map(([label, value], index) => '<div class="meta-tile"><span>' + escapeHTML(label) + '</span><strong>' +
      (index === 2 ? badge(status) : escapeHTML(value)) + '</strong></div>').join('');
    let body = '';
    sections.forEach((section) => {
      body += '<section class="report-section"><div class="report-section-heading"><span class="report-section-icon"><i class="fa-solid ' + section.icon + '"></i></span><div><h2>' +
        escapeHTML(section.title) + '</h2></div></div>' + renderFieldTable(section.fields) + '</section>';
    });
    body += '<section class="report-section"><div class="report-section-heading"><span class="report-section-icon"><i class="fa-solid fa-clock-rotate-left"></i></span><div><h2>Chronological audit events</h2><p>Relevant events, timestamps and actor identities supplied by the historical source.</p></div></div>' +
      renderEvents(record) + '</section>';
    $('reportBody').innerHTML = body;
    $('reportGenerated').textContent = 'Report viewed: ' + formatDate(new Date(), true);
    if (name) $('adminAvatar').textContent = String(name).split(/\s+/).slice(0, 2).map((part) => part[0] || '').join('').toUpperCase();
  }
  async function loadReport() {
    const type = params.get('type');
    const id = params.get('id');
    if (!['customer', 'admin'].includes(type) || !id) {
      $('reportNotice').textContent = 'The audit report link is incomplete. Return to the deletion archive and select a record.';
      $('reportNotice').className = 'notice error';
      $('reportNotice').hidden = false;
      $('reportBody').innerHTML = '<p class="report-empty">A valid account category and historical record identifier are required.</p>';
      return;
    }
    try {
      const url = type === 'customer' ? ENDPOINTS.customerReport(id) : ENDPOINTS.adminReport(id);
      const payload = await requestJSON(url);
      const record = payload?.record || payload?.data?.record || payload?.data || payload?.audit || payload;
      if (!record || typeof record !== 'object' || Array.isArray(record)) throw new Error('The API response did not contain an audit snapshot.');
      if (payload?.permissions && !record.permissions) record.permissions = payload.permissions;
      renderReport(record, type);
    } catch (error) {
      $('reportNotice').textContent = error.message || 'Unable to load this audit report.';
      $('reportNotice').className = 'notice error';
      $('reportNotice').hidden = false;
      $('reportBody').innerHTML = '<p class="report-empty">The audit snapshot could not be loaded. Confirm administrator authorization and the configured historical audit endpoint, then try again.</p>';
    }
  }

  function setupShell() {
    const sidebar = $('sidebar');
    const scrim = $('sidebarScrim');
    const toggle = $('sidebarToggle');
    const close = $('sidebarClose');
    const setOpen = (open) => {
      if (!sidebar || !toggle || !scrim) return;
      sidebar.classList.toggle('is-open', open);
      scrim.hidden = !open;
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
    };
    toggle?.addEventListener('click', () => setOpen(!sidebar.classList.contains('is-open')));
    close?.addEventListener('click', () => setOpen(false));
    scrim?.addEventListener('click', () => setOpen(false));
    document.addEventListener('keydown', (event) => { if (event.key === 'Escape') setOpen(false); });
    const themeButton = $('themeToggle');
    const applyTheme = (theme) => {
      document.documentElement.setAttribute('data-theme', theme);
      try { localStorage.setItem('sl-theme', theme); } catch (_) {}
      if (themeButton) {
        const icon = themeButton.querySelector('i');
        if (icon) icon.className = theme === 'dark' ? 'fa-solid fa-sun' : 'fa-solid fa-moon';
        themeButton.setAttribute('aria-label', theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
      }
    };
    let theme = 'light';
    try { theme = localStorage.getItem('sl-theme') === 'dark' ? 'dark' : 'light'; } catch (_) {}
    applyTheme(theme);
    themeButton?.addEventListener('click', () => applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'));
  }
  function setupList() {
    document.querySelectorAll('.account-tab').forEach((tab) => tab.addEventListener('click', () => {
      state.type = tab.dataset.type;
      state.page = 1;
      document.querySelectorAll('.account-tab').forEach((item) => {
        const active = item === tab;
        item.classList.toggle('is-active', active);
        item.setAttribute('aria-selected', String(active));
      });
      $('customerPanel').hidden = state.type !== 'customer';
      $('adminPanel').hidden = state.type !== 'admin';
      $('recordSearch').value = '';
      $('statusFilter').value = '';
      renderList(state.type);
      loadRecords(state.type);
    }));
    $('recordSearch')?.addEventListener('input', () => { state.page = 1; renderList(state.type); });
    $('statusFilter')?.addEventListener('change', () => { state.page = 1; renderList(state.type); });
    $('pagination')?.addEventListener('click', (event) => {
      const button = event.target.closest('[data-page]');
      if (!button || button.disabled) return;
      state.page = Number(button.dataset.page);
      renderList(state.type);
    });
    document.addEventListener('click', (event) => {
      const retry = event.target.closest('[data-retry]');
      if (retry) loadRecords(retry.dataset.retry, true);
    });
    $('refreshRecords')?.addEventListener('click', async () => {
      const button = $('refreshRecords');
      button.disabled = true;
      await Promise.all([loadRecords('customer', true), loadRecords('admin', true)]);
      button.disabled = false;
    });
    loadRecords('customer');
    loadRecords('admin');
  }

  setupShell();
  if (isReportPage) {
    $('printReport')?.addEventListener('click', () => window.print());
    loadReport();
  } else {
    setupList();
  }
})();