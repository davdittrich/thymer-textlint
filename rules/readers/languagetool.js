// @ts-check
// LanguageTool: the rules of its XML files that need only the text. It parses the files as data, and each rule must pass its own examples.
import { DOMParser } from '@xmldom/xmldom';
import { createEngine } from '../../src/engine.js';
import { latin, sentences } from '../../src/words.js';
import { expand } from './lists.js';

/** @typedef {import('@xmldom/xmldom').Element} Element */
/** @typedef {import('../../src/engine.js').Position} Position */
/** @typedef {import('../../src/engine.js').Test} Test */
/** @typedef {import('../../src/engine.js').Part} Part */
/** @typedef {import('../../src/engine.js').Fix} Fix */
/** @typedef {{ word: Test[], but: Test[], before: Test[], after: Test[] }} Tests */
/** What a rule becomes, without its ID. @typedef {Omit<import('./lists.js').SourceRule, 'from' | 'pattern' | 'not'> & { pattern?: Position[], not?: Position[][] }} Rule */

/** Why a rule has no form here. The coverage table shows it. */
class Reason extends Error {}
const [CLASSES, FORMS] = ['It needs word classes', 'Its replacement needs word forms'];
const FAILED = 'It fails an example of LanguageTool';
/** Replacements that write a wrong word, such as "K.-o.-ko-Tropfen" and "in termss off", and what stands for them. "corrected" in decisions.json names their entries. @type {[string, string][]} */
const CORRECTED = [
  [String.raw`regexp_match="K[Oo]\-"`, String.raw`regexp_match="(?i)KO-"`],
  [String.raw`<suggestion>\1 \2s \3</suggestion>`, String.raw`<suggestion>\1 terms of</suggestion>`],
  // These two replacements repeat the word after the marker: "Queen's Gambit Gambit".
  [String.raw`regexp_replace="'$1" /> \2</suggestion>`, String.raw`regexp_replace="'$1" /></suggestion>`],
  [`correction="Queen's Gambit"`, `correction="Queen's"`],
  ['<suggestion>in guten wie in schlechten Zeiten</suggestion>', String.raw`<suggestion>\1 guten wie in schlechten</suggestion>`],
  ['>[Ii]n Guten wie in Schlechten</regexp>', '>([Ii]n) Guten wie in Schlechten</regexp>'],
  ['correction="In guten wie in schlechten Zeiten"', 'correction="In guten wie in schlechten"'],
];

/** The attributes of each element that this reader knows. The build stops at any other. @type {Record<string, string>} */
const KNOWN = {
  category: 'id name type default tags',
  rulegroup: 'id name type default tags tone_tags min_prev_matches distance_tokens',
  rule: 'id name type default tags tone_tags is_goal_specific',
  pattern: 'case_sensitive raw_pos', antipattern: 'case_sensitive', marker: '', or: '', and: '', unify: '', phraseref: 'idref',
  token: 'regexp case_sensitive negate min max skip spacebefore postag postag_regexp inflected negate_pos chunk chunk_re',
  exception: 'regexp case_sensitive negate scope spacebefore postag postag_regexp inflected negate_pos',
  regexp: 'case_sensitive mark type', filter: 'class args',
  message: 'suppress_misspelled', suggestion: 'suppress_misspelled', short: '', url: '', example: 'correction type',
  match: 'no regexp_match regexp_replace case_conversion postag postag_regexp postag_replace include_skipped setpos',
};
/** The values that decide something. @type {Record<string, string>} */
const VALUES = {
  default: 'on off temp_off', regexp: 'yes no', case_sensitive: 'yes no', negate: 'yes no', negate_pos: 'yes no', inflected: 'yes no', spacebefore: 'yes no ignore', scope: 'current next previous', is_goal_specific: 'true false',
  suppress_misspelled: 'yes no', case_conversion: 'none startupper startlower alllower allupper firstupper preserve notashkeel',
};

/** @param {Element} e @returns {Element[]} */
const children = (e) => /** @type {Element[]} */ ([...e.childNodes].filter((n) => n.nodeType === 1));
/** @param {Element} e @param {string} name */
const named = (e, name) => children(e).filter((c) => c.tagName === name);
/** @param {Element} e @param {string} name */
const yes = (e, name) => e.getAttribute(name) === 'yes';
/** An attribute, or undefined without it. @param {Element} e @param {string} name */
const attribute = (e, name) => e.getAttribute(name) ?? undefined;
/** The text outside the elements inside. A word can stand before or after its exceptions. @param {Element} e */
const ownText = (e) => [...e.childNodes].filter((n) => n.nodeType === 3 || n.nodeType === 4).map((n) => n.textContent).join('').trim();

