// @ts-check
// Lines in, matches out. The matches have the form of a LanguageTool answer, so LT's code can read them.
import { SEGMENT_MARK } from 'thymer-languagetool/src/text.js';
import * as any from './coderules/any.js';
import * as en from './coderules/en.js';
import { FIRST } from './limits.js';
import { sentences } from './words.js';

/** @typedef {string | { at: 'start' }} Test a word in any case, or the start of the sentence */
/** @typedef {string | { word: Test[] }} Position */
/** @typedef {{ id: string, group: string, pattern: Position[], not?: Position[][], fix?: string[] }} WordRule fix: the replacements, and an empty one deletes the match */
/** @typedef {{ id: string, group: string, code: string, scope: 'line' | 'note', message: string }} CodeRule code: the name of a function in src/coderules/ */
/** @typedef {WordRule | CodeRule} Rule */
/** @typedef {{ offset: number, length: number, message: string, shortMessage?: string, replacements: { value: string }[],
 *   rule: { id: string, category: { id: string, name: string } } }} Match */

/** @type {Record<string, (...args: any[]) => (import('./coderules/any.js').Found & { id?: string })[]>} */
const CODE = { ...any, ...en };

const START = '\n';
/** The keys that fit a position. No word of a note holds a line break, so START fits only the sentence start. @param {Position} p */
const keys = (p) => new Set((typeof p === 'string' ? [p] : p.word).map((t) => (typeof t === 'string' ? t.toLowerCase() : START)));

/** @param {Set<string>[]} pattern @param {string[]} text @param {number} i */
const fits = (pattern, text, i) => pattern.every((p, k) => p.has(text[i + k]));

/** @param {string} s */
const upperFirst = (s) => s.charAt(0).toUpperCase() + s.slice(1);
/**
 * `fix` with the capitals of the match. In German, a capital inside a sentence marks a noun and is not copied.
 * @param {string} old @param {string} fix @param {boolean} germanInside inside a German sentence
 */
function like(old, fix, germanInside) {
  const [word] = fix.split(' ');
  if (word !== word.toLowerCase() || fix === old.toLowerCase()) return fix;
  if (/\p{L}.*\p{L}/u.test(old) && old === old.toUpperCase()) return fix.toUpperCase();
  return /^\p{Lu}/u.test(old) && !germanInside ? upperFirst(fix) : fix;
}

const WORD = /^[\p{L}\p{N}\p{M}_]/u;
/** @param {import('./words.js').Word} w */
const isLink = (w) => Boolean(w.address || w.text === SEGMENT_MARK);
/** @param {import('./words.js').Word | undefined} w a link or an address counts as a word */
const isWord = (w) => Boolean(w && (WORD.test(w.text) || isLink(w)));
/** Whether a text starts with a vowel sound. A short list of exceptions, no dictionary. */
const VOWEL = /^(?:hour|honest|honou?r|heir|8|1[18](?!\d)|(?!eu|uni(?![nm])|us[aeiu]|ut[ei]|ur[aeio]|ubi|one(?![a-z])|once)[aeiou])/i;

/** What a deletion may remove: only adverbs, because no sentence needs one. Any other phrase can hold the verb, the noun or the preposition of its sentence. A short list, no dictionary. */
const ADVERB = /^(?:very|currently|literally|inter alia|actually|basically|extremely|really)$/i;

