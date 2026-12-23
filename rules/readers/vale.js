// @ts-check
// The rule files of all Vale packages. Each one is a YAML file, and its name is the list.
import { basename } from 'node:path';
import { parse } from 'yaml';
import { advice, exact, exceptions as otherNames, expand, fixes, SO, START } from './lists.js';

/** @typedef {Omit<import('./lists.js').SourceRule, 'from'>} Rule */
/** @typedef {{ extends: string, message: string, scope?: string | string[], ignorecase?: boolean, nonword?: boolean, raw?: string[], tokens?: string[], swap?: Record<string, string>, tests?: { input: string, want: string }[], exceptions?: string[], 'exceptions+'?: string[] }} File */

const { raw } = String;
/** All keys of the seven packages. */
const KEYS = new Set(`action alpha append code condition description dicpath dictionaries either exceptions exceptions+ extends filters first formula grade ignore ignorecase
indicators level link match matchcase max message metrics nonword raw scope second swap tests token tokens`.split(/\s+/));
/** The types that need more than words. @type {Record<string, string>} */
const REASONS = { sequence: 'Needs word classes', spelling: 'Is a spelling check with a dictionary', script: 'Is a program' };
/** The types that src/coderules/ has. rules/manual/ names their files. */
const CODE = ['conditional', 'capitalization', 'occurrence', 'repetition', 'consistency', 'metric', 'readability'];
const MARKUP = 'Reads markup that the text of a note does not have';
/** These scopes hold only markup. The scope "raw" holds the whole text with its markup. */
const MARKUP_SCOPES = ['alt', 'link', 'table.header', 'raw & doc(pre)'];
/** These files read links, addresses and source code. The engine drops each match in an address. */
const MARKUP_LISTS = ['ConflictMarkers', 'GitLinks', 'Link', 'MappedPages', 'MenuArrowsBold', 'MergeConflictMarkers', 'PDFLinks', 'SessionId', 'UserReplacedValues'];
const MAX_PHRASES = 20;

const BARE_METAL = 'clusters? compute configuration controls? environments? equipment events? hardware hosts? infrastructure installations? installers? instances? machines? media nodes? provisioning servers? systems? workers? networks?'.split(' ');
const STRAIGHT = 'Use a straight mark in place of "{text}".';

/** Expressions that find something else in a line of a note, and those that a pattern says better. @type {Record<string, Rule>} */
const EXPRESSIONS = {
  // Two of them join patterns of write-good.
  [raw`(?<=[.;?!]\s)(?:[.-]?\s*)so\b`]: SO,
  '^So(?! that)': SO,
  [raw`(?:^[^\w]*|[;-]\s)There\b\s(is|are)\b`]: { pattern: [START, 'there', { word: ['is', 'are'] }] },
  [raw`(?:^[^\w]*|[;-]\s)This\b\s(is|are)\b`]: { pattern: [START, 'this', { word: ['is', 'are'] }] },
  // The source fits "al" and "il", and means "I'll".
  [raw`[\w][ll]`]: { line: raw`\b\w+['’]ll\b` },
  // The replacement repeats a word of the text.
  [raw`it is incumbent (?:up)?on (\w+) to`]: { pattern: ['it is incumbent', { word: ['upon', 'on'] }, { word: [{ re: raw`[\p{L}\p{N}_-]+` }] }, 'to'], fix: [[{ n: 5 }, ' must']] },
  [`bare metal( ${BARE_METAL.join('| ')})`]: { pattern: ['bare metal', { word: [{ re: BARE_METAL.join('|') }] }], fix: [['bare-metal ', { n: 3 }]] },
  [raw`[\x{2018}\x{2019}]`]: { line: raw`[\u{2018}\u{2019}]`, message: STRAIGHT },
  [raw`[\x{201C}\x{201D}\x{201F}\x{2033}\x{2036}]`]: { line: raw`[\u{201C}\u{201D}\u{201F}\u{2033}\u{2036}]`, message: STRAIGHT },
  // An extension is an address for the engine, and only a word pattern can fit one.
  [raw`\b[Aa]n?\s+${'`'}?\.[A-Za-z0-9]{1,5}${'`'}?\s+files?\b`]: { pattern: [{ word: ['a', 'an'] }, { word: [{ re: raw`\.[a-z0-9]{1,5}` }] }, { word: ['file', 'files'] }] },
  // A note has no "**" around a label.
  [raw`\b(?:[Cc]lick|[Tt]ap|[Pp]ress|[Ss]elect) the (?:\*\*[^*\n]+\*\*|"[^"\n]+") button`]: { line: raw`\b(?:click|tap|press|select) the "[^"]+" button` },
  // The mark belongs to its whole word, and the space after it does not.
  [raw`\w!(?:\s|$)`]: { line: raw`\w+!(?=\s|$)` },
  [raw`\w+!(?:\s|$)`]: { line: raw`\w+!(?=\s|$)` },
  [raw`\w\?(?:\s|$)`]: { line: raw`\w+\?(?=\s|$)` },
  // Each decade, and not only those of two centuries.
  [raw`\b\d+s\b(?<!\b(?:19|20)\d\ds\b)`]: { line: raw`\b\d+s\b(?<!\b\d{3}0s\b)`, case: true },
  // The same expression as in proselint, so a row of dots is none.
  [raw`\.\.\.`]: { line: raw`(?<!\.)\.{3}(?!\.)` },
};

