import test from 'node:test';
import assert from 'node:assert/strict';
import { read as diction } from '../rules/readers/diction.js';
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

test('writing-style: the words of a settings file with comments, and two checks', () => {
  const file = '{\n\t"extra_words": ["whats"],\n\t// "weasel_words": ["none"]\n\t"weasel_words": ["many", "is a number"],\n\t"passive_voice_irregulars": ["known"]\n}\n';
  assert.deepEqual(read({ 'SublimeWritingStyle.sublime-settings': file }, { name: 'writing-style' }), {
    entries: ['weasel:many', 'weasel:is a number', 'extra:whats', 'passive:passive', 'repeated-word:repeated-word'].map((id) => ({ id: `writing-style:${id}` })),
    rules: [['weasel', 'many'], ['weasel', 'is a number'], ['extra', 'whats']].map(([list, pattern]) => ({ from: [`writing-style:${list}:${pattern}`], pattern })),
  });
});

test('hedges and fillers: one entry and one rule per phrase', () => {
  for (const name of ['hedges', 'fillers']) {
    assert.deepEqual(read({ 'package/index.js': `/** A comment. */\nexport const ${name} = [\n  'a bit',\n  "don't know"\n]\n` }, { name }), {
      entries: [{ id: `${name}:list:a bit` }, { id: `${name}:list:don't know` }],
      rules: [{ from: [`${name}:list:a bit`], pattern: 'a bit' }, { from: [`${name}:list:don't know`], pattern: "don't know" }],
    });
  }
});

test('plainlanguage: each row of the table is one entry with its replacements, and "(omit)" deletes', () => {
  const table = `Some text | with a line.

**Don’t say** | **Say**
---- | ----
**it is** | **(omit)**
appropriate | (omit), proper, right
**assist, assistance**| **aid, help**
time period | (either one)
is responsible for | (omit) handles
a and/or b | a or b or both
for example,\\_\\_etc. | for example, such as
/ (slash) | and, or
notwithstanding | inspite of, still
minimize | decrease, method
this activity, command | us, we
{:.example-table}
`;
  const { entries, rules } = read({ 'words.md': table }, { name: 'plainlanguage' });
  assert.deepEqual(entries.map((e) => e.id.replace('plainlanguage:list:', '')), ['it is', 'appropriate', 'assist, assistance', 'time period', 'is responsible for', 'a and/or b',
    'for example,\\_\\_etc.', '/ (slash)', 'notwithstanding', 'minimize', 'this activity, command']);
  assert.deepEqual(rules.map((r) => [r.pattern, r.fix]), [
    ['it is', ['']], ['appropriate', ['', 'proper', 'right']], ['assist', ['aid', 'help']], ['assistance', ['aid', 'help']], ['time period', undefined], ['is responsible for', undefined],
    // Three mistakes of the source, corrected.
    ['notwithstanding', ['in spite of', 'still']], ['minimize', ['decrease']], ['this activity', ['us', 'we']], ['this command', ['us', 'we']],
  ]);
  assert.deepEqual(rules[3].from, ['plainlanguage:list:assist, assistance']);
});

/** What the reader makes of lines of GNU Diction, without the ID of the only list. */
const dictionOf = (...lines) => {
  const { entries, rules } = diction({ 'diction-1.14/en': `${lines.join('\n')}\n` }, { name: 'd' });
  const short = (id) => id.replace('d:list:', '');
  return { entries: entries.map((e) => short(e.id)), rules: rules.map(({ from, ...rule }) => ({ from: from.map(short), ...rule })) };
};

