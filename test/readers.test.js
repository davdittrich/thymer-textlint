import test from 'node:test';
import assert from 'node:assert/strict';
import { read } from '../rules/readers/lists.js';

// Short samples in the form of the seven packages. The words are made up.
const FILES = {
  'package/weasel.js': "var weasels = [\n  'quite', // a comment, 'no entry'\n  'many'\n];\nvar exceptions = [\n  'many'\n]\nvar re = new RegExp('x');",
  'package/passive.js': "var irregulars = ['known'];",
  'package/adverbs.js': "const adverbs = [\n  'loudl',\n  'loudl',\n];\nconst weakens = ['just'];",
  'package/too-wordy.js': "let wordyWords = ['in order to'];\nwordyWords = wordyWords.map((w) => w.replace(/ /g, 'x'));",
  'package/cliches.js': "let cliches = ['all in a day\\'s work'];",
  'package/e-prime.js': "var toBe = ['it\\'s'];",
};

test('write-good: one entry per list item and check, and a rule for each but two', () => {
  const { entries, rules } = read(FILES, { name: 'write-good' });
  assert.deepEqual(entries.map((e) => e.id), [
    'write-good:weasel:quite', 'write-good:weasel:many', 'write-good:adverb:loudly', 'write-good:adverb:loudly', 'write-good:adverb:just',
    'write-good:too-wordy:in order to', "write-good:cliches:all in a day's work", "write-good:e-prime:it's",
    'write-good:so:so', 'write-good:there-is:there-is', 'write-good:passive:passive', 'write-good:illusion:illusion',
  ]);
  const rule = (id) => rules.find((r) => r.from[0] === id);
  assert.deepEqual(rule('write-good:too-wordy:in order to'), { from: ['write-good:too-wordy:in order to'], pattern: 'in order to' });
  assert.deepEqual(rule('write-good:weasel:many').not, ['too many']);
  assert.equal(rule('write-good:weasel:quite').not, undefined);
  assert.equal(rule('write-good:passive:passive'), undefined);
  assert.equal(rule('write-good:illusion:illusion'), undefined);
});

test('weasel-words-german: one entry and one rule per word, also with umlauts, and "zu viele" is an exception', () => {
  const { entries, rules } = read({ 'package/weasel.js': "var weasels = [\n  'überaus',\n  'ganz schön',\n  'viele'\n];\nvar exceptions = ['viele'];" }, { name: 'weasel-words-german' });
  assert.deepEqual(entries.map((e) => e.id), ['überaus', 'ganz schön', 'viele'].map((word) => `weasel-words-german:list:${word}`));
  assert.deepEqual(rules, [
    { from: ['weasel-words-german:list:überaus'], pattern: 'überaus' },
    { from: ['weasel-words-german:list:ganz schön'], pattern: 'ganz schön' },
    { from: ['weasel-words-german:list:viele'], pattern: 'viele', not: ['zu viele'] },
  ]);
});

test('retext-simplify: each phrase with its replacements, a deletion first, and no remark', () => {
  const { entries, rules } = read({ 'package/lib/patterns.js': `/** A comment. */
export const patterns = {
  'a lot of': {replace: ['many', 'much']},
  gone: {replace: [], omit: true},
  'at present': {omit: true, replace: ['now']},
  dropped: {replace: ['remove']},
  'if/when': {replace: ['… if … or … when']},
  instead: {replace: ['or', 'x (rare)', 'avoid it', 'one two three four five six seven eight']}
}` }, { name: 'retext-simplify' });
  assert.deepEqual(entries.map((e) => e.id), ['a lot of', 'gone', 'at present', 'dropped', 'if/when', 'instead'].map((phrase) => `retext-simplify:list:${phrase}`));
  assert.deepEqual(rules.map((r) => [r.pattern, r.fix]), [
    ['a lot of', ['many', 'much']], ['gone', ['']], ['at present', ['', 'now']], ['dropped', ['']], ['if/when', undefined], ['instead', ['or']],
  ]);
  for (const bad of ['{x: {replace: [f()]}}', '{x: {replace: ["a"], other: 1}}', '{...y}', '{[x]: {replace: ["a"]}}', '{x: {replace: ["a"], omit: false}}']) {
    assert.throws(() => read({ 'package/lib/patterns.js': `export const patterns = ${bad}` }, { name: 'retext-simplify' }), /patterns/, bad);
  }
});

test('a source that is one check has one entry and no rule', () => {
  for (const name of ['max-comma', 'no-empty-section', 'no-unmatched-pair']) assert.deepEqual(read({}, { name }), { entries: [{ id: `${name}:list:${name}` }], rules: [] });
});

test('reads the source as data: a list that is no plain list of texts stops the build', () => {
  globalThis.ran = false;
  assert.throws(() => read({ ...FILES, 'package/e-prime.js': "var toBe = ['a', (globalThis.ran = true, 'b')];" }, { name: 'write-good' }), /toBe/);
  assert.throws(() => read({ ...FILES, 'package/e-prime.js': 'var other = [];' }, { name: 'write-good' }), /toBe/);
  assert.equal(globalThis.ran, false);
});
