// @ts-check
// What a word and a sentence end are. The compiler and the engine both use it, so a pattern and a note have the same words.
import { SEGMENT_MARK } from 'thymer-languagetool/src/text.js';

/** @typedef {'en' | 'de' | null} Language null: undecided */
/** @typedef {{ text: string, key: string, start: number, end: number, space: boolean, address?: true }} Word `key` is the text for comparisons. address: an address or a path */

const W = '\\p{L}\\p{N}\\p{M}_';
const PATH = `-${W}.\\\\@+~%`;
/** What makes a run of path signs an address or a path, if it has a letter. One slash is not enough, because of "and/or", and one letter before and after a dot neither, because of "e.g.". */
const SIGNS = [
  `[${W}+.-]+://`, // https://...
  `[${PATH}/]*(?:[${W}]{2}\\.|[${W}]\\.(?=[${W}]{2})|[@\\\\])[${W}]`, // interface.js, example.com, name@example.com, C:\notes
  `[${PATH}]*/[${PATH}]*/`, // src/old/interface
  `[.~]{0,2}/[${W}]|\\.[${W}]{2}`, // /usr, ./src, ~/notes, .env
];
/** An address or a path in plain text. Brackets belong to it only in pairs, and a mark of the sentence at its end does not. */
const ADDRESS = `(?<![${PATH}/])(?=[${PATH}/]*\\p{L})(?=${SIGNS.join('|')})`
  + `(?:[${PATH}/?#&=;,:!$*|]|['’](?!(?:s|re|ll|ve|d|m|t)?(?![${W}]))|\\([^\\s()<>"]*\\)|\\[[^\\s[\\]<>"]*\\]|\\{[^\\s{}<>"]*\\})+(?<![.,;:!?*|])`;