test('diction: one entry per line, and the text goes into the message', () => {
  const { entries, rules } = dictionOf(' a lot of\tmany', ' basically', ' as necessary\t', ' all right \t(avoid)', ' less\tUse "less"  for quantities.', ' anyway\tAvoid', ' by means of\tby, with  ');
  assert.deepEqual(entries, ['a lot of', 'basically', 'as necessary', 'all right', 'less', 'anyway', 'by means of']);
  assert.deepEqual(rules, [
    // Only one plain text can be a replacement, and decisions.json says whether it is one.
    { from: ['a lot of'], pattern: 'a lot of', fix: ['many'], message: 'GNU Diction on "{text}": many.' },
    { from: ['basically'], pattern: 'basically' },
    { from: ['as necessary'], pattern: 'as necessary' },
    { from: ['all right'], pattern: 'all right', message: 'GNU Diction on "{text}": avoid.' },
    { from: ['less'], pattern: 'less', message: 'GNU Diction on "{text}": Use "less" for quantities.' },
    { from: ['anyway'], pattern: 'anyway', message: 'GNU Diction on "{text}": Avoid.' },
    { from: ['by means of'], pattern: 'by means of', message: 'GNU Diction on "{text}": by, with.' },
  ]);
});

test('diction: "=phrase" takes the text of another entry, also over two steps, and stays a text if there is none', () => {
  const { rules } = dictionOf(' affect\t(a verb)', ' effect\t= affect', ' effected\t=effect', ' may\t= Do not confuse with "can".', ' will\t= affect\tb');
  assert.deepEqual(rules.map((r) => r.message.replace('GNU Diction on "{text}": ', '')), ['a verb.', 'a verb.', 'a verb.', 'Do not confuse with "can".', 'a verb.']);
});

test('diction: an entry with "!" is an exception of each shorter entry in it, and has no rule of its own', () => {
  const { entries, rules } = dictionOf(' which', ' about which\t!', ' in which\t!', ' which was', ' so that\t!', ' wise', ' clockwise\t!', 'wise');
  assert.equal(entries.length, 8);
  assert.deepEqual(rules, [
    { from: ['which', 'about which', 'in which'], pattern: 'which', not: ['about which', 'in which'] },
    { from: ['which was'], pattern: 'which was' },
    { from: ['wise'], pattern: 'wise' },
    { from: ['wise', 'clockwise'], line: '\\b\\w{2,}wise\\b', not: ['\\bclockwise\\b'] },
  ]);
});

test('diction: a line without a space at its start matches inside a word, and "Und" gets no rule', () => {
  assert.deepEqual(dictionOf('faktor\tA (b) c', 'ing behavior', 'Und').rules, [
    { from: ['faktor'], line: '\\b\\w{2,}faktor\\b', message: 'GNU Diction on "{text}": A (b) c.' },
    { from: ['ing behavior'], line: '\\b\\w{2,}ing behavior\\b' },
  ]);
});

test('diction: the old German spelling also gets the current one, and a capital letter must be one in the text', () => {
  const { entries, rules } = dictionOf(' so\tmuß, so daß', ' so daß\t!', ' so dass\t!', ' bekannt, daß', ' macht Sinn\tist sinnvoll');
  assert.deepEqual(entries, ['so', 'so daß', 'so dass', 'bekannt, daß', 'macht Sinn']);
  assert.deepEqual(rules, [
    { from: ['so', 'so daß', 'so dass'], pattern: 'so', not: ['so daß', 'so dass'], message: 'GNU Diction on "{text}": muss, so dass.' },
    { from: ['bekannt, daß'], pattern: 'bekannt, daß' },
    { from: ['bekannt, daß'], pattern: 'bekannt, dass' },
    { from: ['macht Sinn'], pattern: ['macht', { word: [{ is: ['Sinn', 'SINN'] }] }], fix: ['ist sinnvoll'], message: 'GNU Diction on "{text}": ist sinnvoll.' },
  ]);
});

/** What the reader makes of patterns of retext-equality and words of cuss. */
const alex = (patterns, cuss = '{}') => read({ 'package/lib/en.js': `export const patterns = [${patterns}]`, 'package/index.js': `export const cuss = ${cuss}` }, { name: 'alex' });
const pattern = (inconsiderate, more = "type: 'basic'") => `{id: 'x', categories: ['a'], inconsiderate: ${inconsiderate}, ${more}}`;

