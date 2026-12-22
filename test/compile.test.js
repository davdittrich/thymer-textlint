import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compile, LAST } from '../rules/compile.js';

const DECISIONS = {
  groups: { wordy: 'Wordy phrases', weak: 'Weak and vague words' },
  groupOf: { one: 'weak', 'one:long': 'wordy' },
  defaultOn: ['wordy'],
  cannotApply: { 'one:check': 'Not built yet' },
  names: {},
};
const source = (name, more) => ({
  name, reader: 'lists', stage: '1', version: '1.2', language: 'en',
  files: [{ url: `https://example.test/${name}.tgz`, paths: ['list'] }],
  notices: [{ licence: 'MIT', file: 'LICENSE', copyright: `Copyright (c) ${name}` }], ...more,
});
/** Compiles entries `[list, entry, rule?]` of the source "one". */
const run = (entries, { sources = [source('one')], decisions, last = 'one' } = {}) => compile({
  sources, last, decisions: { ...DECISIONS, ...decisions },
  text: (file, path) => `${path} of ${file.url}`,
  readers: { lists: (files, { name }) => {
    if (files.list) assert.deepEqual(files, { list: `list of https://example.test/${name}.tgz` });
    const all = entries.map(([list, entry, rule = { pattern: entry }]) => ({ id: `${name}:${list}:${entry}`, rule }));
    return { entries: all.map(({ id }) => ({ id })), rules: all.flatMap(({ id, rule }) => (rule ? [{ from: [id], ...rule }] : [])) };
  } },
});

test('a phrase becomes the words of src/words.js, an ID, a group and a default state', () => {
  const { rules } = run([['long', 'In order to'], ['words', "don't"]]);
  assert.deepEqual(rules, { any: [], de: [], en: [
    { id: 'en.in-order-to', group: 'wordy', pattern: ['in', 'order', 'to'], from: ['one:long:In order to'], on: true },
    { id: 'en.do-n-t', group: 'weak', pattern: ['do', "n't"], from: ["one:words:don't"], on: false },
  ] });
});

test('a pattern with other signs or positions gets an ID with the hash of its entry', () => {
  const { rules: { en } } = run([['long', 'no pain, no gain'], ['long', 'so', { pattern: [{ word: [{ at: 'start' }] }, 'so'], not: ['so far'] }]]);
  // printf 'no pain, no gain' | sha256sum, and the same for "so"
  assert.deepEqual(en.map((r) => r.id), ['en.one.long.7e82188b', 'en.one.long.a1d98908']);
  assert.deepEqual(en[1].pattern, [{ word: [{ at: 'start' }] }, 'so']);
  assert.deepEqual(en[1].not, [['so', 'far']]);
});

test('equal rules become one, with the ID and the group of the first', () => {
  const { rules: { en }, coverage } = run([['words', 'very'], ['long', 'Very'], ['words', 'very']]);
  assert.deepEqual(en, [{ id: 'en.very', group: 'weak', pattern: ['very'], from: ['one:words:very', 'one:long:Very'], on: false }]);
  assert.deepEqual(coverage, { 'one:words:very': { rules: ['en.very'], n: 2 }, 'one:long:Very': { rules: ['en.very'] } });
});

test('a double ID stops the build, and a name from decisions.json solves it', () => {
  const entries = [['words', 'many', { pattern: 'many', not: ['too many'] }], ['long', 'many']];
  assert.throws(() => run(entries), /en\.many/);
  assert.deepEqual(run(entries, { decisions: { names: { 'one:long:many': 'en.any-many' } } }).rules.en.map((r) => r.id), ['en.many', 'en.any-many']);
});

test('an entry without a rule shows its reason', () => {
  assert.deepEqual(run([['check', 'passive', null]]).coverage, { 'one:check:passive': { reason: 'Not built yet' } });
});

test('a list without a group stops the build', () => {
  assert.throws(() => run([['words', 'very']], { decisions: { groupOf: { 'one:long': 'wordy' } } }), /one:words:very/);
});

test('skips the sources after the last included one and names them', () => {
  const sources = [source('zero', { reader: undefined, language: undefined, files: [{ url: 'https://example.test/LICENSE' }] }), source('one'), source('two')];
  const { rules, skipped, notice } = run([['long', 'in order to']], { sources });
  assert.equal(rules.en[0].from.length, 1);
  assert.deepEqual(skipped, ['two']);
  assert.match(notice, /Copyright \(c\) zero[^]*LICENSE of https:\/\/example.test\/LICENSE[^]*Copyright \(c\) one[^]*LICENSE of https:\/\/example.test\/one.tgz/);
  assert.doesNotMatch(notice, /two/);
  assert.throws(() => run([], { last: 'none' }), /none/);
});

test('a notice names its archive, and a source without a licence file gets no text', () => {
  const { notice } = run([], { sources: [source('one', {
    files: ['a', 'b'].map((name) => ({ url: `https://example.test/${name}.tgz`, paths: [] })),
    notices: [
      { licence: 'MIT', file: 'LICENSE', archive: 'b.tgz', copyright: 'Copyright (c) B' },
      { licence: 'MIT', file: 'package/package.json', archive: 'a.tgz', copyright: 'Author A', note: 'No licence file.' },
    ],
  })] });
  assert.match(notice, /Copyright \(c\) B[^]*LICENSE of https:\/\/example.test\/b.tgz[^]*Author A[^]*No licence file\./);
  assert.doesNotMatch(notice, /package\.json of/);
});

test('the committed files hold each entry of the included sources once', () => {
  const json = (path) => JSON.parse(readFileSync(new URL(`../rules/${path}`, import.meta.url), 'utf8'));
  assert.equal(LAST, 'weasel-words-german');
  const coverage = Object.entries(json('built/coverage.json'));
  for (const [name, count] of [['write-good', 1191], ['weasel-words-german', 28]]) {
    assert.equal(coverage.filter(([id]) => id.startsWith(`${name}:`)).reduce((sum, [, { n = 1 }]) => sum + n, 0), count, name);
    assert.equal(json('sources.json').find((s) => s.name === name).count, count, name);
  }
  assert.deepEqual(coverage.filter(([, e]) => !e.rules).map(([, e]) => e.reason), ['Not built yet', 'Not built yet']);
  const rule = json('built/en.json').find((r) => r.id === 'en.in-order-to');
  assert.deepEqual([rule.group, rule.pattern, rule.on], ['wordy', ['in', 'order', 'to'], true]);
  const de = json('built/de.json');
  assert.equal(de.length, 28);
  assert.deepEqual(de.find((r) => r.id === 'de.viele'), { id: 'de.viele', group: 'weak', pattern: ['viele'], not: [['zu', 'viele']], from: ['weasel-words-german:list:viele'], on: false });
});
