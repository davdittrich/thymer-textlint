// @ts-check
// Lines in, matches out. The matches have the form of a LanguageTool answer, so LT's code can read them.
import * as any from './coderules/any.js';
import * as de from './coderules/de.js';
import * as en from './coderules/en.js';
import * as slop from './coderules/slop.js';
import * as slopless from './coderules/slopless.js';
import { FIRST } from './limits.js';
import { expression, phrase } from './own.js';
import { SEGMENT_MARK } from 'thymer-languagetool/src/text.js';
import { composed, hyphens, isLink, latin, sentences } from './words.js';

/** @typedef {string | { at: 'start' | 'end' } | { re: string, case?: true } | { is: string[] }} Test a word in any case, the start of the sentence, its last word, an expression for the whole word, or words with exactly these letters. case: upper and lower case matter */
/** @typedef {string | { word?: Test[], but?: Test[], before?: Test[], after?: Test[], min?: number, max?: number, gap?: number, space?: boolean }} Position word: one of these tests must fit, and without it each word does. but, before, after: none may fit the word, the one before it, or one after it up to the next position.
 * min, max: how often it may occur, and -1 is 99. gap: how many other words may follow, and -1 is up to the end of the sentence. space: whether a space comes before the word */
/** @typedef {{ n: number, find?: string, put?: string, case?: true, letters?: keyof typeof LETTERS }} Part the word of position n, counted from 1. find, put: all hits of an expression become another text, and without `case` the word is in lower case first */
/** @typedef {string | (string | Part)[]} Fix a text, or the parts of one */
/** @typedef {{ id: string, group: string, pattern: Position[], not?: Position[][], mark?: [number, number], fix?: Fix[], first?: true, message?: Fix }} WordRule mark: the first and the last position to mark and replace. fix: the replacements, and an empty one deletes the match. first: the replacements after the first one only follow from it, so a bulk action can take the first. message: `{text}` in it is the match */
/** @typedef {{ id: string, group: string, code: string, scope: 'line' | 'note', message: string }} CodeRule code: the name of a function in src/coderules/ */
/** @typedef {{ id: string, group: string, line: string, case?: true, not?: string[], fix?: Fix[], message?: Fix }} LineRule In a part, n is a bracket group. line: an expression that searches anywhere in the line, in any case. case: upper and lower case matter. not: a match that touches a hit of one of these gives no finding */
/** @typedef {WordRule | LineRule | CodeRule} Rule */
/** @typedef {{ offset: number, length: number, message: string, shortMessage?: string, replacements: { value: string }[],
 *   rule: { id: string, category: { id: string, name: string } } }} Match */

/** order: the place of the rule in its list. @typedef {{ order: number, match: Match }} Found */

/** @type {Record<string, (...args: any[]) => (import('./coderules/any.js').Found & { id?: string })[]>} */
const CODE = { ...any, ...en, ...de, ...slop, ...slopless };

/** The sentence start as a word of the index. No word of a note holds a line break. */
const START = '\n';
/** A sentence for the patterns. Its start is text[0], so words[i - 1] is the word of text[i]. text: in lower case. own: with its letters. @typedef {{ words: import('./words.js').Word[], text: string[], own: string[] }} Sentence */

/** What fits a list of tests: a set of keys, or a test if it has an expression.
 * exact: a second test for the word with its own letters, if the list has `is` or `case`. start, end: the sentence start and the last word fit.
 * @param {Test[]} tests @returns {(Set<string> | { has(key: string): boolean }) & { exact?: (word: string) => boolean, start?: boolean, end?: boolean, any?: boolean }} */
function keys(tests) {
  const words = new Set(tests.flatMap((t) => (typeof t === 'string' ? t.toLowerCase() : [])));
  const all = tests.flatMap((t) => (typeof t === 'object' && 're' in t ? new RegExp(`^(?:${latin(t.re)})$`, 'iu') : []));
  const base = all.length ? { has: (/** @type {string} */ key) => words.has(key) || all.some((re) => re.test(key)) } : words;
  const at = (/** @type {'start' | 'end'} */ place) => tests.some((t) => typeof t === 'object' && 'at' in t && t.at === place);
  // An expression for each word says nothing for the index.
  Object.assign(base, { start: at('start'), end: at('end'), any: tests.some((t) => typeof t === 'object' && 're' in t && /^\.[*+]$/.test(t.re)) });
  const is = tests.flatMap((t) => (typeof t === 'object' && 'is' in t ? t.is : []));
  const cased = tests.flatMap((t) => (typeof t === 'object' && 're' in t && t.case ? new RegExp(`^(?:${latin(t.re)})$`, 'u') : []));
  if (!is.length && !cased.length) return base;
  const others = keys(tests.filter((t) => typeof t === 'string' || !('is' in t || ('re' in t && t.case))));
  is.forEach((word) => words.add(word.toLowerCase()));
  return Object.assign(base, { exact: (/** @type {string} */ word) => is.includes(word) || cased.some((re) => re.test(word)) || others.has(word.toLowerCase()) });
}