/** @param {Element} e */
function check(e) {
  if (KNOWN[e.tagName] === undefined) throw new Error(`the reader does not know <${e.tagName}> in LanguageTool`);
  for (const { name, value } of e.attributes) {
    if (!KNOWN[e.tagName].split(' ').includes(name) || (VALUES[name] && !VALUES[name].split(' ').includes(value))) throw new Error(`the reader does not know ${name}="${value}" of <${e.tagName}> in LanguageTool`);
  }
  children(e).forEach(check);
}

/** The document without the names of its header, such as "&weekdays;". @param {string} xml */
function documentOf(xml) {
  const start = xml.search(/<rules[\s>]/);
  const names = new Map([...xml.slice(0, start).matchAll(/<!ENTITY\s+(\S+)\s+(?:"([^"]*)"|'([^']*)')\s*>/g)].map(([, name, a, b]) => [name, a ?? b]));
  /** @param {string} text @returns {string} */
  const replaced = (text) => text.replace(/&([\w.-]+);/g, (sign, name) => (names.has(name) ? replaced(/** @type {string} */ (names.get(name))) : sign));
  const { documentElement } = new DOMParser({ onError: (level, message) => { if (level !== 'warning') throw new Error(message); } }).parseFromString(replaced(xml.slice(start)), 'text/xml');
  return /** @type {Element} */ (documentElement);
}

/** An escape, a set, or another sign of an expression. */
const SIGN = /\\[pP]\{[^}]*\}|\\.|\[(?:\\.|[^\\\]])*\]|[^]/gu;

