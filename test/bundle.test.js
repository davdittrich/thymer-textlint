import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build, LIMIT } from '../dev.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const { code, size } = await build();
const withoutNotice = code.slice(code.indexOf('*/') + 2);

test('the plugin is smaller than the limit of Thymer', () => {
  assert.equal(size, Buffer.byteLength(code + read('plugin.css') + read('plugin.json')));
  assert.ok(size < LIMIT);
});

test('the bundle starts with the licence, the address of the notices and the notices', () => {
  assert.ok(code.startsWith('/*\nProse 0.0.0, GPL-3.0-or-later. https://github.com/davdittrich/thymer-textlint/blob/main/NOTICE.md\n'));
  const notice = code.slice(0, code.indexOf('*/'));
  for (const line of ['Copyright (c) 2014-2019 Brian Ford', 'Copyright (c) 2015 Paul J. Miller', 'Copyright (c) 2026 davdittrich', 'The above copyright notice and this permission notice']) assert.ok(notice.includes(line), line);
});

test('the bundle registers no name of LT and has one call that uses the network, for the update notice', () => {
  assert.doesNotMatch(withoutNotice, /languagetool-panel|thymer-lt:/);
  // LT's own code for the underlines and the card holds these names. plugin.test.js shows that the page gets ours instead. The other two are groups of rules.
  assert.deepEqual([...new Set(withoutNotice.match(/\blt-[\w-]+/g))].sort(), ['lt-card', 'lt-grammar', 'lt-issue', 'lt-style']);
  // "pre[- ]fetch(ing|ed)?" is the expression of a rule.
  assert.deepEqual(withoutNotice.match(/(?<!\[- \])\bfetch\s*\(.*/g), ['fetch(NEWEST, { referrerPolicy: "no-referrer" });']);
  // A rule can name one of them in a text, so only a use counts.
  assert.doesNotMatch(withoutNotice, /XMLHttpRequest|new WebSocket|WebSocket\s*\(|EventSource|sendBeacon|importScripts/);
});

test('both files with a version agree, and the manifest names files that exist', () => {
  const manifest = JSON.parse(read('thymer-plugin.json'));
  assert.equal(manifest.version, JSON.parse(read('package.json')).version);
  assert.equal(manifest.id, 'davdittrich.textlint');
  for (const name of Object.values(manifest.files)) read(name);
});
