// @ts-check
// npm run rules: turns the sources in rules/cache/ into rules/built/ and NOTICE.md. The sources are data: nothing here runs them.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { createEngine } from '../src/engine.js';
import { sentences } from '../src/words.js';
import { fetchSources, readCached } from './fetch.js';
import { read as diction } from './readers/diction.js';
import { read as german } from './readers/german.js';
import { read as languagetool } from './readers/languagetool.js';
import { read as lists } from './readers/lists.js';
import { read as proselint } from './readers/proselint.js';
import { read as slopless } from './readers/slopless.js';
import { read as vale } from './readers/vale.js';
import { slowRules } from './stress.js';

/** The last included source. The build skips all sources after it in sources.json. */
export const LAST = 'languagetool-en-style';
const READERS = { diction, german, languagetool, lists, proselint, slopless, vale };

/** @typedef {import('../src/engine.js').Position} Position */
/** @typedef {{ url: string, paths?: string[] }} SourceFile */
/** @typedef {{ name: string, version: string, reader?: string, count?: number, language?: 'en' | 'de' | 'any', company?: boolean, files: SourceFile[],
 *   notices: { licence: string, copyright: string, file: string, archive?: string, note?: string }[] }} Source */
/** @typedef {{ groups: Record<string, string>, groupOf: Record<string, string>, defaultOn: string[],
 *   replaces: Record<string, boolean>, cannotApply: Record<string, string>, names: Record<string, string>,
 *   corrected?: Record<string, string>, slow?: Record<string, string>, off?: Record<string, string>, on?: string[],
 *   dropped?: Record<string, Record<string, string>>, except?: Record<string, string[]> }} Decisions corrected: what a reader changes in an entry with a mistake. slow: why a rule that needs over 100 ms may stay. off: rules that are off at first, each with its rate or a wrong result. dropped: by rule, each replacement that never fits, with a wrong result. except: by rule, more phrases in which it finds nothing */
/** @typedef {(import('../src/engine.js').CodeRule | (import('../src/engine.js').LineRule & { scope?: undefined })) & { from: string[], lt?: boolean, beside?: string[] }} ManualRule a rule of rules/manual/. `from` holds all entries that it reports, or the name of a list for all its entries. beside: entries that also keep the rules of the reader */
/** @typedef {{ id: string, group: string, pattern: Position[], not?: Position[][], mark?: [number, number], from: string[], on: boolean, lt?: boolean, fix?: import('../src/engine.js').Fix[], first?: true, message?: import('../src/engine.js').Fix }} WordRule */
/** @typedef {import('../src/engine.js').LineRule & { from: string[], on: boolean, lt?: boolean }} LineRule */
/** @typedef {WordRule | LineRule | (ManualRule & { on: boolean })} BuiltRule */
/** @typedef {import('./readers/lists.js').Examples} Examples */

/** The most specific key: the entry, its list, a list above it ("misc" for "misc.latin"), or its source. @param {Record<string, unknown>} table @param {string} entry */
function keyFor(table, entry) {
  const [source, list] = entry.split(':');
  const lists = list.split('.').map((_, i, parts) => `${source}:${parts.slice(0, parts.length - i).join('.')}`);
  return /** @type {string} */ ([entry, ...lists, source].find((key) => table[key] !== undefined));
}
/** The value of that key. @template T @param {Record<string, T>} table @param {string} entry @returns {T} */
const lookup = (table, entry) => table[keyFor(table, entry)];

/** Each text becomes its words. @param {string | Position[]} phrase @param {string} language @returns {Position[]} */
function positions(phrase, language) {
  const list = typeof phrase === 'string' ? [phrase] : phrase;
  return list.flatMap(/** @returns {Position[]} */ (p) => (typeof p !== 'string' ? [p]
    : sentences(p, language === 'any' ? null : /** @type {'en' | 'de'} */ (language)).flatMap((s) => s.words.map((w) => w.key.toLowerCase()))));
}

