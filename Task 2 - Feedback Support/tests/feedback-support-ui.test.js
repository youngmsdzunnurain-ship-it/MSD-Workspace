'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');

test('loads the existing Web Two shared stylesheet and Poppins typography', () => {
  assert.ok(html.includes('href="/css/app.css?v='));
  assert.ok(html.includes('fonts.googleapis.com/css2?family=Poppins'));
  assert.ok(html.includes('href="styles.css?v='));
});

test('uses the established SkyleLight watermark, page background and translucent content surface', () => {
  assert.ok(css.includes('url("../images/skylelight-logo-transparent.png")'));
  assert.ok(css.includes('background-position: center center'));
  assert.ok(css.includes('opacity: .13'));
  assert.ok(css.includes('background: #f4f7fc'));
  assert.ok(css.includes('background: rgba(247, 249, 252, .62)'));
});

test('uses the established dark Web Two footer and 2026 copyright wording', () => {
  assert.ok(css.includes('background: #2b2d31'));
  assert.ok(css.includes('color: #f1f2f3'));
  assert.ok(html.includes('SkyleLight Technology Limited © 2026 All Rights Reserved.'));
});

test('matches Task 1 avatar colours and gives both search fields a separate icon gutter', () => {
  assert.ok(css.includes('.topbar-right .avatar {\n  background: #e0f2fe;\n  color: #075985;'));
  assert.equal((html.match(/class="search-field"/g) || []).length, 2);
  assert.ok(css.includes('.filters .search-field > i {'));
  assert.ok(css.includes('.filters .search-field > input[type="search"]'));
  assert.ok(css.includes('padding: 9px 12px 9px 44px !important;'));
  assert.ok(css.includes('pointer-events: none;'));
});

test('keeps the Trustpilot section honest until integration is configured', () => {
  assert.ok(html.includes('Reviews for SkyleLight will show here when configured'));
  assert.ok(!html.includes('TrustScore <strong>4.'));
});

test('provides an explicitly labelled demo mode using local sample data only', () => {
  const demo = fs.readFileSync(path.join(root, 'demo-mode.js'), 'utf8');
  assert.ok(html.includes('<script src="demo-mode.js"></script>'));
  assert.ok(html.indexOf('demo-mode.js') < html.indexOf('app.js'));
  assert.ok(demo.includes("get('demo') !== '1'"));
  assert.ok(demo.includes('window.FeedbackSupportAPI.createClient = function'));
  assert.ok(demo.includes('Sample records only'));
  assert.ok(demo.includes('Changes stay in this browser session'));
  assert.ok(!demo.includes('/api/feedback'));
});