/** @param {Position} position */
function readPosition(position) {
  const { word, but, before, after, min = 1, max = Math.max(1, min), gap = 0, space } = typeof position === 'string' ? { word: [position] } : position;
  const [words, no, noBefore, noAfter] = [word, but, before, after].map((tests) => tests && keys(tests));
  return { word: words, but: no, before: noBefore, after: noAfter, min, max: max === -1 ? 99 : max, gap: gap === -1 ? Infinity : gap, space };
}
/** @typedef {ReturnType<typeof readPosition>} Read */
/** Whether a position is always one word, right before the next one. @param {Read} p */
const single = (p) => p.min === 1 && p.max === 1 && !p.gap;

/** @param {ReturnType<typeof keys>} test @param {Sentence} s @param {number} i */
const hits = (test, { text, own }, i) => Boolean(i ? (test.end && i === text.length - 1) || (test.has(text[i]) && (!test.exact || test.exact(own[i]))) : test.start);
/** @param {Read} p @param {Sentence} s @param {number} i */
function fits(p, s, i) {
  if (!i) return Boolean(p.word?.start);
  const word = s.words[i - 1];
  return word.text !== SEGMENT_MARK && (p.space ?? word.space) === word.space && (!p.word || hits(p.word, s, i)) && !(p.but && hits(p.but, s, i)) && !(p.before && hits(p.before, s, i - 1));
}

/**
 * Where a match of the positions from number k on ends if it starts at i, or -1. The longest form of a position comes first.
 * places: gets the first and the last word of each position, or null if it is absent. failed: where the rest does not fit. That does not depend on the start of the match.
 * @param {Read[]} pattern @param {Sentence} s @param {number} i @param {([number, number] | null)[]} places @param {Set<number>} failed @returns {number}
 */
function match(pattern, s, i, places, failed, k = 0) {
  if (k === pattern.length) return i;
  const [p, size] = [pattern[k], s.text.length];
  if (failed.has(k * size + i)) return -1;
  let n = 0;
  while (n < p.max && i + n < size && fits(p, s, i + n)) n++;
  for (let count = n; count >= p.min; count--) {
    places[k] = count ? [i, i + count - 1] : null;
    const gap = count && k + 1 < pattern.length ? p.gap : 0;
    for (let next = i + count; next <= i + count + gap && next <= size; next++) {
      // As in LanguageTool, this also holds for the word that fits the next position.
      if (count && p.after && next < size && hits(p.after, s, next)) break;
      const end = match(pattern, s, next, places, failed, k + 1);
      if (end >= 0) return end;
    }
  }
  if (failed !== NONE) failed.add(k * size + i);
  return -1;
}

/** The memory of a pattern of single words, which needs none. @type {Set<number>} */
const NONE = new Set();
/** @param {Read[]} pattern @returns {Set<number>} */
const memoryFor = (pattern) => (pattern.every(single) ? NONE : new Set());

/** For each word, the furthest end of an exception that starts there or before it. @param {Read[][]} not @param {Sentence} s */
function exceptions(not, s) {
  const ends = s.text.map(() => -1);
  for (const pattern of not) {
    const failed = memoryFor(pattern);
    ends.forEach((end, i) => { ends[i] = Math.max(end, match(pattern, s, i, [], failed)); });
  }
  ends.forEach((end, i) => { ends[i] = Math.max(end, ends[i - 1] ?? -1); });
  return ends;
}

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
  // An absent word takes one space beside it with it, so "it \2 makes" gives no double space.
  return (word) => {
    let [out, absent] = ['', false];
    parts.forEach((part, i) => {
      const text = part(word);
      out += absent && (!out || out.endsWith(' ')) ? text.replace(/^ /, '') : text;
      absent = typeof fix[i] === 'object' && !word(fix[i].n);
    });
    return absent ? out.replace(/ $/, '') : out;
  };
}

