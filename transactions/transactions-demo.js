(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && root.document) {
    root.SkyleLightAPI = api.createDemoAPI();
    root.SkyleLightDemoAPI = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const MONTHS = ['2026-11', '2026-10', '2026-09'];
  const TYPES = ['Wallet Funding', 'Bank Transfer', 'Airtime Purchase', 'Data Purchase', 'Bill Payment'];
  const STATUSES = ['Successful', 'Successful', 'Successful', 'Pending', 'Failed', 'Cancelled'];
  const users = [
    { name: 'Amina Yusuf', phone: '08031234567', email: 'amina.demo@example.test' },
    { name: 'Ibrahim Musa', phone: '08039876543', email: 'ibrahim.demo@example.test' },
    { name: 'Zainab Bello', phone: '07061234567', email: 'zainab.demo@example.test' },
    { name: 'Abdullahi Sani', phone: '09021234567', email: 'abdullahi.demo@example.test' }
  ];

  const records = [];
  for (let index = 1; index <= 32; index += 1) {
    const month = index <= 25 ? MONTHS[0] : index <= 29 ? MONTHS[1] : MONTHS[2];
    const monthIndex = MONTHS.indexOf(month);
    const day = ((index * 3) % 26) + 1;
    const type = TYPES[(index - 1) % TYPES.length];
    const incoming = type === 'Wallet Funding' || type === 'Bank Transfer';
    const amount = (index * 725) + 1250;
    const user = users[(index - 1) % users.length];
    const reference = 'SKY-DEMO-' + String(index).padStart(5, '0');
    const status = STATUSES[(index - 1) % STATUSES.length];
    const recipient = type === 'Airtime Purchase' || type === 'Data Purchase'
      ? '080' + String(30000000 + index).slice(-8) : '';
    records.push({
      reference, type,
      description: type === 'Wallet Funding' ? 'Wallet funded by bank transfer'
        : type === 'Bank Transfer' ? 'Transfer received from ' + user.name
        : type === 'Airtime Purchase' ? 'Airtime purchase for ' + recipient
        : type === 'Data Purchase' ? 'Mobile data bundle purchase for ' + recipient
        : 'Utility bill payment',
      amount, signed_amount: incoming ? amount : -amount,
      direction: incoming ? 'in' : 'out', status,
      created_at: month + '-' + String(day).padStart(2, '0') + ' ' +
        String(8 + (index % 10)).padStart(2, '0') + ':' + String((index * 7) % 60).padStart(2, '0') + ':00',
      recipient_phone: recipient,
      note: 'DEMO RECORD — generated sample data for interface testing.',
      fee: type === 'Bank Transfer' ? 25 : 0,
      wallet: 'Main Wallet',
      channel: index % 2 ? 'Mobile App' : 'Web',
      sender: incoming ? { name: user.name, account: '012345678' + index, bank: 'Demo Bank' } : null,
      receiver: !incoming ? { name: 'Demo Merchant', account: recipient || '0987654321', bank: 'Demo Bank' } : null,
      user: { user_id: 'DEMO-' + String(index).padStart(3, '0'), ...user }
    });
  }

  function months() {
    return MONTHS.map(month => ({
      month,
      count: records.filter(record => record.created_at.startsWith(month)).length
    }));
  }

  function createDemoAPI() {
    return {
      endpoints: { transactions: null },
      async fetchTransactions(options = {}) {
        const month = options.initial ? MONTHS[0] : (MONTHS.includes(options.month) ? options.month : MONTHS[0]);
        const all = records.filter(record => record.created_at.startsWith(month))
          .sort((a, b) => b.created_at.localeCompare(a.created_at));
        const perPage = Math.max(1, Number(options.perPage) || 20);
        const totalPages = Math.max(1, Math.ceil(all.length / perPage));
        const page = Math.min(Math.max(1, Number(options.page) || 1), totalPages);
        return {
          status: 'success',
          data: {
            month,
            transactions: all.slice((page - 1) * perPage, page * perPage).map(({ note, fee, wallet, channel, sender, receiver, user, ...row }) => row),
            pagination: {
              page, per_page: perPage, total: all.length, total_pages: totalPages,
              has_prev: page > 1, has_next: page < totalPages
            },
            months: months()
          }
        };
      },
      async getTransactionDetails(reference) {
        const transaction = records.find(record => record.reference === reference);
        if (!transaction) {
          const error = new Error('Demo transaction was not found.');
          error.httpStatus = 404;
          throw error;
        }
        return { status: 'success', data: { transaction: { ...transaction } } };
      }
    };
  }

  return Object.freeze({ records, months, createDemoAPI });
});
