// @ts-check
// npm run rules: turns the sources in rules/cache/ into rules/built/ and NOTICE.md. The sources are data: nothing here runs them.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { sentences } from '../src/words.js';
import { fetchSources, readCached } from './fetch.js';
import { read as lists } from './readers/lists.js';

/** The last included source. The build skips all sources after it in sources.json. */
export const LAST = 'languagetool-notice';
const READERS = { lists };

/** @typedef {import('../src/engine.js').Position} Position */
/** @typedef {{ url: string, paths?: string[] }} SourceFile */
/** @typedef {{ name: string, version: string, reader?: string, language?: 'en' | 'de' | 'any', files: SourceFile[],
 *   notices: { licence: string, copyright: string, file: string, archive?: string, note?: string }[] }} Source */
/** @typedef {{ groups: Record<string, string>, groupOf: Record<string, string>, defaultOn: string[],
 *   replaces: Record<string, boolean>, cannotApply: Record<string, string>, names: Record<string, string> }} Decisions */
/** @typedef {import('../src/engine.js').CodeRule & { from: string[], lt?: boolean }} ManualRule a rule of rules/manual/. `from` holds all entries that it reports */
/** @typedef {{ id: string, group: string, pattern: Position[], not?: Position[][], from: string[], on: boolean, fix?: string[] }} WordRule */
/** @typedef {WordRule | (ManualRule & { on: boolean })} BuiltRule */

/** The value of the most specific key: the entry, its list, or its source. @template T @param {Record<string, T>} table @param {string} entry @returns {T} */
function lookup(table, entry) {
  const [source, list] = entry.split(':');
  return table[entry] ?? table[`${source}:${list}`] ?? table[source];
}

/** @param {string | Position[]} phrase @param {string} language @returns {Position[]} */
const positions = (phrase, language) => (typeof phrase !== 'string' ? phrase
  : sentences(phrase, language === 'any' ? null : /** @type {'en' | 'de'} */ (language)).flatMap((s) => s.words.map((w) => w.key.toLowerCase())));

/** @param {string} language @param {Position[]} pattern @param {string} entry */
function idOf(language, pattern, entry) {
  if (pattern.every((p) => typeof p === 'string' && /^[\p{L}\p{N}\p{M}_'-]+$/u.test(p))) return `${language}.${pattern.join('-').replace(/[-']+/g, '-')}`;
  const [source, list, ...text] = entry.split(':');
  return `${language}.${source}.${list}.${createHash('sha256').update(text.join(':')).digest('hex').slice(0, 8)}`;
}

/** @param {Source} source @param {(file: SourceFile, path: string) => string} text */
function noticeOf({ name, version, files, notices }, text) {
  const blocks = notices.map(({ licence, copyright, file, archive, note }) => {
    const from = /** @type {SourceFile} */ (files.find((f) => !archive || basename(f.url) === archive));
    const lines = [`${copyright}\nLicence: ${licence}`];
    if (note) lines.push(note);
    // A source without a licence file names its licence only in package.json.
    if (basename(file) !== 'package.json') lines.push(`\`\`\`text\n${text(from, file).trim()}\n\`\`\``);
    return lines.join('\n\n');
  });
  return [`## ${name}\n\nVersion: ${version}`, ...blocks].join('\n\n');
}

/**
 * manual: the rules written by hand. They stand before those of the sources.
 * @param {{ sources: Source[], decisions: Decisions, manual: Record<'any' | 'en' | 'de', ManualRule[]>, last: string, text: (file: SourceFile, path: string) => string,
 *   readers: Record<string, (files: Record<string, string>, source: Source) => import('./readers/lists.js').Read> }} input
 */
