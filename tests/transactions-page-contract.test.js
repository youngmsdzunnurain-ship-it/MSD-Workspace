'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

for (const page of ['transactions/transactions.html', 'transactions/transactions-demo.html']) {
  test(page + ' includes the complete SkyleLight dashboard metadata', () => {
    const html = read(page);
    for (const meta of [
      'name="description"', 'name="keywords"', 'name="author"',
      'name="theme-color"', 'name="mobile-web-app-capable"',
      'name="apple-mobile-web-app-capable"', 'name="apple-mobile-web-app-status-bar-style"',
      'name="apple-mobile-web-app-title"', 'rel="canonical"',
      'rel="manifest"', 'rel="apple-touch-icon"', 'rel="icon"',
      'property="og:title"', 'property="og:description"', 'property="og:image"'
    ]) assert.ok(html.includes(meta), page + ' missing ' + meta);
  });

  test(page + ' loads shared scripts in the required order at the bottom', () => {
    const html = read(page);
    const scripts = [...html.matchAll(/<script\s+src="([^"]+)"><\/script>/g)].map(match => match[1]);
    assert.equal(scripts[0], '/scripts/device.js');
    assert.equal(scripts[1], '/scripts/general-scripts.js');
    assert.equal(scripts.at(-1), 'transactions.js');
    assert.ok(html.indexOf('</body>') > html.lastIndexOf('<script'));
  });

  test(page + ' uses approved primary button classes and the exact company footer', () => {
    const html = read(page);
    assert.doesNotMatch(html, /class="button button-primary"/);
    assert.doesNotMatch(html, /class="button button-secondary"/);
    assert.match(html, /SkyleLight Technology Limited © 2024 All Rights Reserved\./);
  });
}

test('transaction frontend does not expose or generate user IDs', () => {
  const pageScript = read('transactions/transactions.js');
  const demoScript = read('transactions/transactions-demo.js');
  assert.doesNotMatch(pageScript, /user_id|User ID/i);
  assert.doesNotMatch(demoScript, /user_id|User ID/i);
});

test('shared stylesheet defines the approved primary and danger button tokens', () => {
  const css = read('css/app.css');
  assert.match(css, /--btn-primary:/);
  assert.match(css, /--btn-danger:/);
  assert.match(css, /\.button\.primary[\s\S]*?background:\s*var\(--btn-primary\)/);
  assert.match(css, /\.button\.danger[\s\S]*?background:\s*var\(--btn-danger\)/);
});

test('transaction detail controls stay above the sticky navigation and the page uses a bright workspace background', () => {
  const css = read('transactions/transactions.css');
  assert.match(css, /\.details-backdrop\s*\{[^}]*z-index:\s*1100/s);
  assert.match(css, /body\s*\{[^}]*background:\s*#f4f7fc/s);
  assert.match(css, /\.content\s*\{[^}]*background:\s*rgba\(255,\s*255,\s*255,\s*\.94\)/s);
});

test('transaction watermark and content overlay match the Contributions workspace', () => {
  const css = read('transactions/transactions.css');
  assert.match(css, /\.page-shell::after\s*\{[^}]*opacity:\s*\.13/s);
  assert.match(css, /\.content\s*\{[^}]*background:\s*rgba\(247,\s*249,\s*252,\s*\.62\)/s);
  assert.doesNotMatch(css, /body::before\s*\{/);
});

test('printed transaction receipt restores the compact half-page layout and keeps the logo visible', () => {
  const css = read('transactions/transactions.css');
  const printCss = css.slice(css.indexOf('@media print {'));
  const receiptRule = printCss.match(/\.receipt\s*\{([^}]*)\}/s)?.[1] || '';
  const contentRule = printCss.match(/\.receipt-content\s*\{([^}]*)\}/s)?.[1] || '';
  assert.doesNotMatch(receiptRule, /min-height:\s*283mm/);
  assert.doesNotMatch(contentRule, /flex:\s*1/);
  assert.match(contentRule, /padding:\s*8px 10px/);
  assert.match(css, /\.receipt-brand img\s*\{[^}]*background:\s*#fff/s);
});

test('receipt footer displays the complete SkyleLight copyright line', () => {
  for (const page of ['transactions/transactions.html', 'transactions/transactions-demo.html']) {
    const html = read(page);
    const footer = html.match(/<footer class="receipt-footer">([\s\S]*?)<\/footer>/)?.[1] || '';
    assert.match(footer, /SkyleLight Technology Limited © 2024 All Rights Reserved\./);
  }
});

test('transaction receipt print stylesheet targets a compact single A4 page', () => {
  const css = read('transactions/transactions.css');
  assert.match(css, /@page\s*\{\s*size:\s*A4 portrait;\s*margin:\s*7mm/);
  assert.match(css, /\.receipt[\s\S]*?page-break-inside:\s*avoid/);
  assert.match(css, /\.receipt-content[\s\S]*?padding:\s*8px 10px/);
});