/** Expressions whose form does not work here, and some with a mistake. What stands for them, in the same form. @type {Record<string, string>} */
const SAME = {
  // These two need seconds for a long word.
  '([A-Z]+[a-z]+[A-Z]+){1,}': '[A-Z]+[a-z]+(?:[A-Z]{2,}[a-z]+)*[A-Z]+',
  '([A-Z]+[A-Z]+[a-z]+){1,}': '(?:[A-Z]{2,}[a-z]+)+',
  // The source fits "doorma" and "doorme".
  'door(?:m[ae]|wom[ae]n)': 'door(?:m[ae]n|wom[ae]n)',
  [raw`\b(?:eg|e\.g\.)(?=[\s,;]|$)`]: raw`(?:eg|e\.g\.)`,
  [raw`\b(?:ie|i\.e\.)(?=[\s,;]|$)`]: raw`(?:ie|i\.e\.)`,
  [raw`\b(?:eg|e\.g\.)[\s,]`]: raw`(?:eg|e\.g\.)`,
  [raw`\b(?:ie|i\.e\.)[\s,]`]: raw`(?:ie|i\.e\.)`,
  [raw`\b(?:viz\.)[\s,]`]: raw`viz\.`,
  [raw`\b(?:ergo)[\s,]`]: 'ergo',
  [raw`\bOauth2\.0\b|\bOAuth ?2\b(?!\.0)|\bOauth\b(?! ?2)`]: raw`(?:OAuth2\.0|OAuth ?2|OAuth)(?!\.0| 2)`,
  // The source looks for a backslash here.
  [raw`vb\\s*6`]: 'vb ?6',
  [raw`play\\s*stations?`]: 'play ?stations?',
  [raw`visual[ -]*basic\\s*6`]: 'visual[ -]?basic ?6',
  'Faq|faq|F.A.Q': raw`Faq|faq|F\.A\.Q`,
  '(?<= )for instance(?=,)': 'for instance',
  [raw`\b(NVidia|N-Vidia|Nvidia|nVIDIA|nvidia[^\/])\b`]: 'NVidia|N-Vidia|Nvidia|nVIDIA|nvidia',
  [raw`[\.]+apk`]: raw`\.apk`,
};

/** "HAS-SHA1" is a mistake in the source. @type {Record<string, string>} */
const VALUES = { SHA1: 'SHA-1|HMAC-SHA1' };

/** The parts of an expression between the "|" that stand in no bracket. @param {string} source */
function alternatives(source) {
  let depth = 0;
  const parts = [''];
  for (const [sign] of source.matchAll(/\\.|\[(?:\\.|[^\]])*\]|./gsu)) {
    if (sign === '(') depth++;
    if (sign === ')') depth--;
    if (sign === '|' && !depth) parts.push('');
    else parts[parts.length - 1] += sign;
  }
  return parts;
}

