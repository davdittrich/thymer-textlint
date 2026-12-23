// @ts-check
// Lines in, matches out. The matches have the form of a LanguageTool answer, so LT's code can read them.
import * as any from './coderules/any.js';
import * as de from './coderules/de.js';
import * as en from './coderules/en.js';
import * as slop from './coderules/slop.js';
import * as slopless from './coderules/slopless.js';
import { FIRST } from './limits.js';
import { expression, phrase } from './own.js';
import { isLink, latin, sentences } from './words.js';

/** @typedef {string | { at: 'start' } | { re: string, case?: true } | { is: string[] }} Test a word in any case, the start of the sentence, an expression for the whole word, or words with exactly these letters. case: upper and lower case matter */
/** @typedef {string | { word: Test[] }} Position */
/** @typedef {{ n: number, find?: string, put?: string, case?: true, letters?: keyof typeof LETTERS }} Part the word of position n, counted from 1. find, put: all hits of an expression become another text, and without `case` the word is in lower case first */
/** @typedef {string | (string | Part)[]} Fix a text, or the parts of one */
/** @typedef {{ id: string, group: string, pattern: Position[], not?: Position[][], fix?: Fix[], message?: string }} WordRule fix: the replacements, and an empty one deletes the match. message: `{text}` in it is the match */
/** @typedef {{ id: string, group: string, code: string, scope: 'line' | 'note', message: string }} CodeRule code: the name of a function in src/coderules/ */
/** @typedef {{ id: string, group: string, line: string, case?: true, not?: string[], message?: string }} LineRule line: an expression that searches anywhere in the line, in any case. case: upper and lower case matter. not: a match that touches a hit of one of these gives no finding */
/** @typedef {WordRule | LineRule | CodeRule} Rule */
/** @typedef {{ offset: number, length: number, message: string, shortMessage?: string, replacements: { value: string }[],
 *   rule: { id: string, category: { id: string, name: string } } }} Match */

/** order: the place of the rule in its list. @typedef {{ order: number, match: Match }} Found */

/** @type {Record<string, (...args: any[]) => (import('./coderules/any.js').Found & { id?: string })[]>} */
const CODE = { ...any, ...en, ...de, ...slop, ...slopless };

const START = '\n';
/** What fits a position: a set of keys, or a test if it has an expression. No word of a note holds a line break, so START fits only the sentence start.
 * exact: a second test for the word with its own letters, if the position has `is` or `case`. @param {Position} p @returns {(Set<string> | { has(key: string): boolean }) & { exact?: (word: string) => boolean }} */
function keys(p) {
  const tests = typeof p === 'string' ? [p] : p.word;
  const words = new Set(tests.flatMap((t) => (typeof t === 'string' ? t.toLowerCase() : 'at' in t ? START : [])));
  const all = tests.flatMap((t) => (typeof t === 'object' && 're' in t ? new RegExp(`^(?:${latin(t.re)})$`, 'iu') : []));
  const base = all.length ? { has: (/** @type {string} */ key) => words.has(key) || all.some((re) => re.test(key)) } : words;
  const is = tests.flatMap((t) => (typeof t === 'object' && 'is' in t ? t.is : []));
  const cased = tests.flatMap((t) => (typeof t === 'object' && 're' in t && t.case ? new RegExp(`^(?:${latin(t.re)})$`, 'u') : []));
  if (!is.length && !cased.length) return base;
  const others = keys({ word: tests.filter((t) => typeof t === 'string' || !('is' in t || ('re' in t && t.case))) });
  is.forEach((word) => words.add(word.toLowerCase()));
  return Object.assign(base, { exact: (/** @type {string} */ word) => is.includes(word) || cased.some((re) => re.test(word)) || others.has(word.toLowerCase()) });
}

/** @param {ReturnType<typeof keys>[]} pattern @param {string[]} text in lower case @param {string[]} own the same words with their letters @param {number} i */
const fits = (pattern, text, own, i) => i >= 0 && i + pattern.length <= text.length && pattern.every((p, k) => p.has(text[i + k]) && (!p.exact || p.exact(own[i + k])));

/** @param {string} s */
const upperFirst = (s) => s.charAt(0).toUpperCase() + s.slice(1);
/**
 * `fix` with the capitals of the match. Inside a sentence, the capital of a German noun or of an acronym, as in "CLI tool", is not copied.
 * @param {string} old @param {string} fix @param {boolean} [inside] not at the start of the sentence @param {boolean} [german]
 */
