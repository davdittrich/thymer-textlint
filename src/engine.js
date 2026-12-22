// @ts-check
// Lines in, matches out. The matches have the form of a LanguageTool answer, so LT's code can read them.
import { sentences } from './words.js';

/** @typedef {string | { at: 'start' }} Test a word in any case, or the start of the sentence */
/** @typedef {string | { word: Test[] }} Position */
/** @typedef {{ id: string, group: string, pattern: Position[], not?: Position[][] }} Rule */
/** @typedef {{ offset: number, length: number, message: string, replacements: { value: string }[],
 *   rule: { id: string, category: { id: string, name: string } } }} Match */

const START = '\n';
/** The keys that fit a position. No word of a note holds a line break, so START fits only the sentence start. @param {Position} p */
const keys = (p) => new Set((typeof p === 'string' ? [p] : p.word).map((t) => (typeof t === 'string' ? t.toLowerCase() : START)));

/** @param {Set<string>[]} pattern @param {string[]} text @param {number} i */
const fits = (pattern, text, i) => pattern.every((p, k) => p.has(text[i + k]));

/**
 * @param {{ rules: Rule[], groups: Record<string, string>, language: import('./words.js').Language,
 *   onFail?: (id: string) => void }} options
 *   rules: only those that are on. groups: titles for the messages. onFail: this rule threw an error, and the engine does not use it again
 */
export function createEngine({ rules, groups, language, onFail = () => {} }) {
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
  /** @param {Rule} rule */
  const add = (rule) => {
    const pattern = rule.pattern.map(keys);
    const costs = pattern.map((p) => (p.has(START) ? Infinity : p.size + ([...p].some((w) => w.length < 4) ? 50 : 0)));
    const at = costs.indexOf(Math.min(...costs));
    const compiled = { rule, at, pattern, not: (rule.not ?? []).map((n) => n.map(keys)) };
    for (const word of pattern[at]) index.set(word, [...(index.get(word) ?? []), compiled]);
    return [];
  };
  for (const rule of rules) attempt(rule, () => add(rule));

  /** @param {string} line @returns {Match[]} */
  const check = (line) => sentences(line, language).flatMap(({ words }) => {
    const text = [START, ...words.map((w) => w.key.toLowerCase())];
    return text.flatMap((word, i) => (index.get(word) ?? []).flatMap(({ rule, at, pattern, not }) => attempt(rule, () => {
      const first = i - at;
      if (!fits(pattern, text, first)) return [];
      const last = first + pattern.length - 1;
      const excepted = not.some((/** @type {Set<string>[]} */ n) => {
        for (let k = first - n.length + 1; k <= last; k++) if (fits(n, text, k)) return true;
        return false;
      });
      if (excepted) return [];
      // text[0] is the sentence start, so words[k - 1] is the word of text[k].
      const offset = words[Math.max(first, 1) - 1].start;
      const { end } = words[last - 1];
      const name = groups[rule.group];
      return [{
        offset, length: end - offset, message: `${name}: consider another word for "${line.slice(offset, end)}".`, replacements: [],
        rule: { id: rule.id, category: { id: rule.group, name } },
      }];
    })));
  });

  return { lines: (/** @type {string[]} */ texts) => texts.map(check) };
}
