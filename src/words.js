// @ts-check
// What a word and a sentence end are. The compiler and the engine both use it, so a pattern and a note have the same words.
import { SEGMENT_MARK } from 'thymer-languagetool/src/text.js';

/** @typedef {'en' | 'de' | null} Language null: undecided */
/** @typedef {{ text: string, key: string, start: number, end: number, space: boolean }} Word `key` is the text for comparisons */

const TOKEN = new RegExp(`${SEGMENT_MARK}|[\\p{L}\\p{N}\\p{M}_]+(?:[-‑][\\p{L}\\p{N}\\p{M}_]+)*|[^\\s]`, 'gu');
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
  for (const { 0: found, index } of text.matchAll(SENTENCE_END)) {
    if (!noEnd.test(text.slice(Math.max(/** @type {number} */ (starts.at(-1)), index - 8), index + 1))) starts.push(index + found.length);
  }
  return starts.map((start, i) => {
    /** @type {Word[]} */
    const words = [];
    for (const { 0: word, index } of text.slice(start, starts[i + 1]).matchAll(TOKEN)) {
      const at = start + index;
      words.push({ text: word, key: word === '’' ? "'" : word, start: at, end: at + word.length, space: at > start && /\s/.test(text[at - 1]) });
    }
    return { start, words: language === 'en' ? splitContractions(words) : words };
  });
}

/** The first word that is no link. It reads no further, because a rule for the whole note calls this for many lines. @param {string} text */
export function firstWord(text) {
  for (const { 0: word, index } of text.matchAll(TOKEN)) if (word !== SEGMENT_MARK) return { start: index, text: word };
  return undefined;
}
