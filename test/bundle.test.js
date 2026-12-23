import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import * as acorn from 'acorn';
import { build, LIMIT } from '../dev.js';
import { createEngine } from '../src/engine.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const { code, size } = await build();
const withoutNotice = code.slice(code.indexOf('*/') + 2);

test('the plugin is smaller than the limit of Thymer', () => {
  assert.equal(size, Buffer.byteLength(code + read('plugin.css') + read('plugin.json')));
  assert.ok(size < LIMIT);
});

/** The values of all texts in the bundle. */
function literals() {
  const found = [];
  const walk = (node) => {
    if (node?.type === 'Literal' && typeof node.value === 'string') found.push(node.value);
    // esbuild writes a long text with both quotation marks as a template.
    else if (node?.type === 'TemplateElement') found.push(node.value.cooked);
    else if (node && typeof node === 'object') Object.values(node).forEach(walk);
  };
  walk(acorn.parse(code, { ecmaVersion: 'latest' }));
  return found;
}

test('the browser can store the code, the worker and the rules with one byte per character', () => {
  const texts = literals();
  const worker = texts.find((t) => t.includes('onmessage = '));
  const rules = texts.filter((t) => t.startsWith('[{"'));
  assert.equal(rules.length, 3);
  for (const text of [code, worker, ...rules]) assert.equal(text.match(/[^\x00-\xff]/)?.[0], undefined);
});

/** The worker of the bundle with these choices of the user. It gives the findings in each line. */
function worker(state) {
  const texts = literals();
  const [any, en, de] = texts.filter((t) => t.startsWith('[{"'));
  const sent = [];
  const scope = vm.createContext({ onmessage: null, postMessage: (data) => sent.push(data) });
  vm.runInContext(texts.find((t) => t.includes('onmessage = ')), scope);
  const { groups } = JSON.parse(read('rules/decisions.json'));
  scope.onmessage({ data: { rules: { any, en, de }, groups, state, own: [], ltOff: false } });
  return (language, lines) => {
    scope.onmessage({ data: { n: 1, language, lines: lines.map((text, i) => ({ id: String(i), text })) } });
    return JSON.parse(JSON.stringify(Object.values(sent.findLast((m) => m.matches).matches)));
  };
}

test('a swap that is mostly wrong is off at first, and the user can turn it on', { timeout: 60_000 }, () => {
  // A correct sentence for each rule.
  const correct = {
    'en.request': 'The request failed.', 'en.interface': 'The interface is new.', 'en.address': 'This is my email address.', 'en.function': 'The function returns a list.',
    'en.effect': 'It had no effect.', 'en.as-to': 'We asked as to the price.', 'en.forward': 'We look forward to it.', 'en.benefit': 'It is a benefit.',
    'en.previously': 'He worked there previously.', 'en.whereas': 'Tea is hot, whereas milk is cold.', 'en.in-terms-of': 'It is big in terms of area.', 'en.combined': 'Their combined weight is high.',
    'en.delete': 'Press delete.', 'en.parameters': 'The parameters are set.', 'en.vice': 'He is the vice president.', 'en.identical': 'The twins are identical.',
    'en.abundance': 'There is an abundance of flowers.',
    'en.accordingly': 'Plan accordingly.', 'en.however': 'However, it rained.', 'en.in-addition': 'In addition to tea, we have milk.',
    'en.retext-simplify.list.ab5cba88': 'Use a number, i.e. a digit.', 'lt.en.EN_ELLIPSIS.1': 'This is… not what I expected.', 'lt.en.MAC_OS.1': 'I liked classic Mac OS.',
  };
  const ids = Object.keys(correct);
  const found = (state) => worker(state)('en', Object.values(correct)).map((matches, i) => matches.some((m) => m.rule.id === ids[i]) && ids[i]).filter(Boolean);
  assert.deepEqual(found({}), []);
  assert.deepEqual(found(Object.fromEntries(ids.map((id) => [id, true]))), ids);
  const groups = JSON.parse(read('rules/built/en.json')).filter((r) => ids.includes(r.id)).map((r) => r.group);
  assert.deepEqual(found(Object.fromEntries(groups.map((g) => [g, true]))), ids);
});

test('the worker of the bundle finds what the engine finds', { timeout: 60_000 }, () => {
  const built = (name) => JSON.parse(read(`rules/built/${name}.json`));
  const { groups } = JSON.parse(read('rules/decisions.json'));
  const samples = {
    en: ['In order to utilize it... we "really" don’t know – and so on.', 'He said “yes” and (maybe) no; the the end…', 'A large number of us — very very good – “quoted'],
    de: ['Das macht Sinn... „Er ist größer wie ich“ – und so weiter.', 'Er sagte: »Geh ›jetzt‹.« Die die Lösung … (offen', 'Wir müssen die Änderung, etc. prüfen – „sofort', 'Das das macht wirklich Sinn, und und zwar „jetzt…'],
  };
  // Each group on, so each rule runs.
  const check = worker(Object.fromEntries(Object.keys(groups).map((g) => [g, true])));
  for (const [language, lines] of Object.entries(samples)) {
    const matches = check(language, lines);
    const expected = createEngine({ rules: [...built(language), ...built('any')], groups, language }).lines(lines);
    assert.ok(expected.flat().length > 5);
    assert.deepEqual(matches, JSON.parse(JSON.stringify(expected)), language);
  }
});

test('the bundle starts with the licence, the address of the notices and the notices', () => {
  assert.ok(code.startsWith(`/*\nProse ${JSON.parse(read('package.json')).version}, GPL-3.0-or-later. https://github.com/davdittrich/thymer-textlint/blob/main/NOTICE.md\n`));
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
