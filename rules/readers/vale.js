// @ts-check
// The rule files of all Vale packages. Each one is a YAML file, and its name is the list.
import { basename } from 'node:path';
import { parse } from 'yaml';
import { advice, exact, exceptions as otherNames, expand, fixes } from './lists.js';

/** @typedef {Omit<import('./lists.js').SourceRule, 'from'>} Rule */
/** @typedef {{ extends: string, message: string, scope?: string | string[], ignorecase?: boolean, nonword?: boolean, raw?: string[], tokens?: string[], swap?: Record<string, string>, exceptions?: string[] }} File */

const { raw } = String;
/** All keys of the seven packages. */
const KEYS = new Set(`action alpha append code condition description dicpath dictionaries either exceptions exceptions+ extends filters first formula grade ignore ignorecase
indicators level link match matchcase max message metrics nonword raw scope second swap tests token tokens`.split(/\s+/));
/** The types that need more than words. @type {Record<string, string>} */
const REASONS = { sequence: 'Needs word classes', spelling: 'Is a spelling check with a dictionary', script: 'Is a program' };
/** The types that src/coderules/ has. rules/manual/ names their files. */
const CODE = ['conditional', 'capitalization', 'occurrence'];
const MARKUP = 'Reads markup that the text of a note does not have';
/** These scopes hold only markup. The scope "raw" holds the whole text with its markup. */
const MARKUP_SCOPES = ['alt', 'link', 'table.header', 'raw & doc(pre)'];
const MAX_PHRASES = 20;