/** Words that need a partner, so a deletion beside them breaks "literally and figuratively". */
const JOINS = /^(?:and|or|nor|but|than|as|&|\+|\/)$/i;
/** Words after an adverb that belong to it: "very much alive". */
const HOLDS_BEFORE = /^(?:much|enough)$/i;
/** Words before an adverb that belong to it: "too literally". Without the adverb, "not very hot" says something else. */
const HOLDS_AFTER = /^(?:more|most|less|least|too|so|how|quite|rather|very|not|n['’]t)$/i;

/**
 * Whether the sentence stays whole without words[first..last].
 * @param {import('./words.js').Word[]} words @param {number} first @param {number} last
 */
function droppable(words, first, last) {
  const [before, after] = [words[first - 1], words[last + 1]].map((w) => w?.text ?? '');
  const text = words.slice(first, last + 1).map((w) => w.text).join(' ');
  if (!ADVERB.test(text) || JOINS.test(after) || HOLDS_BEFORE.test(after) || HOLDS_AFTER.test(before)) return false;
  // "very, very good"
  if (before === ',' && words[first - 2]?.text.toLowerCase() === text.toLowerCase()) return false;
  return isWord(words[last + 1]) || (isWord(words[first - 1]) && !JOINS.test(before) && !/^[,;:]$/.test(after));
}

/**
 * Whether `fix` can replace words[first..last] of a sentence without damage.
 * @param {string} fix @param {import('./words.js').Word[]} words @param {number} first @param {number} last
 * @param {import('./words.js').Language} language
 */
function safe(fix, words, first, last, language) {
  const [before, after] = [words[first - 1], words[last + 1]];
  // The rest of a contraction: "There is" in "There isn't".
  if (after && !after.space && /^n?['’]\p{L}/iu.test(after.text)) return false;
  // "src/interface" can be a path. "and/or" is none, so the finding stays.
  if ((before?.text === '/' && !words[first].space) || (after?.text === '/' && !after.space)) return false;
  if (!fix && !droppable(words, first, last)) return false;
  if (language !== 'en') return true;
  let article = first - 1;
  while (/^["“'‘([]$/.test(words[article]?.text)) article--;
  if (!/^an?$/i.test(words[article]?.text)) return true;
  const word = words.slice(last + 1).find(isWord);
  const next = fix || (word && !isLink(word) && word.text);
  return Boolean(next) && VOWEL.test(words[first].text) === VOWEL.test(/** @type {string} */ (next));
}

/**
 * One finding per problem, in the order of the line: fixes before advice, then the longer, the earlier, and the first rule.
 * @param {{ order: number, match: Match }[]} found `order` is the place of the rule in the list @returns {Match[]}
 */
function resolve(found) {
  /** @type {Match[]} */
  const out = [];
  const sorted = found.sort(({ order: i, match: a }, { order: j, match: b }) => Number(b.replacements.length > 0) - Number(a.replacements.length > 0)
    || b.length - a.length || a.offset - b.offset || i - j);
  for (const { match: m } of sorted) if (!out.some((o) => m.offset < o.offset + o.length && o.offset < m.offset + m.length)) out.push(m);
  return out.sort((a, b) => a.offset - b.offset);
}

/** @param {string} old @param {string | undefined} fix the first replacement @param {string} group its title */
function messageOf(old, fix, group) {
  if (fix === undefined) return `${group}: consider another word for "${old}".`;
  return fix ? `Use "${fix}" instead of "${old}".` : `Delete "${old}".`;
}

/**
 * @param {{ rules: Rule[], groups: Record<string, string>, language: import('./words.js').Language,
 *   limits?: Partial<import('./limits.js').Limits>, onFail?: (id: string) => void }} options
 *   rules: only those that are on. groups: titles for the messages. limits: what the user changed. onFail: this rule threw an error, and the engine does not use it again
 */
export function createEngine({ rules, groups, language, limits, onFail = () => {} }) {
  const all = { ...FIRST, ...limits };
  /** Each rule stands under the words of its cheapest position, so a sentence without them never runs it. @type {Map<string, any[]>} */
  const index = new Map();
  /** @type {Set<Rule>} */
  const failed = new Set();
  /** The value of `fn`, or nothing if the rule threw an error, now or before. @template T @param {Rule} rule @param {() => T[]} fn @returns {T[]} */
  const attempt = (rule, fn) => {
    if (failed.has(rule)) return [];
    try {
      return fn();
    } catch {
      failed.add(rule);
      onFail(rule.id);
      return [];
    }
  };
  const codeRules = /** @type {CodeRule[]} */ (rules.filter((rule) => 'code' in rule));
  /** What the code rules of a scope find. No finding is removed, because each rule reports another problem. @param {CodeRule['scope']} scope @param {unknown[]} args */
  const runCode = (scope, ...args) => codeRules.filter((rule) => rule.scope === scope).flatMap((rule) => attempt(rule, () => CODE[rule.code](...args, all, language).map((found) => ({ id: found.id, match: {
    offset: found.offset, length: found.length, message: rule.message, ...(found.whole && { shortMessage: 'whole' }), replacements: [],
    rule: { id: rule.id, category: { id: rule.group, name: groups[rule.group] } },
  } }))));

  /** @param {WordRule} rule @param {number} order */
  const add = (rule, order) => {
    const pattern = rule.pattern.map(keys);
    const costs = pattern.map((p) => (p.has(START) ? Infinity : p.size + ([...p].some((w) => w.length < 4) ? 50 : 0)));
    const at = costs.indexOf(Math.min(...costs));
    const compiled = { rule, order, at, pattern, not: (rule.not ?? []).map((n) => n.map(keys)) };
    for (const word of pattern[at]) index.set(word, [...(index.get(word) ?? []), compiled]);
    return [];
  };
  rules.forEach((rule, order) => 'code' in rule || attempt(rule, () => add(rule, order)));

  /** @param {string} line @returns {Match[]} */
  const wordMatches = (line) => resolve(sentences(line, language).flatMap(({ start, words }) => {
    const text = [START, ...words.map((w) => w.key.toLowerCase())];
    return text.flatMap((word, i) => (index.get(word) ?? []).flatMap(({ rule, order, at, pattern, not }) => attempt(rule, () => {
      const first = i - at;
      if (!fits(pattern, text, first)) return [];
      const last = first + pattern.length - 1;
      const excepted = not.some((/** @type {Set<string>[]} */ n) => {
        for (let k = first - n.length + 1; k <= last; k++) if (fits(n, text, k)) return true;
        return false;
      });
      if (excepted) return [];
      // text[0] is the sentence start, so words[k - 1] is the word of text[k].
      const from = Math.max(first, 1) - 1;
      const offset = words[from].start;
      const { end } = words[last - 1];
      const old = line.slice(offset, end);
      const name = groups[rule.group];
      const germanInside = language === 'de' && /[\p{L}\p{N}]/u.test(line.slice(start, offset));
      const fixes = [...new Set(/** @type {string[]} */ (rule.fix ?? []).map((f) => like(old, f, germanInside)))].filter((f) => f !== old);
      if (rule.fix && !fixes.length) return [];
      const replacements = fixes.filter((f) => safe(f, words, from, last - 1, language)).map((value) => ({ value }));
      return [{ order, match: {
        offset, length: end - offset, message: messageOf(old, replacements[0]?.value, name), replacements,
        rule: { id: rule.id, category: { id: rule.group, name } },
      } }];
    })));
  }));

  return {
    lines: (/** @type {string[]} */ texts) => texts.map((line) => [...wordMatches(line), ...runCode('line', line).map((f) => f.match)].sort((a, b) => a.offset - b.offset)),
    /** The findings of the rules that need the whole note. @param {import('./coderules/any.js').NoteLine[]} lines @returns {{ id: string, matches: Match[] }[]} */
    note(lines) {
      const found = runCode('note', lines);
      return lines.map(({ id }) => ({ id, matches: found.filter((f) => f.id === id).map((f) => f.match) })).filter((l) => l.matches.length);
    },
  };
}
