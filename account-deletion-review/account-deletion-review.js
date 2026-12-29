(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const core = window.SkyleLightDeletionCore;
  const params = new URLSearchParams(window.location.search);
  const page = document.body.dataset.page || '';
  const requestId = params.get('request_id') || params.get('id') || '';
  const state = { permissions: {}, request: null, template: null, dispatchKey: '', uploadKey: '', uploadFingerprint: '', settlement: null, paymentBusy: false, records: [], page: 1, pageSize: 10 };

  const value = (obj, keys, fallback = '—') => {
    for (const key of keys) {
      const found = key.split('.').reduce((o, k) => o == null ? undefined : o[k], obj);
      if (found !== undefined && found !== null && found !== '') return found;
    }
    return fallback;
  };
  const safe = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const date = v => {
    if (!v || v === '—') return '—';
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? safe(v) : new Intl.DateTimeFormat('en-GB',{day:'2-digit',month:'short',year:'numeric'}).format(d);
  };
  const dateTime = v => {
    if (!v || v === '—') return '—';
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? safe(v) : new Intl.DateTimeFormat('en-GB',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}).format(d);
  };
  const money = v => {
    if (v === null || v === undefined || v === '') return '—';
    const n = Number(v);
    return Number.isFinite(n) ? new Intl.NumberFormat('en-NG',{style:'currency',currency:'NGN',maximumFractionDigits:2}).format(n) : safe(v);
  };
  const statusClass = v => {
    const s = String(v || '').toLowerCase().replace(/[\s_]+/g,'-');
    if (['approved','eligible','successful','success','verified','match','paid','complete','completed'].includes(s)) return 'success';
    if (['pending','processing','under-review','awaiting','in-progress','missing'].includes(s)) return 'pending';
    if (['rejected','failed','mismatch','error'].includes(s)) return 'failed';
    if (s.includes('unreadable')) return 'unreadable';
    if (s.includes('unverified')) return 'unverified';
    return 'neutral';
  };
  const badge = v => '<span class="status-badge '+statusClass(v)+'">'+safe(v || 'Not supplied')+'</span>';
  const payload = r => r && r.data && typeof r.data === 'object' ? r.data : (r || {});
  const recordsFrom = r => {
    const p = payload(r);
    const candidates = [p.eligible_requests,p.requests,p.records,p.results,p.items,p.documents,p.document_history,p.data];
    return candidates.find(Array.isArray) || [];
  };
  const show = (id, message, kind = '') => {
    const el = $(id); if (!el) return;
    el.className = ('notice '+kind).trim(); el.textContent = message; el.hidden = false;
  };
  const hide = id => { if ($(id)) $(id).hidden = true; };
  const explainApiError = error => {
    const message=String(error?.message || 'The request could not be completed.');
    if (/non-JSON response/i.test(message)) return 'The review service returned a non-JSON response ('+(message.match(/HTTP \d+/)?.[0] || 'HTTP status unavailable')+'). The frontend is reachable, but the required backend JSON handler is not connected or is returning an HTML page. No records or workflow outcomes have been assumed.';
    return message;
  };
  const denied = message => {
    const main = $('main-content');
    if (main) main.innerHTML = '<section class="review-panel"><div class="table-state"><i class="fa-solid fa-lock"></i><strong>Access unavailable</strong><small>'+safe(message || 'Your account is not authorised to view this workspace.')+'</small><a class="button button-secondary" href="../Dashboard-Fix/dashboard.html">Return to dashboard</a></div></section>';
  };
  const getPermissions = async () => {
    const response = await window.SkyleLightAPI.getAccountDeletionReviewPermissions();
    state.permissions = payload(response).permissions || payload(response).viewer_permissions || {};
    return state.permissions;
  };
  const has = key => core && core.hasPermission(state.permissions,key);
  const requestKey = () => requestId || value(state.request,['request_id','id'],'');
  const setAvatar = () => {
    const admin = state.permissions.viewer || state.permissions.admin || {};
    const name = admin.name || admin.full_name || '';
    if ($('adminAvatar') && name) $('adminAvatar').textContent = name.trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();
  };

  function setupSidebar() {
    const sidebar=$('sidebar'), scrim=$('sidebarScrim'), toggle=$('sidebarToggle'), close=$('sidebarClose');
    if (!sidebar || !toggle || !scrim) return;
    const setOpen = open => {
      sidebar.classList.toggle('is-open', open);
      scrim.hidden = !open;
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
      document.body.classList.toggle('navigation-open', open);
    };
    toggle.addEventListener('click', () => setOpen(!sidebar.classList.contains('is-open')));
    close?.addEventListener('click', () => setOpen(false));
    scrim.addEventListener('click', () => setOpen(false));
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') setOpen(false);
    });
    sidebar.querySelectorAll('a').forEach(link => link.addEventListener('click', () => {
      if (window.matchMedia('(max-width: 1024px)').matches) setOpen(false);
    }));
  }

  function renderRequests() {
    const query=$('requestSearch')?.value.trim().toLowerCase() || '';
    const status=$('requestStatusFilter')?.value || '';
    const filtered=state.records.filter(r=>{
      const ref=String(value(r,['user_reference','user_ref','customer_reference','reference','request_id'],'')).toLowerCase();
      const name=String(value(r,['customer_name','full_name','name'],'')).toLowerCase();
      const st=String(value(r,['request_status','status'],'')).toLowerCase();
      return (!query || ref.includes(query) || name.includes(query)) && (!status || st===status);
    });
    const pages=Math.max(1,Math.ceil(filtered.length/state.pageSize));
    state.page=Math.min(state.page,pages);
    const pageRows=filtered.slice((state.page-1)*state.pageSize,state.page*state.pageSize);
    $('eligibleTotal').textContent=String(state.records.length);
    $('requestSummary').textContent=filtered.length+' eligible request'+(filtered.length===1?'':'s')+' · Page '+state.page+' of '+pages;
    $('requestRows').innerHTML=pageRows.length ? pageRows.map(r=>{
      const id=value(r,['request_id','id','deletion_request_id'],'');
      const ref=value(r,['user_reference','user_ref','customer_reference','reference'],'—');
      const name=value(r,['customer_name','full_name','name'],'Customer details restricted');
      const submitted=date(value(r,['submitted_at','submission_date','created_at'],null));
      const eligible=date(value(r,['eligibility_date','waiting_period_ends_at','eligible_at'],null));
      const eligibility=value(r,['eligibility_status','waiting_period_status','eligibility_label'],'—');
      const st=value(r,['request_status','status'],'Unknown');
      const reviewAction=id?'<a class="button button-secondary button-small" href="request.html?request_id='+encodeURIComponent(id)+'">Review <i class="fa-solid fa-arrow-right"></i></a>':'<span class="status-badge neutral">Reference unavailable</span>';
      return '<tr><td class="tabular">'+safe(ref)+'</td><td>'+safe(name)+'</td><td>'+badge(st)+'</td><td class="tabular">'+submitted+'</td><td><strong>'+eligible+'</strong><br>'+badge(eligibility)+'</td><td class="action-col">'+reviewAction+'</td></tr>';
    }).join('') : '<tr><td colspan="6"><div class="table-state"><strong>No eligible requests found</strong><small>There are no backend-returned eligible requests matching this view.</small></div></td></tr>';
    $('requestPagination').innerHTML=Array.from({length:pages},(_,i)=>'<button type="button" data-page="'+(i+1)+'" '+(i+1===state.page?'aria-current="page"':'')+'>'+(i+1)+'</button>').join('');
  }

  async function loadRequests() {
    try {
      const permissions=await getPermissions();
      if (!core.hasPermission(permissions,'can_review_deletion_requests')) { denied('Privacy reviewer permission is required.'); return; }
      setAvatar();
      const result=await window.SkyleLightAPI.getEligibleDeletionRequests(1,500);
      state.records=recordsFrom(result);
      const filter=$('requestStatusFilter');
      const statuses=[...new Set(state.records.map(r=>String(value(r,['request_status','status'],''))).filter(Boolean))];
      filter.innerHTML='<option value="">All returned statuses</option>'+statuses.map(s=>'<option value="'+safe(s.toLowerCase())+'">'+safe(s)+'</option>').join('');
      renderRequests();
      hide('requestNotice');
    } catch (error) {
      $('requestRows').innerHTML='<tr><td colspan="6"><div class="table-state"><strong>Request queue unavailable</strong><small>'+safe(explainApiError(error))+'</small></div></td></tr>';
      $('requestSummary').textContent='Unable to load requests';
      show('requestNotice',explainApiError(error),'error');
    }
  }

  function renderSnapshot(snapshot) {
    const allowed=has('can_view_sensitive') || snapshot?.permissions?.can_view_sensitive===true;
    const items=[
      ['User reference',value(snapshot,['user_reference','user_ref','customer_reference'])],
      ['Customer name',value(snapshot,['customer_name','full_name','name'])],
      ['Email',core.maskSensitive(value(snapshot,['email','contact.email'],''),allowed)],
      ['Phone',core.maskSensitive(value(snapshot,['phone','phone_number','contact.phone'],''),allowed)],
      ['Deletion reason',value(snapshot,['deletion_reason','reason'])],
      ['Submission date',dateTime(value(snapshot,['submitted_at','submission_date','created_at'],null))],
      ['Main Wallet at submission',money(value(snapshot,['main_balance_at_submission','submission_snapshot.main_balance'],null))],
      ['Bonus balance at submission',money(value(snapshot,['bonus_balance_at_submission','submission_snapshot.bonus_balance'],null))],
      ['First-review Main Wallet',money(value(snapshot,['first_review_main_balance','first_review_snapshot.main_balance'],null))],
      ['First-review Bonus balance',money(value(snapshot,['first_review_bonus_balance','first_review_snapshot.bonus_balance'],null))],
      ['Review timestamp',dateTime(value(snapshot,['reviewed_at','review_timestamp'],null))],
      ['Reviewer',value(snapshot,['reviewer_name','reviewer_identity','reviewed_by'])],
      ['Request status',value(snapshot,['request_status','status'],'Unknown')]
    ];
    $('firstReviewSnapshot').innerHTML=items.map(([label,val])=>'<div class="detail-item"><span>'+safe(label)+'</span><strong>'+safe(val)+'</strong></div>').join('');
    $('requestReference').textContent='Reference: '+value(snapshot,['user_reference','request_id','id'],'Unavailable');
    $('requestStatus').textContent=value(snapshot,['request_status','status'],'Unknown');
    const frozen=snapshot?.consent_dispatch_success===true && snapshot?.account_frozen===true;
    $('freezeStatus').className='status-badge '+(frozen?'success':'neutral');
    $('freezeStatus').textContent=frozen?'Account frozen · backend confirmed':'Account active at this stage';
  }

  function renderTemplate(template) {
    state.template=template;
    const id=value(template,['template_id','id'],'');
    const version=value(template,['version','template_version'],'');
    const url=value(template,['download_url','file_url','url'],'');
    $('templateDescription').textContent=id ? value(template,['file_name','name'],'Blank consent template')+' · Version '+(version || 'not supplied') : 'No reusable blank consent template was supplied by the backend.';
    if (url && (/^https?:\/\//i.test(url) || url.startsWith('/'))) { $('templateDownload').href=url; $('templateDownload').hidden=false; }
    const enabled=core.canDispatchConsent(template,has('can_dispatch_consent'),$('reviewAcknowledged')?.checked===true);
    $('dispatchConsent').disabled=!enabled;
    $('dispatchHint').textContent=enabled?'Dispatch is recorded by the backend. The returned response determines whether the account is frozen.':(! $('reviewAcknowledged')?.checked?'Review the snapshot and confirm the acknowledgement before dispatch.':'Dispatch requires reviewer permission and a backend-managed template.');
  }

  function renderDocumentsUnavailable(error) {
    $('documentHistory').innerHTML='<div class="table-state"><strong>Document history unavailable</strong><small>'+safe(explainApiError(error))+'</small></div>';
  }

  function renderDocuments(response) {
    const list=recordsFrom(response);
    if (!list.length) { $('documentHistory').innerHTML='<div class="table-state"><strong>No consent submissions recorded</strong><small>Previous submissions will remain listed here after upload.</small></div>'; return; }
    $('documentHistory').innerHTML='<div class="history-list">'+list.map(doc=>{
      const status=value(doc,['verification_status','status'],'Pending verification');
      const rejected=/reject/i.test(String(status));
      return '<article class="history-item '+(rejected?'rejected':'')+'"><div class="history-meta"><strong>'+safe(value(doc,['file_name','document_name','name'],'Consent document'))+'</strong><span>'+safe(value(doc,['document_reference','document_id','id'],'Reference unavailable'))+' · '+dateTime(value(doc,['uploaded_at','created_at'],null))+' · Version '+safe(value(doc,['version','document_version'],'—'))+'</span></div>'+badge(status)+'</article>';
    }).join('')+'</div>';
  }

  async function loadRequestDetail() {
    if (!requestId) { denied('A deletion request reference is required.'); return; }
    try {
      const permissions=await getPermissions();
      if (!core.hasPermission(permissions,'can_review_deletion_requests')) { denied('Privacy reviewer permission is required.'); return; }
      setAvatar();
      const results=await Promise.allSettled([
        window.SkyleLightAPI.getDeletionFirstReview(requestId),
        window.SkyleLightAPI.getDeletionConsentTemplate(requestId),
        window.SkyleLightAPI.getDeletionConsentDocuments(requestId)
      ]);
      if (results[0].status!=='fulfilled') throw results[0].reason;
      const snapshot=payload(results[0].value).snapshot || payload(results[0].value).record || payload(results[0].value);
      state.request=snapshot; renderSnapshot(snapshot);
      if (results[1].status==='fulfilled') renderTemplate(payload(results[1].value).template || payload(results[1].value));
      else { $('templateDescription').textContent='Template unavailable: '+results[1].reason.message; }
      if (results[2].status==='fulfilled') renderDocuments(results[2].value);
      else renderDocumentsUnavailable(results[2].reason);
    } catch(error) { show('detailNotice','Unable to load the first-review snapshot: '+explainApiError(error),'error'); }
  }

  async function dispatchConsent() {
    if (!core.canDispatchConsent(state.template,has('can_dispatch_consent'),$('reviewAcknowledged')?.checked===true)) return;
    const button=$('dispatchConsent'); button.disabled=true; button.textContent='Dispatching…';
    if (!state.dispatchKey) state.dispatchKey='consent:'+requestId+':'+value(state.template,['template_id','id'],'blank')+':'+value(state.template,['version','template_version'],'current');
    try {
      const result=payload(await window.SkyleLightAPI.dispatchDeletionConsent(requestId,value(state.template,['template_id','id']),value(state.template,['version','template_version'],''),state.dispatchKey));
      const frozen=core.isAccountFrozen(result);
      $('freezeStatus').className='status-badge '+(frozen?'success':'neutral');
      $('freezeStatus').textContent=frozen?'Account frozen · backend confirmed':'Account remains active · backend did not confirm freezing';
      if (result.dispatch_success===true) show('dispatchNotice',result.message || (frozen?'Consent dispatched and account freeze confirmed by backend.':'Consent dispatch confirmed; account freeze was not confirmed.'),'success');
      else show('dispatchNotice',result.message || 'The backend did not confirm consent dispatch. You may safely retry using the same request key.','error');
    } catch(error) { show('dispatchNotice','Consent dispatch failed: '+error.message+' Retry will reuse the same idempotency key.','error'); }
    finally { button.disabled=!core.canDispatchConsent(state.template,has('can_dispatch_consent'),$('reviewAcknowledged')?.checked===true); button.innerHTML='<i class="fa-solid fa-paper-plane"></i> Send Consent Form'; }
  }

  async function uploadConsent(event) {
    event.preventDefault();
    const file=$('consentFile').files?.[0];
    if (!file || !core.isConsentDocumentFile(file)) { show('uploadNotice','Choose a supported PDF, DOC or DOCX document.','error'); return; }
    if (!has('can_upload_consent_document')) { show('uploadNotice','Your account is not authorised to upload consent documents.','error'); return; }
    const button=$('uploadConsent'); button.disabled=true; $('uploadProgressTrack').hidden=false; $('uploadProgress').style.width='0%';
    $('uploadProgressLabel').textContent='Preparing upload…';
    if (!state.uploadKey) state.uploadKey='consent-upload:'+requestId+':'+file.name+':'+file.size+':'+file.lastModified;
    try {
      const result=payload(await window.SkyleLightAPI.uploadDeletionConsentDocument(requestId,file,state.uploadKey,pct=>{ $('uploadProgress').style.width=pct+'%'; $('uploadProgressLabel').textContent='Uploading '+pct+'%'; }));
      $('uploadProgress').style.width='100%'; $('uploadProgressLabel').textContent='Upload complete';
      const uploadState=String(value(result,['upload_status','document_status','status'],'Unknown'));
      if (result.upload_success===true || ['success','successful','uploaded','received'].includes(uploadState.toLowerCase())) {
        show('uploadNotice',result.message || 'The backend confirmed receipt of the consent document. Verification status is shown in document history.','success');
        $('consentUploadForm').reset(); $('uploadSelection').textContent='No document selected.';
        state.uploadKey=''; state.uploadFingerprint='';
        try {
          const history=await window.SkyleLightAPI.getDeletionConsentDocuments(requestId);
          renderDocuments(history);
        } catch (historyError) {
          show('uploadNotice','The backend confirmed the upload, but document history could not be refreshed: '+historyError.message,'');
        }
      } else {
        show('uploadNotice',result.message || 'Backend response received. Upload status: '+uploadState+'. Check document history before retrying.','');
      }
    } catch(error) { show('uploadNotice','Upload not confirmed: '+explainApiError(error)+' You can retry; the same idempotency key will be reused.','error'); }
    finally { button.disabled=!has('can_upload_consent_document') || !$('consentFile').files?.length; }
  }

  function renderFields(rows) {
    if (!Array.isArray(rows) || !rows.length) { $('validationRows').innerHTML='<tr><td colspan="5"><div class="table-state"><strong>No validation fields returned</strong><small>The backend has not supplied document extraction results for this case.</small></div></td></tr>'; return; }
    const allowed=has('can_view_sensitive');
    $('validationRows').innerHTML=rows.map(row=>{
      const sensitive=row.sensitive===true || /bvn|nin|account number|bank account/i.test(String(row.field_label || row.field || ''));
      const expected=sensitive?core.maskSensitive(row.expected_value,allowed):value(row,['expected_value']);
      const extracted=sensitive?core.maskSensitive(row.extracted_value,allowed):value(row,['extracted_value']);
      const outcome=String(value(row,['validation_outcome','outcome','status'],'unreadable/unverified'));
      const confidence=value(row,['ocr_confidence','confidence','quality'],'—');
      return '<tr><td>'+safe(value(row,['field_label','field','label'],'Required field'))+'</td><td>'+safe(expected)+'</td><td>'+safe(extracted)+'</td><td>'+badge(outcome)+'</td><td>'+safe(confidence)+'</td></tr>';
    }).join('');
  }

  function detailItems(target, items) {
    $(target).innerHTML=items.map(([label,val])=>'<div class="detail-item"><span>'+safe(label)+'</span><strong>'+safe(val)+'</strong></div>').join('');
  }

  function renderSettlement(data) {
    state.settlement=data.settlement || data.case || data;
    const settlement=state.settlement;
    const allowed=has('can_view_sensitive') || settlement.permissions?.can_view_sensitive===true;
    const beneficiary=settlement.beneficiary || data.beneficiary || {};
    const rows=data.validation_results || data.validation?.fields || data.document_validation?.fields || (Array.isArray(data.validation)?data.validation:null) || settlement.validation_results || [];
    renderFields(rows);
    $('validationSummary').textContent=value(data,['validation_summary','validation_status'],'Validation results supplied by backend');
    $('settlementReference').textContent='Case: '+value(settlement,['settlement_reference','case_reference','id'],requestId);
    const payState=core.paymentState(value(settlement,['payment_state','payment_status'],''));
    $('paymentState').className='status-badge '+statusClass(payState);
    $('paymentState').textContent=payState;
    detailItems('settlementDetails',[
      ['Main Wallet settlement amount',money(value(settlement,['main_wallet_settlement_amount','settlement_amount','amount'],null))],
      ['Consent document reference',value(settlement,['consent_document_reference','document_reference'])],
      ['Consent document version',value(settlement,['consent_document_version','document_version'])],
      ['Payment state',payState],
      ['Reconciliation status',value(settlement,['reconciliation_status'])]
    ]);
    detailItems('beneficiaryDetails',[
      ['Beneficiary name',value(beneficiary,['name','beneficiary_name'])],
      ['Bank',value(beneficiary,['bank_name','bank'])],
      ['Account number',core.maskSensitive(value(beneficiary,['account_number','bank_account'],''),allowed)],
      ['BVN',core.maskSensitive(value(beneficiary,['bvn'],''),allowed)],
      ['NIN',core.maskSensitive(value(beneficiary,['nin'],''),allowed)]
    ]);
    const attempts=data.payment_attempts || settlement.payment_attempts || [];
    $('paymentAttempts').innerHTML=attempts.length?attempts.map((a,i)=>'<tr><td>'+(i+1)+'</td><td>'+dateTime(value(a,['created_at','attempted_at'],null))+'</td><td>'+safe(value(a,['payment_reference','reference']))+'</td><td>'+badge(core.paymentState(value(a,['payment_state','status'],'')))+'</td><td>'+badge(value(a,['reconciliation_status'],'Not supplied'))+'</td></tr>').join(''):'<tr><td colspan="5">No previous payment attempts returned.</td></tr>';
    const canPay=core.canSettle(settlement) && has('can_settle_payments');
    $('paySettle').disabled=!canPay || state.paymentBusy;
    $('settleEligibility').textContent=canPay?'Backend confirms settlement preconditions have passed. Admin secret-key authorisation is still required.':'Pay/Settle is unavailable until the backend confirms eligibility and your permissions allow settlement.';
  }

  async function loadSettlement() {
    if (!requestId) { denied('A settlement case reference is required.'); return; }
    try {
      const permissions=await getPermissions();
      if (!core.hasPermission(permissions,'can_review_cfo_settlements')) { denied('CFO settlement review permission is required.'); return; }
      setAvatar();
      const response=payload(await window.SkyleLightAPI.getCfoSettlementReview(requestId));
      renderSettlement(response);
    } catch(error) { show('settlementNotice','Unable to load CFO settlement review: '+explainApiError(error),'error'); }
  }

  function openSecretModal() {
    if (!state.settlement || !core.canSettle(state.settlement) || !has('can_settle_payments')) return;
    $('secretKeyModal').hidden=false; $('adminSecretKey').value=''; $('adminSecretKey').focus();
  }
  function closeSecretModal() { $('secretKeyModal').hidden=true; $('adminSecretKey').value=''; }
  async function submitSettlement(event) {
    event.preventDefault();
    if (state.paymentBusy || !core.canSettle(state.settlement) || !has('can_settle_payments')) return;
    const input=$('adminSecretKey'); const secretKey=input.value;
    if (!secretKey) return;
    input.value='';
    state.paymentBusy=true; $('confirmSettlement').disabled=true; $('paySettle').disabled=true;
    const settleId=value(state.settlement,['settlement_id','id'],requestId);
    const version=value(state.settlement,['version','settlement_version'],'current');
    const idempotencyKey=value(state.settlement,['idempotency_key'],'settlement:'+settleId+':'+version);
    closeSecretModal();
    show('settlementNotice','Settlement request submitted. Waiting for the backend payment outcome…');
    try {
      const result=payload(await window.SkyleLightAPI.settleDeletionRequest(requestId,secretKey,idempotencyKey));
      const returnedState=core.paymentState(value(result,['payment_state','payment_status'],''));
      $('paymentState').className='status-badge '+statusClass(returnedState);
      $('paymentState').textContent=returnedState;
      if (returnedState==='Successful') show('settlementNotice',result.message || 'The backend confirmed that the settlement was successful.','success');
      else if (returnedState==='Failed') show('settlementNotice',result.message || 'The backend reported that settlement failed.','error');
      else show('settlementNotice',result.message || 'Backend payment state: '+returnedState+'. No successful payment is assumed.','');
      if (Array.isArray(result.payment_attempts)) $('paymentAttempts').innerHTML=result.payment_attempts.map((a,i)=>'<tr><td>'+(i+1)+'</td><td>'+dateTime(value(a,['created_at','attempted_at'],null))+'</td><td>'+safe(value(a,['payment_reference','reference']))+'</td><td>'+badge(core.paymentState(value(a,['payment_state','status'],'')))+'</td><td>'+badge(value(a,['reconciliation_status'],'Not supplied'))+'</td></tr>').join('');
    } catch(error) { show('settlementNotice','Settlement outcome was not confirmed: '+error.message+' Check the case status before retrying.','error'); }
    finally { state.paymentBusy=false; $('confirmSettlement').disabled=false; $('paySettle').disabled=!(core.canSettle(state.settlement)&&has('can_settle_payments')); }
  }

  if (!window.SkyleLightAPI || !core) { denied('The shared SkyleLight API client or review helpers are unavailable.'); return; }
  setupSidebar();
  if (page==='deletion-requests') {
    $('refreshRequests')?.addEventListener('click',loadRequests);
    $('requestSearch')?.addEventListener('input',()=>{state.page=1;renderRequests();});
    $('requestStatusFilter')?.addEventListener('change',()=>{state.page=1;renderRequests();});
    $('requestPagination')?.addEventListener('click',e=>{const b=e.target.closest('[data-page]');if(b){state.page=Number(b.dataset.page);renderRequests();}});
    loadRequests();
  } else if (page==='deletion-request-detail') {
    $('dispatchConsent')?.addEventListener('click',dispatchConsent);
    $('reviewAcknowledged')?.addEventListener('change',()=>renderTemplate(state.template || {}));
    $('consentFile')?.addEventListener('change',()=>{const file=$('consentFile').files?.[0];const fingerprint=file?[file.name,file.size,file.lastModified].join(':'):'';if(state.uploadFingerprint!==fingerprint){state.uploadKey='';state.uploadFingerprint=fingerprint;} $('uploadSelection').textContent=file?file.name+' · '+Math.ceil(file.size/1024)+' KB':'No document selected.';$('uploadConsent').disabled=!file || !has('can_upload_consent_document');});
    $('consentUploadForm')?.addEventListener('submit',uploadConsent);
    loadRequestDetail();
  } else if (page==='cfo-settlement') {
    $('paySettle')?.addEventListener('click',openSecretModal);
    $('closeSecretModal')?.addEventListener('click',closeSecretModal);
    $('cancelSecretKey')?.addEventListener('click',closeSecretModal);
    $('secretKeyModal')?.addEventListener('click',e=>{if(e.target===$('secretKeyModal'))closeSecretModal();});
    $('secretKeyForm')?.addEventListener('submit',submitSettlement);
    loadSettlement();
  }
})();
