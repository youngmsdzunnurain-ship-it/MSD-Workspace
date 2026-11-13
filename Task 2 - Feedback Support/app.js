(function () {
  'use strict';
  const api = window.FeedbackSupportAPI.createClient();
  const $ = id => document.getElementById(id);
  const state = {
    feedback: { page:1, limit:20, search:'', category:'', status:'', dateFrom:'', dateTo:'', rows:[], pagination:{} },
    tickets: { page:1, limit:20, search:'', category:'', status:'', dateFrom:'', dateTo:'', rows:[], pagination:{} },
    feedbackSummary:null, ticketSummary:null, activeRecord:null
  };
  const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const text = value => value == null || value === '' ? '—' : String(value);
  const statusClass = value => String(value || '').toLowerCase().replace(/[^a-z]+/g,'-').replace(/^-|-$/g,'');
  const notice = (message, kind='info') => {
    const node = $('page-notice');
    node.hidden = false;
    node.className = 'notice' + (kind === 'error' ? ' error' : kind === 'success' ? ' success' : '');
    node.replaceChildren();
    const icon = document.createElement('i');
    icon.className = kind === 'error' ? 'fa-solid fa-circle-exclamation' : kind === 'success' ? 'fa-solid fa-circle-check' : 'fa-solid fa-circle-info';
    icon.setAttribute('aria-hidden','true');
    const span = document.createElement('span');
    span.textContent = message;
    node.append(icon,span);
  };
  const payload = (filters) => Object.fromEntries(Object.entries({
    page:filters.page, limit:filters.limit, search:filters.search, category:filters.category,
    status:filters.status, dateFrom:filters.dateFrom, dateTo:filters.dateTo
  }).filter(([,value]) => value !== '' && value != null));

  function setOptions(select, options, firstLabel) {
    const previous = select.value;
    select.replaceChildren(new Option(firstLabel,''));
    (options || []).forEach(item => {
      const value = typeof item === 'string' ? item : item.value ?? item.name ?? item.label;
      if (value != null) select.add(new Option(String(value),String(value)));
    });
    if ([...select.options].some(option => option.value === previous)) select.value = previous;
  }

  function renderChips(target, statuses, counts, type) {
    const root = $(target); root.replaceChildren();
    const all = document.createElement('button');
    all.className = 'status-chip'; all.type = 'button'; all.textContent = 'All';
    all.setAttribute('aria-pressed', String(!state[type].status));
    all.addEventListener('click', () => applyStatus(type,''));
    root.append(all);
    (statuses || []).forEach(status => {
      const name = typeof status === 'string' ? status : status.value ?? status.name;
      if (!name) return;
      const button = document.createElement('button'); button.type = 'button'; button.className='status-chip';
      button.textContent = name;
      const count = counts?.[name] ?? counts?.[name.toLowerCase()];
      if (count != null) { const badge=document.createElement('b'); badge.textContent=String(count); button.append(badge); }
      button.setAttribute('aria-pressed',String(state[type].status === name));
      button.addEventListener('click',() => applyStatus(type,name)); root.append(button);
    });
  }

  function applyStatus(type, status) {
    state[type].status = status; state[type].page=1;
    $(type === 'feedback' ? 'feedback-status' : 'ticket-status').value=status;
    loadList(type);
  }

  function renderPagination(type) {
    const root = $(type === 'feedback' ? 'feedback-pagination' : 'ticket-pagination');
    const p = state[type].pagination || {};
    const page = Number(p.page ?? state[type].page), pages = Number(p.totalPages ?? p.pages ?? 1);
    const total = Number(p.total ?? p.totalRecords ?? 0);
    root.replaceChildren();
    const summary=document.createElement('span'); summary.textContent = total ? 'Page '+page+' of '+pages+' · '+total+' records' : 'No records'; root.append(summary);
    const controls=document.createElement('div'); controls.className='pagination-controls';
    [['Previous',page<=1,page-1],['Next',page>=pages,page+1]].forEach(([label,disabled,next]) => {
      const button=document.createElement('button'); button.type='button'; button.textContent=label; button.disabled=disabled;
      button.addEventListener('click',()=>{state[type].page=next;loadList(type);}); controls.append(button);
    });
    root.append(controls);
  }

  function renderRows(type) {
    const isFeedback=type==='feedback', rows=state[type].rows || [];
    const root=$(isFeedback?'feedback-rows':'ticket-rows'); root.replaceChildren();
    $(isFeedback?'feedback-count':'ticket-count').textContent=(state[type].pagination?.total ?? rows.length)+' records';
    if (!rows.length) {
      const tr=document.createElement('tr'), td=document.createElement('td'); td.colSpan=isFeedback?6:7; td.className='empty-state'; td.textContent='No records match these filters.'; tr.append(td); root.append(tr); return;
    }
    rows.forEach(record => {
      const tr=document.createElement('tr');
      const cells=isFeedback ? [
        '<span class="cell-primary">'+escapeHTML(record.user_name || 'Unnamed user')+'</span>',
        '<span class="cell-primary">'+escapeHTML(record.subject || 'No subject')+'</span><span class="cell-secondary">'+escapeHTML(record.message_preview || '')+'</span>',
        escapeHTML(record.feedback_type || record.category || '—'),
        '<span class="status-badge '+statusClass(record.status)+'">'+escapeHTML(record.status)+'</span>',
        escapeHTML(record.created_at || '—')
      ] : [
        '<span class="record-id">'+escapeHTML(record.ticket_reference)+'</span>',
        '<span class="cell-primary">'+escapeHTML(record.user_name || 'Unnamed user')+'</span><span class="cell-secondary">'+escapeHTML(record.subject || record.description_preview || 'No subject')+'</span>',
        escapeHTML(record.category || '—'),
        '<span class="status-badge '+statusClass(record.status)+'">'+escapeHTML(record.status)+'</span>',
        record.has_response ? 'Answered' : 'Awaiting response',
        escapeHTML(record.created_at || '—')
      ];
      const labels=isFeedback
        ? ['Customer','Subject / feedback','Category','Status','Date']
        : ['Ticket','Customer / subject','Category','Status','Response','Date'];
      cells.forEach((html,index)=>{
        const td=document.createElement('td');
        td.dataset.label=labels[index];
        td.innerHTML=html;
        tr.append(td);
      });
      const actionCell=document.createElement('td');
      actionCell.dataset.label='Action';
      const button=document.createElement('button');
      button.type='button';button.className='text-action';button.textContent='View details';
      button.addEventListener('click',()=>openDetails(type,record));actionCell.append(button);tr.append(actionCell);root.append(tr);
    });
  }

  async function loadList(type) {
    const filters=state[type];
    if (filters.dateFrom && filters.dateTo && filters.dateFrom>filters.dateTo) {
      notice('The start date cannot be later than the end date.','error'); return;
    }
    const root=$(type==='feedback'?'feedback-rows':'ticket-rows');
    root.innerHTML='<tr><td colspan="'+(type==='feedback'?6:7)+'" class="empty-state">Loading records…</td></tr>';
    try {
      const result=type==='feedback' ? await api.feedback.list(payload(filters)) : await api.tickets.list(payload(filters));
      state[type].rows=result[type] || result.records || [];
      state[type].pagination=result.pagination || {};
      renderRows(type);renderPagination(type);
      renderChips(type==='feedback'?'feedback-statuses':'ticket-statuses',
        type==='feedback'?state.feedbackSummary?.options?.statuses:state.ticketSummary?.options?.statuses,
        type==='feedback'?state.feedbackSummary?.summary?.by_status:state.ticketSummary?.summary?.by_status,type);
      return true;
    } catch(error) {
      root.replaceChildren(); const tr=document.createElement('tr'),td=document.createElement('td');
      td.colSpan=type==='feedback'?6:7;td.className='empty-state';td.textContent=error.message;tr.append(td);root.append(tr);
      notice(error.message,'error');
      return false;
    }
  }

  function renderSummary(type, result) {
    const summary=result.summary || {};
    const statuses=result.options?.statuses || [];
    renderChips(type==='feedback'?'feedback-statuses':'ticket-statuses',statuses,summary.by_status,type);
    setOptions($(type==='feedback'?'feedback-category':'ticket-category'),result.options?.categories,
      type==='feedback'?'All categories':'All categories');
    setOptions($(type==='feedback'?'feedback-status':'ticket-status'),statuses,'All statuses');
    if(type==='feedback') {
      $('feedback-total').textContent=summary.total ?? '—';
    } else {
      $('ticket-total').textContent=summary.total ?? '—';
      $('ticket-open').textContent=summary.by_status?.Open ?? summary.by_status?.open ?? '0';
    }
  }

  async function loadSummary(type) {
    try {
      const result=type==='feedback'?await api.feedback.summary():await api.tickets.summary();
      if(type==='feedback') state.feedbackSummary=result; else state.ticketSummary=result;
      renderSummary(type,result);
      return true;
    } catch(error) { notice(error.message,'error'); return false; }
  }

  function addDetail(label,value) {
    const item=document.createElement('div');item.className='detail-item';
    const caption=document.createElement('span');caption.textContent=label;
    const strong=document.createElement('strong');strong.textContent=text(value);
    item.append(caption,strong);return item;
  }

  async function openDetails(type,record) {
    const id=type==='feedback'?record.feedback_id:record.ticket_reference;
    const dialog=$('detail-dialog');$('detail-title').textContent=type==='feedback'?'Feedback details':'Support ticket';
    $('detail-eyebrow').textContent=type==='feedback'?'CUSTOMER FEEDBACK':'SUPPORT REQUEST';
    $('detail-content').textContent='Loading details…';dialog.showModal();
    try {
      const result=type==='feedback'?await api.feedback.details(id):await api.tickets.details(id);
      const detail=result.feedback || result.ticket || result;
      state.activeRecord={type,detail,id};
      const content=$('detail-content');content.replaceChildren();
      const grid=document.createElement('div');grid.className='detail-grid';
      const fields=type==='feedback' ? [
        ['Customer',detail.user_name],['Email',detail.user_email],['Phone',detail.user_phone],
        ['Category',detail.category || detail.feedback_type],['Status',detail.status],
        ['Created',detail.created_at],['Updated',detail.updated_at]
      ] : [
        ['Ticket reference',detail.ticket_reference],['Customer',detail.user_name],['Email',detail.user_email],
        ['Phone',detail.user_phone],['Category',detail.category],['Transaction reference',detail.transaction_reference],
        ['Status',detail.status],['Created',detail.created_at],['Updated',detail.updated_at]
      ];
      fields.forEach(([label,value])=>grid.append(addDetail(label,value)));
      content.append(grid);
      const subject=document.createElement('h3');subject.textContent=detail.subject || 'No subject';subject.style.fontSize='14px';content.append(subject);
      const message=document.createElement('div');message.className='detail-message';message.textContent=type==='feedback'?detail.message:detail.description;content.append(message);
      if(type==='tickets' && detail.response) {
        const responseTitle=document.createElement('h3');responseTitle.textContent='Admin response';responseTitle.style.fontSize='13px';content.append(responseTitle);
        const response=document.createElement('div');response.className='detail-message';response.textContent=detail.response.text;content.append(response);
        const responded=document.createElement('p');responded.className='cell-secondary';responded.textContent='Responded by '+text(detail.response.responded_by?.name)+' · '+text(detail.response.responded_at);content.append(responded);
      }
      renderDetailActions(type,detail,content);
    } catch(error) {
      $('detail-content').textContent=error.message;notice(error.message,'error');
    }
  }

  function renderDetailActions(type,detail,content) {
    const statuses=(type==='feedback'?state.feedbackSummary:state.ticketSummary)?.options?.statuses || [];
    if(!statuses.length)return;
    const form=document.createElement('form');form.className='detail-actions';
    const statusLabel=document.createElement('label');statusLabel.textContent='Update status';
    const select=document.createElement('select');statuses.forEach(item=>{const value=typeof item==='string'?item:item.value??item.name;if(value)select.add(new Option(value,value));});
    select.value=detail.status || '';statusLabel.append(select);form.append(statusLabel);
    let responseInput=null;
    if(type==='tickets') {
      const responseLabel=document.createElement('label');responseLabel.textContent='Admin response (maximum 5,000 characters)';
      responseInput=document.createElement('textarea');responseInput.maxLength=5000;responseInput.value=detail.response?.text || '';responseLabel.append(responseInput);
      const count=document.createElement('span');count.className='char-count';count.textContent=responseInput.value.length+' / 5,000';responseInput.addEventListener('input',()=>count.textContent=responseInput.value.length+' / 5,000');
      form.append(responseLabel,count);
    }
    const save=document.createElement('button');save.type='submit';save.className='button button-primary';save.textContent='Save changes';form.append(save);
    form.addEventListener('submit',async event=>{
      event.preventDefault();const next=select.value,previous=detail.status;
      if(next===previous && (!responseInput || responseInput.value===(detail.response?.text || '')))return;
      if(type==='tickets' && ['Resolved','Closed'].includes(next) && !(responseInput?.value.trim() || detail.response?.text?.trim())) {
        notice('A response is required before resolving or closing this ticket.','error');return;
      }
      if(type==='feedback' && previous==='Closed' && next!=='Closed') {
        if(!window.confirm('Reopen this closed feedback record?'))return;
      } else if(type==='tickets' && next!==previous) {
        const prompt=previous==='Closed' ? 'Reopen this closed ticket and change its status to '+next+'?' : 'Change ticket status to '+next+'?';
        if(!window.confirm(prompt))return;
      }
      save.disabled=select.disabled=true;if(responseInput)responseInput.disabled=true;
      try {
        if(type==='feedback') {
          await api.feedback.updateStatus(state.activeRecord.id,next);
        } else {
          const savedResponse=detail.response?.text || '';
          const editedResponse=responseInput?.value;
          const responseChanged=responseInput && editedResponse!==savedResponse;
          await api.tickets.update(
            state.activeRecord.id,
            next,
            responseChanged ? editedResponse : undefined
          );
        }
        notice('Changes saved successfully.','success');
        $('detail-dialog').close();await Promise.all([loadList(type),loadSummary(type)]);
      } catch(error) { notice(error.message,'error');save.disabled=select.disabled=false;if(responseInput)responseInput.disabled=false; }
    });
    content.append(form);
  }

  function bindFilters(type) {
    const prefix=type==='feedback'?'feedback':'ticket', filters=state[type];
    const ids={search:prefix+'-search',category:prefix+'-category',status:prefix+'-status',dateFrom:prefix+'-date-from',dateTo:prefix+'-date-to'};
    let debounce;
    $(ids.search).addEventListener('input',event=>{clearTimeout(debounce);filters.search=event.target.value.slice(0,100);debounce=setTimeout(()=>{filters.page=1;loadList(type);},300);});
    ['category','status','dateFrom','dateTo'].forEach(key=>$(ids[key]).addEventListener('change',event=>{filters[key]=event.target.value;filters.page=1;loadList(type);}));
    $(prefix+'-filters').addEventListener('reset',()=>setTimeout(()=>{Object.assign(filters,{page:1,search:'',category:'',status:'',dateFrom:'',dateTo:''});loadList(type);},0));
  }

  $('close-detail').addEventListener('click',()=>$('detail-dialog').close());
  $('detail-dialog').addEventListener('click',event=>{if(event.target===$('detail-dialog'))$('detail-dialog').close();});
  $('refresh-all').addEventListener('click',refresh);
  document.querySelectorAll('[data-overview]').forEach(button=>button.addEventListener('click',()=>{
    const type=button.dataset.overview;
    if(type==='feedback'){document.getElementById('feedback-heading').scrollIntoView({behavior:'smooth'});applyStatus('feedback','');}
    else {document.getElementById('tickets-heading').scrollIntoView({behavior:'smooth'});applyStatus('tickets',type==='open'?'Open':'');}
  }));
  bindFilters('feedback');bindFilters('tickets');
  async function refresh(){
    notice('Connecting to the feedback service…');
    const summaries = await Promise.all([loadSummary('feedback'),loadSummary('tickets')]);
    const lists = await Promise.all([loadList('feedback'),loadList('tickets')]);
    if (summaries.every(Boolean) && lists.every(Boolean)) $('page-notice').hidden = true;
  }
  refresh();
})();