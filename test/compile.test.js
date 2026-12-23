import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build, changedIds, compile, LAST } from '../rules/compile.js';
import { createEngine } from '../src/engine.js';
import { stressTexts } from '../rules/stress.js';

const DECISIONS = {
  groups: { wordy: 'Wordy phrases', weak: 'Weak and vague words' },
  groupOf: { one: 'weak', 'one:long': 'wordy' },
  defaultOn: ['wordy'],
  replaces: {},
  cannotApply: {},
  names: {},
};
const source = (name, more) => ({
  name, reader: 'lists', stage: '1', version: '1.2', language: 'en',
  files: [{ url: `https://example.test/${name}.tgz`, paths: ['list'] }],
  notices: [{ licence: 'MIT', file: 'LICENSE', copyright: `Copyright (c) ${name}` }], ...more,
});
/** Compiles entries `[list, entry, rule?]` of the source "one". */
const run = (entries, options) => compile(input(entries, options));
const input = (entries, { sources = [source('one')], decisions, last = 'one', manual, text = (file, path) => `${path} of ${file.url}` } = {}) => ({
  // The number of entries is right, unless a test says otherwise.
  sources: sources.map((s) => (s.reader ? { count: entries.length, ...s } : s)), last, manual: { any: [], en: [], de: [], ...manual }, decisions: { ...DECISIONS, ...decisions },
  text,
  readers: { lists: (files, { name }) => {
    if (files.list) assert.deepEqual(files, { list: `list of https://example.test/${name}.tgz` });
    const all = entries.map(([list, entry, rule = { pattern: entry }]) => ({ id: `${name}:${list}:${entry}`, rule }));
    return { entries: all.map(({ id, rule }) => ({ id, ...(rule?.reason && { reason: rule.reason }) })), rules: all.flatMap(({ id, rule }) => (rule && !rule.reason ? [rule].flat().map((r) => ({ from: [id], ...r })) : [])),
      examples: Object.fromEntries(all.flatMap(({ id, rule }) => [rule].flat().flatMap((r) => (r?.example ? [[r.exampleOf ?? id, r.example]] : [])))) };
  } },
});

test('a phrase becomes the words of src/words.js, an ID, a group and a default state', () => {
  const { rules } = run([['long', 'In order to'], ['words', "don't"]]);
  assert.deepEqual(rules, { any: [], de: [], en: [
    { id: 'en.in-order-to', group: 'wordy', pattern: ['in', 'order', 'to'], from: ['one:long:In order to'], on: true },
    { id: 'en.do-n-t', group: 'weak', pattern: ['do', "n't"], from: ["one:words:don't"], on: false },
  ] });
});

test('a rule that "off" names stays in the plugin and is off', () => {
  const entries = [['long', 'very'], ['long', 'so', { pattern: 'so', fix: ['thus'] }]];
  const check = { id: 'any.check', group: 'wordy', code: 'check', scope: 'line', message: 'm', from: [] };
  const on = (off) => Object.values(run(entries, { manual: { any: [check] }, decisions: { replaces: { one: true }, off } }).rules).flat().map((r) => [r.id, r.on]);
  assert.deepEqual(on({}), [['any.check', true], ['en.very', true], ['en.so', true]]);
  assert.deepEqual(on({ 'any.check': '9', 'en.so': '8' }), [['any.check', false], ['en.very', true], ['en.so', false]]);
  assert.throws(() => on({ 'en.lost': '9' }), /"en\.lost" in "off" of decisions\.json/);
  assert.throws(() => run([['words', 'very']], { decisions: { off: { 'en.very': '9' } } }), /"en\.very" in "off"/);
});

test('a rule that "on" names is on, also with the replacement of a company', () => {
  const sources = [source('one', { company: true }), source('two')];
  const state = (on) => run([['words', 'very', { pattern: 'very', fix: ['too'] }], ['words', 'so']], { sources, last: 'two', decisions: { groupOf: { one: 'weak', two: 'weak' }, replaces: { one: true, two: false }, on } }).rules.en.map((r) => [r.id, r.on, r.fix]);
  assert.deepEqual(state([]), [['en.very', false, ['too']], ['en.so', false, undefined]]);
  assert.deepEqual(state(['en.very'])[0], ['en.very', true, ['too']]);
  assert.throws(() => state(['en.so']), /"en\.so" in "on" of decisions\.json/, 'it has no replacement');
  assert.throws(() => state(['en.lost']), /"en\.lost" in "on"/);
  assert.throws(() => state(['en.very', 'en.very']), /"en\.very" in "on"/, 'it is on');
});

test('a replacement that another rule finds brings the replacements of that rule', () => {
  const entries = [['long', 'in regards to', { pattern: 'in regards to', fix: ['in regard to'] }], ['long', 'in regard to', { pattern: 'in regard to', fix: ['regarding', 'on'] }], ['long', 'regarding', { pattern: 'regarding', fix: ['about'] }]];
  const fixes = (decisions) => run(entries, { decisions: { replaces: { one: true }, ...decisions } }).rules.en.map((r) => [r.fix, r.first]);
  assert.deepEqual(fixes({}), [[['in regard to', 'regarding', 'on', 'about'], true], [['regarding', 'on', 'about'], undefined], [['about'], undefined]]);
  assert.deepEqual(fixes({ off: { 'en.in-regard-to': '9' } })[0], [['in regard to'], undefined], 'the other rule is off');
  const next = (more) => run([['long', 'feasable', { pattern: 'feasable', fix: ['feasible'] }], ['long', 'feasible', { pattern: 'feasible', ...more }]], { decisions: { replaces: { one: true } } }).rules.en[0].fix;
  assert.deepEqual([next({ fix: ['workable', [{ n: 1 }, ' plan']] }), next({ fix: ['workable'], not: ['feasible plan'] })], [['feasible', 'workable'], ['feasible']], 'parts belong to the words of their rule');
  const capitals = [['long', 'watchos', { pattern: 'watchos', fix: ['watchOS'] }], ['long', 'other', { pattern: 'watchos', not: ['the watchos'], fix: ['Watch OS'], id: 'en.other' }]];
  assert.deepEqual(run(capitals, { decisions: { replaces: { one: true } } }).rules.en.map((r) => r.fix), [['watchOS'], ['Watch OS']], 'another rule for the same words');
});

test('"dropped" removes one replacement, and "except" adds an exception', () => {
  const rule = (decisions) => run([['long', 'needs', { pattern: 'needs', fix: ['must', 'wants'] }]], { decisions: { replaces: { one: true }, ...decisions } }).rules.en[0];
  assert.deepEqual(rule({ dropped: { 'en.needs': { must: 'It must help.' } } }).fix, ['wants']);
  assert.throws(() => rule({ dropped: { 'en.needs': { has: '9' } } }), /"has" of en\.needs in "dropped"/);
  assert.throws(() => rule({ dropped: { 'en.needs': { must: '9', wants: '9' } } }), /"wants" of en\.needs in "dropped"/);
  assert.throws(() => rule({ dropped: { 'en.lost': { must: '9' } } }), /"must" of en\.lost in "dropped"/);
  assert.deepEqual(rule({ except: { 'en.needs': ['he needs'] } }).not, [['he', 'needs']]);
  assert.throws(() => rule({ except: { 'en.lost': ['he needs'] } }), /"en\.lost" in "except"/);
});

test('a pattern with other signs or positions gets an ID with the hash of its entry', () => {
  const { rules: { en } } = run([['long', 'no pain, no gain'], ['long', 'so', { pattern: [{ word: [{ at: 'start' }] }, 'so'], not: ['so far'] }]]);
  // printf 'no pain, no gain' | sha256sum, and the same for "so"
  assert.deepEqual(en.map((r) => r.id), ['en.one.long.7e82188b', 'en.one.long.a1d98908']);
  assert.deepEqual(en[1].pattern, [{ word: [{ at: 'start' }] }, 'so']);
  assert.deepEqual(en[1].not, [['so', 'far']]);
});