function like(old, fix, inside = false, german = false) {
  const [word] = fix.split(' ');
  if (word !== word.toLowerCase() || fix === old.toLowerCase()) return fix;
  if (/\p{L}.*\p{L}/u.test(old) && old === old.toUpperCase()) return fix.toUpperCase();
  return /^\p{Lu}/u.test(old) && !(inside && (german || /^\p{Lu}{2,}(?!\p{L})/u.test(old))) ? upperFirst(fix) : fix;
}

/** What `letters` of a part does with the text, and the word of the match for `preserve`. @type {Record<'startupper' | 'startlower' | 'alllower' | 'allupper' | 'firstupper' | 'preserve', (text: string, old: string) => string>} */
const LETTERS = {
  startupper: upperFirst,
  startlower: (s) => s.charAt(0).toLowerCase() + s.slice(1),
  alllower: (s) => s.toLowerCase(),
  allupper: (s) => s.toUpperCase(),
  firstupper: (s) => upperFirst(s.toLowerCase()),
  preserve: (s, old) => like(old, s),
};

/** A replacement as a function of the words of the match. @param {Fix} fix @returns {(word: (n: number) => string) => string} */
function template(fix) {
  if (typeof fix === 'string') return () => fix;
  const parts = fix.map((part) => {
    if (typeof part === 'string') return () => part;
    const { n, find, put = '', letters } = part;
    const re = find === undefined ? undefined : new RegExp(latin(find), part.case ? 'gu' : 'giu');
    return (/** @type {(n: number) => string} */ word) => {
      const old = word(n);
      const text = re ? (part.case ? old : old.toLowerCase()).replace(re, put) : old;
      return letters ? LETTERS[letters](text, old) : text;
    };
  });
  return (word) => parts.map((part) => part(word)).join('');
}

/** Whether a replacement would change the letters of a name with a capital inside, such as "DoubleClick" to "double-click". It may lower its capitals, or be a name itself, such as "Node.js" for "NodeJS". @param {string} old @param {string} fix as the rule gives it */
const spoilsName = (old, fix) => /\p{Ll}\p{Lu}/u.test(old) && fix !== '' && fix === fix.toLowerCase() && fix !== old.toLowerCase();

/**
 * Whether words[first..last] belong to a name or title, such as "Frequently Asked Questions": three or more words in a row with a capital. Text in capitals is none.
 * shortcut: a name of two words, or one in small letters, still gets a replacement. Upgrade to a list of names if that does harm.
 * @param {import('./words.js').Word[]} words @param {number} first @param {number} last
 */
function inTitle(words, first, last) {
  // An article has its capital from the start of the sentence.
  const capital = (/** @type {number} */ i) => /^(?!(?:The|An?)$)\p{Lu}/u.test(words[i]?.text ?? '');
  let [from, to] = [first, first];
  while (capital(from - 1)) from--;
  while (capital(to)) to++;
  return /^\p{Lu}\p{Ll}/u.test(words[first].text) && to > last && to - from > 2;
}

