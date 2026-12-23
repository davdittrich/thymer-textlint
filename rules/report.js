// @ts-check
// node rules/report.js <folder>: how many findings the rules give in the .txt files of a folder, the rules per source, and pairs of text before and after.
// The files can be private notes. So the report holds only counts and rule IDs of them, and never their text or their names.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MAX_LENGTH } from '../src/checker.js';
import { createEngine } from '../src/engine.js';
import { detect } from '../src/language.js';
import { wordOf } from './stress.js';

/** @typedef {import('./compile.js').BuiltRule} BuiltRule */
/** @typedef {'any' | 'en' | 'de'} File */
/** @typedef {{ rules: Record<File, BuiltRule[]>, coverage: Record<string, unknown>, examples: Record<string, { bad: { text: string }[] }>, groups: Record<string, string>, notes: string[] }} Input notes: their texts */

const PAIRS = 3;
const FILES = /** @type {const} */ (['any', 'en', 'de']);
/** @param {string} entry */
const sourceOf = (entry) => entry.split(':')[0];

/** The rules of each source, those that are on, and those that no other source has. @param {Input} input */
function sources({ rules, coverage }) {
  const all = FILES.flatMap((file) => rules[file]).map(({ on, from }) => ({ on, from: new Set(from.map(sourceOf)) }));
  return [...new Set(Object.keys(coverage).map(sourceOf))].map((source) => {
    const own = all.filter(({ from }) => from.has(source));
    return `${source} ${own.length} rules, ${own.filter((r) => r.on).length} on, ${own.filter((r) => r.from.size === 1).length} only here`;
  });
}

/** The findings of these rules in the notes, by the value of `keyOf`. @param {Input} input @param {(rule: BuiltRule) => boolean} use @param {(rule: { id: string, category: { id: string } }) => string} keyOf */
function findings({ rules, groups, notes }, use, keyOf) {
  /** @type {Record<string, number>} */
  const lines = { any: 0, en: 0, de: 0, long: 0 };
  /** @type {Map<string, { n: number, language: File }>} */
  const counts = new Map();
  for (const text of notes) {
    const all = text.split(/\r?\n/).filter((line) => /\S/.test(line));
    const language = detect(all);
    const own = all.filter((line) => line.length <= MAX_LENGTH);
    lines.long += all.length - own.length;
    lines.any += own.length;
    if (language) lines[language] += own.length;
    const list = [...(language ? rules[language] : []), ...rules.any].filter(use);
    const neutral = new Set(rules.any.map((rule) => rule.id));
    const engine = createEngine({ rules: list, groups, language, onFail: (id) => { throw new Error(`${id} threw an error`); } });
    for (const { rule } of engine.lines(own).flat()) {
      const key = keyOf(rule);
      const count = counts.get(key) ?? { n: 0, language: neutral.has(rule.id) || !language ? 'any' : language };
      count.n++;
      counts.set(key, count);
    }
  }
  return { lines, counts: [...counts].sort(([, a], [, b]) => b.n - a.n) };
}

/** @param {number} n @param {number} lines */
const per100 = (n, lines) => `${n}, ${(n * 100 / lines).toFixed(1)} per 100 lines`;

/**
 * Up to three texts before and after the fix. A rule without an example gets the same sentence, with one pair per replacement.
 * shortcut: a deletion takes the space before it, and no capital moves. Use the function of the plugin when it can write fixes (ttl-zjn.13).
 * @param {BuiltRule} rule @param {File} file @param {Input} input
 */
function pairs(rule, file, { examples, groups }) {
  const engine = createEngine({ rules: [rule], groups, language: file === 'any' ? null : file });
  const pattern = 'pattern' in rule ? rule.pattern.map(wordOf).filter(Boolean).join(' ').replace(/ \. ?/g, '.') : '';
  const bad = examples[rule.id]?.bad.map(({ text }) => text);
  const found = (bad ?? [`We know that ${pattern} is here.`]).flatMap((text) => {
    const [match] = engine.lines([text])[0];
    if (!match?.replacements.length) return [`"${text}" gets no replacement`];
    return match.replacements.slice(0, bad ? 1 : PAIRS).map(({ value }) => {
      const before = text.slice(0, match.offset);
      return `"${text}" -> "${value ? before + value : before.replace(/ $/, '')}${text.slice(match.offset + match.length)}"`;
    });
  });
  return found.slice(0, PAIRS).map((pair) => `${rule.id} ${pair}`);
}

/** @param {Input} input */
export function report(input) {
  const start = findings(input, (rule) => rule.on, (rule) => rule.id);
  const all = findings(input, () => true, (rule) => rule.category.id);
  const { lines } = start;
  const total = (/** @type {typeof start} */ { counts }) => per100(counts.reduce((sum, [, { n }]) => sum + n, 0), lines.any);
  return [
    '== Rules per source', ...sources(input), '',
    `== Notes: ${input.notes.length} notes, ${lines.any} lines with text: ${lines.en} English, ${lines.de} German. Not checked because of their length: ${lines.long}`,
    'A rule for one language counts per 100 lines of this language. Rules for the whole note are not in the numbers, because a .txt file has no headings.', '',
    `== Start settings: ${total(start)}`,
    ...start.counts.map(([id, { n, language }]) => `${id} ${per100(n, lines[language])}`), '',
    `== All rules on, by group: ${total(all)}`,
    ...all.counts.map(([id, { n }]) => `${id} ${per100(n, lines.any)}`), '',
    '== Text before and after',
    ...FILES.flatMap((file) => input.rules[file].flatMap((rule) => ('fix' in rule ? pairs(rule, file, input) : []))),
  ].join('\n');
}

if (import.meta.main) {
  const json = (/** @type {string} */ name) => JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8'));
  const [folder] = process.argv.slice(2);
  /** @type {string[]} */
  let notes = [];
  try {
    notes = readdirSync(folder, { withFileTypes: true }).filter((f) => f.isFile() && f.name.endsWith('.txt')).map((f) => readFileSync(join(folder, f.name), 'utf8'));
  } catch (error) {
    // The message can hold the name of a note.
    console.error(`cannot read the folder (${/** @type {NodeJS.ErrnoException} */ (error).code}). Usage: node rules/report.js <folder>`);
    process.exit(1);
  }
  if (!notes.some((text) => /\S/.test(text))) {
    console.error('no text in the .txt files of the folder');
    process.exit(1);
  }
  console.log(report({
    rules: { any: json('built/any.json'), en: json('built/en.json'), de: json('built/de.json') },
    coverage: json('built/coverage.json'), examples: json('built/examples.json'), groups: json('decisions.json').groups, notes,
  }));
}