test('a list of positions can hold phrases, and each becomes its words', () => {
  const either = { word: ['and', 'or'] };
  const { rules: { en } } = run([['words', "she'd", { pattern: ["she'd"], not: [["she'd", either, 'the he']] }], ['words', 'x', { pattern: [either, 'so far'] }]]);
  assert.deepEqual(en.map((r) => [r.pattern, r.not]), [[['she', "'d"], [['she', "'d", either, 'the', 'he']]], [[either, 'so', 'far'], undefined]]);
});

test('an entry with several rules names them all, and an ID with a hash comes from the pattern', () => {
  const pattern = [{ word: ['a', 'b'] }];
  const { rules: { en }, coverage } = run([['words', 'x', [{ pattern: 'far' }, { pattern }, { pattern: 'far off' }]]]);
  // printf '[{"word":["a","b"]}]' | sha256sum
  assert.deepEqual(en.map((r) => r.id), ['en.far', 'en.one.words.7d74739a', 'en.far-off']);
  assert.deepEqual(coverage, { 'one:words:x': { rules: en.map((r) => r.id) } });
  const twice = ['words', 'x', { pattern }];
  assert.deepEqual(run([twice, twice]).rules.en, run([twice]).rules.en);
});

test('a reader can give a message, and a merged rule takes the first one', () => {
  const { rules: { en } } = run([['words', 'very', { pattern: 'very', message: 'Consider less.' }], ['long', 'far'], ['words', 'Far', { pattern: 'far', message: 'Consider near.' }], ['long', 'Very', { pattern: 'very', message: 'Consider more.' }]]);
  assert.deepEqual(en.map((r) => r.message), ['Consider less.', 'Consider near.']);
});

test('a rule with a replacement has no message of an advice', () => {
  const [advice, fix] = [['words', 'very', { pattern: 'very', message: 'Consider less.' }], ['long', 'very', { pattern: 'very', fix: ['so'] }]];
  for (const entries of [[advice, fix], [fix, advice], [['long', 'very', { pattern: 'very', fix: ['so'], message: 'Consider less.' }]]]) {
    const { rules: { en: [rule] } } = run(entries, { decisions: { replaces: { one: true } } });
    assert.deepEqual([rule.fix, 'message' in rule], [['so'], false]);
  }
});

test('a rule of LanguageTool keeps its ID, its marked part and its message beside a replacement, and gets the mark "lt"', () => {
  const tool = { id: 'lt.en.X.1', pattern: ['so', 'far'], mark: [2, 2], fix: ['near'], message: ['Not "', { n: 2 }, '".'], explains: true };
  const compiled = (more) => run([['words', 'X.1', { ...tool, ...more }]], { decisions: { replaces: { one: true } } }).rules.en;
  const { explains, id, ...rest } = tool;
  assert.deepEqual(compiled({ on: true, lt: true }), [{ id, group: 'weak', ...rest, from: ['one:words:X.1'], on: true, lt: true }]);
  assert.deepEqual(compiled({ on: false }), [{ id, group: 'weak', ...rest, from: ['one:words:X.1'], on: false }], 'off in LanguageTool, so off here');
  assert.throws(() => compiled({ message: 'Not \\1.' }), /X\.1/);
  assert.throws(() => compiled({ message: ['Not \\2.', { n: 1 }] }), /X\.1/);
});

test('an equal pattern of LanguageTool gives its mark to the rule of the other source', () => {
  const tool = { id: 'lt.en.X.1', pattern: ['very'], fix: ['so'], message: 'Say so.', explains: true, on: true, lt: true };
  const compiled = (first, more) => run([['words', 'very', { pattern: 'very', ...first }], ['long', 'X.1', { ...tool, ...more }]], { decisions: { replaces: { one: true } } }).rules.en
    .map((r) => [r.id, r.group, r.fix, r.message, r.on, r.lt]);
  assert.deepEqual(compiled({ message: 'Consider less.' }), [['en.very', 'weak', ['so'], 'Say so.', true, true]]);
  assert.deepEqual(compiled({ fix: ['much'] }), [['en.very', 'weak', ['much'], undefined, true, true]]);
  assert.deepEqual(compiled({ message: 'Consider less.' }, { on: false, lt: undefined }), [['en.very', 'weak', ['so'], 'Say so.', false, undefined]]);
  assert.equal(compiled({}, { mark: [1, 1] }).length, 2, 'another marked part is another rule');
});

test('a "line" rule keeps its expressions, and its ID has the hash of its entry', () => {
  const rule = { line: '\\wwise', not: ['clockwise'] };
  const { rules: { en }, coverage } = run([['words', 'so', rule], ['words', 'x', [{ pattern: 'far' }, { line: 'a' }]]]);
  // printf 'so' | sha256sum, and the same for '"a"'
  assert.deepEqual(en[0], { id: 'en.one.words.a1d98908', group: 'weak', ...rule, from: ['one:words:so'], on: false });
  assert.deepEqual(coverage['one:words:x'].rules, ['en.far', 'en.one.words.ac8d8342']);
});

