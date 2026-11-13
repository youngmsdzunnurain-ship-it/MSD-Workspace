'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');

test('loads the existing Web Two shared stylesheet and Poppins typography', () => {
  assert.match(html, /href="\/css\/app\.css\?v=/);
  assert.match(html, /fonts\.googleapis\.com\/css2\?family=Poppins/);
  assert.match(html, /href="styles\.css\?v=/);
});

test('uses the established SkyleLight watermark, page background and translucent content surface', () => {
  assert.match(css, /background-image:\s*url\("\.\.\/images\/skylelight-logo-transparent\.png"\)/);
  assert.match(css, /background-position:\s*center center/);
  assert.match(css, /opacity:\s*\.13/);
  assert.match(css, /background:\s*#f4f7fc/);
  assert.match(css, /background:\s*rgba\(247,\s*249,\s*252,\s*\.62\)/);
});

test('uses the established dark Web Two footer and exact copyright wording', () => {
  assert.match(css, /background:\s*#2b2d31/);
  assert.match(css, /color:\s*#f1f2f3/);
  assert.match(html, /SkyleLight Technology Limited © 2024 All Rights Reserved\./);
});

test('matches the Task 1 topbar avatar colours and prevents the mobile search icon overlapping its text', () => {
  assert.match(css, /\.topbar-right \.avatar[\\s\\S]*?background:\\s*#e0f2fe/);
  assert.match(css, /\.topbar-right \.avatar[\\s\\S]*?color:\\s*#075985/);
  assert.match(css, /\.filters \.search-field input[\\s\\S]*?padding-left:\\s*42px/);
  assert.match(css, /\.search-field i[\\s\\S]*?pointer-events:\\s*none/);
});

test('keeps the Trustpilot section honest until integration is configured', () => {
  assert.match(html, /Reviews for SkyleLight will show here when configured/);
  assert.doesNotMatch(html, /TrustScore\s*<strong>\s*4\./);
});