const WORD = /^[\p{L}\p{N}\p{M}_]/u;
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
  // The rest of a contraction: "There is" in "There isn't". The right letters of a name fit there, as in "GitHub's".
  const sameLetters = words.slice(first, last + 1).map((w) => w.text).join(' ').toLowerCase() === fix.toLowerCase();
  if (after && !after.space && /^n?['’]\p{L}/iu.test(after.text) && !sameLetters) return false;
  // The dot of an abbreviation: "etc." inside a sentence.
  if (after?.text === '.' && !after.space && words.slice(last + 2).some((w) => isWord(w) || /^[,;:]$/.test(w.text))) return false;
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
 * The findings of one expression of the user in a line. It finds nothing that touches a link, an address or a path.
 * @param {import('./own.js').Own} own @param {RegExp} re @param {string} line @param {string} group its title @param {import('./words.js').Language} language @returns {Match[]}
 */
function ownMatches({ id, fix, message }, re, line, group, language) {
  const hits = [...line.matchAll(re)].filter(([old]) => old);
  if (!hits.length) return [];
  const words = sentences(line, language).flatMap((s) => s.words);
  return hits.flatMap((hit) => {
    const [old] = hit;
    const [offset, end] = [hit.index, hit.index + old.length];
    // The words that it touches. There are none if it has only spaces.
    const [first, last] = [words.findIndex((w) => w.end > offset), words.filter((w) => w.start < end).length - 1];
    const touches = first >= 0 && first <= last;
    if (touches && words.slice(first, last + 1).some(isLink)) return [];
    const value = fix.replace(/\$([1-9])/g, (sign, n) => (n < hit.length ? hit[n] ?? '' : sign));
    // It can match a part of a word. The whole word with the replacement decides.
    const whole = () => line.slice(words[first].start, offset) + value + line.slice(end, words[last].end);
    // Only spaces can take the place of spaces. For other text, that would be a deletion.
    const good = value && (value.trim() || !old.trim()) && value !== old && (!touches || safe(whole(), words, first, last, language));
    return [{ offset, length: old.length, message: message || messageOf(old, good ? value : undefined, group), replacements: good ? [{ value }] : [], rule: { id, category: { id: 'own', name: group } } }];
  });
}

/**
 * One finding per problem, in the order of the line: the patterns of the user first, then fixes before advice, then the longer, the earlier, and the first rule.
 * @param {Found[]} found @returns {Match[]}
 */
function resolve(found) {
  /** @type {Match[]} */
  const out = [];
  const isOwn = (/** @type {Match} */ m) => Number(m.rule.category.id === 'own');
  const sorted = found.sort(({ order: i, match: a }, { order: j, match: b }) => isOwn(b) - isOwn(a) || Number(b.replacements.length > 0) - Number(a.replacements.length > 0)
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
 *   own?: import('./own.js').Own[], limits?: Partial<import('./limits.js').Limits>, onRun?: (id: string | null) => void, onFail?: (id: string) => void }} options
 *   rules: only those that are on. own: the patterns of the user. groups: titles for the messages. limits: what the user changed.
 *   onRun: this expression of the user runs now, or null: it ended. onFail: this rule threw an error, and the engine does not use it again
 */
export function createEngine({ rules, own = [], groups, language, limits, onRun = () => {}, onFail = () => {} }) {
  const all = { ...FIRST, ...limits };
  /** Each rule stands under the words of its cheapest position, so a sentence without them never runs it. @type {Map<string, any[]>} */
  const index = new Map();
  /** The rules whose words are all expressions. @type {any[]} */
  const wild = [];
  /** The rules of `index` and `wild` that a word can start, so an expression runs once per different word. @type {Map<string, any[]>} */
  const known = new Map();
  /** @type {Set<object>} */
  const failed = new Set();
  /** The value of `fn`, or nothing if the rule threw an error, now or before. @template T @param {{ id: string }} rule @param {() => T[]} fn @returns {T[]} */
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
    offset: found.offset, length: found.length, message: found.message ?? rule.message, ...(found.whole && { shortMessage: 'whole' }), replacements: [],
    rule: { id: rule.id, category: { id: rule.group, name: groups[rule.group] } },
  } }))));

  /** @param {WordRule} rule @param {number} order */
  const add = (rule, order) => {
    const pattern = rule.pattern.map(keys);
    const costs = pattern.map((p) => (!(p instanceof Set) || p.has(START) ? Infinity : p.size + ([...p].some((w) => w.length < 4) ? 50 : 0)));
    const at = costs.indexOf(Math.min(...costs));
    const compiled = { rule, order, at, pattern, fix: rule.fix?.map(template), not: (rule.not ?? []).map((n) => n.map(keys)) };
    const words = pattern[at];
    if (!(words instanceof Set)) wild.push(compiled);
    else for (const word of words) index.set(word, [...(index.get(word) ?? []), compiled]);
    return [];
  };
  rules.forEach((rule, order) => 'pattern' in rule && attempt(rule, () => add(rule, order)));
  const lineRules = rules.flatMap((rule, order) => ('line' in rule ? attempt(rule, () => {
    const search = (/** @type {string} */ source) => new RegExp(latin(source), rule.case ? 'gu' : 'giu');
    return [{ rule, order, re: search(rule.line), not: (rule.not ?? []).map(search) }];
  }) : []));
  /** The expressions of the user. Each phrase becomes a word pattern. @type {{ own: import('./own.js').Own, order: number, re: RegExp }[]} */
  const expressions = own.filter((o) => !o.off && (o.language === 'any' || o.language === language)).flatMap((o, order) => attempt(o, () => {
    if (o.regex) return [{ own: o, order, re: expression(o.text) }];
    return add({ id: o.id, group: 'own', pattern: phrase(o.text, language), fix: [o.fix.trim()].filter(Boolean), message: o.message }, order);
  }));
  /** @param {string} word */
  const candidates = (word) => {
    if (!wild.length) return index.get(word) ?? [];
    let found = known.get(word);
    if (!found) known.set(word, found = [...(index.get(word) ?? []), ...wild.filter(({ pattern, at }) => pattern[at].has(word))]);
    return found;
  };

  /** @param {string} line @returns {Found[]} */
  const wordMatches = (line) => sentences(line, language).flatMap(({ start, words }) => {
    const own = [START, ...words.map((w) => w.key)];
    const text = own.map((word) => word.toLowerCase());
    return text.flatMap((word, i) => candidates(word).flatMap(({ rule, order, at, pattern, fix, not }) => attempt(rule, () => {
      const first = i - at;
      if (!fits(pattern, text, own, first)) return [];
      const last = first + pattern.length - 1;
      const excepted = not.some((/** @type {ReturnType<typeof keys>[]} */ n) => {
        for (let k = first - n.length + 1; k <= last; k++) if (fits(n, text, own, k)) return true;
        return false;
      });
      if (excepted) return [];
      // text[0] is the sentence start, so words[k - 1] is the word of text[k].
      const from = Math.max(first, 1) - 1;
      const offset = words[from].start;
      const { end } = words[last - 1];
      const old = line.slice(offset, end);
      const name = groups[rule.group];
      const inside = /[\p{L}\p{N}]/u.test(line.slice(start, offset));
      const wordAt = (/** @type {number} */ n) => words[first + n - 2]?.text ?? '';
      const fixes = [...new Set(/** @type {ReturnType<typeof template>[]} */ (fix ?? []).map((f) => f(wordAt)).filter((f) => !spoilsName(old, f)).map((f) => like(old, f, inside, language === 'de')))].filter((f) => f !== old);
      if (fix && !fixes.length && rule.group !== 'own') return [];
      // A replacement with a capital inside writes the letters of a name, as "GitHub" does.
      const fixed = language === 'en' && rule.group !== 'own' && inTitle(words, from, last - 1);
      const replacements = fixes.filter((f) => (!fixed || /\p{L}\p{Lu}/u.test(f) || f.toLowerCase() === old.toLowerCase()) && safe(f, words, from, last - 1, language)).map((value) => ({ value }));
      return [{ order, match: {
        offset, length: end - offset, message: (rule.group === 'own' ? rule.message : rule.message?.replace('{text}', () => old)) || messageOf(old, replacements[0]?.value, name), replacements,
        rule: { id: rule.id, category: { id: rule.group, name } },
      } }];
    })));
  });

  /** @param {string} line @returns {Found[]} */
  const lineMatches = (line) => lineRules.flatMap(({ rule, order, re, not }) => attempt(rule, () => {
    const hits = [...line.matchAll(re)];
    if (!hits.length) return [];
    // What a match must not touch, each as [start, end].
    const taken = [...sentences(line, language).flatMap((s) => s.words).filter(isLink).map((w) => [w.start, w.end]), ...not.flatMap((n) => [...line.matchAll(n)].map((m) => [m.index, m.index + m[0].length]))];
    return hits.filter(({ 0: old, index }) => !taken.some(([start, end]) => index < end && start < index + old.length)).map(({ 0: old, index }) => ({ order, match: {
      offset: index, length: old.length, message: rule.message?.replace('{text}', () => old) || messageOf(old, undefined, groups[rule.group]), replacements: [],
      rule: { id: rule.id, category: { id: rule.group, name: groups[rule.group] } },
    } }));
  }));

  return {
    /** The findings in each line. An expression of the user runs over all lines at once, so there are two calls of `onRun` for it. @param {string[]} texts */
    lines(texts) {
      /** @type {Found[][]} */
      const found = texts.map(() => []);
      if (texts.length) for (const { own: o, order, re } of expressions) {
        onRun(o.id);
        attempt(o, () => texts.map((line, i) => { for (const match of ownMatches(o, re, line, groups.own, language)) found[i].push({ order, match }); }));
        onRun(null);
      }
      return texts.map((line, i) => [...resolve([...found[i], ...wordMatches(line), ...lineMatches(line)]), ...runCode('line', line).map((f) => f.match)].sort((a, b) => a.offset - b.offset));
    },
    /** The findings of the rules that need the whole note. @param {import('./coderules/any.js').NoteLine[]} lines @returns {{ id: string, matches: Match[] }[]} */
    note(lines) {
      const found = runCode('note', lines);
      return lines.map(({ id }) => ({ id, matches: found.filter((f) => f.id === id).map((f) => f.match) })).filter((l) => l.matches.length);
    },
  };
}
