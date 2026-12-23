import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compile } from '../rules/compile.js';
import { read as diction } from '../rules/readers/diction.js';
import { read as german } from '../rules/readers/german.js';
import { read as languagetool } from '../rules/readers/languagetool.js';
import { read } from '../rules/readers/lists.js';
import { rulesOf } from '../rules/readers/proselint.js';
import { read as readSlopless } from '../rules/readers/slopless.js';
import { read as vale } from '../rules/readers/vale.js';
import { createEngine } from '../src/engine.js';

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

/** What the engine offers with the rules of terminology or stop-words, all of them on. */
const offersOf = (name, file, text) => {
  const { rules, entries } = read({ file }, { name });
  const built = compile({ sources: [{ name, version: '1', reader: 'lists', language: 'en', count: entries.length, files: [{ url: 'https://example.test/x.tgz', paths: ['file'] }], notices: [{ licence: 'MIT', copyright: 'c', file: 'LICENSE' }] }], last: name,
    decisions: { groups: { g: 'G' }, groupOf: { [name]: 'g' }, defaultOn: [], replaces: { [name]: true }, cannotApply: {}, names: {} }, manual: { any: [], en: [], de: [] }, text: () => 'text', readers: { lists: () => ({ rules, entries }) } }).rules.en;
  return createEngine({ rules: built, groups: { g: 'G' }, language: 'en' }).lines([text])[0].map((m) => `${text.slice(m.offset, m.offset + m.length)}: ${m.replacements.map((r) => r.value).join('|')}`);
};

test('terminology: one entry per name or pair, and the fix writes the name with its letters', () => {
  const file = String.raw`[
  // Brands
  "GitHub", "SaaS", "SaaS", "iPhone", "I/O", "Unix",
  ["Java[ -]?Script", "JavaScript"], ["front[- ]end(\\w*)", "frontend$1"], ["file[- ]name(s)?", "filename$1"], ["web[- ]?site(s)?", "site$1"], ["lint(?:er|ing)?[ -]?error(s)?", "linting error$1"],
  ["CLI tool(s)?", "command-line tool$1"], ["id['’]?s", "IDs"], ["(?<=(?:\\w+[^.?!])? )internet\\b(?! explorer)", "internet"], ["readme(s)?", "readme$1"], ["e2e", "end-to-end"]
]`;
  const { entries } = read({ file }, { name: 'terminology' });
  assert.equal(entries.length, 16);
  assert.deepEqual(entries.slice(5, 8).map((e) => e.id), ['terminology:list:Unix', 'terminology:list:Java[ -]?Script', 'terminology:list:front[- ]end(\\w*)']);
  for (const [text, found] of Object.entries({
    'Github, github and GitHub on an iphone, i/o.': ['Github: GitHub', 'github: GitHub', 'iphone: iPhone', 'i/o: I/O'],
    'Java Script, java-script and Javascript.': ['Java Script: JavaScript', 'java-script: JavaScript', 'Javascript: JavaScript'],
    'Front-ends and front-ends and FRONT-END, a front-ender.': ['Front-ends: Frontends', 'front-ends: frontends', 'FRONT-END: FRONTEND', 'front-ender: frontender'],
    'The File Names, a file-name, web sites and websites.': ['File Names: Filenames', 'file-name: filename', 'web sites: sites', 'websites: sites'],
    'Linter errors, a linterror. Linting errors.': ['Linter errors: Linting errors', 'linterror: linting error'],
    'Use CLI tools. CLI tools are good.': ['CLI tools: command-line tools', 'CLI tools: Command-line tools'],
    // A rule that only lowers a capital leaves the start of a sentence and names alone.
    'The Internet is old. Internet is old. (Internet) Use Internet Explorer, the Internet Archive or Acme Internet. Acme Internet and a Center for Internet & Society.': ['Internet: internet'],
    'Readme files. The Readme, a README and the Readmes.': ['Readme: readme', 'Readmes: readmes'],
    // Other names with these letters.
    'UNIX and unix, an IDS and ids, E2E and e2e, a WebSite.': ['unix: Unix', 'ids: IDs', 'e2e: end-to-end'],
  })) assert.deepEqual(offersOf('terminology', file, text), found, text);
});

test('terminology: two entries with a wrong sign, and entries whose replacement would be no word, are corrected', () => {
  // In JSON, "\\b" with one backslash is a control character, so the source never finds these two.
  const file = String.raw`[["\bHTTP(?!:)", "HTTP"], ["co[- ]locat(ion|ing|e|ed)", "colocate$1"], ["code[- ]base(es)?", "codebase$1"], ["copy[- ]past(e|ed|ing)?", "copypast$1"], ["open-?source(ed?)", "open source$1"]]`;
  assert.equal(read({ file }, { name: 'terminology' }).entries[0].id, 'terminology:list:\\bHTTP(?!:)');
  assert.deepEqual(offersOf('terminology', file, 'We co-locate http and Http: a co-location, code bases, copy past, copy-pasted and open-sourced open-source.'),
    ['co-locate: colocate', 'http: HTTP', 'co-location: colocation', 'code bases: codebases', 'copy-pasted: copypasted', 'open-sourced: open sourced']);
});

test('terminology: a phrase that often means something else is only advice', () => {
  const file = String.raw`["Slack", "RESTful", ["built ?in(s)?", "built-in$1"], ["V[ -]?S[ -]?Code", "Visual Studio Code"], ["front[- ]end(\\w*)", "frontend$1"], ["he or she", "they"], ["Mac ?OS", "macOS"], ["API['’]?s", "APIs"], ["tilda", "tilde"], "URIs", ["React[ .]?js", "React"]]`;
  assert.deepEqual(offersOf('terminology', file, 'Cut me some slack on Slack, a restful sleep, a house built in 1990, builtin. Tests vs code in VS Code. He or she likes the front end of the car, Mac OS 9, MacOS, my API’s name, apis, Tilda and tilda, Leon Uris, uris, react.js, ReactJS.'), [
    'slack: ', 'restful: ', 'built in: ', 'builtin: built-in', 'VS Code: Visual Studio Code', 'He or she: ', 'front end: ', 'Mac OS: ', 'MacOS: macOS', 'API’s: ', 'apis: APIs', 'tilda: tilde', 'uris: URIs', 'react.js: ', 'ReactJS: React']);
  const [slack] = read({ file }, { name: 'terminology' }).rules;
  assert.equal(slack.message, 'Consider "Slack" instead of "{text}" if it means the same here.');
});

test('stop-words: one entry per line, a replacement after ">", and two corrected lines', () => {
  const file = 'abundantly\n\nin order to > to\ntypically -> usually\nbur(y|ied) the hatchet\nweb 2.0\netc > and so on\nfrequently > often\noutside of > outside\ngrok > understand\nie > that is\nfurthermore > what’s more\n';
  const { entries, rules } = read({ file }, { name: 'stop-words' });
  assert.deepEqual(entries.map((e) => e.id.replace('stop-words:list:', '')), ['abundantly', 'in order to', 'typically', 'bur(y|ied) the hatchet', 'web 2.0', 'etc', 'frequently', 'outside of', 'grok', 'ie', 'furthermore']);
  assert.deepEqual(rules.slice(0, 6).map((r) => [r.pattern, r.fix]), [['abundantly', undefined], ['in order to', ['to']], ['typically', ['usually']], ['bury the hatchet', undefined], ['buried the hatchet', undefined], ['web 2.0', undefined]]);
  assert.deepEqual(offersOf('stop-words', file, 'Typically they buried the hatchet of Web 2.0, etc. frequently, ie often. The outside of a box is outside of it: Grok, grok and IE, etc. Furthermore, it is furthermore old.'),
    ['Typically: Usually', 'buried the hatchet: ', 'Web 2.0: ', 'etc: ', 'frequently: often', 'ie: that is', 'outside of: outside', 'grok: understand', 'etc: and so on', 'Furthermore: What’s more']);
});

// Short samples in the form of @textlint-rule/rousseau.
const ROUSSEAU = {
  'package/lib/en/index.js': 'module.exports = { so: require("./so"), weasel: require("./weasel"), passive: require("./passive"), simplicity: require("./simplicity"), adverbs: require("./adverbs"), "sentence:start": require("./sentence-start") };',
  'package/lib/en/data/weasel.js': 'module.exports = { exceptions: ["many"], list: ["is a number", "many"] };',
  'package/lib/en/data/passive.js': 'module.exports = { list: [{ value: "awoken", replace: "awoke" }] };',
  'package/lib/en/data/adverbs.js': 'module.exports = ["dail"];',
  'package/lib/en/data/simpler.js': `module.exports = [${[['a number of', 'Many, some'], ['\uFEFFaccrue', 'Add\uFEFF, gain'], ['aforementioned', 'Remove'], ['in terms of', 'omit\uFEFF; for, as, with'], ['null and void', 'use either null or void'],
    ['indicate', 'say, state, or show'], ['in some instances ', 'sometimes'], ['for the purpose of,', 'to']].map(([value, replace]) => JSON.stringify({ value, replace }))}];`,
};