test('a rule covers each entry in its "from"', () => {
  const { rules: { en }, coverage } = run([['words', 'very', { pattern: 'very', not: ['very much'], from: ['one:words:very', 'one:words:very much'] }], ['words', 'very much', null]]);
  assert.deepEqual(en[0].from, ['one:words:very', 'one:words:very much']);
  assert.deepEqual(coverage, { 'one:words:very': { rules: ['en.very'] }, 'one:words:very much': { rules: ['en.very'] } });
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

test('a rule with only company sources is off, and another source turns its replacement on', () => {
  const [firm, two] = [source('one', { company: true }), source('two')];
  const compiled = (sources, entry, yes = true) => run([entry], { sources, last: sources.at(-1).name, decisions: { groupOf: { one: 'weak', two: 'weak' }, replaces: { one: true, two: yes } } }).rules.en.map((r) => [r.on, r.fix]);
  const pair = ['words', 'very', { pattern: 'very', fix: ['so'] }];
  assert.deepEqual([compiled([firm], pair), compiled([firm, two], pair), compiled([two, firm], pair)], [[[false, ['so']]], [[true, ['so']]], [[true, ['so']]]]);
  assert.deepEqual(compiled([firm, two], pair, false), [[false, ['so']]], 'the other source says that it is only advice');
  // One pattern of a company and of another source belongs to the other one, in any order.
  const own = (sources, more = (name) => ({ fix: [name] })) => {
    const { rules: { en: [{ group, fix, message, on }] } } = compile({ ...input([], { sources, last: sources.at(-1).name, decisions: { groupOf: { one: 'wordy', two: 'weak' }, replaces: { one: true, two: true } } }),
      sources: sources.map((s) => ({ ...s, count: 1 })), readers: { lists: (_, { name }) => ({ entries: [{ id: `${name}:words:very` }], rules: [{ from: [`${name}:words:very`], pattern: 'very', ...more(name) }] }) } });
    return [group, fix ?? message, on];
  };
  assert.deepEqual([own([firm, two]), own([two, firm])], Array(2).fill(['weak', ['two'], true]));
  assert.deepEqual([[firm, two], [two, firm]].map((sources) => own(sources, (message) => ({ message }))), Array(2).fill(['weak', 'two', false]));
});

test('a "line" rule keeps "case", and the same expression without it is another rule', () => {
  const { rules: { en } } = run([['words', 'a', { line: 'A', case: true }], ['words', 'b', { line: 'A' }]]);
  assert.deepEqual(en.map((r) => r.case), [true, undefined]);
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
  // The most specific key wins.
  assert.deepEqual(run(entries, { decisions: { replaces: { one: true, 'one:words': false } } }).rules.en.map((r) => [r.fix, r.on]), [[undefined, false]]);
});

test('a double ID stops the build, and a name from decisions.json solves it', () => {
  const entries = [['words', 'many', { pattern: 'many', not: ['too many'] }], ['long', 'many']];
  assert.throws(() => run(entries), /en\.many/);
  assert.deepEqual(run(entries, { decisions: { names: { 'one:long:many': 'en.any-many' } } }).rules.en.map((r) => r.id), ['en.many', 'en.any-many']);
});

test('a double ID of an entry with several rules needs the ID in its key, so the other rules keep theirs', () => {
  const entries = [['words', 'many'], ['long', 'x', [{ pattern: 'far' }, { pattern: 'many', not: ['too many'] }]]];
  assert.throws(() => run(entries), /double ID en\.many: choose a name for one:long:x:en\.many in/);
  assert.deepEqual(run(entries, { decisions: { names: { 'one:long:x:en.many': 'en.many-alone' } } }).rules.en.map((r) => r.id), ['en.many', 'en.far', 'en.many-alone']);
});

test('an entry without a rule shows its reason', () => {
  assert.deepEqual(run([['check', 'passive', null]], { decisions: { cannotApply: { 'one:check': 'Not built yet' } } }).coverage, { 'one:check:passive': { reason: 'Not built yet' } });
});

test('an entry with neither a rule nor a reason stops the build, and a reader can give the reason', () => {
  assert.throws(() => run([['words', 'very'], ['words', 'lost', null]]), /one:words:lost/);
  assert.deepEqual(run([['words', 'lost', { reason: 'needs word-class data' }]]).coverage, { 'one:words:lost': { reason: 'needs word-class data' } });
});

test('a reason that no entry uses stops the build and is named', () => {
  const reason = (key, entries) => () => run(entries, { decisions: { cannotApply: { [key]: 'why' } } });
  for (const key of ['one:words:very', 'one:words', 'one']) assert.throws(reason(key, [['words', 'very']]), new RegExp(`"${key}" in "cannotApply"`));
  assert.throws(reason('one:gone', [['words', 'very']]), /"one:gone" in "cannotApply"/);
  // One entry without a rule is enough.
  assert.deepEqual(reason('one:words', [['words', 'very'], ['words', 'lost', null]])().coverage['one:words:lost'], { reason: 'why' });
});

test('a key of decisions.json also holds for the lists below it, and the most specific key wins', () => {
  const { rules: { en }, coverage } = run([['a.b.c', 'far'], ['a.b', 'near'], ['ab', 'high'], ['a.z', 'lost', null]], { decisions: { groupOf: { one: 'weak', 'one:a': 'wordy', 'one:a.b.c': 'weak' }, cannotApply: { 'one:a': 'why' } } });
  assert.deepEqual([en.map((r) => r.group), coverage['one:a.z:lost']], [['weak', 'wordy', 'weak'], { reason: 'why' }]);
});

test('a rule written by hand can name a whole list in "from"', () => {
  const rule = { id: 'any.check', group: 'wordy', code: 'check', scope: 'line', message: 'm', from: ['one:words'] };
  const { rules, coverage } = run([['words', 'taken'], ['words', 'seen', null], ['long', 'very']], { manual: { any: [rule] } });
  assert.deepEqual([rules.en.map((r) => r.id), coverage], [['en.very'], { 'one:words:taken': { rules: ['any.check'] }, 'one:words:seen': { rules: ['any.check'] }, 'one:long:very': { rules: ['en.very'] } }]);
  assert.throws(() => run([['long', 'very']], { manual: { any: [rule] } }), /one:words/);
});

test('a rule written by hand with "beside" leaves the rules of its entries in place', () => {
  const rule = { id: 'any.check', group: 'wordy', code: 'check', scope: 'line', message: 'm', beside: ['one:words:very', 'one:words:lost'], from: [] };
  const { rules, coverage } = run([['words', 'very'], ['words', 'lost', null]], { manual: { any: [rule] } });
  assert.deepEqual([rules.any[0].from, rules.en.map((r) => r.id)], [['one:words:very', 'one:words:lost'], ['en.very']]);
  assert.equal('beside' in rules.any[0], false);
  assert.deepEqual(coverage, { 'one:words:very': { rules: ['any.check', 'en.very'] }, 'one:words:lost': { rules: ['any.check'] } });
  assert.throws(() => run([['words', 'very']], { manual: { any: [rule] } }), /any\.check.*one:words:lost/);
});

test('a name in "from" that no reader found stops the build', () => {
  const rule = { id: 'any.check', group: 'wordy', code: 'check', scope: 'line', message: 'm', from: ['one:words:vary'] };
  assert.throws(() => run([['words', 'very']], { manual: { any: [rule] } }), /any\.check.*one:words:vary/);
  assert.throws(() => run([['words', 'very', { from: ['one:words:very', 'one:words:vary'], pattern: 'very' }]]), /one:words:vary/);
});

test('another number of entries than "count" stops the build', () => {
  const entries = [['words', 'very'], ['words', 'very']];
  assert.throws(() => run(entries, { sources: [source('one', { count: 1 })] }), /2 entries in one.*says 1/);
  assert.throws(() => run(entries, { sources: [source('one', { count: undefined })] }), /2 entries in one/);
});

test('the examples of the entries become those of their rules', () => {
  const [very, many] = [{ bad: [{ text: 'very good', start: 0, end: 4 }], good: ['good'] }, { bad: [{ text: 'Very bad' }] }];
  const entries = [['words', 'very', { pattern: 'very', example: very }], ['long', 'Very', { pattern: 'Very', example: many }], ['words', 'none', { reason: 'no', example: many }]];
  assert.deepEqual(run(entries).examples, { 'en.very': { bad: [...very.bad, ...many.bad], good: ['good'] } });
});

test('if an entry has several rules, an example goes to those that find it', () => {
  const example = { bad: [{ text: 'It is a far, far way.', start: 8 }], good: ['good'] };
  assert.deepEqual(run([['words', 'x', [{ pattern: 'near', example }, { pattern: 'far' }, { pattern: 'far way' }]]]).examples, { 'en.far': example });
  assert.throws(() => run([['words', 'x', [{ pattern: 'near', example }, { pattern: 'by' }]]]), /example.*one:words:x/);
});

test('an example that is missing, or that belongs to no entry, stops the build', () => {
  const by = (example, exampleOf) => () => run([['words', 'very', { pattern: 'very', example, exampleOf }]]);
  assert.throws(by({ bad: [], good: ['good'] }), /example.*one:words:very/);
  assert.throws(by({ bad: [{ text: 'very' }] }, 'one:words:vary'), /example.*one:words:vary/);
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
  assert.throws(() => run([], { manual: { en: [rule, rule] } }), /double ID en\.very/);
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

test('a source without a notice, or with half of one, stops the build', () => {
  const by = (notices, text) => () => run([], { sources: [source('one', { notices })], ...(text !== undefined && { text }) });
  const [whole] = source('one').notices;
  assert.throws(by(undefined), /one.*notice/);
  assert.throws(by([]), /one.*notice/);
  for (const part of ['licence', 'copyright', 'file']) assert.throws(by([{ ...whole, [part]: '' }]), /one.*notice/, part);
  assert.throws(by([{ ...whole, archive: 'none.tgz' }]), /one.*notice/);
  assert.throws(by([whole], (file, path) => (path === 'LICENSE' ? ' \n' : `${path} of ${file.url}`)), /one.*notice/);
  assert.throws(() => run([], { sources: [source('zero', { reader: undefined, notices: [] }), source('one')] }), /zero.*notice/);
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

test('the notice of an XML file holds the comment at its head, and not its rules', () => {
  const xml = { files: [{ url: 'https://example.test/grammar.xml', paths: ['grammar.xml'] }], notices: [{ licence: 'LGPL', file: 'grammar.xml', copyright: 'See below' }] };
  const { notice } = run([], { sources: [source('one', xml)], text: () => '<?xml version="1.0"?>\n<!--\nCopyright X\n-->\n<!-- more --><rules/>' });
  assert.match(notice, /See below\nLicence: LGPL\n\n```text\nCopyright X\n```\n$/);
});

test('of a source with several plain files, the notice holds the licence file and not the first one', () => {
  const files = ['list.md', 'LICENSE'].map((name) => ({ url: `https://example.test/${name}`, ...(name === 'list.md' && { paths: ['list'] }) }));
  const { notice } = compile({ ...input([], { sources: [source('one', { files })], text: (file) => `text of ${file.url}` }), readers: { lists: () => ({ entries: [], rules: [] }) } });
  assert.match(notice, /text of https:\/\/example.test\/LICENSE/);
  assert.doesNotMatch(notice, /list\.md/);
});

test('names the IDs that disappeared, and those whose pattern changed', () => {
  const rule = { id: 'en.a', group: 'wordy', pattern: ['a'], from: ['one:words:a'], on: false };
  const code = { id: 'any.check', group: 'wordy', code: 'check', scope: 'line', message: 'm', from: [], on: true };
  const before = [rule, { ...rule, id: 'en.b' }, { ...rule, id: 'en.c' }, { ...rule, id: 'en.d' }, code];
  // Another group, source or replacement leaves the pattern as it is. A new rule is no news.
  const after = [{ ...rule, group: 'weak', from: [], on: true, fix: ['x'] }, { ...rule, id: 'en.c', not: [['b']] }, { ...rule, id: 'en.d', pattern: ['d'] }, { ...rule, id: 'en.e' }, { ...code, code: 'other' }];
  assert.deepEqual(changedIds(before, after), { gone: ['en.b'], changed: ['en.c', 'en.d', 'any.check'] });
  assert.deepEqual(changedIds(before, before), { gone: [], changed: [] });
});

/** An engine with one more code rule, which is slow on purpose. */
const SLOW_CODE = `data:text/javascript,${encodeURIComponent(`
  import { createEngine as real } from '${new URL('../src/engine.js', import.meta.url)}';
  const wait = (ms) => { const end = performance.now() + ms; while (performance.now() < end); return []; };
  export const createEngine = (options) => (options.rules[0].code === 'lines' ? { lines: () => wait(150) }
    : options.rules[0].code === 'note' ? { note: (lines) => wait(lines.length === 500 && lines.every((l) => l.text.length === 5000) ? 150 : 0) }
    : ['text', 'ulist'].includes(options.rules[0].code) ? { note: (lines) => wait(lines.every((l) => l.type === options.rules[0].code) ? 150 : 0) } : real(options));`)}`;
const built = (entries, { slow, engine, ...options } = {}) => build({ ...input(entries, { ...options, decisions: { slow, ...options.decisions } }), engine });

// They wait for slow rules on purpose, so they run side by side.
describe('slow rules', { concurrency: true }, () => {
  test('a slow expression stops the build, also one that never ends', async () => {
    const entries = [['words', 'very'], ['words', 'aa', { pattern: [{ word: ['aa', { re: '(a+)+x' }] }] }]];
    const { rules: { en: [, { id }] } } = run(entries);
    await assert.rejects(built(entries), (e) => e.message.includes(id) && e.message.includes('(a+)+x') && !e.message.includes('en.very'));
  });

  test('a complete rule that is slow only in the engine stops the build', async () => {
    // From each word, each position tries all words after it, and the last one never fits.
    const far = Array(12).fill({ word: ['a'], gap: -1 });
    await assert.rejects(built([['words', 'a', { pattern: [...far, 'b'] }]]), /en\.one\.words\.\w+ (?:needs \d+ ms|gives no answer)/);
  });

  test('a slow code rule stops the build, for a line and for a note of 500 lines', async () => {
    const rule = (scope, code) => ({ manual: { any: [{ id: `any.${code}`, group: 'wordy', code, scope, message: 'm', from: [] }] }, engine: SLOW_CODE });
    await assert.rejects(built([], rule('line', 'lines')), /any\.lines needs \d+ ms/);
    for (const code of ['note', 'text', 'ulist']) await assert.rejects(built([], rule('note', code)), new RegExp(`any\\.${code} needs \\d+ ms`));
    assert.equal((await built([], { ...rule('line', 'lines'), slow: { 'any.lines': 'the control' } })).rules.any.length, 1);
  });

  test('the problems of several rules come in the order of the rules, errors and slow ones alike', async () => {
    const code = (id) => ({ id: `any.${id}`, group: 'wordy', code: id, scope: 'line', message: 'm', from: [] });
    await assert.rejects(built([], { manual: { any: [code('lines'), code('none'), code('other')] }, engine: SLOW_CODE }), /any\.lines needs \d+ ms\nany\.none.*error.*\nany\.other.*error/);
  });
});

test('a rule that the engine cannot run stops the build', async () => {
  const rule = { id: 'any.none', group: 'wordy', code: 'none', scope: 'line', message: 'm', from: [] };
  await assert.rejects(built([], { manual: { any: [rule] } }), /any\.none.*error/);
  await assert.rejects(built([['words', 'a', { pattern: [{ word: ['a', { re: '(' }] }] }]]), /en\.one\.words\..*error/);
});

test('the stress texts have lines of 5,000 characters, and one of opening quotation marks without spaces', () => {
  const texts = stressTexts({ pattern: ['in', { word: ['order', 'case'] }], not: [['so', 'in']] });
  assert.ok(texts.every((t) => t.length === 5000 && !/[.!?…]/.test(t)));
  assert.ok(texts.includes('„'.repeat(5000)) && texts.includes('“'.repeat(5000)));
  for (const start of ['in order in order ', 'in in ', 'order order ', 'so in so in ', 'in in in in in in in in in order in in ']) assert.ok(texts.some((t) => t.startsWith(start)), start);
});

// The five entries stand in docs/decision-list.md.
test('each German replacement of GNU Diction fits the same place in three sentences', () => {
  // The rules of LanguageTool have their own examples.
  const de = JSON.parse(readFileSync(new URL('../rules/built/de.json', import.meta.url), 'utf8')).filter((r) => r.from.some((id) => !id.startsWith('languagetool-de:')));
  const CASES = {
    Kontrollstruktur: [['Die Kontrollstruktur steuert den Ablauf.', 'Die Steuerstruktur steuert den Ablauf.'], ['Er erklärt jede Kontrollstruktur einzeln.', 'Er erklärt jede Steuerstruktur einzeln.'], ['Kontrollstruktur und Daten sind getrennt.', 'Steuerstruktur und Daten sind getrennt.']],
    'größer wie': [['Er ist größer wie ich.', 'Er ist größer als ich.'], ['Der Raum wirkt größer wie vorher.', 'Der Raum wirkt größer als vorher.'], ['Größer wie zwei Meter ist niemand.', 'Größer als zwei Meter ist niemand.']],
    'macht Sinn': [['Das macht Sinn.', 'Das ist sinnvoll.'], ['Es macht Sinn, früh zu beginnen.', 'Es ist sinnvoll, früh zu beginnen.'], ['Macht Sinn für uns alle.', 'Ist sinnvoll für uns alle.']],
    'würde Sinn machen': [['Das würde Sinn machen.', 'Das wäre sinnvoll.'], ['Es würde Sinn machen, noch zu warten.', 'Es wäre sinnvoll, noch zu warten.'], ['Für uns würde Sinn machen, was hilft.', 'Für uns wäre sinnvoll, was hilft.']],
    'würde keinen Sinn machen': [['Das würde keinen Sinn machen.', 'Das wäre sinnlos.'], ['Es würde keinen Sinn machen, noch zu warten.', 'Es wäre sinnlos, noch zu warten.'], ['Ein Umbau würde keinen Sinn machen, weil Geld fehlt.', 'Ein Umbau wäre sinnlos, weil Geld fehlt.']],
  };
  assert.deepEqual(de.filter((r) => r.fix).map((r) => r.from.at(-1).split(':')[2]), Object.keys(CASES));
  const engine = createEngine({ rules: de.filter((r) => r.on), groups: {}, language: 'de' });
  for (const [entry, sentences] of Object.entries(CASES)) for (const [before, after] of sentences) {
    const [m, ...others] = engine.lines([before])[0];
    assert.deepEqual([before.slice(0, m.offset) + m.replacements[0].value + before.slice(m.offset + m.length), m.replacements.length, others.length], [after, 1, 0], entry);
  }
});

test('the committed files hold each entry of the included sources once', () => {
  const json = (path) => JSON.parse(readFileSync(new URL(`../rules/${path}`, import.meta.url), 'utf8'));
  const sources = json('sources.json').map((s) => s.name);
  assert.equal(LAST, sources.at(-1), 'the build skips no source');
  const notice = readFileSync(new URL('../NOTICE.md', import.meta.url), 'utf8').match(/^## .+/gm).map((line) => line.slice(3));
  assert.deepEqual(notice.filter((name) => sources.includes(name)), sources.slice(0, sources.indexOf(LAST) + 1));
  const coverage = Object.entries(json('built/coverage.json'));
  for (const [name, count] of [['write-good', 1191], ['weasel-words-german', 28], ['retext-simplify', 327], ['max-comma', 1], ['no-empty-section', 1], ['no-unmatched-pair', 1],
    ['writing-style', 36], ['alex', 2220], ['hedges', 162], ['fillers', 83], ['plainlanguage', 237], ['diction-en', 702], ['diction-de', 78], ['terminology', 343], ['stop-words', 2015], ['rousseau', 516], ['proselint', 3534], ['vale-microsoft', 1067], ['vale-google', 397], ['vale-redhat', 1524 + 30], ['vale-elastic', 398], ['vale-joblint', 142], ['vale-openly', 133], ['vale-plainlanguage', 725], ['text-cli', 30], ['remove-slop-skill-de', 48], ['remove-slop-skill-en', 31], ['humanizer-de', 72], ['klartext', 36], ['slopless', 1893], ['languagetool-de', 5230], ['languagetool-en-grammar', 5572], ['languagetool-en-style', 535]]) {
    assert.equal(coverage.filter(([id]) => id.startsWith(`${name}:`)).reduce((sum, [, { n = 1 }]) => sum + n, 0), count, name);
    assert.equal(json('sources.json').find((s) => s.name === name).count, count, name);
  }
  // 239 files of the seven Vale packages, and 30 for AsciiDoc.
  assert.equal(new Set(coverage.filter(([id]) => id.startsWith('vale-')).map(([id]) => id.split(':', 2).join(':'))).size, 239 + 30);
  const reasons = coverage.filter(([, e]) => !e.rules).map(([id]) => id);
  const asciidoc = coverage.filter(([, e]) => e.reason === 'Reads AsciiDoc markup').map(([id]) => id);
  assert.equal(asciidoc.length, 30);
  // Of the other files, only what reads markup or source code, needs word classes or is a spelling check has a reason.
  assert.deepEqual(Object.entries(Object.groupBy(reasons.filter((id) => id.startsWith('vale-') && !asciidoc.includes(id)), (id) => id.split(':').slice(0, 2).join(':'))).map(([file, ids]) => [file, ids.length]), [['vale-microsoft:AltText', 2],
    ['vale-google:AltText', 1], ['vale-google:AltTextLength', 1], ['vale-google:CodeLineLength', 1], ['vale-google:CodeOmissions', 1], ['vale-google:LinkText', 4], ['vale-google:TableHeadingPunctuation', 1], ['vale-google:TableHeadings', 1], ['vale-google:UILabels', 1],
    ['vale-redhat:EmDash', 1], ['vale-redhat:GitLinks', 2], ['vale-redhat:MergeConflictMarkers', 3], ['vale-redhat:SessionId', 1], ['vale-redhat:Spelling', 1], ['vale-redhat:UserReplacedValues', 2], ['vale-redhat:Using', 1],
    ['vale-elastic:ConflictMarkers', 3], ['vale-elastic:MappedPages', 1], ['vale-elastic:MenuArrowsBold', 2], ['vale-elastic:PluralAbbreviations', 1], ['vale-elastic:Spelling', 1],
    ['vale-openly:Link', 1], ['vale-openly:Spelling', 1], ['vale-plainlanguage:LinkText', 1], ['vale-plainlanguage:NounStack', 1], ['vale-plainlanguage:PDFLinks', 3]]);
  // The second table of the decisions file names 26 code rules of slopless. Each one is built, and only its three rules that need word classes have a reason.
  const table = readFileSync(new URL('../docs/research-sources-decisions.md', import.meta.url), 'utf8').match(/^### Code rules, second half[^]*?(?=^### Readability)/m)?.[0] ?? '';
  const code = [...table.matchAll(/^\| `([\w-]+)` \| code \|/gm)].map(([, name]) => `slopless:check:${name}`);
  assert.equal(code.length, 26);
  assert.deepEqual([coverage.filter(([, e]) => e.reason?.startsWith('Not built yet')), code.filter((id) => !coverage.some(([key, e]) => key === id && e.rules?.[0] === id.replace('slopless:check:', 'en.')))], [[], []]);
  assert.deepEqual(reasons.filter((id) => id.startsWith('slopless:')).sort(), ['flat-action-cadence', 'quietly-filler', 'silently-filler'].map((name) => `slopless:check:${name}`));
  assert.deepEqual(reasons.filter((id) => !/^(?:vale-|slopless:|languagetool-)/.test(id)).sort(), ['plainlanguage:list:a and/or b', 'plainlanguage:list:for example,\\_\\_\\_\\_\\_\\_etc.', 'plainlanguage:list:/ (slash)', 'diction-de:list:Und', 'proselint:restricted.elementary:elementary', 'proselint:restricted.top1000:top1000',
    ...['synonym-karussell', 'wiederkehrendes-bild', 'nachklapp', 'raeuspern', 'ein-punkt-verwaesserung'].map((form) => `remove-slop-skill-de:${form}`),
    // The 18 headings that need understanding, or that do not apply to a note.
    ...[14, 23, 25, 26, 30, 42, 44, 47, 51, 60, 62, 63, 69, 70].map((n) => `humanizer-de:heading:${n}`), ...[15, 18, 25, 33].map((n) => `klartext:heading:${n}`)].sort());
  assert.deepEqual(['write-good:passive:passive', 'write-good:illusion:illusion', 'max-comma:list:max-comma'].map((id) => coverage.find(([key]) => key === id)[1].rules), [['en.passive'], ['any.repeated-word'], ['any.comma-count']]);
  // Advice is on only in the groups of "defaultOn". Passive voice was above the noise limit, so it is not among them.
  assert.deepEqual([...json('built/any.json'), ...json('built/en.json'), ...json('built/de.json')].filter((r) => r.code).map((r) => [r.id, r.scope, r.group, r.on, Boolean(r.lt)]), [
    ['any.unmatched-pair', 'line', 'pairs', true, true], ['any.repeated-word', 'line', 'repeat', true, true], ['any.comma-count', 'line', 'length', false, false],
    ['any.empty-section', 'note', 'sections', true, false],
    ...['any.three-items', 'any.dash', 'any.question-answer', 'any.short-sentences', 'any.negation-run', 'any.stacked-hedges', 'any.hedge-in-brackets', 'any.brand-parade', 'any.artifact'].map((id) => [id, 'line', id === 'any.dash' ? 'signs' : 'machine', false, false]),
    ...['any.short-lead-in', 'any.same-start', 'any.even-rhythm', 'any.connector-start', 'any.even-list', 'any.decoration', 'any.dramatic-fragment'].map((id) => [id, 'note', 'machine', false, id === 'any.same-start']),
    ['en.passive', 'line', 'passive', false, false],
    ['en.readability', 'line', 'length', false, false], ['en.sentence-marks', 'line', 'signs', false, true],
    ['en.consistent-spelling-lt', 'note', 'terms', false, true], ['en.consistent-spelling', 'note', 'terms', false, false], ['en.consistent-spacing', 'note', 'signs', false, true], ['en.exclamation-marks', 'note', 'signs', false, false], ['en.straight-quotes', 'line', 'signs', false, false],
    ['en.sentence-length', 'line', 'length', false, false], ['en.acronyms', 'note', 'length', false, false], ['en.heading-capitals', 'note', 'length', false, false], ['en.heading-end', 'note', 'length', false, false], ['en.heading-wording', 'note', 'length', false, false],
    ['en.paragraph-length', 'line', 'length', false, false], ['en.mixed-quotes', 'note', 'signs', false, false], ['en.readability-note', 'note', 'length', false, false], ['en.readability-slopless', 'note', 'length', false, false],
    ['en.em-dashes', 'line', 'signs', false, false], ['en.exclamation-density', 'line', 'signs', false, false], ['en.hidden-unicode-controls', 'line', 'signs', false, false], ['en.smart-quotes', 'line', 'machine', false, false], ['en.paragraph-sentences', 'line', 'length', false, false], ['en.word-repetition', 'line', 'machine', false, false], ['en.sentence-case', 'note', 'length', false, false], ['en.colon-dramatic', 'line', 'machine', false, false], ['en.fake-timestamps', 'line', 'machine', false, false], ['en.artifact-placeholders', 'line', 'machine', false, false], ['en.actually-overuse', 'note', 'machine', false, false], ['en.quietly-overuse', 'note', 'machine', false, false], ['en.hedge-stacking', 'line', 'machine', false, false], ['en.llm-vocabulary', 'line', 'machine', false, false], ['en.llm-vocabulary-density', 'line', 'machine', false, false], ['en.simplicity', 'line', 'wordy', false, false], ['en.response-wrapper', 'line', 'machine', false, false], ['en.summative-closer', 'line', 'machine', false, false], ['en.formulaic-challenges', 'line', 'machine', false, false], ['en.false-question', 'note', 'machine', false, false], ['en.affirmation-closers', 'note', 'machine', false, false], ['en.boilerplate-conclusion', 'note', 'machine', false, false], ['en.blame-reframe', 'line', 'machine', false, false], ['en.contrastive-aphorism', 'note', 'machine', false, false], ['en.negation-reframe', 'note', 'machine', false, false], ['en.component-assignment', 'line', 'machine', false, false],
    ...[['semantic-thinness', 'line'], ['superficial-analysis', 'line'], ['authority-padding', 'line'], ['uncited-authority', 'line'], ['softening-language', 'line'], ['universalizing-claims', 'line'], ['boilerplate-framing', 'line'], ['formal-transition-density', 'line'], ['lesson-framing', 'line'], ['llm-openers', 'note'], ['observer-guidance', 'line'], ['significance-density', 'note'], ['demonstrative-emphasis', 'note'], ['empty-emphasis', 'line'], ['repeated-predicate-end', 'note'], ['repeated-sentence-starts', 'line'], ['triple-sentence-repeat', 'line'], ['triple-word-repeat', 'line'], ['required-terms', 'note', 'terms'], ['recommended-terms', 'note', 'terms'], ['body-action-density', 'line'], ['emotion-telling', 'line'], ['empty-beat', 'line'], ['low-information-beat-density', 'line'], ['perception-verb-density', 'line'], ['fragment-stacking', 'line']].map(([id, scope, group = 'machine']) => [`en.${id}`, scope, group, false, ['repeated-sentence-starts', 'triple-sentence-repeat'].includes(id)]),
    ['de.passive', 'line', 'passive', false, false], ['de.noun-style', 'note', 'wordy', false, false], ['de.hedges', 'note', 'weak', false, false], ['de.noun-heavy-sentence', 'line', 'machine', false, false],
    ...['connector-pile', 'condition-pile', 'search-address'].map((id) => [`de.${id}`, 'line', 'machine', false, false]),
    ...['abstract-nouns', 'marker-words', 'instead-of-is', 'many-bold', 'dash-cluster', 'cut-off', 'mixed-list-end', 'colon-headings', 'rhythm', 'heading-steps', 'even-paragraphs'].map((id) => [`de.${id}`, 'note', 'machine', false, false]),
  ]);
  // The noise limit: above it a rule is off, and stays in the plugin.
  assert.deepEqual([...json('built/any.json'), ...json('built/en.json'), ...json('built/de.json')].filter((r) => ['en.it-is', 'lt.en.EN_ELLIPSIS.2', 'en.very', 'en.there-is'].includes(r.id)).map((r) => [r.id, r.on]).sort(), [['en.it-is', false], ['en.there-is', true], ['en.very', true], ['lt.en.EN_ELLIPSIS.2', false]]);
  // Each rule of LanguageTool passes its own examples, or its entry has a reason.
  assert.deepEqual(['de', 'en-grammar', 'en-style'].map((name) => coverage.filter(([id, e]) => id.startsWith(`languagetool-${name}:`) && e.rules).length), [2649, 1649, 271]);
  assert.deepEqual([...json('built/de.json'), ...json('built/en.json')].filter((r) => r.from.every((id) => id.startsWith('languagetool-')) && r.on && !r.lt).map((r) => r.id), [], 'what LanguageTool has off stays off');
  const en = json('built/en.json');
  const rule = (id) => en.find((r) => r.id === id);
  assert.deepEqual(rule('en.in-order-to'), {
    id: 'en.in-order-to', group: 'wordy', pattern: ['in', 'order', 'to'], from: ['write-good:too-wordy:in order to', 'retext-simplify:list:in order to', 'plainlanguage:list:in order to', 'diction-en:list:in order to', 'stop-words:list:in order to', 'rousseau:simplicity:in order to',
      'vale-microsoft:Wordiness:(?:in order to|as a means to)', 'vale-microsoft:Wordiness:in order to', 'vale-google:WordListCase:in order to', 'vale-redhat:TermsWarnings:in order to', 'vale-elastic:Wordiness:(?:in order to|as a means to)', 'vale-elastic:Wordiness:in order to', 'vale-plainlanguage:SimpleWords:in order to', 'slopless:wordiness:in order to', 'languagetool-en-style:style:IN_ORDER_TO.1'], on: true, fix: ['to'],
  });
  assert.deepEqual([rule('en.very').group, rule('en.very').fix, rule('en.quite').on], ['weak', [''], false]);
  assert.equal(en.filter((r) => r.fix?.[0] === '' && r.from.some((id) => id.startsWith('retext-simplify:'))).length, 21, '21 with "omit" without "procure", and "aforementioned"');
  // A replacement that never fits is gone, also where the rule has a second one.
  const swaps = (language, text) => createEngine({ rules: json(`built/${language}.json`).filter((r) => r.on), groups: {}, language }).lines([text])[0].flatMap((m) => m.replacements.map((r) => r.value));
  assert.deepEqual(['They allocate memory.', 'It moves relative to the wall.', 'a type of tea', 'milk in lieu of cream', 'These require help.', 'They notify users.', 'They provide tea.'].map((text) => swaps('en', text)), [[], [], [], [], ['need'], ['tell'], ['give', 'offer']]);
  assert.deepEqual(['In the event of rain, we stay.', 'a box for the purpose of storage', 'It is requested that you call.', 'It appears that he left.', 'It may afford an opportunity to rest.', 'We planted tea and like planting tea.', 'We waited for a period of time.', 'We waited for a period of two weeks.', 'It takes a minimum of two hours.'].map((text) => swaps('en', text)),
    [[], [], [], [], [], [], [], ['for'], []]);
  assert.deepEqual(['All of you know.', 'We ate all of it.', 'It rained all of a sudden.', 'The books, all of which are old, burned.', 'All of my friends came.', 'She has failed to win.', 'He failed to win.', 'He provided that information.', 'Send it not later than Friday.', 'The benefit from this is small.', 'The driver is responsible for the crash.', 'He won by virtue of his age.'].map((text) => swaps('en', text)),
    [[], [], [], [], ['All'], [], ['didn’t'], [], ['by'], [], [], ['by']]);
  // Pairs of the sources that fail in a sentence, mostly because the word is also a noun.
  for (const text of [
    'This is concerning.', 'It was a strange encounter.', 'They employ 50 people.', 'We must implement the plan.', 'She is the liaison to the school.',
    'I bought a new monitor.', 'He does not often go there.', 'It is not unlike a cat.', 'We need a new objective test.', 'You need a building permit.',
    'After the purchase we left.', 'The browser must render the page.', 'The police showed the warrant.', 'I went to your office.', 'The details you enter in the form are safe.',
    'It costs the equivalent of a car.', 'We need it in this day and age.', 'We walk as a means of saving time.',
    'Two aircraft landed.', 'Start it with the option -h.', 'Transform and aggregate the data.', 'These are the minimum requirements.', 'Set the maximum length.',
    'It took multiple tries, exactly two.', 'The build system is new.', 'Both build systems are new.', 'He has much expertise in law.', 'Open the makefile.',
    'The click clears the selection.', 'This requirement may change.', 'It is a must-have tool.', 'It is a nice-to-have tool.', 'He is color-blind.',
    'The makefile has an uninstall rule.', 'We know that 2 <= 3.',
  ]) assert.deepEqual(swaps('en', text), [], text);
  for (const [text, fixes] of /** @type {const} */ ([
    ['It is therefore clear.', ['thus']], ['Please add an additional item.', ['extra', 'other']], ['The close proximity of the town helps.', ['proximity']],
    ['Please submit the form.', ['send']],
    ['This is a substantial change.', ['large']],
    ['They authorize him to go.', ['allow']],
    ['This is the optimum value.', ['best', 'greatest']],
    ['We need two additional tools.', ['extra', 'more', 'other']],
    ['I reflect on the day.', []],
    ['The figures reflect the change.', ['show']],
    ['See the line immediately after it.', []],
    ['We left immediately.', ['at once']],
  ])) assert.deepEqual(swaps('en', text), fixes, text);
  assert.deepEqual(['Nach 10 min wenden.', 'Es dauert 10 min.', 'Er kam 10 min später.', 'Bitte max 5 Personen.'].map((text) => swaps('de', text)), [[], [], [], ['max.', 'maximal']]);
  assert.deepEqual(['Wir denken an einen Montag.', 'Wir denken an diesen Montag.', 'Wir kommen an Montag.', 'Wir kommen an letzten Montag.'].map((text) => swaps('de', text)), [[], [], ['am'], ['am']]);
  // The rest are advice: only a replacement turns a rule of these lists on.
  const company = (/** @type {string} */ id) => /^vale-(?:microsoft|google|redhat|elastic):/.test(id);
  // A replacement that LanguageTool has off joins the rule and turns nothing on.
  assert.deepEqual(en.filter((r) => !r.code && !json('decisions.json').off[r.id] && r.on !== Boolean(r.fix) && !r.from.some((id) => company(id) || (!r.on && id.startsWith('languagetool-')))), []);
  // A company turns no rule on, and its own rules have their own group.
  assert.deepEqual(en.filter((r) => !r.code && r.from.every(company) && (r.on || r.group !== 'company')), []);
  assert.deepEqual(en.filter((r) => r.group === 'company' && !r.from.every(company)), []);
  assert.deepEqual(['en.reboot', 'en.towards', 'en.prior-to', 'en.end-user'].map((id) => [rule(id).group, rule(id).on, rule(id).fix]), [['company', false, ['restart']], ['company', false, ['toward']], ['wordy', true, ['before']], ['company', false, undefined]]);
  assert.deepEqual(en.filter((r) => !r.fix).flatMap((r) => r.from).filter((id) => id.startsWith('retext-simplify:')), ['retext-simplify:list:and/or']);
  // Of the 255 words with the rating 0, "desire" has a replacement from an earlier source, and "bi" is also a pattern of retext-equality.
  const listed = (list) => coverage.filter(([id]) => id.startsWith(`alex:${list}:`));
  assert.deepEqual(['equality', 'cuss', 'cuss-mild'].map((list) => listed(list).length), [425, 1540, 255]);
  assert.deepEqual(listed('cuss-mild').filter(([, e]) => rule(e.rules[0]).group !== 'mild-words').map(([id]) => id), ['alex:cuss-mild:bi', 'alex:cuss-mild:desire']);
  assert.deepEqual(en.filter((r) => r.fix && ['considerate', 'mild-words'].includes(r.group)).map((r) => [r.id, r.fix]), [['en.straight-forward', ['straightforward']], ['en.white-space', ['whitespace']]], 'all of it is advice, but terminology and Red Hat have a replacement for two words');
  // Each corrected entry has a rule, and "->" is no part of a phrase.
  for (const entry of Object.keys(json('decisions.json').corrected)) assert.ok(coverage.find(([id]) => id === entry)?.[1].rules, entry);
  assert.deepEqual(['en.typically', 'en.github', 'en.http'].map((id) => rule(id).fix), [['usually'], ['GitHub'], ['HTTP']]);
  // Each phrase that would break a sentence is advice in the end.
  assert.deepEqual(Object.entries(json('decisions.json').replaces).filter(([id, yes]) => id.startsWith('stop-words:') && !yes).flatMap(([id]) => coverage.find(([key]) => key === id)[1].rules).filter((id) => rule(id).on), ['en.during-the-period', 'en.each-and-every-one', 'en.so-as-to'], 'on because of another source');
  // The lists of rousseau join rules that exist. Its 90 participles are in the code rule alone, so "I have taken" gives no finding.
  const rousseau = (list) => coverage.filter(([id]) => id.startsWith(`rousseau:${list}:`));
  assert.deepEqual(['weasel', 'passive', 'simplicity', 'adverbs', 'check'].map((list) => rousseau(list).reduce((sum, [, { n = 1 }]) => sum + n, 0)), [26, 90, 194, 200, 6]);
  assert.deepEqual(en.filter((r) => !r.code && r.from.every((id) => id.startsWith('rousseau:'))).map((r) => r.id), ['en.daily', 'en.monthly', 'en.nightly', 'en.weekly', 'en.yearly']);
  const so = coverage.find(([id]) => id === 'write-good:so:so')[1].rules;
  assert.deepEqual(Object.fromEntries(rousseau('check').map(([id, { rules }]) => [id.slice(15), rules])), {
    so, 'lexical-illusion': ['any.repeated-word'], readibility: ['en.readability'], 'sentence:start': ['en.sentence-marks'], 'sentence:end': ['en.sentence-marks'], 'sentence:uppercase': ['en.sentence-marks'],
  });
  // Without the rules of LanguageTool, which can win at the same place, as for "...".
  const all = createEngine({ rules: [...json('built/any.json').filter((r) => r.scope === 'line'), ...en.filter((r) => !r.from.every((id) => id.startsWith('languagetool-')))], groups: {}, language: 'en' });
  const passive = (text) => all.lines([text])[0].filter((m) => m.rule.category.id === 'passive').length;
  for (const [id, { rules }] of rousseau('passive')) assert.deepEqual([rules, passive(`It was ${id.slice(17)}.`), passive(`I have ${id.slice(17)} it.`)], [['en.passive'], 1, 0], id);
  assert.deepEqual(all.lines(['Cats have taken.']), [[]]);
  // An English entry of GNU Diction alone turns nothing on, and "said" gets no "the".
  assert.deepEqual(en.filter((r) => r.on && r.from.every((id) => id.startsWith('diction-en:'))), []);
  assert.deepEqual(['en.said', 'en.some', 'en.such', 'en.subject', 'en.this-command'].filter((id) => rule(id).on), []);
  assert.deepEqual([rule('en.which-diction').not.length, en.filter((r) => r.line).length], [17, 328 + 8]);
  // proselint: two correct spellings, a phrase that needs its rest, and a list without a wish to replace stay advice. Its two different replacements stay two.
  assert.deepEqual(['en.resume', 'en.oversized', 'en.dates-back', 'en.group-of-bats', 'en.high-school-student'].map((id) => [rule(id).on, 'fix' in rule(id)]), Array(5).fill([false, false]));
  assert.deepEqual(['en.discomforture', 'en.crained', 'en.gps-system', 'en.accidently'].map((id) => rule(id).fix), [['discomfort', 'discomfiture'], ['craned'], ['GPS'], ['accidentally']]);
  const signs = (text) => all.lines([text])[0].filter((m) => m.rule.id.startsWith('en.proselint.') || m.rule.id.endsWith('-of-proselint')).map((m) => text.slice(m.offset, m.offset + m.length));
  for (const text of ['It would of necessity end, and it could of course end.', 'Apples ........ 5', 'It ran from 2019-20 to 2022.', 'p = 0.0005 and 0x10', 'A family-owned shop.', 'At 10:12 p.m. we left.']) assert.deepEqual(signs(text), [], text);
  assert.deepEqual(['It would of ended.', 'Well...', 'It ran from 2019-2022.', 'p = 0.000', 'A newly-built shop.', 'At 12 p.m. we left.', 'It cost $5 dollars.', 'The 1990’s'].map(signs), [['would of'], ['...'], ['from 2019-2022'], ['p = 0.000'], ['newly-built'], ['12 p.m.'], ['$5 dollars'], ['1990’s']]);
  // The files of Joblint, Openly and PlainLanguage come from no company, so a replacement is on.
  assert.deepEqual(['en.will-have-to', 'en.make-a-choice', 'en.ruby-on-rail'].map((id) => [rule(id).group, rule(id).on, rule(id).fix]), [['wordy', true, ['must']], ['wordy', true, ['choose']], ['terms', true, ['Ruby on Rails']]]);
  const firm = (text) => all.lines([text])[0].filter((m) => m.rule.category.id === 'company').map((m) => text.slice(m.offset, m.offset + m.length));
  for (const text of ['In the 1860s, all ran.', 'A row ......', 'The US won.', 'Use TypeScript.', 'See src/and/or.js now.']) assert.deepEqual(firm(text), [], text);
  assert.deepEqual(['An .exe file', 'It weighs 10MB', 'Go; stop', 'A CEO’s car', 'Take read/write access', 'Two cats and 3 dogs', 'From one miles', 'Red, green and blue.'].map(firm),
    [['An .exe file'], ['10MB'], [';'], ['CEO’s'], ['read/write'], ['3 dogs'], ['one miles'], ['Red, green and blue.']]);
  const de = json('built/de.json');
  assert.deepEqual([de.length, de.filter((r) => r.line).length], [472 + 2647, 331 + 297]);
  assert.deepEqual(de.find((r) => r.id === 'de.viele'), { id: 'de.viele', group: 'weak', pattern: ['viele'], not: [['zu', 'viele']], from: ['weasel-words-german:list:viele'], on: false });
  // text-cli: its remarks are never a replacement. A phrase that an earlier source also has keeps the group of that source.
  const textCli = de.filter((r) => !r.code && r.from.some((id) => id.startsWith('text-cli:')));
  assert.deepEqual([textCli.length, textCli.filter((r) => r.fix || r.on), textCli.filter((r) => !r.message.startsWith('text-cli on "{text}": '))], [27, [], []]);
  const officialese = createEngine({ rules: textCli, groups: {}, language: 'de' });
  for (const [text, found] of [
    ['Das ist eigentlich sehr gut und im Grunde natürlich richtig.', ['eigentlich', 'sehr', 'im Grunde', 'natürlich']], ['Aufgrund der Tatsache, dass die Frist läuft, entscheiden wir heute.', ['Aufgrund der Tatsache']],
    ['Im Rahmen der Prüfung wird seitens der Abteilung hinsichtlich der Fristen entschieden.', ['Im Rahmen der', 'seitens', 'hinsichtlich']], ['Die Entscheidung erfolgt unter Berücksichtigung der Vorgaben.', ['unter Berücksichtigung']],
    ['Die Abteilung prüft die Anträge.', []],
  ]) assert.deepEqual(officialese.lines([text])[0].map((m) => text.slice(m.offset, m.offset + m.length)), found, text);
  // humanizer-de and klartext: 14 code rules and 52 expressions, all off. Both sources join de.passive.
  const headings = de.filter((r) => r.from.some((id) => /^(?:humanizer-de|klartext):/.test(id)));
  assert.deepEqual([headings.filter((r) => r.line).length, headings.filter((r) => r.on || r.group !== 'machine').map((r) => r.id)], [52, ['de.passive']]);
  assert.match(readFileSync(new URL('../NOTICE.md', import.meta.url), 'utf8'), /under GPL version 3 only[^]*## humanizer-de[^]*CC-BY-SA-4\.0[^]*Attribution-ShareAlike 4\.0/);
  // slopless: none of its own rules is on or has a replacement. Its templates and frames work with the words of the source.
  const slopless = en.filter((r) => r.from.every((id) => id.startsWith('slopless:')));
  assert.deepEqual([slopless.length, slopless.filter((r) => r.line).length, slopless.filter((r) => r.on || r.fix)], [748, 13, []]);
  for (const [text, found] of [
    ['It plays a pivotal role in the plan.', ['plays a pivotal role']], ['She released a breath she didn’t know she was holding.', ['released a breath she didn’t know she was holding']], ['As an AI, I cannot say.', ['As an AI']],
    ['The real question is who pays.', ['The real question is']], ['The real question is in the database.', []], ['The hidden cost is lost time.', ['The hidden cost is lost time']], ['Debug our code at least once.', []],
  ]) assert.deepEqual(createEngine({ rules: slopless.filter((r) => !r.code), groups: {}, language: 'en' }).lines([text])[0].map((m) => text.slice(m.offset, m.offset + m.length)), found, text);
  // remove-slop-skill: each expression is a rule, and a form with a check in code keeps its expressions.
  const slop = [...json('built/any.json'), ...en, ...de].filter((r) => r.from.some((id) => id.startsWith('remove-slop-skill-')));
  assert.deepEqual([de, en].map((list) => list.filter((r) => slop.includes(r) && r.line).length), [276, 170]);
  assert.deepEqual([slop.filter((r) => r.code).length, slop.filter((r) => r.on || r.fix || !['machine', 'signs'].includes(r.group))], [17, []]);
  assert.deepEqual(slop.filter((r) => r.line && !r.message?.startsWith('remove-slop-skill on "{text}": ')), []);
  assert.equal(coverage.find(([id]) => id === 'remove-slop-skill-de:hypophora')[1].rules.length, 3);
  for (const [language, text, found] of [
    ['de', 'Es ist nicht nur schnell, sondern auch nahtlos.', ['nicht nur schnell, sondern auch', 'nahtlos']], ['de', 'Fazit: Alles gut.', ['Fazit:']], ['de', 'Das Fazit steht dort.', []],
    ['en', 'It’s no secret that this is a crucial step.', ['It’s no secret that', 'crucial']], ['en', 'Honestly, we saw a cat.', ['Honestly,']], ['en', 'We saw a cat.', []],
  ]) {
    const { lines } = createEngine({ rules: slop.filter((r) => r.line && r.id.startsWith(language)), groups: {}, language });
    assert.deepEqual(lines([text])[0].map((m) => text.slice(m.offset, m.offset + m.length)), found, text);
  }
});