/** The expression with both cases of each letter, for a flag "(?i)" where the rule format can only say that the case matters. @param {string} source */
const bothCases = (source) => source.replace(SIGN, (sign) => {
  const both = (/** @type {string} */ s) => [...new Set([s.toLowerCase(), s.toUpperCase()])].filter((t) => t.length === s.length).join('');
  if (/^\[[^\\]+$/.test(sign)) return sign.replace(/[^[\]^]+/, both);
  return /^\p{L}$/u.test(sign) && both(sign).length > 1 ? `[${both(sign)}]` : sign;
});

/** A replacement of Java for JavaScript: "\\." is a dot there, and "\\$" a dollar sign. @param {string} put */
const javaPut = (put) => put.replace(/\\(.)/g, (_, sign) => (sign === '$' ? '$$' : sign));

/** An expression of Java for JavaScript, or a reason if it cannot read it. @param {string} source */
function expression(source) {
  // JavaScript allows fewer escapes. In a set, "\-" must keep its sign.
  const plain = (/** @type {string} */ s, set = false) => s.replace(/\\([^])/gu, (escape, sign) => (/[\p{L}\p{N}\\^$.*+?()[\]{}|/]/u.test(sign) || (set && sign === '-') ? escape : sign));
  const out = source.replace(SIGN, (sign) => plain(sign, sign[0] === '['));
  try {
    // "&&" takes the common part of two sets in Java only.
    if (/&&|\(\?-?i\)/.test(out)) throw new SyntaxError();
    new RegExp(latin(out), 'u');
  } catch {
    throw new Reason('JavaScript cannot read its expression in the same way');
  }
  return out;
}

/** An expression of letters, groups, sets without a range, "|" and "?", so lists.js can expand it. */
const FINITE = /^(?:[^\\.*+{}^$?[\]]|\\[^\p{L}\p{N}]|\[[^\\\][^-]+\]|(?<=\()\?:|(?<![?(|])\?(?!\?))+$/u;
/** The most texts that a list may hold in place of its expression. */
const TEXTS = 300;
/** @param {string} source @returns {string[]} */
function textsOf(source) {
  try {
    const texts = FINITE.test(source) ? [...new Set(expand(source, TEXTS))] : [];
    return texts.length > TEXTS || texts.includes('') ? [] : texts;
  } catch (error) {
    if (error instanceof RangeError) return [];
    throw error;
  }
}

/**
 * What the word of a token or of an exception must be. An empty list: any word.
 * @param {Element} e @param {boolean} cased whether upper and lower case matter around it @returns {Test[]}
 */
function testsOf(e, cased) {
  if (named(e, 'match').length) throw new Reason('It repeats another word of its pattern');
  const text = ownText(e);
  const place = { SENT_START: /** @type {const} */ ('start'), SENT_END: /** @type {const} */ ('end') }[e.getAttribute('postag') ?? ''];
  if (place && !yes(e, 'postag_regexp') && !yes(e, 'negate_pos') && !text) return [{ at: place }];
  if (['postag', 'chunk', 'chunk_re'].some((name) => e.hasAttribute(name)) || yes(e, 'inflected')) throw new Reason(CLASSES);
  if (!text) return [];
  const [, flag, body] = /** @type {RegExpMatchArray} */ (text.match(/^(\(\?-?iu?\))?([^]*)$/));
  let exactly = e.hasAttribute('case_sensitive') ? yes(e, 'case_sensitive') : cased;
  if (!yes(e, 'regexp')) return exactly ? [{ is: [text] }] : [text.toLowerCase()];
  // LanguageTool also reads \p{Lu} with the case.
  if (flag) exactly = flag.startsWith('(?-');
  else if (/\\p\{L[ul]\}/.test(body)) exactly = true;
  // A flag in the middle. An exception for both cases only makes the rule quieter.
  const inside = e.tagName === 'exception' && /\(\?-?i\)/.test(body);
  const source = expression(inside ? body.replace(/\(\?-?i\)/g, '') : body);
  if (inside) exactly = false;
  const texts = textsOf(source);
  if (texts.length) return exactly ? [{ is: texts }] : [...new Set(texts.map((t) => t.toLowerCase()))];
  return [{ re: source, ...(exactly && { case: /** @type {const} */ (true) }) }];
}
/** The case setting that the exceptions of a token inherit. @param {Element} e @param {boolean} cased */
const casedIn = (e, cased) => (e.hasAttribute('case_sensitive') ? yes(e, 'case_sensitive') : cased);

/** @param {Element} e a token, or a list of them in <or> @param {boolean} cased @returns {Position} */
function position(e, cased) {
  /** @type {Tests} */
  const tests = { word: [], but: [], before: [], after: [] };
  /** @type {Exclude<Position, string>} */
  const more = {};
  if (e.tagName === 'or') {
    for (const token of children(e)) {
      if (yes(token, 'negate') || named(token, 'exception').length) throw new Reason('It has a negation or an exception inside <or>');
      const found = testsOf(token, cased);
      if (!found.length) throw new Reason('It has an empty word inside <or>');
      tests.word.push(...found);
    }
  } else {
    tests[yes(e, 'negate') ? 'but' : 'word'].push(...testsOf(e, cased));
    for (const exception of named(e, 'exception')) {
      if (yes(exception, 'negate')) throw new Reason('It has a negated exception');
      if (exception.hasAttribute('spacebefore')) throw new Reason('It has an exception about a space');
      const found = testsOf(exception, casedIn(e, cased));
      if (!found.length) throw new Reason('It has an empty exception');
      tests[/** @type {const} */ ({ next: 'after', previous: 'before' })[exception.getAttribute('scope') ?? ''] ?? 'but'].push(...found);
    }
    for (const [name, field] of /** @type {const} */ ([['min', 'min'], ['max', 'max'], ['skip', 'gap']])) if (e.getAttribute(name)) more[field] = Number(e.getAttribute(name));
    if (/yes|no/.test(e.getAttribute('spacebefore') ?? '')) more.space = yes(e, 'spacebefore');
  }
  const found = { ...Object.fromEntries(Object.entries(tests).filter(([, list]) => list.length)), ...more };
  const [only] = tests.word;
  // The compiler splits a text into words again, and "geht's" would become three positions.
  const word = typeof only === 'string' && sentences(only, null).flatMap((s) => s.words).length === 1;
  return word && tests.word.length === 1 && Object.keys(found).length === 1 ? only : found;
}

/** @param {Element} e a pattern or an exception @returns {{ positions: Position[], mark?: [number, number] }} */
function patternOf(e) {
  if (e.hasAttribute('raw_pos')) throw new Reason(CLASSES);
  const cased = yes(e, 'case_sensitive');
  /** @type {Position[]} */
  const positions = [];
  /** @type {[number, number] | undefined} */
  let mark;
  const walk = (/** @type {Element} */ parent) => children(parent).forEach((child) => {
    if (child.tagName === 'token' || child.tagName === 'or') positions.push(position(child, cased));
    else if (child.tagName === 'marker') {
      const start = positions.length + 1;
      walk(child);
      mark = [start, positions.length];
    } else if (child.tagName !== 'example') throw new Reason(`It uses <${child.tagName}>`);
  });
  walk(e);
  return { positions, mark: mark && (mark[0] > 1 || mark[1] < positions.length) ? mark : undefined };
}

/** The text of a message or a replacement. @param {Element} e @param {number} count the number of positions or bracket groups @param {0 | 1} first 0 is the whole match of an expression @returns {Fix} */
function partsOf(e, count, first) {
  if (yes(e, 'suppress_misspelled')) throw new Reason('It needs a spelling check for its replacement');
  /** @type {(string | Part)[]} */
  const parts = [];
  const add = (/** @type {string | Part} */ part) => {
    const last = parts.length - 1;
    if (typeof part === 'string' && typeof parts[last] === 'string') parts[last] += part;
    else if (part !== '') parts.push(part);
  };
  const place = (/** @type {string} */ n) => {
    if (Number(n) < first || Number(n) > count) throw new Reason(`It names position ${n}, and there are ${count}`);
    return { n: Number(n) };
  };
  for (const node of e.childNodes) {
    if (node.nodeType === 3 || node.nodeType === 4) (node.textContent ?? '').split(/\\(\d+)/).forEach((text, i) => add(i % 2 ? place(text) : text));
    if (node.nodeType !== 1) continue;
    const child = /** @type {Element} */ (node);
    if (child.tagName === 'match') {
      const [find, letters, text] = [attribute(child, 'regexp_match'), attribute(child, 'case_conversion'), (child.textContent ?? '').trim()];
      if (find && text) throw new Reason('It changes a fixed text with an expression');
      if (child.hasAttribute('postag')) throw new Reason(FORMS);
      if (child.hasAttribute('include_skipped')) throw new Reason('Its replacement needs the skipped words');
      if (letters === 'notashkeel') throw new Reason('It uses "notashkeel", which is only for Arabic');
      add({ ...place(child.getAttribute('no') ?? ''), ...(find && { find: find.startsWith('(?i)') ? bothCases(expression(find.slice(4))) : expression(find), put: javaPut(attribute(child, 'regexp_replace') ?? ''), case: true }), ...(text && { find: '^.+$', put: text, case: true }), ...(letters && letters !== 'none' && { letters: /** @type {Part['letters']} */ (letters) }) });
    } else if (child.tagName === 'suggestion') {
      const quoted = /["„“»«‚‘']$/.test(typeof parts.at(-1) === 'string' ? /** @type {string} */ (parts.at(-1)) : '');
      for (const part of [quoted ? '' : '"', partsOf(child, count, first), quoted ? '' : '"'].flat()) add(part);
    } else throw new Reason(`It uses <${child.tagName}> in a message`);
  }
  // A no-break space stays, because it is a part of a replacement such as "z. B."
  const joined = parts.map((part) => (typeof part === 'string' ? part.replace(/[ \t\r\n]+/g, ' ') : part));
  return joined.some((part) => typeof part !== 'string') ? joined : joined.join('');
}

/** A space outside brackets fits any number and kind of spaces. @param {string} source */
const wideSpaces = (source) => source.replace(/\\.|\[(?:\\.|[^\]])*\]| /gsu, (part) => (part === ' ' ? '(?:\\s+)' : part));

/** @param {Element} e a <rule> @param {Element[]} shared the exceptions of its group @returns {Rule} */
function ruleOf(e, shared) {
  const [filter] = named(e, 'filter');
  if (filter) throw new Reason('It uses <filter>, which is Java code');
  const [line, message] = ['regexp', 'message'].map((name) => named(e, name)[0]);
  const exceptions = [...shared, ...named(e, 'antipattern')];
  /** @type {Rule} */
  const rule = {};
  let count;
  if (line) {
    if (line.hasAttribute('mark')) throw new Reason('It marks a part of an expression');
    if (exceptions.length) throw new Reason('Its expression has an exception of words');
    const source = expression(ownText(line).replace(/^\(\?i\)/, ''));
    rule.line = line.getAttribute('type') === 'exact' ? source : wideSpaces(source);
    if (yes(line, 'case_sensitive')) rule.case = true;
    count = /** @type {RegExpExecArray} */ (new RegExp(`${rule.line}|`, 'u').exec('')).length - 1;
  } else {
    const { positions, mark } = patternOf(named(e, 'pattern')[0]);
    rule.pattern = positions;
    if (mark) rule.mark = mark;
    count = positions.length;
  }
  const first = line ? 0 : 1;
  if (exceptions.length) rule.not = exceptions.map((a) => patternOf(a).positions);
  const suggestions = [...message.getElementsByTagName('suggestion'), ...named(e, 'suggestion')];
  if (suggestions.length) rule.fix = suggestions.map((s) => partsOf(s, count, first));
  const text = partsOf(message, count, first);
  rule.message = typeof text === 'string' ? text.trim() : text;
  return { ...rule, explains: true };
}

/** Whether an <example> holds a mistake. @param {Element} e */
const isBad = (e) => e.hasAttribute('correction') || e.getAttribute('type') === 'triggers_error';

/** The correct example sentences of a file, also those of entries without a rule here. @param {string} xml */
export const correctExamples = (xml) => [...documentOf(xml).getElementsByTagName('example')].filter((e) => !isBad(e)).map((e) => e.textContent ?? '');

/** @param {Element} e an <example> with a mistake */
function badExample(e) {
  const text = e.textContent ?? '';
  const [marker] = named(e, 'marker');
  // LanguageTool only asks for some finding in such a text.
  if (!marker || e.getAttribute('type') === 'triggers_error') return { text };
  const nodes = [...e.childNodes];
  const start = nodes.slice(0, nodes.indexOf(marker)).filter((n) => n.nodeType !== 8).map((n) => n.textContent).join('').length;
  const fixes = (e.getAttribute('correction') ?? '').split('|').filter(Boolean);
  return { text, start, end: start + (marker.textContent ?? '').length, ...(fixes.length && { fixes }) };
}

/** Whether a rule finds each mistake in its examples, at the same place and with one of the replacements, and nothing in correct text. @param {Rule} rule @param {import('./lists.js').Examples} examples @param {'en' | 'de'} language */
export function passes(rule, { bad, good = [] }, language) {
  const engine = createEngine({ rules: [/** @type {any} */ ({ id: 'x', group: 'x', ...rule })], groups: {}, language });
  const [wrong, right] = [bad.map(({ text }) => text), good].map((texts) => engine.lines(texts));
  return right.every((found) => !found.length)
    && wrong.every((found, i) => found.some(({ offset, length, replacements }) => (bad[i].start === undefined || (offset === bad[i].start && offset + length === bad[i].end))
      && (!bad[i].fixes || replacements.some(({ value }) => bad[i].fixes?.includes(value)))));
}

/** Whether LanguageTool has it off at first. It can stand on the category, the group or the rule. @param {Element} e */
const quiet = (e) => /off$/.test(e.getAttribute('default') ?? '') || e.getAttribute('is_goal_specific') === 'true' || (e.getAttribute('tags') ?? '').split(/\s+/).includes('picky');

/** @param {Record<string, string>} files @param {{ name: string, language?: string }} source @returns {import('./lists.js').Read} */
export function read(files, { name, language }) {
  const spoken = /** @type {'en' | 'de'} */ (language);
  /** @type {Required<import('./lists.js').Read>} */
  const out = { entries: [], rules: [], examples: {} };
  for (const [path, source] of Object.entries(files)) {
    const xml = CORRECTED.reduce((text, [wrong, right]) => text.replace(wrong, () => right), source);
    const list = path.replace(/^.*\/|\.xml$/g, '');
    for (const category of named(documentOf(xml), 'category')) {
      check(category);
      for (const item of children(category)) {
        const group = item.tagName === 'rulegroup' ? item : undefined;
        (group ? named(group, 'rule') : [item]).forEach((e, i) => {
          const entry = `${attribute(e, 'id') ?? attribute(item, 'id')}.${i + 1}`;
          const id = `${name}:${list}:${entry}`;
          try {
            if (group?.hasAttribute('min_prev_matches') || group?.hasAttribute('distance_tokens')) throw new Reason('It counts its matches in the whole text');
            const rule = ruleOf(e, group ? named(group, 'antipattern') : []);
            const examples = { bad: named(e, 'example').filter(isBad).map(badExample), good: named(e, 'example').filter((x) => !isBad(x)).map((x) => x.textContent ?? '') };
            if (!passes(rule, examples, spoken)) throw new Reason(FAILED);
            const on = ![category, group, e].some((part) => part && quiet(part));
            out.entries.push({ id });
            out.rules.push({ from: [id], id: `lt.${language}.${entry}`, ...rule, on, ...(on && { lt: true }) });
            if (examples.bad.length) out.examples[id] = examples;
          } catch (error) {
            if (!(error instanceof Reason)) throw error;
            out.entries.push({ id, reason: error.message });
          }
        });
      }
    }
  }
  return out;
}