test('alex: a word of cuss is one entry, and rating 0 is a list of its own', () => {
  assert.deepEqual(alex('', "{bad: 2, 'so so': 1, mild: 0}"), {
    entries: ['cuss:bad', 'cuss:so so', 'cuss-mild:mild'].map((id) => ({ id: `alex:${id}` })),
    rules: [['cuss', 'bad'], ['cuss', 'so so'], ['cuss-mild', 'mild']].map(([list, word]) => ({ from: [`alex:${list}:${word}`], pattern: word })),
  });
  for (const bad of ["{a: 3}", "{a: '1'}", '{a: f()}']) assert.throws(() => alex('', bad), /cuss/, bad);
});

test('alex: a pattern of retext-equality is one entry with a rule per phrase, and the better words go into the message', () => {
  const { entries, rules } = alex(pattern("{'x y': 'a', z: 'a'}", "type: 'basic', considerate: {b: 'a', 'c d': 'a', e: 'a', f: 'a'}, note: 'n'"));
  assert.deepEqual(entries, [{ id: 'alex:equality:x' }]);
  const from = ['alex:equality:x'];
  assert.deepEqual(rules, [{ from, pattern: ['x', 'y'], message: 'Consider "b", "c d" or "e" instead of "{text}".' }, { from, pattern: ['z'], message: 'Consider "b", "c d" or "e" instead of "{text}".' }]);
  assert.equal(alex(pattern("{x: 'a'}", "type: 'basic', considerate: {b: 'a'}, condition: 'when y'")).rules[0].message, 'Consider "b" instead of "{text}" when y.');
  assert.deepEqual(alex(pattern("{x: 'a'}")).rules, [{ from, pattern: ['x'] }]);
});

test('alex: * is any word, a phrase with a capital letter wants the same letters, and a comma divides two phrases', () => {
  const patterns = (inconsiderate) => alex(pattern(inconsiderate)).rules.map((r) => r.pattern);
  const any = { word: [{ re: '[\\p{L}\\p{N}].*' }] };
  assert.deepEqual(patterns("{'make * * so': 'a', 'has ADD': 'a', 'x, x y': 'a'}"), [['make', any, any, 'so'], [{ word: [{ is: ['has'] }] }, { word: [{ is: ['ADD'] }] }], ['x'], ['x', 'y']]);
});

test('alex: a word that the source lists without its hyphen or apostrophe also fits with it', () => {
  assert.deepEqual(alex(pattern("{'ablebodied one': 'a', 'downs syndrome': 'a'}")).rules.map((r) => r.pattern), [[{ word: ['ablebodied', 'able-bodied'] }, 'one'], ['downs', 'syndrome'], ["down's", 'syndrome']]);
});

test('alex: of a pattern with two sides, both sides together are an exception', () => {
  const { rules } = alex(pattern("{her: 'f', hers: 'f', him: 'm', \"he'd\": 'm', he: 'm', 'an x': 'm'}", "type: 'or'"));
  assert.equal(rules.length, 6);
  assert.equal(new Set(rules.map((r) => JSON.stringify(r.not))).size, 1);
  const [f, m, join] = [{ word: ['her', 'hers'] }, { word: ['him', 'he'] }, { word: ['and', 'or', '/'] }];
  const joins = (a, b) => [[a, b], [a, join, b], [a, 'and/or', b]];
  // At the end, "he" also covers "he'd".
  assert.deepEqual(rules[0].not, [...joins(f, m), ...joins(f, 'an x'), ...joins(m, f), ...joins("he'd", f), ...joins('an x', f)]);
  for (const bad of [pattern("{x: 'f'}", "type: 'or'"), pattern("{x: 'f', y: 'm', z: 'n'}", "type: 'or'"), pattern("{x: 'f'}", "type: 'other'"), pattern("{x: 'f'}", "type: 'basic', other: 'x'")]) assert.throws(() => alex(bad), /"x"/, bad);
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
