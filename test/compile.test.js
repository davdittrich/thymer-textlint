import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compile, LAST } from '../rules/compile.js';

const DECISIONS = {
  groups: { wordy: 'Wordy phrases', weak: 'Weak and vague words' },
  groupOf: { one: 'weak', 'one:long': 'wordy' },
  defaultOn: ['wordy'],
  replaces: {},
  cannotApply: { 'one:check': 'Not built yet' },
  names: {},
};
const source = (name, more) => ({
  name, reader: 'lists', stage: '1', version: '1.2', language: 'en',
  files: [{ url: `https://example.test/${name}.tgz`, paths: ['list'] }],
  notices: [{ licence: 'MIT', file: 'LICENSE', copyright: `Copyright (c) ${name}` }], ...more,
});
/** Compiles entries `[list, entry, rule?]` of the source "one". */
const run = (entries, { sources = [source('one')], decisions, last = 'one', manual } = {}) => compile({
  sources, last, manual: { any: [], en: [], de: [], ...manual }, decisions: { ...DECISIONS, ...decisions },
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

test('a rule with a replacement is on, and a merged rule takes it from the first source that has one', () => {
  const replaces = { one: true };
  const entries = [['words', 'very'], ['long', 'very', { pattern: 'very', fix: ['', 'so'] }], ['other', 'Very', { pattern: 'Very', fix: ['much'] }]];
  const { rules: { en }, coverage } = run(entries, { decisions: { replaces } });
  assert.deepEqual(en, [{ id: 'en.very', group: 'weak', pattern: ['very'], from: ['one:words:very', 'one:long:very', 'one:other:Very'], on: true, fix: ['', 'so'] }]);
  assert.deepEqual(Object.values(coverage).map((e) => e.rules), [['en.very'], ['en.very'], ['en.very']]);
  assert.equal(run([['words', 'many', { pattern: 'many', fix: ['a lot'] }]], { decisions: { replaces } }).rules.en[0].on, true);
});

test('rules with other exceptions or in another language stay apart', () => {
  const rule = (not) => ({ pattern: 'many of', ...(not && { not }) });
  const names = { 'one:words:b': 'en.b', 'one:words:c': 'en.c' };
  assert.equal(run([['words', 'a', rule()], ['words', 'b', rule(['too many'])], ['words', 'c', rule(['so many'])]], { decisions: { names } }).rules.en.length, 3);
  const { rules } = run([['words', 'in']], { sources: [source('one'), source('two', { language: 'de' })], last: 'two', decisions: { groupOf: { one: 'weak', two: 'weak' } } });
  assert.deepEqual([rules.en, rules.de].map((list) => list.map((r) => [r.id, r.from])), [[['en.in', ['one:words:in']]], [['de.in', ['two:words:in']]]]);
});

test('a list with replacements stops the build until decisions.json says that they are some', () => {
  const entries = [['words', 'very', { pattern: 'very', fix: [''] }]];
  assert.throws(() => run(entries), /one:words:very/);
  assert.throws(() => run(entries, { decisions: { replaces: { one: true, 'one:words': false } } }), /one:words:very/);
});

test('a double ID stops the build, and a name from decisions.json solves it', () => {
  const entries = [['words', 'many', { pattern: 'many', not: ['too many'] }], ['long', 'many']];
  assert.throws(() => run(entries), /en\.many/);
  assert.deepEqual(run(entries, { decisions: { names: { 'one:long:many': 'en.any-many' } } }).rules.en.map((r) => r.id), ['en.many', 'en.any-many']);
});

test('an entry without a rule shows its reason', () => {
  assert.deepEqual(run([['check', 'passive', null]]).coverage, { 'one:check:passive': { reason: 'Not built yet' } });
});

test('a rule written by hand stands first and covers its entries, and a pattern of such an entry is no rule of its own', () => {
  const rule = { id: 'any.check', group: 'wordy', code: 'check', scope: 'line', message: 'm', from: ['one:check:passive', 'one:words:was done'] };
  const { rules, coverage } = run([['words', 'very'], ['words', 'was done'], ['check', 'passive', null]], { manual: { any: [rule], en: [{ ...rule, id: 'en.other', group: 'weak', from: [], lt: true }] } });
  assert.deepEqual(rules.any, [{ ...rule, on: true }]);
  assert.deepEqual(rules.en.map((r) => [r.id, r.on, r.lt]), [['en.other', false, true], ['en.very', false, undefined]]);
  assert.deepEqual(coverage, { 'one:words:very': { rules: ['en.very'] }, 'one:words:was done': { rules: ['any.check'] }, 'one:check:passive': { rules: ['any.check'] } });
});

test('a code rule without a message, with an unknown group or with the ID of another rule stops the build', () => {
  const rule = { id: 'en.very', group: 'weak', code: 'check', scope: 'line', message: 'm', from: [] };
  const by = (more) => () => run([['words', 'very']], { manual: { en: [{ ...rule, ...more }] } });
  assert.throws(by({ id: 'en.a', message: undefined }), /en\.a.*message/);
  assert.throws(by({ id: 'en.a', group: 'none' }), /en\.a.*group/);
  assert.throws(by({}), /en\.very/);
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
  assert.equal(LAST, 'languagetool-notice');
  const coverage = Object.entries(json('built/coverage.json'));
  for (const [name, count] of [['write-good', 1191], ['weasel-words-german', 28], ['retext-simplify', 327], ['max-comma', 1], ['no-empty-section', 1], ['no-unmatched-pair', 1]]) {
    assert.equal(coverage.filter(([id]) => id.startsWith(`${name}:`)).reduce((sum, [, { n = 1 }]) => sum + n, 0), count, name);
    assert.equal(json('sources.json').find((s) => s.name === name).count, count, name);
  }
  assert.deepEqual(coverage.filter(([, e]) => !e.rules), []);
  assert.deepEqual(['write-good:passive:passive', 'write-good:illusion:illusion', 'max-comma:list:max-comma'].map((id) => coverage.find(([key]) => key === id)[1].rules), [['en.passive'], ['any.repeated-word'], ['any.comma-count']]);
  // Advice is on only in the groups of "defaultOn". Many commas are in the group "length", which is not among them.
  assert.deepEqual([...json('built/any.json'), ...json('built/en.json')].filter((r) => r.code).map((r) => [r.id, r.scope, r.group, r.on, Boolean(r.lt)]), [
    ['any.unmatched-pair', 'line', 'pairs', true, true], ['any.repeated-word', 'line', 'repeat', true, true], ['any.comma-count', 'line', 'length', false, false],
    ['any.empty-section', 'note', 'sections', true, false], ['en.passive', 'line', 'passive', true, false],
  ]);
  const en = json('built/en.json');
  const rule = (id) => en.find((r) => r.id === id);
  assert.deepEqual(rule('en.in-order-to'), {
    id: 'en.in-order-to', group: 'wordy', pattern: ['in', 'order', 'to'], from: ['write-good:too-wordy:in order to', 'retext-simplify:list:in order to'], on: true, fix: ['to'],
  });
  assert.deepEqual([rule('en.very').group, rule('en.very').fix, rule('en.quite').on], ['weak', [''], false]);
  assert.equal(en.filter((r) => r.fix?.[0] === '' && r.from.some((id) => id.startsWith('retext-simplify:'))).length, 22, '21 with "omit", and "aforementioned"');
  // The rest are advice: only a replacement turns a rule of these lists on.
  assert.deepEqual(en.filter((r) => !r.code && r.on !== Boolean(r.fix)), []);
  assert.deepEqual(en.filter((r) => !r.fix && r.from.some((id) => id.startsWith('retext-simplify:'))).map((r) => r.from.at(-1)), ['retext-simplify:list:and/or']);
  const de = json('built/de.json');
  assert.equal(de.length, 28);
  assert.deepEqual(de.find((r) => r.id === 'de.viele'), { id: 'de.viele', group: 'weak', pattern: ['viele'], not: [['zu', 'viele']], from: ['weasel-words-german:list:viele'], on: false });
});