/** @param {string} language @param {Position[] | string} pattern the positions, or an expression for the line @param {string} entry @param {boolean} several whether the entry has more rules */
function idOf(language, pattern, entry, several) {
  if (Array.isArray(pattern) && pattern.every((p) => typeof p === 'string' && /^[\p{L}\p{N}\p{M}_'-]+$/u.test(p))) return `${language}.${pattern.join('-').replace(/[-']+/g, '-')}`;
  const [source, list, ...text] = entry.split(':');
  return `${language}.${source}.${list}.${createHash('sha256').update(several ? JSON.stringify(pattern) : text.join(':')).digest('hex').slice(0, 8)}`;
}

/** @param {Source} source @param {(file: SourceFile, path: string) => string} text */
function noticeOf({ name, version, files, notices }, text) {
  if (!notices?.length) throw new Error(`${name} in sources.json has no notice`);
  const blocks = notices.map(({ licence, copyright, file, archive, note }) => {
    // Without the name of an archive, it is the licence file itself, or in the first archive.
    const from = archive ? files.find((f) => basename(f.url) === archive) : files.find((f) => f.url.endsWith(`/${file}`)) ?? files[0];
    // A source without a licence file names its licence only in package.json.
    const hasText = basename(file ?? '') !== 'package.json';
    const whole = hasText && from && file ? text(from, file) : '';
    // An XML file names its licence in the comment at its head.
    const body = (file?.endsWith('.xml') ? whole.match(/<!--([^]*?)-->/)?.[1] ?? '' : whole).trim();
    if (!licence || !copyright || !from || (hasText && !body)) throw new Error(`${name} in sources.json has a notice without a licence, a copyright line or a text`);
    const lines = [`${copyright}\nLicence: ${licence}`];
    if (note) lines.push(note);
    if (hasText) lines.push(`\`\`\`text\n${body}\n\`\`\``);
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
  /** @type {Map<string, WordRule | LineRule>} */
  const byPattern = new Map();
  /** The rules that only companies have so far. @type {Set<unknown>} */
  const firms = new Set();
  const ids = new Set();
  /** The ID of the rule written by hand that reports an entry or a whole list. @type {Record<string, string>} */
  const covered = {};
  /** An entry, and a rule written by hand that stands beside the others of this entry. @type {[string, string][]} */
  const beside = [];
  /** By entry. @type {[string, Examples][]} */
  const given = [];

  for (const language of /** @type {const} */ (['any', 'en', 'de'])) {
    for (const { beside: more = [], ...rule } of manual[language]) {
      if (!rule.message) throw new Error(`${rule.id} in rules/manual/ has no message`);
      if (!decisions.groups[rule.group]) throw new Error(`${rule.id} in rules/manual/ has a group without a title in decisions.json`);
      if (ids.has(rule.id)) throw new Error(`double ID ${rule.id} in rules/manual/`);
      ids.add(rule.id);
      rules[language].push({ ...rule, from: [...rule.from, ...more], on: decisions.defaultOn.includes(rule.group) });
      for (const entry of rule.from) covered[entry] = rule.id;
      for (const entry of more) beside.push([entry, rule.id]);
    }
  }

  for (const source of sources.slice(0, end)) {
    if (!source.reader) continue; // an entry for the notice alone
    const language = /** @type {'any' | 'en' | 'de'} */ (source.language);
    const files = Object.fromEntries(source.files.flatMap((f) => (f.paths ?? []).map((path) => [path, text(f, path)])));
    const read = readers[source.reader](files, source);
    if (read.entries.length !== source.count) throw new Error(`the reader found ${read.entries.length} entries in ${source.name}, and "count" in sources.json says ${source.count}`);
    given.push(...Object.entries(read.examples ?? {}));
    for (const { id, reason } of read.entries) coverage[id] = { ...(reason && { reason }), ...coverage[id], n: (coverage[id]?.n ?? 0) + 1 };
    /** The different patterns of an entry. A list can hold an entry twice. @type {Map<string, Set<string>>} */
    const patternsOf = new Map();
    for (const { from: [entry], pattern, line, not, mark } of read.rules) patternsOf.set(entry, (patternsOf.get(entry) ?? new Set()).add(JSON.stringify([pattern ?? line, not, mark])));
    for (const { from, id: ownId, pattern: phrase, line, case: cased, not: exceptions, mark, fix: second, message, explains, on = true, lt } of read.rules) {
      for (const name of from) if (!coverage[name]) throw new Error(`a rule of ${source.name} names "${name}" in "from", and no reader found this entry`);
      const [entry] = from;
      if ([message].flat().some((part) => typeof part === 'string' && /\\\d/.test(part))) throw new Error(`the message of ${entry} has a sign "\\" before a number, so the reader missed a part of it`);
      if (lookup(covered, entry)) continue; // the rule written by hand reports the same problem
      const replaces = lookup(decisions.replaces, entry);
      if (second && replaces === undefined) throw new Error(`"replaces" in decisions.json does not say whether ${entry} has a replacement`);
      const fix = replaces ? second : undefined;
      // Only an expression has no phrase.
      const pattern = line ?? positions(/** @type {string | Position[]} */ (phrase), language);
      const not = line === undefined ? exceptions?.map((e) => positions(e, language)) : exceptions;
      const key = JSON.stringify([language, pattern, not, cased, mark]);
      const group = lookup(decisions.groupOf, entry);
      if (!group) throw new Error(`no group for ${entry} in decisions.json`);
      let rule = byPattern.get(key);
      if (!rule) {
        const several = Number(patternsOf.get(entry)?.size) > 1;
        const first = ownId ?? idOf(language, pattern, entry, several);
        const place = several ? `${entry}:${first}` : entry;
        const id = decisions.names[place] ?? first;
        if (ids.has(id)) throw new Error(`double ID ${id}: choose a name for ${place} in decisions.json`);
        ids.add(id);
        rule = /** @type {WordRule | LineRule} */ ({ id, group, ...(line === undefined ? { pattern } : { line }), ...(cased && { case: cased }), ...(not && { not }), ...(mark && { mark }), ...(message && !fix && { message }), from: [], on: false });
        byPattern.set(key, rule);
        rules[language].push(rule);
        if (source.company) firms.add(rule);
      }
      // One pattern of a company and of another source belongs to the other one.
      const own = !source.company && firms.delete(rule);
      if (own) {
        rule.group = group;
        if (message && !rule.fix) rule.message = message;
      }
      if (fix && (own || !rule.fix)) {
        rule.fix = fix;
        // An advice does not fit any more, and the engine names the replacement.
        if (explains) rule.message = message;
        else delete rule.message;
      }
      if (message && !rule.fix) rule.message ??= message;
      // A rule with only company sources stays off, and so does one that its source has off.
      rule.on ||= on && !source.company && Boolean(fix || decisions.defaultOn.includes(rule.group));
      if (lt) rule.lt = true;
      for (const name of from) {
        if (!rule.from.includes(name)) rule.from.push(name);
        coverage[name].rules = [...new Set([...(coverage[name].rules ?? []), rule.id])];
      }
    }
  }
  for (const id of Object.keys(decisions.off ?? {})) {
    const rule = Object.values(rules).flat().find((r) => r.id === id);
    if (!rule?.on) throw new Error(`"${id}" in "off" of decisions.json has no effect: no rule with this ID is on`);
    rule.on = false;
  }
  for (const id of decisions.on ?? []) {
    const rule = Object.values(rules).flat().find((r) => r.id === id);
    if (!rule || rule.on || !('fix' in rule) || !rule.fix) throw new Error(`"${id}" in "on" of decisions.json has no effect: no rule with this ID is off and has a replacement`);
    rule.on = true;
  }
  for (const [id, wrong] of Object.entries(decisions.dropped ?? {})) for (const value of Object.keys(wrong)) {
    const rule = Object.values(rules).flat().find((r) => r.id === id);
    const fix = rule && 'fix' in rule ? rule.fix?.filter((f) => f !== value) : undefined;
    if (!rule || !('fix' in rule) || !fix?.length || fix.length === rule.fix?.length) throw new Error(`"${value}" of ${id} in "dropped" of decisions.json is not one of several replacements of a rule`);
    rule.fix = fix;
  }
  for (const [id, phrases] of Object.entries(decisions.except ?? {})) {
    const [language, rule] = Object.entries(rules).flatMap(([name, list]) => list.filter((r) => r.id === id).map((r) => /** @type {const} */ ([name, r])))[0] ?? [];
    if (!rule || !('pattern' in rule)) throw new Error(`"${id}" in "except" of decisions.json is no rule with a pattern`);
    rule.not = [...(rule.not ?? []), ...phrases.map((phrase) => positions(phrase, language))];
  }
  // "in regards to" becomes "in regard to", and another rule finds that at once. So the first rule offers the replacements of the other one too.
  for (const language of /** @type {const} */ (['any', 'en', 'de'])) {
    const able = rules[language].flatMap((rule) => (rule.on && 'pattern' in rule && rule.fix && !rule.mark ? [{ rule, fix: rule.fix }] : []));
    // A replacement with parts counts the words of its own rule, and an exception needs the words around.
    const fixesOf = new Map(able.filter(({ rule }) => !rule.not && rule.pattern.every((p) => typeof p === 'string')).map(({ rule, fix }) => [rule.pattern.join(' '), fix.filter((f) => typeof f === 'string')]));
    for (const { rule, fix } of able) {
      // Those of LanguageTool stay as LanguageTool writes them.
      if (rule.id.startsWith('lt.')) continue;
      const all = new Set(fix);
      // The loop also reaches the items that it adds.
      for (const one of all) {
        const words = typeof one === 'string' ? one.toLowerCase() : '';
        // A rule for capitals finds the letters of its own replacement.
        if (words !== rule.pattern.join(' ')) for (const next of fixesOf.get(words) ?? []) all.add(next);
      }
      if (all.size === fix.length) continue;
      if (fix.length === 1) rule.first = true;
      rule.fix = [...all];
    }
  }
  const found = Object.keys(coverage);
  for (const [entry, id] of [...Object.entries(covered), ...beside]) if (!found.some((name) => name === entry || name.startsWith(`${entry}:`))) throw new Error(`${id} in rules/manual/ names "${entry}" in "from", and no reader found this entry`);
  for (const [entry, id] of beside) coverage[entry].rules = [id, ...(coverage[entry].rules ?? [])];
  const missing = [];
  for (const [entry, item] of Object.entries(coverage)) {
    const byHand = lookup(covered, entry);
    if (byHand) item.rules = [byHand];
    if (item.rules) delete item.reason;
    else item.reason = lookup(decisions.cannotApply, entry) || item.reason;
    if (!item.rules && !item.reason) missing.push(entry);
    if (item.n === 1) delete item.n;
  }
  const used = new Set(Object.keys(coverage).filter((entry) => !coverage[entry].rules).map((entry) => keyFor(decisions.cannotApply, entry)));
  const unused = Object.keys(decisions.cannotApply).filter((key) => !used.has(key));
  if (unused.length) throw new Error(`${unused.map((key) => `"${key}"`).join(', ')} in "cannotApply" of decisions.json has no effect: each entry has a rule, or no reader found one. A reason removes no rule.`);
  if (missing.length) throw new Error(`${missing.length} entries have no rule and no reason: ${missing.slice(0, 20).join(', ')}${missing.length > 20 ? ', ...' : ''}`);
  /** One of several rules of an entry, on an example of it. @param {string} id @param {Examples['bad'][number]} example */
  const finds = (id, { text: line, start }) => {
    const [language, rule] = /** @type {['any' | 'en' | 'de', any]} */ (Object.entries(rules).flatMap(([name, list]) => list.filter((r) => r.id === id).map((r) => [name, r]))[0]);
    return createEngine({ rules: [rule], groups: {}, language: language === 'any' ? null : language }).lines([line])[0].some(({ offset }) => start === undefined || offset === start);
  };
  /** By rule ID. @type {Record<string, Required<Examples>>} */
  const examples = {};
  for (const [entry, { bad, good = [] }] of given) {
    if (!coverage[entry]) throw new Error(`an example belongs to "${entry}", and no reader found this entry`);
    if (!bad?.length) throw new Error(`no example of wrong text for ${entry}`);
    // An entry without a rule has its reason in the coverage table.
    const ids = coverage[entry].rules ?? [];
    const findsOf = ids.map((id) => /** @type {const} */ ([id, bad.filter((example) => ids.length === 1 || finds(id, example))]));
    const lost = ids.length ? bad.filter((example) => !findsOf.some(([, own]) => own.includes(example))) : [];
    if (lost.length) throw new Error(`no rule finds the example "${lost[0].text}" of ${entry}`);
    for (const [id, own] of findsOf) {
      if (!own.length) continue;
      examples[id] ??= { bad: [], good: [] };
      examples[id].bad.push(...own);
      examples[id].good.push(...good);
    }
  }
  const notice = `${['# Notices', 'The own code of Prose is under GPL-3.0-or-later. The bundle also holds data and code from the sources below. One of them, `humanizer-de`, is under CC BY-SA 4.0. So the bundle as a whole can be used under GPL version 3 only.', ...sources.slice(0, end).map((s) => noticeOf(s, text))].join('\n\n')}\n`;
  return { rules, coverage, examples, notice, skipped: sources.slice(end).map((s) => s.name) };
}

