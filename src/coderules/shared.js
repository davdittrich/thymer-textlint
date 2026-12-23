// @ts-check
// What the code rules of slop.js, slopless.js and de.js share. No rule stands here.
import { firstWord, sentences, withoutLinks } from '../words.js';
import { whole } from './any.js';

/** @typedef {import('./any.js').NoteLine} NoteLine */
/** @typedef {import('./any.js').Language} Language */
/** link: it holds a link, so some of its words are not known. @typedef {{ start: number, text: string, words: string[], first: { start: number, text: string } | undefined, link: boolean }} Sentence */

export const WORD = /[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu;
const QUOTE = /„[^“”„]{1,300}[“”]|»[^«»]{1,300}«/g;
/** The source reads no quotation in German marks. Each sign keeps its place. @param {string} text */
export const plain = (text) => withoutLinks(text).replace(QUOTE, (quote) => ' '.repeat(quote.length));

/** These characters are right: between two parts of one emoji, after an emoji or the digit of a key, and in the flag of a region. */
const JOINED = /(?<=[\p{Extended_Pictographic}\p{Emoji_Modifier}\uFE0F])\u200D(?=\p{Extended_Pictographic})|(?<=\p{Extended_Pictographic}|[\d#*](?=.\u20E3))[\uFE0E\uFE0F]|(?<=\u{1F3F4})[\u{E0020}-\u{E007E}]+\u{E007F}/gu;

/** The words with one of these hidden characters. The mark is the word, because one on the character alone would show nothing. @param {string} line @param {RegExp} hidden @returns {import('./any.js').Found[]} */
export const withHidden = (line, hidden) => [...line.matchAll(/[\S\uFEFF]+/g)].filter(([word]) => hidden.test(word.replace(JOINED, ''))).map(({ 0: word, index }) => ({ offset: index, length: word.length }));

/** The line that was read last. Six rules read each line one after the other. @type {{ line?: string, language?: Language, found: Sentence[] }} */
let last = { found: [] };

/** @param {string} line @param {Language} language */
export function parts(line, language) {
  if (last.line === line && last.language === language) return last.found;
  const text = plain(line);
  const found = sentences(text, language).map(({ start }, i, all) => {
    const own = text.slice(start, all[i + 1]?.start);
    const words = [...own.matchAll(WORD)].map(({ 0: word, index }) => ({ start: start + index, text: word }));
    const read = line.slice(start, start + own.length);
    return { start: start + own.length - own.trimStart().length, text: own.trim(), words: words.map((w) => w.text), first: words[0], link: withoutLinks(read) !== read };
  });
  last = { line, language, found };
  return found;
}

/** The source reads no headings and list items in the checks of the whole note. @param {NoteLine} line */
export const isParagraph = ({ type, text }) => text !== null && (type === 'text' || type === 'quote');

/** Whether there are at least `least` numbers with a coefficient of variation below `limit`. @param {number[]} sizes @param {number} least @param {number} limit */
export function even(sizes, least, limit) {
  const mean = sizes.reduce((a, b) => a + b, 0) / sizes.length;
  return sizes.length >= least && Math.sqrt(sizes.reduce((sum, n) => sum + (n - mean) ** 2, 0) / sizes.length) / mean < limit;
}

/** A list of tasks is no text, so it does not count. @param {NoteLine | undefined} line */
export const isItem = (line) => line?.type === 'ulist' || line?.type === 'olist';
/** The first word of a line as the mark of more than this line. @param {NoteLine} line */
export const markLine = ({ id, text }) => whole(firstWord(text ?? '')).map((f) => ({ id, ...f }));