test('rousseau: four lists and the checks, without U+FEFF, and each replacement starts with a small letter', () => {
  const { entries, rules } = read(ROUSSEAU, { name: 'rousseau' });
  assert.deepEqual(entries.map((e) => e.id.replace('rousseau:', '')), ['weasel:is a number', 'weasel:many', 'passive:awoken', 'simplicity:a number of', 'simplicity:accrue', 'simplicity:aforementioned', 'simplicity:in terms of',
    'simplicity:null and void', 'simplicity:indicate', 'simplicity:in some instances', 'simplicity:for the purpose of,', 'adverbs:daily', 'check:so', 'check:sentence:start']);
  assert.deepEqual(rules.map(({ from: [id], ...rule }) => rule), [
    { pattern: 'is a number' }, { pattern: 'many', not: ['too many'] },
    { pattern: 'a number of', fix: ['many', 'some'] }, { pattern: 'accrue', fix: ['add', 'gain'] }, { pattern: 'aforementioned', fix: [''] },
    // "omit; for" is a remark, and so are the rest of its texts.
    { pattern: 'in terms of' }, { pattern: 'null and void' }, { pattern: 'indicate', fix: ['say', 'state', 'show'] },
    { pattern: 'in some instances', fix: ['sometimes'] }, { pattern: 'for the purpose of', fix: ['to'] }, { pattern: 'daily' },
    { pattern: [{ word: [{ at: 'start' }] }, 'so'], not: ['so that', 'so on', 'so as to'] },
  ]);
});

test('proselint: the saved output of proselint.py gives one entry per item, and a rule for each but those of code and "restricted"', () => {
  const { entries, rules } = rulesOf(JSON.parse(readFileSync(new URL('samples/proselint.json', import.meta.url), 'utf8')), { name: 'proselint' });
  assert.equal(entries.length, 27);
  const ruled = new Set(rules.map((r) => r.from[0]));
  assert.deepEqual(entries.map((e) => e.id).filter((id) => !ruled.has(id)), [
    'proselint:lexical_illusions:(\\w+(?:\\s+\\w+){0,3})(\\s+\\1)+', 'proselint:spelling.consistency:advisor/adviser', 'proselint:spelling.consistency:centre/center',
    'proselint:typography.punctuation.spacing:[\\.\\?!] \\w/[\\.\\?!]  \\w', 'proselint:typography.punctuation.exclamation:\\w!', 'proselint:typography.symbols.curly_quotes:\\"[\\w\\s\\d]+\\"', 'proselint:restricted.top1000:top1000',
  ]);
  const of = (id) => rules.filter((r) => r.from[0] === `proselint:${id}`).map(({ from, ...rule }) => rule);
  assert.deepEqual(of('hedging:, so to speak'), [{ pattern: ', so to speak', message: 'Hedging. Just say it.' }]);
  assert.deepEqual(of('uncomparables:very unique'), [{ pattern: 'very unique', message: 'Comparison of an uncomparable: "{text}" is not comparable.' }]);
  assert.deepEqual(of('uncomparables:most unique')[0].not, ['at most unique']);
  assert.deepEqual(of('needless_variants:extensible'), [{ pattern: 'extensible', fix: ['extendable'], message: 'Consider "extendable" instead of "{text}" if it means the same here.' }]);
  assert.deepEqual(['needless_variants:contingence', 'nonwords:discomforture', 'misc.waxed:waxed lyrically', 'terms.venery:group of bats', 'redundancy.misc.nordquist:p\\.m\\. at night'].map((id) => of(id)[0].fix),
    [['contingency'], ['discomfort', 'discomfiture'], ['waxed lyrical'], ['colony of bats'], ['p.m.']]);
  assert.deepEqual(of('redundancy.misc.garner:(?:general )?consensus of opinion').map((r) => r.pattern), ['consensus of opinion', 'general consensus of opinion']);
  assert.deepEqual(of('industrial_language.airlinese:deplan(?:e|ed|ing|ement)').map((r) => r.pattern), ['deplane', 'deplaned', 'deplaning', 'deplanement']);
});

/** The findings of the sample of proselint in a line, each as its text and its first replacement. */
const PROSELINT = createEngine({ language: 'en', groups: { g: 'G' }, rules: compile({
  sources: [{ name: 'proselint', reader: 'proselint', language: 'en', count: 27, files: [{ url: 'https://example.test/a' }], notices: [{ licence: 'BSD', copyright: 'c', file: 'a' }] }], last: 'proselint', manual: { any: [], en: [], de: [] }, text: () => 'x',
  decisions: { groups: { g: 'G' }, groupOf: { proselint: 'g' }, defaultOn: [], replaces: { proselint: true }, cannotApply: { proselint: 'code' }, names: {} },
  readers: { proselint: (_, source) => rulesOf(JSON.parse(readFileSync(new URL('samples/proselint.json', import.meta.url), 'utf8')), source) },
}).rules.en });
const proselint = (text) => PROSELINT.lines([text])[0].map((m) => [text.slice(m.offset, m.offset + m.length), m.replacements[0]?.value]);