/** The message of a rule if it has parts. @param {{ message?: Fix }} rule */
const partsOf = ({ message }) => (Array.isArray(message) ? template(message) : undefined);
/** A message without parts. @param {{ message?: Fix }} rule @param {string} old */
const textOf = ({ message }, old) => (typeof message === 'string' ? message.replace('{text}', () => old) : undefined);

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
const isWordOrLink = (w) => Boolean(w && (WORD.test(w.text) || isLink(w)));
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

/** After these, "very" means "the same", as in "our very life". */
const VERY_SAME = /^(?:the|this|that|my|your|his|her|its|our|their)$/i;

/** Verb forms after which "must" cannot stand: "do", "to", a negation or a modal verb. */
const NO_MUST = /^(?:do|does|did|to|not|n['’]t|can|cannot|could|may|might|must|shall|should|will|would|['’](?:ll|d))$/i;
/** Quantity words that cannot stand after "a". After "an" they stay, because LanguageTool wants "enough" for "an abundance". */
const QUANTITY = /^(?:least|most|fewest|greatest|largest|smallest|many|enough|plenty)\b/i;

/** Adverbs that the sources replace with "or", "but" or "so". Such a conjunction fits only at the start of its clause: "It consequently failed" is not "It so failed". */
const LINKS = /^(?:alternatively|consequently|in view of the above|on the contrary|on the other hand)$/i;

/**
 * Whether words[first..last] start a clause.
 * @param {import('./words.js').Word[]} words @param {number} first @param {number} last
 */
function startsClause(words, first, last) {
  const [before, after] = [words[first - 1], words[last + 1]];
  if (isWordOrLink(before)) return /^and$/i.test(before.text) && /^(?:consequently|in)$/i.test(words[first].text);
  return isWordOrLink(after) || (after?.text === ',' && before?.text !== ',');
}

/**
 * Whether the sentence stays whole without words[first..last].
 * @param {import('./words.js').Word[]} words @param {number} first @param {number} last
 */
function droppable(words, first, last) {
  const [before, after] = [words[first - 1], words[last + 1]].map((w) => w?.text ?? '');
  const text = words.slice(first, last + 1).map((w) => w.text).join(' ');
  if (!ADVERB.test(text) || JOINS.test(after) || HOLDS_BEFORE.test(after) || HOLDS_AFTER.test(before)) return false;
  if (text.toLowerCase() === 'very' && VERY_SAME.test(before)) return false;
  // "very, very good"
  if (before === ',' && words[first - 2]?.text.toLowerCase() === text.toLowerCase()) return false;
  return isWordOrLink(words[last + 1]) || (isWordOrLink(words[first - 1]) && !JOINS.test(before) && !/^[,;:]$/.test(after));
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
  if (after?.text === '.' && !after.space && words.slice(last + 2).some((w) => isWordOrLink(w) || /^[,;:)]$/.test(w.text))) return false;
  // "src/interface" can be a path. "and/or" is none, so the finding stays.
  if ((before?.text === '/' && !words[first].space) || (after?.text === '/' && !after.space)) return false;
  if (!fix && !droppable(words, first, last)) return false;
  // "help ameliorate" to "help help". A word that stood twice before the fix is no reason.
  const parts = fix.toLowerCase().split(' ');
  const repeats = (/** @type {import('./words.js').Word | undefined} */ beside, /** @type {number} */ edge, /** @type {string | undefined} */ part) => {
    const word = beside && isWordOrLink(beside) && beside.text.toLowerCase();
    return Boolean(word) && word === part && word !== words[edge].text.toLowerCase();
  };
  if (repeats(before, first, parts[0]) || repeats(after, last, parts.at(-1))) return false;
  if (language !== 'en') return true;
  if (/^(?:or|but|so)$/i.test(fix) && LINKS.test(words.slice(first, last + 1).map((w) => w.text).join(' ')) && !startsClause(words, first, last)) return false;
  if (/^must\b/i.test(fix) && NO_MUST.test(before?.text ?? '')) return false;
  let article = first - 1;
  while (/^["“'‘([]$/.test(words[article]?.text)) article--;
  if (!/^an?$/i.test(words[article]?.text)) return true;
  if (/^a$/i.test(words[article].text) && QUANTITY.test(fix)) return false;
  const word = words.slice(last + 1).find(isWordOrLink);
  const next = fix || (word && !isLink(word) && word.text);
  return Boolean(next) && VOWEL.test(words[first].text) === VOWEL.test(/** @type {string} */ (next));
}

/** The numbers of the first and the last word that a part of the line touches. There are none if it has only spaces. @param {import('./words.js').Word[]} words @param {number} offset @param {number} end */
function touched(words, offset, end) {
  const [first, last] = [words.findIndex((w) => w.end > offset), words.filter((w) => w.start < end).length - 1];
  return first >= 0 && first <= last ? [first, last] : undefined;
}

/**
 * Whether `value` can replace a part of the line. The part can be inside a word, so the whole word with the replacement decides.
 * @param {string} value @param {string} line @param {import('./words.js').Word[]} words @param {number} offset @param {number} end @param {import('./words.js').Language} language
 */
function safeInLine(value, line, words, offset, end, language) {
  const place = touched(words, offset, end);
  if (!place) return true;
  const [first, last] = place;
  return safe(line.slice(words[first].start, offset) + value + line.slice(end, words[last].end), words, first, last, language);
}

/**
 * The mark of a finding whose first replacement a bulk action may take: the rule has no other text for it, or the others only follow from it.
 * A text that did not fit is still a choice, and a deletion that did not fit is none.
 * @param {string[]} texts all replacements of the rule @param {{ value: string }[]} fit those that fit @param {true} [first]
 */
const usual = (texts, [one, ...others], first) => (one && (first ? one.value === texts[0] : !others.length && texts.every((t) => !t || t === one.value)) ? { shortMessage: 'first' } : {});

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
    const place = touched(words, offset, end);
    if (place && words.slice(place[0], place[1] + 1).some(isLink)) return [];
    const value = fix.replace(/\$([1-9])/g, (sign, n) => (n < hit.length ? hit[n] ?? '' : sign));
    // Only spaces can take the place of spaces. For other text, that would be a deletion.
    const sound = value && (value.trim() || !old.trim()) && value !== old;
    const good = sound && safeInLine(value, line, words, offset, end, language);
    return [{ offset, length: old.length, message: message || messageOf(old, good ? value : undefined, group, sound ? value : undefined), replacements: good ? [{ value }] : [], ...(good && { shortMessage: 'first' }), rule: { id, category: { id: 'own', name: group } } }];
  });
}