export function compile({ sources, decisions, manual, last, text, readers }) {
  const end = sources.findIndex((s) => s.name === last) + 1;
  if (!end) throw new Error(`no source "${last}" in sources.json`);
  /** @type {Record<'any' | 'en' | 'de', BuiltRule[]>} */
  const rules = { any: [], en: [], de: [] };
  /** @type {Record<string, { rules?: string[], reason?: string, n?: number }>} */
  const coverage = {};
  /** @type {Map<string, WordRule>} */
  const byPattern = new Map();
  const ids = new Set();
  /** The ID of the rule written by hand that reports an entry. @type {Map<string, string>} */
  const covered = new Map();

  for (const language of /** @type {const} */ (['any', 'en', 'de'])) {
    for (const rule of manual[language]) {
      if (!rule.message) throw new Error(`${rule.id} in rules/manual/ has no message`);
      if (!decisions.groups[rule.group]) throw new Error(`${rule.id} in rules/manual/ has a group without a title in decisions.json`);
      ids.add(rule.id);
      rules[language].push({ ...rule, on: decisions.defaultOn.includes(rule.group) });
      for (const entry of rule.from) covered.set(entry, rule.id);
    }
  }

  for (const source of sources.slice(0, end)) {
    if (!source.reader) continue; // an entry for the notice alone
    const language = /** @type {'any' | 'en' | 'de'} */ (source.language);
    const files = Object.fromEntries(source.files.flatMap((f) => (f.paths ?? []).map((path) => [path, text(f, path)])));
    const found = readers[source.reader](files, source);
    for (const { id } of found.entries) coverage[id] = { ...coverage[id], n: (coverage[id]?.n ?? 0) + 1 };
    for (const { from: [entry], pattern: phrase, not: exceptions, fix } of found.rules) {
      if (covered.has(entry)) continue; // the rule written by hand reports the same problem
      if (fix && !lookup(decisions.replaces, entry)) throw new Error(`"replaces" in decisions.json does not say that ${entry} has a replacement`);
      const pattern = positions(phrase, language);
      const not = exceptions?.map((e) => positions(e, language));
      const key = JSON.stringify([language, pattern, not]);
      let rule = byPattern.get(key);
      if (!rule) {
        const group = lookup(decisions.groupOf, entry);
        if (!group) throw new Error(`no group for ${entry} in decisions.json`);
        const id = decisions.names[entry] ?? idOf(language, pattern, entry);
        if (ids.has(id)) throw new Error(`double ID ${id}: choose a name for ${entry} in decisions.json`);
        ids.add(id);
        rule = { id, group, pattern, ...(not && { not }), from: [], on: decisions.defaultOn.includes(group) };
        byPattern.set(key, rule);
        rules[language].push(rule);
      }
      if (fix && !rule.fix) Object.assign(rule, { fix, on: true });
      if (!rule.from.includes(entry)) rule.from.push(entry);
      coverage[entry].rules = [rule.id];
    }
  }
  for (const [entry, item] of Object.entries(coverage)) {
    const byHand = covered.get(entry);
    if (byHand) item.rules = [byHand];
    if (!item.rules) item.reason = lookup(decisions.cannotApply, entry);
    if (item.n === 1) delete item.n;
  }
  const notice = `${['# Notices', 'Prose is under GPL-3.0-or-later. It holds data and code from these sources.', ...sources.slice(0, end).map((s) => noticeOf(s, text))].join('\n\n')}\n`;
  return { rules, coverage, notice, skipped: sources.slice(end).map((s) => s.name) };
}

/** JSON with one line per item, so a changed rule is one changed line. @param {object} value */
function lines(value) {
  const list = Array.isArray(value);
  const items = Object.entries(value).map(([key, item]) => (list ? '' : `${JSON.stringify(key)}: `) + JSON.stringify(item));
  const [open, close] = list ? '[]' : '{}';
  return items.length ? `${open}\n${items.join(',\n')}\n${close}\n` : `${open}${close}\n`;
}

if (import.meta.main) {
  const json = (/** @type {string} */ name) => JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8'));
  await fetchSources();
  const { rules, coverage, notice, skipped } = compile({
    sources: json('sources.json'), decisions: json('decisions.json'),
    manual: { any: json('manual/any.json'), en: json('manual/en.json'), de: json('manual/de.json') }, last: LAST, readers: READERS,
    text: (file, path) => readCached(file.url, path),
  });
  mkdirSync(new URL('built/', import.meta.url), { recursive: true });
  for (const [name, content] of Object.entries({ ...rules, coverage })) writeFileSync(new URL(`built/${name}.json`, import.meta.url), lines(content));
  writeFileSync(new URL('../NOTICE.md', import.meta.url), notice);
  console.log(`rules: ${Object.entries(rules).map(([name, list]) => `${list.length} ${name}`).join(', ')}. Entries: ${Object.keys(coverage).length}`);
  console.log(`last included source: ${LAST}. Skipped: ${skipped.join(', ') || 'none'}`);
}