test('proselint: upper and lower case, times, dates and the start of a line', () => {
  assert.deepEqual(proselint('In that Winter we start on monday.'), [['Winter', 'winter'], ['monday', 'Monday']]);
  assert.deepEqual(proselint('Winter on Monday, the Winter Olympics and a winter day.'), []);
  assert.deepEqual(proselint('FIX THIS, but do not fix this.'), [['FIX THIS', undefined]]);
  assert.deepEqual(proselint('But at 5pm or 5 pm, not at 5 PM. But no.'), [['But', undefined], ['5pm', undefined], ['5 pm', undefined]]);
  assert.deepEqual(proselint('In May, 2020 and May 2020 it was at most unique.'), [['May, 2020', undefined]]);
  assert.deepEqual(proselint('He ate; meantime, she slept.'), [['; meantime,', '; meanwhile,']]);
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

/** What the reader makes of one Vale file `Style/Check.yml`. The entries have no prefix. */
function valeOf(yaml, check = 'Check') {
  const { entries, rules } = vale({ [`Style/${check}.yml`]: yaml }, { name: 'vale' });
  const short = (id) => id.replace(`vale:${check}:`, '');
  return { entries: entries.map(({ id, ...rest }) => ({ ...rest, id: short(id) })), rules: rules.map(({ from, ...rule }) => ({ ...rule, from: from.map(short) })) };
}
const existence = (rest) => `extends: existence\nmessage: "Avoid '%s'."\nlevel: error\nlink: https://example.test\n${rest}`;
const swap = (rest) => `extends: substitution\nmessage: "Use '%s' instead of '%s'."\nignorecase: true\naction:\n  name: replace\nswap:\n${rest}`;

test('vale: a token of words is a word pattern for each text that it fits, and any other token is an expression', () => {
  const { entries, rules } = valeOf(existence("ignorecase: true\ntokens:\n  - gr[ae]y box(?:es)?\n  - \\bme\\b\n  - 'auto-\\w+'\n  - '(?<!right-)click'"));
  assert.deepEqual(entries.map((e) => e.id), ['gr[ae]y box(?:es)?', '\\bme\\b', 'auto-\\w+', '(?<!right-)click']);
  const message = 'Avoid "{text}".';
  assert.deepEqual(rules, [...['gray box', 'gray boxes', 'grey box', 'grey boxes'].map((pattern) => ({ from: ['gr[ae]y box(?:es)?'], pattern, message })), { from: ['\\bme\\b'], pattern: 'me', message },
    { from: ['auto-\\w+'], line: '\\b(?:auto-\\w+)\\b', message }, { from: ['(?<!right-)click'], pattern: 'click', not: ['right-click'], message }]);
});

test('vale: a word with a hyphen has another pattern beside the same words with a space, so both get an ID', () => {
  assert.deepEqual(valeOf(existence("ignorecase: true\ntokens:\n  - soft[- ]copy\n  - add-on")).rules.map((r) => r.pattern), [[{ word: ['soft-copy'] }], 'soft copy', 'add-on']);
});

test('vale: a token with very many texts stays one expression', () => {
  const token = '(?:a|b|c|d|e) (?:f|g|h|i|j)';
  assert.deepEqual(valeOf(existence(`ignorecase: true\ntokens:\n  - '${token}'`)).rules.map((r) => r.line), [`\\b(?:${token})\\b`]);
});

test('vale: without "ignorecase", upper and lower case matter', () => {
  const { rules } = valeOf(existence("tokens:\n  - URL\n  - '[A-Z]\\w+'"));
  assert.deepEqual(rules.map(({ from, message, ...rule }) => rule), [{ pattern: [{ word: [{ is: ['URL'] }] }] }, { line: '\\b(?:[A-Z]\\w+)\\b', case: true }]);
});

test('vale: with "nonword", the expression has no word limit and case matters only for letters', () => {
  const { rules } = valeOf(existence("nonword: true\nexceptions:\n  - a/b\ntokens:\n  - ';'\n  - '\\d+B\\b'"));
  assert.deepEqual(rules.map(({ from, message, ...rule }) => rule), [{ line: ';' }, { line: '\\d+B\\b', case: true }], 'Vale ignores "exceptions" here');
});

test('vale: "exceptions" become "not" with the same letters', () => {
  assert.deepEqual(valeOf(existence("ignorecase: true\nexceptions:\n  - All Hands\ntokens:\n  - hands")).rules[0].not, [[{ word: [{ is: ['All'] }] }, { word: [{ is: ['Hands'] }] }]]);
});

test('vale: expressions that also fit other text of a note are replaced', () => {
  const lines = (yaml, text) => valeOf(yaml).rules.flatMap(({ line, case: cased }) => [...text.matchAll(new RegExp(line, cased ? 'gu' : 'giu'))].map(([hit]) => hit));
  assert.deepEqual(lines(existence("nonword: true\ntokens:\n  - '\\b\\d+s\\b(?<!\\b(?:19|20)\\d\\ds\\b)'"), 'In 30s, the 1860s and 1990s.'), ['30s']);
  assert.deepEqual(lines(existence("nonword: true\ntokens:\n  - '\\.\\.\\.'"), 'Well... and ......'), ['...']);
  assert.deepEqual(lines(existence("nonword: true\ntokens:\n  - '\\w!(?:\\s|$)'\n  - '\\w\\?(?:\\s|$)'"), 'Go! Why? a!b'), ['Go!', 'Why?']);
  assert.deepEqual(valeOf(existence('ignorecase: true\ntokens:\n  - us')).rules[0].not, [[{ word: [{ is: ['US'] }] }]], 'the country');
});

test('vale: a message that only points to the word list of the company is left out', () => {
  assert.equal('message' in valeOf('extends: existence\nmessage: "Don\'t use \'%s\'. See the A-Z word list for details."\ntokens:\n  - x').rules[0], false);
});

test('vale: "raw" stands before the tokens, and all entries of the file share one rule', () => {
  const { entries, rules } = valeOf(existence("ignorecase: true\nraw:\n  - '\\bone\\s'\ntokens:\n  - miles\n  - cm"));
  assert.deepEqual(entries.map((e) => e.id), ['\\bone\\s', 'miles', 'cm']);
  assert.deepEqual(rules, [{ from: ['\\bone\\s', 'miles', 'cm'], line: '\\bone\\s\\b(?:miles|cm)\\b', message: 'Avoid "{text}".' }]);
  assert.deepEqual(valeOf(existence("raw:\n  - '\\(s\\)'")).rules.map((r) => r.line), ['\\(s\\)']);
});

test('vale: "swap" gives the fix, "|" divides replacements, and "remove" is a word', () => {
  const { entries, rules } = valeOf(swap("  '\\bprior to\\b': before\n  cell: phone|mobile phone\n  take away: remove\n  sales: seller or clerk"));
  assert.deepEqual(entries.map((e) => e.id), ['\\bprior to\\b', 'cell', 'take away', 'sales']);
  assert.deepEqual(rules.map((r) => [r.pattern, r.fix]), [['prior to', ['before']], ['cell', ['phone', 'mobile phone']], ['take away', ['remove']], ['sales', undefined]]);
  assert.equal(rules[1].message, 'Consider "phone" or "mobile phone" instead of "{text}" if it means the same here.');
});

test('vale: of several forms, only those with the ending of the replacement get it, and "(s)" follows the form', () => {
  const fixes = (yaml) => valeOf(swap(yaml)).rules.map((r) => [r.pattern, r.fix]);
  assert.deepEqual(fixes('  reboot(?:s|ed|ing)?: restart'), [['reboot', ['restart']], ['reboots', undefined], ['rebooted', undefined], ['rebooting', undefined]]);
  assert.deepEqual(fixes('  imbed(?:ded)?: embed'), [['imbed', ['embed']], ['imbedded', undefined]]);
  assert.deepEqual(fixes('  fire(?:m[ae]n): firefighter(s)'), [['fireman', ['firefighter']], ['firemen', ['firefighters']]]);
});

test('vale: what must not stand beside a key becomes "not", and a dot that must follow belongs to the match', () => {
  const { rules } = valeOf(swap("  '(?<!the )power up': turn on\n  'all of(?! a sudden| these)': all\n  'it''s(?=\\.)': it is"));
  assert.deepEqual(rules.map((r) => [r.pattern, r.not, r.fix]), [['power up', ['the power up'], ['turn on']], ['all of', ['all of a sudden', 'all of these'], ['all']], ["it's.", undefined, ['it is.']]]);
});

test('vale: without "ignorecase", a pair wants the same letters, and other names stay free', () => {
  assert.deepEqual(valeOf('extends: substitution\nmessage: m\nignorecase: false\nswap:\n  Ajax: AJAX').rules.map((r) => r.pattern), [[{ word: [{ is: ['Ajax'] }] }]]);
  assert.deepEqual(valeOf(swap('  ie: that is')).rules[0].not, [[{ word: [{ is: ['IE'] }] }]]);
});

test('vale: a short form such as "it\'s" is no replacement before a sign', () => {
  const [one, two] = ["  it is: it's", "  'it is(?!\\.)': it's"].map((yaml) => valeOf(swap(yaml)).rules[0].not);
  assert.deepEqual([one, two], Array(2).fill(['it is.', 'it is,', 'it is;', 'it is:', 'it is!', 'it is?', 'it is)']));
});

test('vale: a file without tokens and pairs is one entry for a code rule, and so is each token for headings', () => {
  for (const type of ['conditional\nfirst: x\nsecond: y', 'capitalization\nmatch: $sentence\nindicators:\n  - ":"\nexceptions:\n  - I', 'occurrence\nmax: 30\ntoken: x']) {
    assert.deepEqual(valeOf(`extends: ${type}\nmessage: m`), { entries: [{ id: 'Check' }], rules: [] }, type);
  }
  assert.deepEqual(valeOf(existence("nonword: true\nscope: heading\ntokens:\n  - '[.]$'")), { entries: [{ id: '[.]$' }], rules: [] });
});

test('vale: what needs markup, word classes, a dictionary or a program has a reason', () => {
  const reasons = (yaml) => valeOf(yaml).entries.map((e) => e.reason);
  for (const scope of ['alt', 'link', 'table.header', "'raw & doc(pre)'"]) assert.match(reasons(existence(`scope: ${scope}\ntokens:\n  - x`))[0], /markup/, scope);
  const raw = valeOf(existence("scope: raw\ntokens:\n  - '<img'\n  - 'MY_[A-Z]+'"));
  assert.deepEqual([raw.entries.map((e) => 'reason' in e), raw.rules.length], [[true, false], 1]);
  for (const [type, word] of [['sequence', /word class/], ['spelling', /spelling/i], ['script', /program/]]) assert.match(reasons(`extends: ${type}\nmessage: m`)[0], word);
});

test('vale: an unknown key or type stops the build', () => {
  assert.throws(() => valeOf(existence('color: red\ntokens:\n  - x')), /Check.*color/);
  assert.throws(() => valeOf('extends: other\nmessage: m'), /Check.*other/);
});

test('vale: a file for AsciiDoc is one entry with a reason, also with an unknown key', () => {
  const { entries, rules } = vale({ 'AsciiDoc/Blocks.yml': 'extends: script\nscript: |\n  x := 1', 'OpenShiftAsciiDoc/Names.yml': swap('  a: b\n  c: d') }, { name: 'vale' });
  assert.deepEqual(entries.map((e) => [e.id, Boolean(e.reason)]), [['vale:Blocks:Blocks', true], ['vale:Names:Names', true]]);
  assert.deepEqual(rules, []);
});

test('vale: a file with a parent in Std takes over what it does not say itself, and Std gives no entry of its own', () => {
  const std = { 'Std/Words/Weak.yml': existence('ignorecase: true\nexceptions:\n  - Very\ntokens:\n  - very'), 'Std/Words/Other.yml': swap('  a: b') };
  const read = (yaml) => vale({ 'Plain/styles/Plain/Weak.yml': yaml, ...std }, { name: 'vale' });
  assert.deepEqual(read('extends: Std.Words.Weak\nmessage: "Cut \'%s\'."\nexceptions+:\n  - Vary'), {
    entries: [{ id: 'vale:Weak:Weak' }], rules: [{ from: ['vale:Weak:Weak'], pattern: 'very', not: [[{ word: [{ is: ['Very'] }] }], [{ word: [{ is: ['Vary'] }] }]], message: 'Cut "{text}".' }] });
  assert.throws(() => read('extends: Std.Words.Gone\nmessage: x'), /Std\.Words\.Gone/);
});

test('vale: a check that is code has an entry and no rule, and a check of word classes is one entry', () => {
  const only = (yaml) => valeOf(yaml);
  for (const [yaml, ids] of [
    ["extends: repetition\nmessage: x\nalpha: true\ntokens:\n  - b", ['Check']],
    ["extends: consistency\nmessage: x\nnonword: true\neither:\n  a: b", ['Check']],
    ['extends: metric\nmessage: x\nformula: 1\ncondition: "< 70"', ['Check']],
    ['extends: readability\nmessage: x\ngrade: 9\nmetrics:\n  - Flesch-Kincaid', ['Check']],
  ]) assert.deepEqual(only(yaml), { entries: ids.map((id) => ({ id })), rules: [] });
  assert.deepEqual(only('extends: sequence\nmessage: x\ntokens:\n  - tag: NN\n  - pattern: a'), { entries: [{ id: 'Check', reason: 'Needs word classes' }], rules: [] });
});

test('vale: each form of a key has its own neighbours, and a hyphen or a sign beside a word needs none', () => {
  const { rules } = valeOf(swap("  '(?<!the |the big )red box|(?<!.*-|a )box(?! ?set|-)|crate': case"));
  assert.deepEqual(rules.map((r) => [r.pattern, r.not]), [['red box', ['the red box', 'the big red box']], ['box', ['a box', 'boxset', 'box set']], ['crate', undefined]], 'the engine takes "x-box" as one word');
});

test('vale: a key that is an expression is advice for the line, and "[ -]*" stands for one sign or none', () => {
  const { rules } = valeOf(swap("  '\\d+ [Xx]es': many\n  'happy[ -]*hours?': break"));
  assert.deepEqual(rules.map((r) => [r.line ?? r.pattern, r.fix]), [['\\b(?:\\d+ [Xx]es)\\b', undefined], ['happyhour', ['break']], ['happyhours', undefined], ['happy hour', ['break']], ['happy hours', undefined], [[{ word: ['happy-hour'] }], ['break']], [[{ word: ['happy-hours'] }], undefined]]);
  assert.equal(rules[0].message, 'Consider "many" instead of "{text}" if it means the same here.');
});

test('vale: with "nonword", a pair is an expression without a word limit, and its signs have the form of JavaScript', () => {
  assert.deepEqual(valeOf(`${swap("  '[\\x{201C}\\x{201D}]': \"\\\"\"")}\nnonword: true`).rules.map((r) => r.line), ['[\\u{201C}\\u{201D}]']);
  const { rules } = valeOf(existence("nonword: true\ntokens:\n  - '(?<!\")\\!'\n  - '\\&'"));
  assert.deepEqual(rules.map((r) => r.line), ['(?<!")!', '&']);
});

test('vale: "exceptions" beside an expression are expressions too, and ".*" stays in its word', () => {
  const { rules } = valeOf(existence("ignorecase: true\nexceptions:\n  - '[Ii]n/out'\n  - '.*org/\\w+'\ntokens:\n  - '\\w+/\\w+'"));
  assert.deepEqual(rules.map((r) => [r.line, r.not]), [['\\b(?:\\w+/\\w+)\\b', ['\\b(?:[Ii]n/out|\\w*org/\\w+)\\b']]]);
});

test('vale: the start of a sentence is also inside a line, and that of a paragraph is not', () => {
  const hits = (scope, token) => valeOf(existence(`scope: ${scope}\ntokens:\n  - '${token}'`)).rules.flatMap(({ line }) => [...'But no. But yes.'.matchAll(new RegExp(line, 'gu'))].map((m) => m.index));
  assert.deepEqual([hits('sentence', '^But\\b'), hits('paragraph', '^But')], [[0, 8], [0]]);
});

test('vale: with a bare "%s" as the message, the value is the message and no replacement', () => {
  assert.deepEqual(valeOf(swap('  kindly: Do not use "kindly".\'').replace(/message: .*/, 'message: "%s"')).rules, [{ from: ['kindly'], pattern: 'kindly', not: undefined, message: 'Do not use "kindly".' }]);
});

test('vale: a file that reads links, addresses or source code has a reason', () => {
  const raw = (check, scope = 'raw') => valeOf(existence(`scope: ${scope}\nnonword: true\ntokens:\n  - '={7}'`), check).entries[0].reason;
  assert.deepEqual([raw('GitLinks'), raw('ConflictMarkers'), raw('EmDash')].map(Boolean), [true, true, false]);
});

test('vale: a check of repeated words is one entry, whatever its tokens are', () => {
  assert.deepEqual(valeOf('extends: repetition\nmessage: x\ntokens:\n  - a\n  - b').entries, [{ id: 'Check' }]);
});

test('vale: "so" and "there is" at the start of a sentence are the patterns of write-good, and a short form of "will" is one word', () => {
  const of = (yaml) => valeOf(existence(`ignorecase: true\n${yaml}`)).rules.map(({ from, message, ...rule }) => rule);
  const start = { word: [{ at: 'start' }] };
  const so = [{ pattern: [start, 'so'], not: ['so that', 'so on', 'so as to'] }];
  assert.deepEqual([of("raw:\n  - '(?<=[.;?!]\\s)(?:[.-]?\\s*)so\\b'"), of('scope: paragraph\ntokens:\n  - ^So(?! that)')], [so, so]);
  assert.deepEqual(of("raw:\n  - '(?:^[^\\w]*|[;-]\\s)There\\b\\s(is|are)\\b'"), [{ pattern: [start, 'there', { word: ['is', 'are'] }] }]);
  assert.deepEqual(of("tokens:\n  - '[\\w][ll]'"), [{ line: "\\b\\w+['’]ll\\b" }]);
});

test('vale: a replacement that repeats a part of the text takes it from the match', () => {
  const engine = (rules) => createEngine({ rules: rules.map((r, i) => ({ id: `en.${i}`, group: 'g', on: true, ...r, pattern: r.pattern.flatMap((p) => (typeof p === 'string' ? p.split(' ') : [p])) })), groups: { g: 'G' }, language: 'en' });
  const better = (yaml, text) => engine(valeOf(swap(yaml)).rules).lines([text])[0].map((m) => m.replacements[0]?.value);
  assert.deepEqual(better("  'it is incumbent (?:up)?on (\\w+) to': $1 must", 'It is incumbent upon applicants to file.'), ['Applicants must']);
  const metal = 'clusters?| compute| configuration| controls?| environments?| equipment| events?| hardware| hosts?| infrastructure| installations?| installers?| instances?| machines?| media| nodes?| provisioning| servers?| systems?| workers?| networks?';
  assert.deepEqual(better(`  "bare metal( ${metal})": bare-metal$1`, 'Two bare metal hosts run.'), ['bare-metal hosts']);
});

test('vale: mistakes of a source and forms that no phrase has', () => {
  const patterns = (yaml) => valeOf(yaml).rules.map((r) => r.pattern ?? r.line);
  assert.deepEqual(patterns(existence("ignorecase: true\ntokens:\n  - 'vb\\\\s*6'\n  - 'play\\\\s*stations?'")), ['vb6', 'vb 6', 'playstation', 'playstations', 'play station', 'play stations'], 'the source looks for a backslash');
  assert.deepEqual(patterns(swap("  '(?<= )for instance(?=,)': for example\n  INSTALL_DIR|installDir: FUSE_HOME\n  Faq|faq|F.A.Q: FAQ")), ['for instance', 'INSTALL_DIR', 'installDir', 'Faq', 'faq', 'F.A.Q']);
  assert.ok(valeOf(existence("scope: raw\nnonword: true\ntokens:\n  - '&mdash;'")).entries[0].reason);
  assert.equal(valeOf(`${swap("  '[\\x{2018}\\x{2019}]': \"'\"")}\nnonword: true`).rules[0].message, 'Use a straight mark in place of "{text}".');
});

test('vale: the "tests" of a file become the examples of the entries that they name', () => {
  const cases = "tests:\n  - name: fires\n    input: |\n      We utilize it. It is far.\n      It is Far.\n    want: |\n      1:4:Plain.Check:Use 'use' instead of 'utilize'.\n      1:22:Plain.Check:x\n      2:7:Plain.Check:x\n  - name: clean\n    input: |\n      We use it.\n    want: \"\"";
  const { examples } = vale({ 'Style/Check.yml': swap(`  utili[sz]e: use\n  far: away\n  near: by\n${cases}`) }, { name: 'vale' });
  assert.deepEqual(examples, {
    'vale:Check:utili[sz]e': { bad: [{ text: 'We utilize it. It is far.', start: 3 }], good: ['We use it.'] },
    'vale:Check:far': { bad: [{ text: 'We utilize it. It is far.', start: 21 }, { text: 'It is Far.', start: 6 }], good: ['We use it.'] },
  });
});

test('vale: the faster forms of two expressions fit the same words', () => {
  const forms = ['([A-Z]+[a-z]+[A-Z]+){1,}', '([A-Z]+[A-Z]+[a-z]+){1,}'];
  const lines = valeOf(existence(`tokens:\n${forms.map((f) => `  - '${f}'`).join('\n')}`)).rules.map((r) => r.line);
  // All words of up to 7 letters from "A" and "a".
  const words = Array.from({ length: 254 }, (_, i) => (i + 2).toString(2).slice(1).replaceAll('0', 'a').replaceAll('1', 'A'));
  const hits = (/** @type {string[]} */ list) => list.map((source) => words.filter((w) => new RegExp(`^(?:${source})$`, 'u').test(w)));
  assert.deepEqual(hits(lines), hits(forms));
  assert.notDeepEqual(lines, forms.map((f) => `\\b(?:${f})\\b`));
});

test('vale: with "nonword", a pair of plain words is still a phrase with its replacement', () => {
  assert.deepEqual(valeOf(`${swap("  '\\b(?:ergo)[\\s,]': therefore")}\nnonword: true`).rules.map((r) => [r.pattern, r.fix]), [['ergo', ['therefore']]]);
});

test('vale: two conditions after a word are both exceptions', () => {
  assert.deepEqual(valeOf(swap("  'shall(?! not\\b)(?!\\s+(?:we|I)\\b)': must")).rules.map((r) => [r.pattern, r.not]), [['shall', ['shall not', 'shall we', 'shall I']]]);
});

test('vale: a line with a link of Markdown is no example, because a note has none', () => {
  const { examples } = vale({ 'Style/Check.yml': `${swap('  a: b')}\ntests:\n  - input: an a\n    want: "1:4:x"\n  - input: |\n      See [a/b](https://a.b).\n      None.\n    want: ""` }, { name: 'vale' });
  assert.deepEqual(examples, { 'vale:Check:a': { bad: [{ text: 'an a', start: 3 }], good: ['None.'] } });
});

/** The form of rules_de.go, with a word list of the code rules between the two lists of phrases. */
const TEXT_CLI = (fillers) => `var (
	deFillers = newPhraseMap(map[string]string{
${fillers}
	})
	deModalHedges = newPhrases(
		"könnte",
	)
	deBureaucratic = newPhraseMap(map[string]string{
		"im Rahmen von":         "„bei“ oder „in“",
	})
)
func init() {
	Register(Rule{
		Name:        "passive",
	})
	Register(Rule{
		Name:        "filler",
	})
	Register(Rule{
		Name:        "bureaucratic",
	})
}`;
const textCli = (fillers) => german({ 'rules_de.go': TEXT_CLI(fillers) }, { name: 'text-cli' });

test('text-cli: one entry per phrase of two lists and per other check, and the second field is a remark and no replacement', () => {
  assert.deepEqual(textCli('\t\t"relativ":    "streichen, oder die Zahl nennen",\n\t\t"im Grunde":  "streichen",'), {
    entries: ['text-cli:filler:relativ', 'text-cli:filler:im Grunde', 'text-cli:bureaucratic:im Rahmen von', 'text-cli:check:passive'].map((id) => ({ id })),
    rules: [
      { from: ['text-cli:filler:relativ'], pattern: 'relativ', message: 'text-cli on "{text}": streichen, oder die Zahl nennen.' },
      { from: ['text-cli:filler:im Grunde'], pattern: 'im Grunde', message: 'text-cli on "{text}": streichen.' },
      { from: ['text-cli:bureaucratic:im Rahmen von'], pattern: 'im Rahmen von', message: 'text-cli on "{text}": „bei“ oder „in“.' },
    ],
  });
});

test('text-cli: a line that is no pair of texts, and a missing list, stop the build', () => {
  assert.throws(() => textCli('\t\t"quasi": remark(),'), /"deFillers" holds more than pairs of texts/);
  assert.throws(() => german({ 'rules_de.go': '' }, { name: 'text-cli' }), /no list "deFillers"/);
});

/** The form of lexikon.json, which has more keys than the reader needs. */
const LEXICON = JSON.stringify({ version: 1, formen: [
  { nr: 1, id: 'words', kurz: 'Zu oft.', de: ['\\bnahtlos\\b', '(?m)^Fazit:'], en: ['\\bcrucial\\b'] },
  { nr: 9, id: 'carousel', urteil: true, kurz: 'x', de: [], en: [] },
  { nr: 18, id: 'three', code: true, kurz: 'x', de: [], en: [] },
] });
const slop = (language, text = LEXICON) => german({ 'lexikon.json': text }, { name: `remove-slop-skill-${language}`, language });

test('remove-slop-skill: the German source has all forms, and the English one those with an English expression', () => {
  assert.deepEqual(slop('de'), {
    entries: [{ id: 'remove-slop-skill-de:words' }, { id: 'remove-slop-skill-de:carousel', reason: 'It needs understanding of the text' }, { id: 'remove-slop-skill-de:three' }],
    rules: [
      { from: ['remove-slop-skill-de:words'], line: '\\bnahtlos\\b', message: 'remove-slop-skill on "{text}": Zu oft.' },
      { from: ['remove-slop-skill-de:words'], line: '^Fazit:', message: 'remove-slop-skill on "{text}": Zu oft.' },
    ],
  });
  assert.deepEqual(slop('en'), { entries: [{ id: 'remove-slop-skill-en:words' }], rules: [{ from: ['remove-slop-skill-en:words'], line: '\\bcrucial\\b' }] });
  const { rules: [{ message }] } = slop('en', JSON.stringify({ formen: [{ id: 'hypophora', kurz: 'Eine Frage.', de: [], en: ['a'] }] }));
  assert.equal(message, 'remove-slop-skill on "{text}": a question that the text answers at once. Give only the answer.', 'an English text gets an English remark');
});

test('remove-slop-skill: an expression also fits a curly apostrophe, and "Honestly," before a space', () => {
  const { rules } = slop('en', JSON.stringify({ formen: [{ id: 'a', kurz: 'x', de: [], en: ["\\bit'?s no secret that\\b", '\\bhonestly,\\b'] }] }));
  assert.deepEqual(rules.map((r) => r.line), ["\\bit['’]?s no secret that\\b", '\\bhonestly,']);
});

test('humanizer-de and klartext: each numbered heading is an entry, and nothing else', () => {
  const headings = (name, path, text) => german({ [path]: text }, { name, language: 'de' });
  const text = '## 1. Teil\n### 2. Zwei\n#### 3. Drei [HIGH]\n#### Vier\n```\n#### 5.Fünf\n```\n1. Sechs\n';
  assert.deepEqual(headings('humanizer-de', 'patterns.md', text), { entries: [{ id: 'humanizer-de:heading:3' }], rules: [] });
  assert.deepEqual(headings('klartext', 'SKILL.md', text), { entries: [{ id: 'klartext:heading:2' }], rules: [] });
});

// Small samples in the form of slopless. Each test adds the files that it is about.
const SLOPLESS = {
  'presets/everything.js': 'export const everything = { rules: { cliches: true, "word-repetition": true, "coleman-liau": false } };',
  'rules/phrases/data/cliches.json': '["A far cry", "thought leaders?"]',
  'rules/phrases/data/cliche-templates.json': '[]',
};
/** @param {Record<string, string>} files */
const slopless = (files) => readSlopless(Object.fromEntries(Object.entries({ ...SLOPLESS, ...files }).map(([path, text]) => [`package/dist/${path}`, text])));

test('slopless: one entry per phrase, and one per other rule of the preset', () => {
  assert.deepEqual(slopless({}), {
    entries: [{ id: 'slopless:cliches:A far cry' }, { id: 'slopless:cliches:thought leaders?' }, { id: 'slopless:check:word-repetition' }, { id: 'slopless:check:coleman-liau' }],
    rules: [{ from: ['slopless:cliches:A far cry'], pattern: 'A far cry' }, { from: ['slopless:cliches:thought leaders?'], pattern: 'thought leaders' }],
  });
});

/** What a rule of a list finds in a line. The samples get these rules alone. */
const slopFinds = (name, files, line) => {
  const { rules } = slopless({ 'presets/everything.js': `export const everything = { rules: { "${name}": true } };`, ...files });
  const entries = [...new Set(rules.flatMap((r) => r.from))].map((id) => ({ id }));
  const source = { name: 'slopless', version: '1', reader: 'slopless', count: entries.length, language: 'en', files: [{ url: 'x' }], notices: [{ licence: 'MIT', copyright: 'c', file: 'package.json' }] };
  const { rules: { en } } = compile({ sources: [source], last: 'slopless', manual: { any: [], en: [], de: [] }, text: () => '',
    decisions: { groups: { machine: 'Machine' }, groupOf: { slopless: 'machine' }, defaultOn: [], replaces: {}, cannotApply: {}, names: {} },
    readers: { slopless: () => ({ entries, rules }) } });
  return createEngine({ rules: en, groups: { machine: 'Machine' }, language: 'en' }).lines([line])[0].map(({ offset, length }) => line.slice(offset, offset + length));
};

test('slopless: the jargon phrases stand in the code, and a literal object after them is an exception', () => {
  const files = { 'rules/phrases/jargon-faker.js': `const JARGON_FAKER_PHRASES = ["debug our", "debug your", "optimizing for", "iterating on your"];
    const DEBUG_LITERAL_OBJECTS = new Set(["api", "code"]); const OPTIMIZE_LITERAL_TARGETS = new Set(["speed"]); const rule = oneToOneRule({ detect: (unit) => unit });` };
  assert.deepEqual(slopFinds('jargon-faker', files, 'Debug your life, optimizing for joy, iterating on your code.'), ['Debug your', 'optimizing for', 'iterating on your']);
  assert.deepEqual(slopFinds('jargon-faker', files, 'Debug our API, debug your code, optimizing for speed.'), []);
});

test('slopless: a comparing word and an adjective are one entry, and one rule per comparing word finds them', () => {
  const files = { 'rules/phrases/data/uncomparables.json': JSON.stringify({ comparators: ['kind of', 'more'], fancyComparators: ['least'], adjectives: ['perfect', 'possible', 'unique'], exceptions: [['more', 'perfect'], ['more', 'possible']] }) };
  const { entries, rules } = slopless({ 'presets/everything.js': 'export const everything = { rules: { uncomparables: true } };', ...files });
  assert.deepEqual(entries.map(({ id }) => id.slice(23)), ['kind of perfect', 'kind of possible', 'kind of unique', 'more unique', 'least perfect', 'least unique']);
  assert.equal(rules.length, 3);
  assert.deepEqual(slopFinds('uncomparables', files, 'Kind of unique, more unique, the least perfect one.'), ['Kind of unique', 'more unique', 'least perfect']);
  assert.deepEqual(slopFinds('uncomparables', files, 'More perfect, more possible, the least possible, at least unique.'), []);
});

test('slopless: some words of an assistant count only at the start of a sentence, also after "however," or "but"', () => {
  const files = { 'rules/phrases/data/llm-disclaimer-expansions.json': '{ "startsWith": ["as an ai", "up to my last training"], "contains": ["up to my last training"] }',
    'rules/phrases/llm-disclaimer.js': 'const START_PATTERNS = ["i don\'t have real-time"]; const CONTAINS_PATTERNS = ["i am a language model"]; const PREFIXES = ["however, ", "but "]; const ALL = [...START_PATTERNS];' };
  const { entries } = slopless({ 'presets/everything.js': 'export const everything = { rules: { "llm-disclaimer": true } };', ...files });
  assert.equal(entries.length, 5, 'a phrase in two lists is two entries');
  const found = (line) => slopFinds('llm-disclaimer', files, line);
  assert.deepEqual(found("As an AI, I help. But as an AI I stop. However, I don't have real-time data."), ['As an AI', 'But as an AI', "However, I don't have real-time"]);
  assert.deepEqual(found('She works as an AI engineer.'), []);
  assert.deepEqual(found('Note that I am a language model, up to my last training.'), ['I am a language model', 'up to my last training']);
});

test('slopless: a template fits each listed value and no mixture of two', () => {
  const values = ['part', 'light', 'the light', 'the shade', 'a shade', 'full view'];
  const templates = [{ id: 'x', slots: { noun: values, end: ['us', 'them all'] }, templates: ['in {noun} of {end}', "we don't care"] }];
  const files = { 'rules/academic-slop/data/academic-formula-frames.json': JSON.stringify(templates) };
  const found = (line) => slopFinds('academic-formula-frames', files, line);
  for (const noun of values) for (const end of ['us', 'them all']) assert.deepEqual(found(`We stand in ${noun} of ${end}.`), [`in ${noun} of ${end}`]);
  for (const text of ['in a light of us', 'in full light of us', 'in the view of us', 'in part of them', 'in of us', 'in light of all']) assert.deepEqual(found(`We stand ${text}.`), [], text);
  const { entries, rules } = slopless({ 'presets/everything.js': 'export const everything = { rules: { "academic-formula-frames": true } };', ...files });
  assert.deepEqual(entries.map(({ id }) => id), ['slopless:academic-formula-frames:in {noun} of {end}', "slopless:academic-formula-frames:we don't care"]);
  assert.deepEqual(found('Now we don’t care.'), ['we don’t care']);
  assert.equal(rules.length, 4 * 2 + 1, 'values that differ in one word share a rule');
});

test('slopless: two corporate phrases have their usual sense beside some words of the sentence', () => {
  const files = { 'rules/phrases/corporate-speak.js': 'const LITERAL_DOUBLE_CLICK_CONTEXT = new Set(["icon"]); const LEGAL_ENTITY_CONTEXT = new Set(["company"]);',
    'rules/phrases/data/corporate-speak.json': '["double-click on", "next-generation growth", "move the needle"]',
    'rules/phrases/data/corporate-abstraction-patterns.json': '[{ "slots": { "a": ["key", "vital"] }, "templates": ["plays a {a} role"] }]' };
  const found = (line) => slopFinds('corporate-speak', files, line);
  assert.deepEqual(found('Double-click on trust, move the needle: it plays a vital role in next-generation growth.'), ['Double-click on', 'move the needle', 'plays a vital role', 'next-generation growth']);
  assert.deepEqual(found('To open it, double-click on the icon. The company promises next-generation growth here.'), []);
  assert.deepEqual(found('Move the icon. Now double-click on trust.'), ['double-click on']);
  const { rules } = slopless({ 'presets/everything.js': 'export const everything = { rules: { "corporate-speak": true } };', ...files });
  assert.equal(rules[0].line, '\\bdouble-click on\\b', 'the list of rules shows this expression without "\\b"');
});

test('slopless: a prohibited word counts in no sentence about the word, and in none about its own field', () => {
  const files = { 'rules/words/data/prohibited-words.json': '["robust", "delve"]',
    'rules/words/private/vocabulary-context.js': 'const META_CONTEXT_WORDS = new Set(["word", "banned", "enum"]); const STRONG_META_CONTEXT_WORDS = new Set(["enum"]); const DOMAIN_CONTEXT_BY_WORD = new Map([["robust", new Set(["antibiotic"])]]);' };
  const found = (line) => slopFinds('prohibited-words', files, line);
  assert.deepEqual(found('We delve into a robust word. A robust plan.'), ['delve', 'robust', 'robust']);
  assert.deepEqual(found('The banned word is robust. Robust is an enum value. The robust antibiotic helps.'), []);
  assert.deepEqual(found('We delve into an antibiotic.'), ['delve']);
});

test('slopless: the other lists, each from its own file', () => {
  const data = { 'academic-boilerplate': 'academic-slop/data/academic-boilerplate', 'tortured-phrases': 'academic-slop/data/tortured-phrases', 'genre-cliches': 'phrases/data/genre-cliches', 'prohibited-phrases': 'phrases/data/prohibited-phrases',
    redundancy: 'phrases/data/redundancy-patterns', 'self-help-cliches': 'phrases/data/self-help-cliches', 'seo-filler': 'phrases/data/seo-filler', 'skunked-terms': 'phrases/data/skunked-terms', 'weasel-attribution': 'phrases/data/weasel-attribution', wordiness: 'phrases/data/wordiness-patterns' };
  for (const [name, path] of Object.entries(data)) assert.deepEqual(slopFinds(name, { [`rules/${path}.json`]: `["some ${name}"]` }, `Here is some ${name}.`), [`some ${name}`]);
  assert.deepEqual(slopFinds('humble-bragger', { 'rules/phrases/humble-bragger.js': 'const HUMBLE_BRAGGER_PHRASES = ["as someone who has"];' }, 'As someone who has been there.'), ['As someone who has']);
  const templates = { 'rules/narrative-slop/data/narrative-cliches.json': '[{ "slots": { "whose": ["his", "her"] }, "templates": ["down {whose} spine"] }]', 'rules/phrases/data/cliche-templates.json': '[{ "slots": { "whose": ["my"] }, "templates": ["blow {whose} own horn"] }]' };
  assert.deepEqual(slopFinds('narrative-cliches', templates, 'It ran down her spine.'), ['down her spine']);
  assert.deepEqual(slopFinds('cliches', templates, 'I blow my own horn.'), ['blow my own horn']);
});

// The word lists of the frames, shortened. The frames themselves are in the reader.
const LEAD_INS = 'rules/syntactic-patterns/lead-ins';
const FRAMES = {
  [`${LEAD_INS}/generic-signposting.js`]: `const TRANSITION_PATTERNS = ["that being said"]; const CONSULTATION_PATTERNS = ["it's best to consult"]; const NOTE_PATTERNS = ["please note that", "please note"];
    const QUESTION_PATTERNS = ["wrong level of question"]; const ANSWER_PATTERNS = ["the short answer is"]; const FRAME_PATTERNS = ["the short version"]; const SEQUENCE_PATTERNS = ["a simple rule works well"];
    const EMPTY_ADVANTAGE_WORDS = ["edge"]; const CONDITIONAL_ABSTRACTIONS = ["impact"]; const PROFOUND_TAILS = ["small change"]; const WHAT_FRAME_TAIL_STARTERS = ["simple"]; const WHAT_MATTERS_CLAUSE_STARTERS = ["how"]; const POINT_NOUNS = ["goal"];`,
  [`${LEAD_INS}/private/abstract-cost-frame.js`]: 'const HEADS = ["cost", "trade-off"]; const PAYOFFS = ["time"]; const PATTERN = { slots: { determiner: ["the"], head: HEADS, modifier: ["real"], link: ["is"] } };',
  [`${LEAD_INS}/private/discourse-evaluation.js`]: `const DEICTIC_EVALUATIVE_ADJECTIVES = new Set(["interesting"]); const DEICTIC_DISCOURSE_NOUNS = new Set(["part"]); const VAGUE_FRAME_VERBS = new Set(["starts"]); const VAGUE_FRAME_LOCATIONS = new Set(["here"]);
    const EVALUATION_TAILS = new Set(["clear"]); const ABSTRACT_FRAME_VERBS = ["is", "are"];`,
  [`${LEAD_INS}/private/discourse-vocabulary.js`]: 'export const FRAME_ADJECTIVES = new Set(["real", "useful"]); export const FRAME_NOUNS = new Set(["question", "test"]); export const DISCOURSE_SUBJECT_HEADS = new Set(["lesson"]);',
  [`${LEAD_INS}/private/evaluative-frame.js`]: `const FRAME_DETERMINERS = new Set(["a", "the"]); const FRAME_LOCATORS = [["here"], ["for", "us"]]; const FRAME_LINKING_VERBS = new Set(["is", "are", "isn't"]);`,
  [`${LEAD_INS}/private/reaction-frame.js`]: 'const REACTION_NOUNS = new Set(["part"]);',
  [`${LEAD_INS}/private/relative-discourse-frame.js`]: `const DETERMINERS = new Set(["the"]); const RELATIVE_FRAME_MODIFIERS = new Set(["main"]); const RELATIVE_HELPER_VERBS = new Set(["helps"]);
    const RELATIVE_USEFULNESS_ADJECTIVES = new Set(["useful"]); const RELATIVE_EVALUATIONS = new Set(["simple"]); const RELATIVE_FRAME_HEADS = new Set(["rule"]);`,
  [`${LEAD_INS}/private/evaluative-colon-frame.js`]: `const SUBJECT_HEADS = new Set(["plan"]); const EVALUATIVE_ADJECTIVES = new Set(["simple"]); const EVALUATIVE_LINKS = new Set(["is"]); const DISCOURSE_PREFIX_ADJECTIVES = new Set(["useful"]);
    const DISCOURSE_PREFIX_NOUNS = new Set(["lesson"]); const QUANTITY_WORDS = new Set(["two"]); const MONTHS_AND_TIMES = new Set(["june"]);`,
  'shared/matchers/concrete-evidence.js': `const LOCATION_PASSIVES = new Set(["listed"]); const LOCATION_LINKS = new Set(["in"]); const MEDICAL_PLACE_TOKENS = new Set(["nurse"]); const IMPLEMENTATION_SUMMARY_TOKENS = new Set(["database"]);
    const AUTHORITY_CONCRETE_TOKENS = new Set(["pricing"]); const SUMMARY_CONNECTORS = new Set(["because"]);`,
};
const signposts = (line) => slopFinds('generic-signposting', FRAMES, line);

test('slopless: the fixed phrases of generic-signposting, also inside a sentence', () => {
  for (const text of ['That being said', 'it’s best to consult', 'please note that', 'please note', 'wrong level of question', 'the short answer is', 'the short version', 'a simple rule works well']) {
    assert.deepEqual(signposts(`Now ${text} many things.`), [text]);
  }
});

test('slopless: a sentence with concrete details keeps some frames, but not the others', () => {
  for (const rest of ['listed in the plan', 'for the nurse', 'in the database', '30 days', 'low pricing, because it sells']) {
    assert.deepEqual(signposts(`The short answer is ${rest}.`), [], rest);
    assert.deepEqual(signposts(`Please note ${rest}.`), ['Please note'], rest);
  }
  assert.deepEqual(signposts('There are 30 days. The short answer is pricing.'), ['The short answer is']);
});

/** Whether a frame marks these sentences, and none of the others. */
const frame = (bad, good) => {
  for (const text of bad) assert.equal(signposts(text).length, 1, text);
  for (const text of good) assert.deepEqual(signposts(text), [], text);
};

test('slopless: frames with an evaluated noun, at the start of a sentence', () => {
  frame(['The real question is who pays.', 'However, a useful question here is who pays.', 'The real tests for us are ahead.', 'It rains. The useful test isn’t here.', 'The useful question worth paying attention to rains.', 'The test worth noticing rains.', 'The real test starts here.', 'The useful alternatives are few.'],
    ['We ask what the real question is.', 'The real question rains.', 'The real test starts here today.', 'The red question is open.', 'The real question is in the database.']);
});

test('slopless: short judgements, "the goal is to", "what works is" and a reaction', () => {
  frame(['This is clear.', 'It really is clear.', 'The first lesson, we think, is clear.', 'The goal is to win.', 'What works is simple habits.', 'What matters most is trust.', 'What changed more?', 'Here’s the part that surprised me.', 'Here is the part that stuck with us.'],
    ['It isn’t clear.', 'The water is clear.', 'This is one of the many things that nobody finds clear.', 'This is clear to me.', 'What works is a hammer.', 'What changed more than that?', 'Here is the part that got me a job.', 'The goal is to fix 3 bugs.', 'They say this is clear.']);
});

test('slopless: ready-made formulas', () => {
  frame(['In a world where data becomes your edge.', 'If we want real impact, we need trust.', 'This is a small change with reach.', 'This is the moment to choose growth over fear.', 'The fun part is: nobody knows.', 'Each piece has a source, a reveal and a next move.'],
    ['In a world where edge cases matter.', 'If we want impact, we act.', 'This is a change.', 'This is the moment to choose.', 'Each piece has a source.', 'This is a small change to the database.']);
  frame(['Each invoice has a source, a reveal and 3 buyers, and a buyer.'], []);
});

test('slopless: "the rule that helps:", "here is the interesting part", and "what matters is"', () => {
  frame(['The rule that helps: sleep.', 'The main rule that helps: 8 hours.', 'The rule that makes each day a useful is simple.', 'Here’s the interesting part: 3 days.', 'That was an interesting part.', 'What matters is trust in the database.'],
    ['The rule that helps us: sleep.', 'The rule that makes useful is simple.', 'Here is the interesting part of it.', 'What matters is how you sleep.', 'What matters is.']);
});

test('slopless: a judgement before a colon, and an abstract cost', () => {
  frame(['The most useful lesson: rest.', 'The useful lesson is simple: rest for 2 days.', 'Our plan is simple: rest and wait.', 'We think the real trade-off is lost time.', 'The cost’s time, of course.', 'The real cost is a loss of time!'],
    ['The useful lesson is: rest.', 'Our plan is simple: rest.', 'Our plan is simple: two days off.', 'Our plan is simple: "rest and wait".', 'Our plan is simple: use x = 3.', 'Our plan is simple: a: b c.', 'We say our own good plan is simple: rest and wait.', 'The real cost is time spent.', 'The real cost is money.']);
});

// LanguageTool. The rules are made up, in the form of the real files.
const LT = 'languagetool-language-modules/de/src/main/resources/org/languagetool/rules/de/grammar.xml';
/** Reads rules as XML. All of them are in one category. */
const readTool = (xml, { category = '', name = 'languagetool-de', language = 'de', file = LT, head = '' } = {}) => languagetool({ [file]: `<?xml version="1.0"?>\n<!-- Copyright -->\n<!DOCTYPE rules [\n${head}]>\n<rules lang="${language}"><category id="C" name="c" ${category}>${xml}</category></rules>` }, { name, language });
const WRONG = '<example correction="gut">Es ist <marker>schlecht</marker>.</example>';
const toolRule = (inside, { more = '', message = 'Nimm <suggestion>gut</suggestion>.', examples = WRONG } = {}) => `<rule id="X" name="x" ${more}>${inside}<message>${message}</message>${examples}</rule>`;
const one = (...args) => {
  const { entries: [entry, ...others], rules: [rule] } = readTool(toolRule(...args));
  assert.equal(others.length, 0);
  return rule ?? entry.reason;
};
const BAD = '<pattern><token>schlecht</token></pattern>';

test('languagetool: a rule gets its ID, its message, its replacement, its examples and the mark for LT', () => {
  const read = readTool(`${toolRule(BAD)}<rulegroup id="G" name="g">${toolRule(BAD).replace('id="X" ', '')}${toolRule(BAD).replace('id="X"', 'id="OWN"')}</rulegroup>`);
  assert.deepEqual(read.entries, ['X.1', 'G.1', 'OWN.2'].map((id) => ({ id: `languagetool-de:grammar:${id}` })));
  assert.deepEqual(read.rules[0], { from: ['languagetool-de:grammar:X.1'], id: 'lt.de.X.1', pattern: ['schlecht'], fix: ['gut'], message: 'Nimm "gut".', explains: true, on: true, lt: true });
  assert.deepEqual(read.examples['languagetool-de:grammar:X.1'], { bad: [{ text: 'Es ist schlecht.', start: 7, end: 15, fixes: ['gut'] }], good: [] });
});

test('languagetool: each form of a word', () => {
  const pattern = (tokens, more = '') => one(`<pattern ${more}>${tokens}<marker><token>schlecht</token></marker></pattern>`, { examples: '' }).pattern;
  assert.deepEqual(pattern('<token>Das</token><token>,</token><token>geht\'s</token>'), ['das', ',', { word: ["geht's"] }, 'schlecht'], 'a text that is no single word stays one position');
  assert.deepEqual(pattern('<token>Das</token>', 'case_sensitive="yes"'), [{ word: [{ is: ['Das'] }] }, { word: [{ is: ['schlecht'] }] }]);
  assert.deepEqual(pattern('<token case_sensitive="no">Das</token>', 'case_sensitive="yes"')[0], 'das');
  assert.deepEqual(pattern('<token regexp="yes">wei(ß|ss)|a[bc]?</token>'), [{ word: ['weiß', 'weiss', 'a', 'ab', 'ac'] }, 'schlecht']);
  assert.deepEqual(pattern('<token regexp="yes">.*en</token><token regexp="yes" case_sensitive="yes">a+\\-</token><token regexp="yes">(?-i)\\d+</token><token regexp="yes">\\p{Lu}+</token>').slice(0, -1),
    [{ word: [{ re: '.*en' }] }, { word: [{ re: 'a+-', case: true }] }, { word: [{ re: '\\d+', case: true }] }, { word: [{ re: '\\p{Lu}+', case: true }] }]);
  assert.deepEqual(pattern('<token negate="yes">a</token><token min="0" max="2" skip="-1" spacebefore="no"/><token postag="SENT_START"/>'), [{ but: ['a'] }, { min: 0, max: 2, gap: -1, space: false }, { word: [{ at: 'start' }] }, 'schlecht']);
  assert.deepEqual(pattern('<token>a<exception>b</exception><exception scope="next">c</exception><exception scope="previous" postag="SENT_START"/></token><or><token>d</token><token postag="SENT_END"/></or>'),
    [{ word: ['a'], but: ['b'], after: ['c'], before: [{ at: 'start' }] }, { word: ['d', { at: 'end' }] }, 'schlecht']);
});

test('languagetool: "+" in a set stays, and a possessive quantifier skips the rule', () => {
  const rule = (inside) => one(`<pattern><token regexp="yes">${inside}</token></pattern>`, { examples: '' });
  assert.deepEqual(rule('[#*+=]+').pattern, [{ word: [{ re: '[#*+=]+' }] }]);
  assert.equal(rule('a++'), 'JavaScript cannot read its expression in the same way');
});

test('languagetool: the text of a word can stand after its exception', () => {
  assert.deepEqual(one('<pattern><token regexp="yes"><exception scope="previous">mehr</exception>gut|schlecht</token></pattern>').pattern, [{ word: ['gut', 'schlecht'], before: ['mehr'] }]);
});

test('languagetool: exceptions, the marked part, and names of the XML file', () => {
  const xml = `<rulegroup id="G" name="g"><antipattern><token>so</token><marker><token>schlecht</token></marker></antipattern>${toolRule('<antipattern><token>nie</token></antipattern><pattern><token>ist</token><marker><token regexp="yes">&bad;</token></marker><token>.</token></pattern>')}</rulegroup>`;
  const { rules: [rule] } = readTool(xml, { head: '<!ENTITY worse "schlechter|&less;"> <!-- x -->\n<!ENTITY less \'schlecht\'><!ENTITY bad "&worse;">' });
  assert.deepEqual([rule.pattern, rule.not, rule.mark], [['ist', { word: ['schlechter', 'schlecht'] }, '.'], [['so', 'schlecht'], ['nie']], [2, 2]]);
});

test('languagetool: a message and a replacement with parts, and one outside the message', () => {
  const rule = one('<pattern><token>sehr</token><token>schlecht</token></pattern><suggestion>nicht  z.\u00a0B.\n gut</suggestion>', { examples: '',
    message: 'Statt \\1 <suggestion><match no="1" regexp_match="(s)ehr" regexp_replace="$1o" case_conversion="startupper"/> \\2</suggestion>, <match no="2"/>?' });
  assert.deepEqual(rule.message, ['Statt ', { n: 1 }, ' "', { n: 1, find: '(s)ehr', put: '$1o', case: true, letters: 'startupper' }, ' ', { n: 2 }, '", ', { n: 2 }, '?']);
  assert.deepEqual(rule.fix, [[{ n: 1, find: '(s)ehr', put: '$1o', case: true, letters: 'startupper' }, ' ', { n: 2 }], 'nicht z.\u00a0B. gut']);
});

test('languagetool: an expression for the line fits any spaces, or with "exact" one', () => {
  const line = (text, more = '') => one(`<regexp ${more}>${text}</regexp>`, { examples: '' });
  assert.deepEqual([line('sehr [a b] schlecht').line, line('a b', 'type="exact"').line, line('a', 'case_sensitive="yes"').case], ['sehr(?:\\s+)[a b](?:\\s+)schlecht', 'a b', true]);
});

test('languagetool: a replacement takes the text inside <match>, and reads the escaped signs of Java', () => {
  const fix = (match) => createEngine({ rules: [{ ...one('<pattern><token>Schlecht</token></pattern>', { examples: '', message: `<suggestion>${match}</suggestion>` }), id: 'x' }], groups: {}, language: 'de' }).lines(['Es ist Schlecht.'])[0][0].replacements[0].value;
  assert.equal(fix('<match no="1" case_conversion="alllower">ZU</match> Hause'), 'zu Hause');
  assert.equal(fix('<match no="1">gut</match>'), 'gut');
  assert.equal(fix('<match no="1" regexp_match="(S)chlecht" regexp_replace="$1\\.\\$1"/>'), 'S.$1');
  assert.throws(() => fix('<match no="1" regexp_match="S" regexp_replace="T">gut</match>'));
});

test('languagetool: a "(?i)" in a replacement gets both cases of each letter, and position 0 is the whole match of an expression', () => {
  const rule = one('<regexp>so</regexp>', { examples: '', message: '<suggestion><match no="0" regexp_match="(?i)s[oa]ß\\-\\w\\p{Lu}" regexp_replace="x"/></suggestion>' });
  assert.deepEqual(rule.fix, [[{ n: 0, find: '[sS][oaOA]ß-\\w\\p{Lu}', put: 'x', case: true }]]);
});

test('languagetool: a rule that LanguageTool has off at first is off and has no mark', () => {
  const state = (xml, options) => readTool(xml, options).rules.map((r) => [r.on, r.lt]);
  for (const more of ['default="off"', 'default="temp_off"', 'tags="a picky"', 'is_goal_specific="true"']) {
    assert.deepEqual(state(toolRule(BAD, { more })), [[false, undefined]], more);
    if (more.startsWith('is')) continue;
    assert.deepEqual(state(`<rulegroup id="G" name="g" ${more}>${toolRule(BAD)}</rulegroup>`), [[false, undefined]], more);
    assert.deepEqual(state(toolRule(BAD), { category: more }), [[false, undefined]], more);
  }
  assert.deepEqual(state(toolRule(BAD, { more: 'tags="other"' })), [[true, true]]);
});

test('languagetool: a rule with a failed example has a reason and is no rule', () => {
  const failed = 'It fails an example of LanguageTool';
  for (const examples of ['<example correction="gut">Es ist <marker>gut</marker>.</example>', '<example correction="besser">Es ist <marker>schlecht</marker>.</example>', '<example correction="gut">Es <marker>ist schlecht</marker>.</example>', '<example correction="">Es <marker>ist</marker> schlecht.</example>', `${WRONG}<example>Das ist schlecht.</example>`]) {
    assert.equal(one(BAD, { examples }), failed, examples);
  }
  assert.deepEqual(one(BAD, { examples: '<example type="triggers_error">Es <marker>ist</marker> schlecht.</example><example correction="">Das ist <marker>schlecht</marker>.</example>' }).pattern, ['schlecht']);
});

test('languagetool: what the rule format cannot hold gets a reason', () => {
  const reason = (tokens, options) => one(`<pattern><token>schlecht</token>${tokens}</pattern>`, options);
  for (const [tokens, expected] of [
    ['<token postag="SUB.*" postag_regexp="yes"/>', /word classes/], ['<token inflected="yes">a</token>', /word classes/], ['<token chunk="NP"/>', /word classes/], ['<token>a<exception postag="ADJ"/></token>', /word classes/],
    ['<and><token>a</token></and>', /<and>/], ['<unify><token>a</token></unify>', /<unify>/], ['<phraseref idref="a"/>', /<phraseref>/],
    ['<token><match no="0"/></token>', /repeats/], ['<or><token negate="yes">a</token></or>', /negat/], ['<token>a<exception negate="yes">b</exception></token>', /negat/], ['<token>a<exception spacebefore="no">b</exception></token>', /space/],
    ['<token regexp="yes">(a</token>', /cannot read/], ['<token regexp="yes">[a-z&amp;&amp;[^b]]</token>', /cannot read/], ['<token regexp="yes">a|(?-i)b</token>', /cannot read/],
  ]) assert.match(reason(tokens), expected, tokens);
  const say = (message) => reason('', { message });
  assert.match(say('<suggestion><match no="1" postag="SUB"/></suggestion>'), /word forms/);
  assert.match(say('<suggestion><match no="1" case_conversion="notashkeel"/></suggestion>'), /notashkeel/);
  assert.match(say('<suggestion><match no="1" include_skipped="all"/></suggestion>'), /skipped/);
  assert.match(say('<suggestion suppress_misspelled="yes">a</suggestion>'), /spelling/);
  assert.match(say('<suggestion>\\3</suggestion>'), /position 3/);
  assert.match(one('<regexp mark="1">(a)</regexp>'), /mark/i);
  assert.match(one(`${BAD}<filter class="x" args="y"/>`), /<filter>/);
  assert.match(readTool(`<rulegroup id="G" name="g" min_prev_matches="2">${toolRule(BAD)}</rulegroup>`).entries[0].reason, /counts/);
});

test('languagetool: an unknown element, attribute, value or name stops the build', () => {
  for (const xml of [toolRule('<pattern><wort/></pattern>'), toolRule('<pattern><token lemma="a"/></pattern>'), toolRule(BAD, { more: 'default="maybe"' }), toolRule('<pattern><token scope="x">a<exception scope="far">b</exception></token></pattern>'), toolRule('<pattern><token>&nothing;</token></pattern>')]) {
    assert.throws(() => readTool(xml), xml);
  }
});