/** The texts of a lookaround. A hyphen or a dot alone needs none, because the engine takes "x-box" and "x.box" as one word. @param {string} [source] */
const beside = (source) => (source ? alternatives(source).filter((part) => /[\p{L}\p{N}] ?|^, $/u.test(part)).flatMap((part) => expand(part)) : []);

/**
 * All texts that an expression fits, with what must not stand beside them, or undefined if it fits more than a few.
 * @param {string} source @returns {{ phrase: string, not: string[] }[] | undefined}
 */
function phrasesOf(source) {
  // "x(?! y)(?! z)" is "x(?! y| z)".
  const plain = source.replace(/(\(\?!(?:[^()]|\([^()]*\))*)\)\(\?!/g, '$1|').replace(/\[\\s,\]$/, '').replaceAll('\\b', '').replace(/\\s\+?/g, ' ').replace(/(\]| )\*/g, '$1?').replaceAll('\\/', '/');
  const parts = (/\(\?<?!/.test(plain) ? alternatives(plain) : [plain]).map((part) => {
    const [, before, words, after, dot] = /** @type {RegExpExecArray} */ (/^(?:\(\?<!([^()]*)\))?(.*?)(?:\(\?!(.*)\)|(\(\?=\\\.\)))?$/.exec(part));
    // Letters, a set without a range, a group, "|" and "?".
    if (!/^(?:[\p{L}\p{N}_ '’/&,;:>|)-]|\\[-.()]|\[-?[^\]\\^-]+-?\]|\((?!\?)|\(\?:|(?<!^)\?)+$/u.test(words) || /\\[a-zA-Z]/.test(`${before}${after}`)) return undefined;
    const phrases = [...new Set(expand(words))].map((phrase) => phrase.trim().replace(/ +/g, ' ') + (dot ? '.' : ''));
    return phrases.map((phrase) => ({ phrase, not: [...beside(before).map((text) => text + phrase), ...beside(after).map((text) => phrase + text)] }));
  });
  const found = parts.flatMap((part) => part ?? []);
  return parts.includes(undefined) || found.length > MAX_PHRASES ? undefined : found;
}

/** The endings of the words of a phrase that show its form: "reboots" is no "restart". @param {string} phrase */
const endings = (phrase) => phrase.split(/[ -]/).map((word) => /(?:(?<!b)ed|ing)$/.exec(word)?.[0] ?? (/(?:[^aisu'’]s|men|menus)$/.test(word) ? 's' : '')).filter(Boolean).sort().join();

/** A phrase as a pattern. "soft-copy" beside "soft copy" is a list with one word, because both would get the same ID. @param {string} phrase @param {string[]} phrases @param {boolean | undefined} ignorecase */
function patternOf(phrase, phrases, ignorecase) {
  if (!ignorecase) return exact(phrase);
  const twin = phrase.includes('-') && phrases.some((other) => other !== phrase && other.replaceAll('-', ' ') === phrase.replaceAll('-', ' '));
  return twin ? phrase.split(' ').map((word) => (word.includes('-') ? { word: [word] } : word)) : phrase;
}

/** @param {string} key @param {string} value @param {boolean} [ignorecase] @param {boolean} [nonword] @returns {Rule[]} */
function pair(key, value, ignorecase, nonword) {
  if (EXPRESSIONS[key]) return [EXPRESSIONS[key]];
  const found = phrasesOf(SAME[key] ?? key);
  const values = (VALUES[key] ?? value).split('|');
  if (!found) return [{ ...line(nonword ? key : raw`\b(?:${key})\b`, ignorecase), message: advice(values.join('" or "')) }];
  // "That is how it is." has no short form at its end. Microsoft says so for a full stop, and Google does not say it.
  const clipped = /'(?:s|re|ve)$/.test(value);
  const phrases = found.map(({ phrase }) => phrase);
  return found.map(({ phrase, not: around }) => {
    const not = clipped ? [...'.,;:!?)'].map((sign) => phrase + sign) : around;
    const texts = values.map((text) => text.replace(/\(s\)$/, endings(phrase) === 's' ? 's' : '') + (phrase.endsWith('.') && key.endsWith('(?=\\.)') ? '.' : ''));
    // In a list for people, "remove" is an instruction. Here it is a word.
    const fix = texts.flatMap((text) => (text === 'remove' ? [text] : fixes([text]) ?? [])).filter((text) => phrases.length === 1 || endings(text) === endings(phrase));
    return { pattern: patternOf(phrase, phrases, ignorecase), not: [...not, ...otherNames(phrase)], ...(fix.length && { fix }), message: advice(texts.join('" or "')) };
  });
}

/** @param {string} source @param {boolean | undefined} ignorecase @returns {Rule} */
function line(source, ignorecase) {
  // JavaScript knows "(?i:" only since 2024. Such an expression has no other capital, so all of it runs in any case.
  const any = ignorecase || source.includes('(?i:');
  // With the flag "u", JavaScript refuses "\!" and writes "\x{201C}" with a "u".
  return { line: source.replaceAll('(?i:', '(?:').replace(/\\([!&"'])/g, '$1').replaceAll('\\x{', '\\u{'), ...(!any && /(?<!\\)\p{L}/u.test(source) && { case: true }) };
}

/** What a file reports. @param {string} path @param {File} file @param {Record<string, File>} parents by name, as in "Std.Grammar.PassiveVoice" @returns {{ entries: string[], reason?: string, rules?: Rule[] }[]} */
function checks(path, file, parents) {
  const list = basename(path, '.yml');
  if (path.includes('AsciiDoc/')) return [{ entries: [list], reason: 'Reads AsciiDoc markup' }];
  for (const key of Object.keys(file)) if (!KEYS.has(key)) throw new Error(`${list} has an unknown key "${key}"`);
  const parent = parents[file.extends];
  // The entries of the parent do not count: such a file is one entry.
  if (parent) return [{ entries: [list], rules: checks(path, { ...parent, ...file, extends: parent.extends, exceptions: [...(file.exceptions ?? parent.exceptions ?? []), ...(file['exceptions+'] ?? [])] }, {}).flatMap(({ rules = [] }) => rules) }];
  const { extends: type, scope, ignorecase, nonword, raw: before = [], tokens = [], swap, exceptions = [] } = file;
  const all = [...before, ...tokens, ...Object.keys(swap ?? {})];
  const entries = all.length && !['sequence', 'repetition'].includes(type) ? all : [list];
  const reason = REASONS[type] ?? (MARKUP_SCOPES.includes(String(scope)) || MARKUP_LISTS.includes(list) ? MARKUP : undefined);
  if (reason) return entries.map((entry) => ({ entries: [entry], reason }));
  if (CODE.includes(type) || scope === 'heading') return entries.map((entry) => ({ entries: [entry] }));
  if (type === 'substitution') return Object.entries(swap ?? {}).map(([key, value]) => ({ entries: [key], rules: pair(key, String(value), ignorecase, nonword) }))
    // Such a value is a sentence for the user.
    .map(({ entries: [key], rules }) => ({ entries: [key], rules: file.message === '%s' ? rules.map(({ fix, ...rule }) => ({ ...rule, message: String(swap?.[key]).replace(/'$/, '') })) : rules }));
  if (type !== 'existence') throw new Error(`${list} has an unknown type "${type}"`);
  // A message about the word list of the company says nothing more than the engine.
  const message = file.message.includes('A-Z word list') ? {} : { message: file.message.replace(/'?%s'?/, '"{text}"') };
  const own = EXPRESSIONS[entries[0]];
  if (before.length) return own ? [{ entries, rules: [{ ...own, ...message }] }] : [{ entries, rules: [{ ...line(before.join('') + (tokens.length ? (nonword ? `(?:${tokens.join('|')})` : raw`\b(?:${tokens.join('|')})\b`) : ''), ignorecase), ...message }] }];
  return tokens.map((entry) => {
    // "^" is the start of the scope, and a line has several sentences.
    const token = scope === 'sentence' ? entry.replace(/^\^/, raw`(?<=^|[.!?]\s)`) : SAME[entry] ?? entry;
    if (scope === 'raw' && !EXPRESSIONS[token] && /<|&\w+;|\\\[|\\\*\\\*/.test(token)) return { entries: [entry], reason: MARKUP };
    if (EXPRESSIONS[token]) return { entries: [entry], rules: [{ ...EXPRESSIONS[token], ...message }] };
    // With "nonword", Vale does not read the exceptions.
    if (nonword) return { entries: [entry], rules: [{ ...line(token, ignorecase), ...message }] };
    const found = phrasesOf(token);
    // An exception with ".*" would reach back to the start of the line.
    const not = exceptions.length ? { not: [raw`\b(?:${exceptions.join('|').replaceAll('.*', raw`\w*`)})\b`] } : {};
    if (!found) return { entries: [entry], rules: [{ ...line(raw`\b(?:${token})\b`, ignorecase), ...not, ...message }] };
    return { entries: [entry], rules: found.map(({ phrase, not: around }) => {
      const not = [...around, ...exceptions.map(exact), ...(ignorecase ? otherNames(phrase) : [])];
      return { pattern: patternOf(phrase, found.map((item) => item.phrase), ignorecase), ...(not.length && { not }), ...message };
    }) };
  });
}

/**
 * The examples of each entry with a rule. A test names only the place of a finding, so the entry is the one that fits there.
 * @param {string[]} entries @param {File} file @returns {[string, import('./lists.js').Examples][]}
 */
function examplesOf(entries, { tests = [] }) {
  if (!tests.length) return [];
  const lines = (/** @type {string} */ text) => text.split('\n');
  const bad = tests.flatMap(({ input, want }) => lines(want).filter(Boolean).map((place) => {
    const [row, column] = place.split(':').map(Number);
    return { text: lines(input)[row - 1], start: column - 1 };
  }));
  // A note has no links of Markdown.
  const good = tests.filter(({ want }) => !want).flatMap(({ input }) => lines(input).filter((text) => text && !text.includes('](')));
  return entries.flatMap((entry) => {
    const re = new RegExp(`(?:${String(line(entry, true).line).replace(/^\^/, '')})`, 'iuy');
    const own = bad.filter(({ text, start }) => { re.lastIndex = start; return re.test(text); });
    return own.length ? [[entry, { bad: own, good }]] : [];
  });
}

/** @param {Record<string, string>} files path -> text @param {{ name: string }} source @returns {import('./lists.js').Read} */
export function read(files, { name }) {
  const all = Object.entries(files).map(([path, text]) => /** @type {[string, File]} */ ([path, parse(text)]));
  const inStd = (/** @type {string} */ path) => path.startsWith('Std/');
  const parents = Object.fromEntries(all.filter(([path]) => inStd(path)).map(([path, file]) => [path.slice(0, -'.yml'.length).replaceAll('/', '.'), file]));
  const found = all.filter(([path]) => !inStd(path)).flatMap(([path, file]) => {
    const list = basename(path, '.yml');
    return checks(path, file, parents).map(({ entries, ...rest }) => ({ ids: entries.map((entry) => `${name}:${list}:${entry}`), ...rest, examples: rest.rules ? examplesOf(entries, file).map(([entry, given]) => [`${name}:${list}:${entry}`, given]) : [] }));
  });
  const examples = Object.fromEntries(found.flatMap((item) => item.examples));
  return {
    entries: found.flatMap(({ ids, reason }) => ids.map((id) => ({ id, ...(reason && { reason }) }))),
    rules: found.flatMap(({ ids, rules = [] }) => rules.map((rule) => ({ from: ids, ...rule, ...(Array.isArray(rule.not) && !rule.not.length ? { not: undefined } : {}) }))),
    ...(Object.keys(examples).length && { examples }),
  };
}
