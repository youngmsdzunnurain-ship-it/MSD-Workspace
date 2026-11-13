(function (window) {
  'use strict';
  if (new URLSearchParams(window.location.search).get('demo') !== '1') return;

  const feedback = [
    { feedback_id: 301, user_name: 'Amina Yusuf', user_email: 'amina@example.test', user_phone: '+234 800 000 0301', feedback_type: 'Product feedback', category: 'Product feedback', subject: 'A smooth onboarding experience', message_preview: 'The setup was straightforward and the dashboard is easy to understand.', message: 'The setup was straightforward and the dashboard is easy to understand. It would be helpful to have a short getting-started guide for new users.', status: 'Submitted', created_at: '2026-11-12 10:25:00', updated_at: '2026-11-12 10:25:00' },
    { feedback_id: 302, user_name: 'Daniel Okafor', user_email: 'daniel@example.test', user_phone: '+234 800 000 0302', feedback_type: 'Feature request', category: 'Feature request', subject: 'Export reports to PDF', message_preview: 'Please consider adding a PDF export option for reports.', message: 'Please consider adding a PDF export option for reports. It would make sharing monthly summaries much easier for our team.', status: 'Reviewed', created_at: '2026-11-11 14:40:00', updated_at: '2026-11-12 09:15:00' },
    { feedback_id: 303, user_name: 'Fatima Bello', user_email: 'fatima@example.test', user_phone: '+234 800 000 0303', feedback_type: 'General feedback', category: 'General feedback', subject: 'Appreciation for the support team', message_preview: 'The support team responded quickly and explained everything clearly.', message: 'The support team responded quickly and explained everything clearly. Thank you for making the process easy.', status: 'Closed', created_at: '2026-11-09 08:12:00', updated_at: '2026-11-10 11:05:00' }
  ];

  const tickets = [
    { ticket_reference: 'SL-DEMO-1001', user_name: 'Ibrahim Musa', user_email: 'ibrahim@example.test', user_phone: '+234 800 000 1001', category: 'Account access', subject: 'Unable to access my account', description_preview: 'I cannot sign in after resetting my password.', description: 'I cannot sign in after resetting my password. The reset link worked, but the dashboard keeps returning me to the sign-in page.', transaction_reference: null, status: 'Open', has_response: false, created_at: '2026-11-13 08:30:00', updated_at: '2026-11-13 08:30:00', response: null },
    { ticket_reference: 'SL-DEMO-1002', user_name: 'Grace Eze', user_email: 'grace@example.test', user_phone: '+234 800 000 1002', category: 'Payment', subject: 'Payment confirmation delay', description_preview: 'My payment was successful but the confirmation is pending.', description: 'My payment was successful but the confirmation is pending. Please help me confirm the transaction.', transaction_reference: 'DEMO-PAY-88201', status: 'In Progress', has_response: true, created_at: '2026-11-12 16:10:00', updated_at: '2026-11-13 09:20:00', response: { text: 'We are checking the payment status with our processing partner and will update you shortly.', responded_at: '2026-11-13 09:20:00', responded_by: { name: 'Demo Support Agent' } } },
    { ticket_reference: 'SL-DEMO-1003', user_name: 'Samuel Adeyemi', user_email: 'samuel@example.test', user_phone: '+234 800 000 1003', category: 'Technical issue', subject: 'Page takes too long to load', description_preview: 'The reports page is taking longer than usual to open.', description: 'The reports page is taking longer than usual to open on my mobile connection. Other pages load normally.', transaction_reference: null, status: 'Resolved', has_response: true, created_at: '2026-11-10 12:05:00', updated_at: '2026-11-11 15:00:00', response: { text: 'We optimized the report query. Please refresh and try again; the page should now load normally.', responded_at: '2026-11-11 15:00:00', responded_by: { name: 'Demo Support Agent' } } }
  ];

  const clone = value => JSON.parse(JSON.stringify(value));
  const counts = rows => rows.reduce((out, row) => { out[row.status] = (out[row.status] || 0) + 1; return out; }, {});
  const categories = rows => [...new Set(rows.map(row => row.category || row.feedback_type))];
  const filterRows = (rows, params = {}) => {
    let result = rows.filter(row => {
      const haystack = Object.values(row).filter(value => typeof value === 'string').join(' ').toLowerCase();
      const date = String(row.created_at || '').slice(0, 10);
      return (!params.search || haystack.includes(params.search.toLowerCase())) &&
        (!params.category || (row.category || row.feedback_type) === params.category) &&
        (!params.status || row.status === params.status) &&
        (!params.dateFrom || date >= params.dateFrom) &&
        (!params.dateTo || date <= params.dateTo);
    });
    result = result.slice().sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    const page = Math.max(1, Number(params.page) || 1), limit = Math.min(50, Math.max(1, Number(params.limit) || 20));
    return { rows: result.slice((page - 1) * limit, page * limit), pagination: { page, limit, total: result.length, totalPages: Math.max(1, Math.ceil(result.length / limit)) } };
  };
  const summary = rows => ({ summary: { total: rows.length, by_status: counts(rows), by_category: categories(rows).reduce((out, category) => { out[category] = rows.filter(row => (row.category || row.feedback_type) === category).length; return out; }, {}) }, options: { categories: categories(rows), statuses: [...new Set(rows.map(row => row.status))] } });

  window.FeedbackSupportAPI.createClient = function () {
    return {
      feedback: {
        summary: async () => clone(summary(feedback)),
        list: async params => { const page = filterRows(feedback, params); return { feedback: clone(page.rows), pagination: page.pagination }; },
        details: async id => ({ feedback: clone(feedback.find(row => row.feedback_id === Number(id)) || {}) }),
        updateStatus: async (id, status) => { const row = feedback.find(item => item.feedback_id === Number(id)); if (row) { row.status = status; row.updated_at = '2026-11-13 12:00:00'; } return { success: true }; }
      },
      tickets: {
        summary: async () => clone(summary(tickets)),
        list: async params => { const page = filterRows(tickets, params); return { tickets: clone(page.rows), pagination: page.pagination }; },
        details: async ref => ({ ticket: clone(tickets.find(row => row.ticket_reference === ref) || {}) }),
        update: async (ref, status, responseText) => {
          const row = tickets.find(item => item.ticket_reference === ref);
          if (row) {
            row.status = status; row.updated_at = '2026-11-13 12:00:00';
            if (responseText !== undefined) row.response = { text: responseText, responded_at: '2026-11-13 12:00:00', responded_by: { name: 'Demo Support Agent' } };
            row.has_response = Boolean(row.response);
          }
          return { success: true };
        }
      }
    };
  };

  document.addEventListener('DOMContentLoaded', function () {
    const banner = document.createElement('div');
    banner.className = 'demo-banner';
    banner.setAttribute('role', 'status');
    banner.innerHTML = '<strong>DEMO MODE</strong><span>Sample records only · Changes stay in this browser session and are not saved to the live system.</span>';
    const main = document.querySelector('main.content');
    if (main) main.prepend(banner);
    document.title = 'Demo · Feedback & Support | SkyleLight';
  });
})(window);