const LINK = new RegExp(`${SEGMENT_MARK}|${ADDRESS}`, 'gu');
const WORD = `[${W}]+(?:[-‑][${W}]+)*|[^\\s]`;
const TOKEN = new RegExp(`${SEGMENT_MARK}|(${ADDRESS})|${WORD}`, 'gu');
const PLAIN = new RegExp(WORD, 'gu');
/** Each link, address and path has one of these signs. A text without them, as most lines are, needs no search for them, which takes most of the time of a check. */
const LINKED = new RegExp(`[/@\\\\]|\\.[${W}]`, 'u');
const SENTENCE_END = /[.!?…]+["“”»')\]]*\s+(?=[\p{Lu}"„“«([\d])/gu;
const EN = 'e\\.g|i\\.e|vs|cf|Dr|Mr|Mrs|Ms|Prof|St|No|Fig|approx';
const DE = 'z\\.\\s?B|d\\.\\s?h|u\\.\\s?a|z|d|u|o|i|bzw|ca|ggf|evtl|inkl|vgl|Dr|Prof|Nr|Str|Hr|Fr|St|Abs|Art|Mio|Mrd|\\d{1,2}';
/** A dot after these ends no sentence. A single capital is an initial, and in German a number with a dot is an ordinal. */
const abbreviation = (/** @type {string} */ list) => new RegExp(`(?:^|[\\s(])(?:${list}|\\p{Lu})\\.$`, 'u');
const NO_END = { en: abbreviation(EN), de: abbreviation(DE), both: abbreviation(`${EN}|${DE}`) };

/**
 * English contractions split as in LanguageTool: do + n't, it + 's.
 * @param {Word[]} words
 */
function splitContractions(words) {
  /** @type {Word[]} */
  const out = [];
  for (let i = 0; i < words.length; i++) {
    const [a, mark, c] = words.slice(i, i + 3);
    const joined = c && mark.key === "'" && !mark.space && !c.space && /\p{L}$/u.test(a.text);
    const not = joined && /^t$/i.test(c.text) && /.n$/i.test(a.text);
    if (!not && !(joined && /^(?:s|m|re|ll|ve|d)$/i.test(c.text))) {
      out.push(a);
      continue;
    }
    const cut = a.text.length - (not ? 1 : 0);
    const [head, tail] = [a.text.slice(0, cut), a.text.slice(cut)];
    out.push(
      { ...a, text: head, key: head, end: a.start + cut },
      { text: tail + mark.text + c.text, key: tail + mark.key + c.key, start: a.start + cut, end: c.end, space: false },
    );
    i += 2;
  }
  return out;
}

/**
 * The sentences of a line. `start` and `end` of a word count in the line.
 * @param {string} text @param {Language} language
 * @returns {{ start: number, words: Word[] }[]}
 */
export function sentences(text, language) {
  const noEnd = NO_END[language ?? 'both'];
  const starts = [0];
  const token = LINKED.test(text) ? TOKEN : PLAIN;
  for (const { 0: found, index } of text.matchAll(SENTENCE_END)) {
    if (!noEnd.test(text.slice(Math.max(/** @type {number} */ (starts.at(-1)), index - 8), index + 1))) starts.push(index + found.length);
  }
  return starts.map((start, i) => {
    /** @type {Word[]} */
    const words = [];
    for (const { 0: word, 1: address, index } of text.slice(start, starts[i + 1]).matchAll(token)) {
      const at = start + index;
      words.push({ text: word, key: word === '’' ? "'" : word, start: at, end: at + word.length, space: at > start && /\s/.test(text[at - 1]), ...(address && { address: true }) });
    }
    return { start, words: language === 'en' ? splitContractions(words) : words };
  });
}

/** A mark that stands behind its letter, as Mac files and some PDFs write "ü". */
const MARK = /[\u0300-\u036f]/;
/**
 * The text with each letter and its marks as one sign, because the rules know only this form. `at` holds the place in `text` of each sign, and its end. Null: the text has this form.
 * @param {string} text @returns {{ text: string, at: number[] } | null}
 */
export function composed(text) {
  if (!MARK.test(text)) return null;
  let out = '';
  /** @type {number[]} */
  const at = [];
  for (const { 0: letter, index } of text.matchAll(/[^\u0300-\u036f]?[\u0300-\u036f]+|[^\u0300-\u036f]+?(?=[^\u0300-\u036f][\u0300-\u036f]|$)/gu)) {
    const one = letter.length > 1 && MARK.test(letter) ? letter.normalize() : letter;
    // Marks that the letter does not take stay behind it.
    for (let i = 0; i < one.length; i++) at.push(index + (i && letter.length - one.length + i));
    out += one;
  }
  return { text: out, at: [...at, text.length] };
}
/** The text with "-" for each non-breaking hyphen. @param {string} text */
export const hyphens = (text) => text.replaceAll('‑', '-');

/** Whether a word is a link, an address or a path. No rule reports a part of it. @param {Word} w */
export const isLink = (w) => Boolean(w.address || w.text === SEGMENT_MARK);

/** The letters, digits and "_" of English and German. A range, because `\p{L}` made an expression 10 times slower. */
const LATIN = 'A-Za-z0-9_\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u024F';
const SHORT = { '\\b': `(?:(?<=[${LATIN}])(?![${LATIN}])|(?<![${LATIN}])(?=[${LATIN}]))`, '\\w': `[${LATIN}]`, '\\W': `[^${LATIN}]` };
/**
 * The source of a regular expression in which \b, \w and \W know the letters of both languages. JavaScript knows only a to z there.
 * Throws for \W inside brackets, because no range can stand for it.
 * @param {string} source
 */
export function latin(source) {
  let inside = false;
  return source.replace(/\\?./gsu, (sign) => {
    if (sign === '[') inside = true;
    if (sign === ']') inside = false;
    if (inside && sign === '\\W') throw new SyntaxError('\\W inside brackets is not possible here.');
    if (inside && sign === '\\b') return sign;
    return inside && sign === '\\w' ? LATIN : SHORT[/** @type {keyof typeof SHORT} */ (sign)] ?? sign;
  });
}

/** The parts of a text between its links, addresses and paths. @param {string} text */
export const prose = (text) => (LINKED.test(text) ? text.split(LINK) : [text]);

/** The text with spaces in place of its links, addresses and paths, so each other sign keeps its place. @param {string} text */
export const withoutLinks = (text) => (LINKED.test(text) ? text.replace(LINK, (link) => ' '.repeat(link.length)) : text);

/** The first word that is no link. It reads no further, because a rule for the whole note calls this for many lines. @param {string} text */
export function firstWord(text) {
  for (const { 0: word, index } of text.matchAll(TOKEN)) if (word !== SEGMENT_MARK) return { start: index, text: word };
  return undefined;
}

/** The characters of a note that a rule about all its words reads, about 40 pages. shortcut: the rest of a longer note does not count, because each check would need over 100 ms. */
const READ = 1e5;
/** The first lines of a note, up to this size. @template {{ text: string | null }} T @param {T[]} lines */
export function beginning(lines) {
  let size = 0;
  return lines.filter(({ text }) => (size += text?.length ?? 0) <= READ);
}
/** Whether a rule reads all prose of the note. If not, it says nothing about its end, or about what it lacks. A skipped line, as one over 5,000 characters, has no text. @param {{ text: string | null, skipped?: true }[]} lines */
export const isRead = (lines) => beginning(lines).length === lines.length && !lines.some(({ skipped }) => skipped);