/** Moves a finding from the composed form of a line to its place in the text of the note. @param {ReturnType<typeof composed>} form @returns {(match: Match) => Match} */
const inText = (form) => (match) => (form ? { ...match, offset: form.at[match.offset], length: form.at[match.offset + match.length] - form.at[match.offset] } : match);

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

/** @param {string} old @param {string | undefined} fix the first replacement @param {string} group its title @param {string} [unsafe] a replacement that a click cannot make, because the words around must change too */
function messageOf(old, fix, group, unsafe) {
  if (fix === undefined && unsafe) return `Consider "${unsafe}" instead of "${old}".`;
  if (fix === undefined) return unsafe === '' ? `Consider the sentence without "${old}".` : `${group}: consider another word for "${old}".`;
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
    const pattern = rule.pattern.map(readPosition);
    // A list of words is the best place in the index, then an expression. A rule without both runs on each sentence.
    const costs = pattern.map(({ word, min }) => (!word || min < 1 || word.start || word.end || word.any ? Infinity
      : word instanceof Set ? word.size + ([...word].some((w) => w.length < 4) ? 50 : 0) : Number.MAX_VALUE));
    const best = Math.min(...costs);
    const at = costs.indexOf(best);
    const { word } = pattern[at];
    // How far the word of the index is from the start of the match. Unknown: the rule tries each word of the sentence.
    const before = best < Infinity && pattern.slice(0, at).every(single) ? at : undefined;
    const compiled = { rule, order, word, before, pattern, simple: pattern.every(single), fix: rule.fix?.map(template), message: partsOf(rule), not: (rule.not ?? []).map((n) => n.map(readPosition)) };
    if (best < Infinity && !(word instanceof Set)) wild.push(compiled);
    else for (const key of best < Infinity ? /** @type {Set<string>} */ (word) : [START]) index.set(key, [...(index.get(key) ?? []), compiled]);
    return [];
  };
  rules.forEach((rule, order) => 'pattern' in rule && attempt(rule, () => add(rule, order)));
  const lineRules = rules.flatMap((rule, order) => ('line' in rule ? attempt(rule, () => {
    const search = (/** @type {string} */ source) => new RegExp(latin(source), rule.case ? 'gu' : 'giu');
    return [{ rule, order, re: search(rule.line), fix: rule.fix?.map(template), message: partsOf(rule), not: (rule.not ?? []).map(search) }];
  }) : []));
  /**
   * The line rules in sets with one expression that tells if any of them can match. It is about ten times faster than one after the other, and most lines have no match.
   * In a joined expression, groups have other numbers, so a rule that names a group is alone.
   */
  const lineSets = [...lineRules.reduce((sets, item) => {
    const key = /\\[1-9k]|\(\?<[^=!]/.test(item.re.source) ? item : item.re.flags;
    return sets.set(key, [...(sets.get(key) ?? []), item]);
  }, /** @type {Map<unknown, typeof lineRules>} */ (new Map())).values()].map((set) => ({ set, any: new RegExp(set.map(({ re }) => `(?:${re.source})`).join('|'), set[0].re.flags.replace('g', '')) }));
  /** The expressions of the user. Each phrase becomes a word pattern. @type {{ own: import('./own.js').Own, order: number, re: RegExp }[]} */
  const expressions = own.filter((o) => !o.off && (o.language === 'any' || o.language === language)).flatMap((o, order) => attempt(o, () => {
    if (o.regex) return [{ own: o, order, re: expression(o.text) }];
    return add({ id: o.id, group: 'own', pattern: phrase(o.text, language), fix: [o.fix.trim()].filter(Boolean), message: o.message }, order);
  }));
  /** @param {string} word */
  const candidates = (word) => {
    if (!wild.length) return index.get(word) ?? [];
    let found = known.get(word);
    if (!found) known.set(word, found = [...(index.get(word) ?? []), ...wild.filter((rule) => rule.word.has(word))]);
    return found;
  };

  /** @param {string} line @returns {Found[]} */
  const wordMatches = (line) => sentences(line, language).flatMap(({ start, words }) => {
    const own = [START, ...words.map((w) => w.key)];
    const text = own.map((word) => word.toLowerCase());
    const sentence = { words, text, own };
    /** next: where a rule can start again after a match. @type {Map<any, { next: number, failed: Set<number>, ends?: number[] }>} */
    const states = new Map();
    const stateOf = (/** @type {any} */ rule) => {
      let state = states.get(rule);
      if (!state) states.set(rule, state = { next: 0, failed: new Set() });
      return state;
    };
    /** The match of a rule that starts at a word. @returns {Found[]} @param {any} compiled @param {number} first */
    const matchAt = (compiled, first) => {
      const { rule, order, pattern, fix, message, not, simple } = compiled;
      if (first < 0 || first < (states.get(compiled)?.next ?? 0)) return [];
      /** @type {([number, number] | null)[]} */
      const places = [];
      const last = match(pattern, sentence, first, places, simple ? NONE : stateOf(compiled).failed) - 1;
      if (last < first) return [];
      const state = stateOf(compiled);
      if (not.length && (state.ends ??= exceptions(not, sentence))[last] > first) return [];
      const marked = rule.mark ? places.slice(rule.mark[0] - 1, rule.mark[1]).flatMap((place) => place ?? []) : [first, last];
      if (!marked.length) return [];
      state.next = last + 1;
      const [from, to] = [Math.max(marked[0], 1) - 1, Math.max(/** @type {number} */ (marked.at(-1)), 1) - 1];
      const offset = words[from].start;
      const { end } = words[to];
      const old = line.slice(offset, end);
      const name = groups[rule.group];
      const inside = /[\p{L}\p{N}]/u.test(line.slice(start, offset));
      const wordAt = (/** @type {number} */ n) => {
        const place = places[n - 1];
        return place ? words.slice(Math.max(place[0] - 1, 0), place[1]).map((w, i) => (i && w.space ? ' ' : '') + w.text).join('') : '';
      };
      const texts = /** @type {ReturnType<typeof template>[]} */ (fix ?? []).map((f) => f(wordAt));
      const formed = (/** @type {string[]} */ list) => [...new Set(list.map((f) => like(old, f, inside, language === 'de')))].filter((f) => f !== old);
      const fixes = formed(texts.filter((f) => !spoilsName(old, f)));
      if (fix && !fixes.length && rule.group !== 'own') return [];
      // A replacement with a capital inside writes the letters of a name, as "GitHub" does.
      const fixed = language === 'en' && rule.group !== 'own' && inTitle(words, from, to);
      const replacements = fixes.filter((f) => (!fixed || /\p{L}\p{Lu}/u.test(f) || f.toLowerCase() === old.toLowerCase()) && safe(f, words, from, to, language)).map((value) => ({ value }));
      return [{ order, match: {
        offset, length: end - offset, message: message?.(wordAt) || (rule.group === 'own' ? rule.message : textOf(rule, old)) || messageOf(old, replacements[0]?.value, name, fixes[0]), replacements,
        ...usual(formed(texts), replacements, rule.first),
        rule: { id: rule.id, category: { id: rule.group, name } },
      } }];
    };
    const tried = new Set();
    return text.flatMap((word, i) => candidates(word).flatMap((compiled) => attempt(compiled.rule, () => {
      if (compiled.before !== undefined) return matchAt(compiled, i - compiled.before);
      if (tried.has(compiled)) return [];
      tried.add(compiled);
      return text.flatMap((_, first) => matchAt(compiled, first));
    })));
  });

  /** @param {string} line @returns {Found[]} */
  const lineMatches = (line) => lineSets.flatMap(({ set, any }) => (any.test(line) ? set : [])).flatMap(({ rule, order, re, fix, message, not }) => attempt(rule, () => {
    const hits = [...line.matchAll(re)].filter(([old]) => old);
    if (!hits.length) return [];
    const parts = sentences(line, language);
    const words = parts.flatMap((s) => s.words);
    // What a match must not touch, each as [start, end].
    const taken = [...words.filter(isLink).map((w) => [w.start, w.end]), ...not.flatMap((n) => [...line.matchAll(n)].map((m) => [m.index, m.index + m[0].length]))];
    return hits.filter(({ 0: old, index }) => !taken.some(([start, end]) => index < end && start < index + old.length)).flatMap((hit) => {
      const { 0: old, index } = hit;
      const group = (/** @type {number} */ n) => hit[n] ?? '';
      const inside = /[\p{L}\p{N}]/u.test(line.slice(parts.filter((s) => s.start <= index).at(-1)?.start, index));
      const fixes = [...new Set((fix ?? []).map((f) => like(old, f(group), inside, language === 'de')))].filter((f) => f !== old);
      if (fix && !fixes.length) return [];
      const replacements = fixes.filter((f) => safeInLine(f, line, words, index, index + old.length, language)).map((value) => ({ value }));
      return [{ order, match: {
        offset: index, length: old.length, message: message?.(group) || textOf(rule, old) || messageOf(old, replacements[0]?.value, groups[rule.group], fixes[0]), replacements, ...usual(fixes, replacements),
        rule: { id: rule.id, category: { id: rule.group, name: groups[rule.group] } },
      } }];
    });
  }));

  return {
    /** The findings in each line. An expression of the user runs over all lines at once, so there are two calls of `onRun` for it. @param {string[]} texts */
    lines(texts) {
      const forms = texts.map(composed);
      texts = texts.map((text, i) => forms[i]?.text ?? text);
      /** @type {Found[][]} */
      const found = texts.map(() => []);
      if (texts.length) for (const { own: o, order, re } of expressions) {
        onRun(o.id);
        attempt(o, () => texts.map((line, i) => { for (const match of ownMatches(o, re, line, groups.own, language)) found[i].push({ order, match }); }));
        onRun(null);
      }
      // An expression of the user sees the hyphens of the note. The other rules know only "-".
      return texts.map(hyphens).map((line, i) => [...resolve([...found[i], ...wordMatches(line), ...lineMatches(line)]), ...runCode('line', line).map((f) => f.match)].sort((a, b) => a.offset - b.offset).map(inText(forms[i])));
    },
    /** The findings of the rules that need the whole note. @param {import('./coderules/any.js').NoteLine[]} lines @returns {{ id: string, matches: Match[] }[]} */
    note(lines) {
      const forms = lines.map(({ text }) => (text === null ? null : composed(text)));
      const found = runCode('note', lines.map((line, i) => {
        const at = forms[i]?.at;
        const place = (/** @type {number} */ n) => (at ? at.findIndex((old) => old >= n) : n);
        return { ...line, text: line.text === null ? null : hyphens(forms[i]?.text ?? line.text), bold: at ? line.bold.map(([start, end]) => /** @type {[number, number]} */ ([place(start), place(end)])) : line.bold };
      }));
      return lines.map(({ id }, i) => ({ id, matches: found.filter((f) => f.id === id).map((f) => inText(forms[i])(f.match)) })).filter((l) => l.matches.length);
    },
  };
}