/** compile(), and it also refuses a slow rule. engine: the address of another engine, for the tests. @param {Parameters<typeof compile>[0] & { engine?: string }} input */
export async function build({ engine, ...input }) {
  const result = compile(input);
  const slow = (await slowRules(result.rules, engine)).filter(({ id }) => !input.decisions.slow?.[id]);
  if (slow.length) throw new Error(`rules that are too slow or that do not work:\n${slow.map((s) => s.problem).join('\n')}\nRun it again alone. "slow" in decisions.json can hold a reason to keep a rule.`);
  return result;
}

/** The IDs that disappeared, and those whose pattern or code changed. @param {BuiltRule[]} before @param {BuiltRule[]} after */
export function changedIds(before, after) {
  const matching = (/** @type {any} */ { group, fix, first, message, from, on, lt, ...rest }) => JSON.stringify(rest);
  const now = new Map(after.map((rule) => [rule.id, matching(rule)]));
  const known = before.filter(({ id }) => now.has(id));
  return { gone: before.filter(({ id }) => !now.has(id)).map(({ id }) => id), changed: known.filter((rule) => now.get(rule.id) !== matching(rule)).map(({ id }) => id) };
}

/** The rules of the last commit, or null outside a repository. @returns {BuiltRule[] | null} */
function committedRules() {
  try {
    return ['any', 'en', 'de'].flatMap((name) => JSON.parse(execFileSync('git', ['show', `HEAD:./built/${name}.json`],
      { cwd: import.meta.dirname, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] })));
  } catch {
    return null;
  }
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
  const { rules, coverage, examples, notice, skipped } = await build({
    sources: json('sources.json'), decisions: json('decisions.json'),
    manual: { any: json('manual/any.json'), en: json('manual/en.json'), de: json('manual/de.json') }, last: LAST, readers: READERS,
    text: (file, path) => readCached(file.url, path),
  });
  mkdirSync(new URL('built/', import.meta.url), { recursive: true });
  for (const [name, content] of Object.entries({ ...rules, coverage, examples })) writeFileSync(new URL(`built/${name}.json`, import.meta.url), lines(content));
  writeFileSync(new URL('../NOTICE.md', import.meta.url), notice);
  console.log(`rules: ${Object.entries(rules).map(([name, list]) => `${list.length} ${name}`).join(', ')}. Entries: ${Object.keys(coverage).length}`);
  console.log(`last included source: ${LAST}. Skipped: ${skipped.join(', ') || 'none'}`);
  const before = committedRules();
  const { gone, changed } = changedIds(before ?? [], Object.values(rules).flat());
  console.log(before ? `since the last commit, IDs that disappeared: ${gone.join(', ') || 'none'}. IDs with another pattern: ${changed.join(', ') || 'none'}` : 'no committed rules to compare the IDs with');
}