/** Expressions that find something else in a line of a note. @type {Record<string, Rule>} */
const EXPRESSIONS = {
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

/** Keys whose form no phrase has, and two with a mistake. What stands for them here, in the same form. @type {Record<string, string>} */
const KEYS_AS_PHRASES = {
  // The source fits "doorma" and "doorme".
  'door(?:m[ae]|wom[ae]n)': 'door(?:m[ae]n|wom[ae]n)',
  [raw`\b(?:eg|e\.g\.)(?=[\s,;]|$)`]: raw`(?:eg|e\.g\.)`,
  [raw`\b(?:ie|i\.e\.)(?=[\s,;]|$)`]: raw`(?:ie|i\.e\.)`,
  [raw`\b(?:eg|e\.g\.)[\s,]`]: raw`(?:eg|e\.g\.)`,
  [raw`\b(?:ie|i\.e\.)[\s,]`]: raw`(?:ie|i\.e\.)`,
  [raw`\b(?:viz\.)[\s,]`]: raw`viz\.`,
  [raw`\b(?:ergo)[\s,]`]: 'ergo',
  [raw`\bOauth2\.0\b|\bOAuth ?2\b(?!\.0)|\bOauth\b(?! ?2)`]: raw`(?:OAuth2\.0|OAuth ?2|OAuth)(?!\.0| 2)`,
  [raw`[\.]+apk`]: raw`\.apk`,
};

/** "HAS-SHA1" is a mistake in the source. @type {Record<string, string>} */
const VALUES = { SHA1: 'SHA-1|HMAC-SHA1' };

/**
 * All texts that an expression fits, with what must not stand beside them, or undefined if it fits more than a few.
 * @param {string} source @returns {{ phrases: string[], not: string[] } | undefined}
 */
function phrasesOf(source) {
  const [, before, words, after, dot] = /** @type {RegExpExecArray} */ (/^(?:\(\?<!([^()]*)\))?(.*?)(?:\(\?!(.*)\)|(\(\?=\\\.\)))?$/.exec(source.replaceAll('\\b', '')));
  // Letters, a set without a range, a group, "|" and "?".
  if (!/^(?:[\p{L}\p{N} '’/&,;:>|)-]|\\[-.()]|\[-?[^\]\\^-]+\]|\((?!\?)|\(\?:|(?<!^)\?)+$/u.test(words)) return undefined;
  const phrases = [...new Set(expand(words))].map((phrase) => phrase.trim().replace(/ +/g, ' ') + (dot ? '.' : ''));
  if (phrases.length > MAX_PHRASES) return undefined;
  return { phrases, not: phrases.flatMap((phrase) => [...(before ? expand(before).map((text) => text + phrase) : []), ...(after ? expand(after).map((text) => phrase + text) : [])]) };
}

/** The endings of the words of a phrase that show its form: "reboots" is no "restart". @param {string} phrase */
const endings = (phrase) => phrase.split(/[ -]/).map((word) => /(?:(?<!b)ed|ing)$/.exec(word)?.[0] ?? (/(?:[^aisu'’]s|men|menus)$/.test(word) ? 's' : '')).filter(Boolean).sort().join();

/** A phrase as a pattern. "soft-copy" beside "soft copy" is a list with one word, because both would get the same ID. @param {string} phrase @param {string[]} phrases @param {boolean | undefined} ignorecase */
function patternOf(phrase, phrases, ignorecase) {
  if (!ignorecase) return exact(phrase);
  const twin = phrase.includes('-') && phrases.some((other) => other !== phrase && other.replaceAll('-', ' ') === phrase.replaceAll('-', ' '));
  return twin ? phrase.split(' ').map((word) => (word.includes('-') ? { word: [word] } : word)) : phrase;
}

/** @param {string} key @param {string} value @param {string} list @param {boolean | undefined} ignorecase @returns {Rule[]} */
function pair(key, value, list, ignorecase) {
  const found = phrasesOf(KEYS_AS_PHRASES[key] ?? key);
  if (!found) throw new Error(`${list} has a pair with an unknown form: ${key}`);
  // "That is how it is." has no short form at its end. Microsoft says so for a full stop, and Google does not say it.
  const clipped = /'(?:s|re|ve)$/.test(value);
  return found.phrases.map((phrase) => {
    const not = clipped ? [...'.,;:!?)'].map((sign) => phrase + sign) : found.not.filter((text) => text.includes(phrase));
    const texts = (VALUES[key] ?? value).split('|').map((text) => text.replace(/\(s\)$/, endings(phrase) === 's' ? 's' : '') + (phrase.endsWith('.') && key.endsWith('(?=\\.)') ? '.' : ''));
    // In a list for people, "remove" is an instruction. Here it is a word.
    const fix = texts.flatMap((text) => (text === 'remove' ? [text] : fixes([text]) ?? [])).filter((text) => found.phrases.length === 1 || endings(text) === endings(phrase));
    return { pattern: patternOf(phrase, found.phrases, ignorecase), not: [...not, ...otherNames(phrase)], ...(fix.length && { fix }), message: advice(texts.join('" or "')) };
  });
}

/** @param {string} source @param {boolean | undefined} ignorecase @returns {Rule} */
function line(source, ignorecase) {
  // JavaScript knows "(?i:" only since 2024. Such an expression has no other capital, so all of it runs in any case.
  const any = ignorecase || source.includes('(?i:');
  return { line: source.replaceAll('(?i:', '(?:'), ...(!any && /(?<!\\)\p{L}/u.test(source) && { case: true }) };
}

/** What a file reports. @param {string} list @param {File} file @returns {{ entries: string[], reason?: string, rules?: Rule[] }[]} */
function checks(list, file) {
  for (const key of Object.keys(file)) if (!KEYS.has(key)) throw new Error(`${list} has an unknown key "${key}"`);
  const { extends: type, scope, ignorecase, nonword, raw: before = [], tokens = [], swap, exceptions = [] } = file;
  const all = [...before, ...tokens, ...Object.keys(swap ?? {})];
  const entries = all.length ? all : [list];
  const reason = REASONS[type] ?? (MARKUP_SCOPES.includes(String(scope)) ? MARKUP : undefined);
  if (reason) return entries.map((entry) => ({ entries: [entry], reason }));
  if (CODE.includes(type) || scope === 'heading') return entries.map((entry) => ({ entries: [entry] }));
  if (type === 'substitution') return Object.entries(swap ?? {}).map(([key, value]) => ({ entries: [key], rules: pair(key, String(value), list, ignorecase) }));
  if (type !== 'existence') throw new Error(`${list} has an unknown type "${type}"`);
  // A message about the word list of the company says nothing more than the engine.
  const message = file.message.includes('A-Z word list') ? {} : { message: file.message.replace(/'?%s'?/, '"{text}"') };
  if (before.length) return [{ entries, rules: [{ ...line(before.join('') + (tokens.length ? (nonword ? `(?:${tokens.join('|')})` : raw`\b(?:${tokens.join('|')})\b`) : ''), ignorecase), ...message }] }];
  return tokens.map((token) => {
    if (scope === 'raw' && !EXPRESSIONS[token] && /<|\\\[|\\\*\\\*/.test(token)) return { entries: [token], reason: MARKUP };
    if (EXPRESSIONS[token]) return { entries: [token], rules: [{ ...EXPRESSIONS[token], ...message }] };
    // With "nonword", Vale does not read the exceptions.
    if (nonword) return { entries: [token], rules: [{ ...line(token, ignorecase), ...message }] };
    const found = phrasesOf(token);
    if (!found && exceptions.length) throw new Error(`${list} has "exceptions" beside an expression`);
    if (!found) return { entries: [token], rules: [{ ...line(raw`\b(?:${token})\b`, ignorecase), ...message }] };
    return { entries: [token], rules: found.phrases.map((phrase) => {
      const not = [...found.not, ...exceptions.map(exact), ...(ignorecase ? otherNames(phrase) : [])];
      return { pattern: patternOf(phrase, found.phrases, ignorecase), ...(not.length && { not }), ...message };
    }) };
  });
}

/** @param {Record<string, string>} files path -> text @param {{ name: string }} source @returns {import('./lists.js').Read} */
export function read(files, { name }) {
  const found = Object.entries(files).flatMap(([path, text]) => {
    const list = basename(path, '.yml');
    return checks(list, parse(text)).map(({ entries, ...rest }) => ({ ids: entries.map((entry) => `${name}:${list}:${entry}`), ...rest }));
  });
  return {
    entries: found.flatMap(({ ids, reason }) => ids.map((id) => ({ id, ...(reason && { reason }) }))),
    rules: found.flatMap(({ ids, rules = [] }) => rules.map((rule) => ({ from: ids, ...rule, ...(Array.isArray(rule.not) && !rule.not.length ? { not: undefined } : {}) }))),
  };
}
