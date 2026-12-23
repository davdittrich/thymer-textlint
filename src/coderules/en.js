// @ts-check
// The code rules for English. Each one gives the places of one problem, and rules/manual/en.json has its message.
import { SEGMENT_MARK } from 'thymer-languagetool/src/text.js';
import { isLink, prose, sentences } from '../words.js';
import { whole } from './any.js';

const TO_BE = new Set(['am', 'are', 'were', 'being', 'is', 'been', 'was', 'be']);
/** The irregular participles of passive-voice 0.1.0. The last four are from rousseau 2.0.4. */
const PARTICIPLES = new Set(`awoken been born beat become begun bent beset bet bid bidden bound bitten bled blown broken bred brought broadcast built burnt burst bought cast
caught chosen clung come cost crept cut dealt dug dived done drawn dreamt driven drunk eaten fallen fed felt fought found fit fled flung flown
forbidden forgotten foregone forgiven forsaken frozen gotten given gone ground grown hung heard hidden hit held hurt kept knelt knit known laid
led leapt learnt left lent let lain lighted lost made meant met misspelt mistaken mown overcome overdone overtaken overthrown paid pled proven
put quit read rid ridden rung risen run sawn said seen sought sold sent set sewn shaken shaven shorn shed shone shod shot shown shrunk shut sung
sunk sat slept slain slid slung slit smitten sown spoken sped spent spilt spun spit split spread sprung stood stolen stuck stung stunk stridden
struck strung striven sworn swept swollen swum swung taken taught torn told thought thrived thrown thrust trodden understood upheld upset woken
worn woven wed wept wound won withheld withstood wrung written beaten shaved undergone withdrawn`.split(/\s+/));
const participle = (/** @type {string | undefined} */ word) => Boolean(word && (PARTICIPLES.has(word) || (/^[\p{L}\p{N}_]+ed$/u.test(word) && word !== 'indeed')));

/** A form of "to be" and a participle, perhaps with one adverb between them. @param {string} text @param {unknown} _ @param {import('../words.js').Language} language @returns {import('./any.js').Found[]} */
export function passive(text, _, language) {
  return sentences(text, language).flatMap(({ words }) => words.flatMap(({ key, start }, i) => {
    if (!TO_BE.has(key.toLowerCase())) return [];
    const [next, after] = [words[i + 1], words[i + 2]];
    const last = [next, ...!next?.address && /ly$/i.test(next?.key) ? [after] : []].find((w) => participle(w?.key.toLowerCase()));
    return last ? [{ offset: start, length: last.end - start }] : [];
  }));
}

/** A word as rousseau 2.0.4 counts it, so "well-read" is two. */
const COUNTED = /[^\s!"#$%&()*+,\-./:;<=>?@[\\\]^_`{|}~]+/g;

/** Sentences with many words and a high Automated Readability Index. A link or an address does not count. @param {string} text @param {import('../limits.js').Limits} limits @param {import('../words.js').Language} language @returns {import('./any.js').Found[]} */
export function readability(text, { readabilityWords, readabilityScore }, language) {
  return sentences(text, language).flatMap(({ start, words }) => {
    const read = prose(text.slice(start, words.at(-1)?.end)).join(' ');
    const count = read.match(COUNTED)?.length ?? 0;
    const score = 4.75 * (read.replace(/\s/g, '').length / count) + 0.5 * count - 21.43;
    return count > readabilityWords && score > readabilityScore ? whole(words.find((w) => w.text !== SEGMENT_MARK)) : [];
  });
}

/** Two sentences without a space between them. A single capital can be an initial, but not "A" or "I". */
const JOINED = /(?<![\p{L}\p{N}_/.@:'’-])\p{L}[\p{L}'’-]*\p{Ll}[.!?]+["”’)]*(?:[AI]|\p{Lu}[\p{L}'’-]*\p{Ll})(?![\p{L}\p{N}_])/gu;
/** What can stand before the first word of a sentence. */
const OPENS = /^["“'‘([]$/;
/** Abbreviations with more than three letters. */
const SHORTENED = /^(?:approx|incl|resp|cont|dept|univ)$/;

/** The three sentence checks of rousseau. @param {string} text @param {unknown} _ @param {import('../words.js').Language} language @returns {import('./any.js').Found[]} */
export function sentenceMarks(text, _, language) {
  const lines = sentences(text, language);
  const addresses = lines.flatMap(({ words }) => words.filter((w) => w.address));
  // "Barney.The" looks like an address, but "src/Barney.The" holds more.
  const joined = [...text.matchAll(JOINED)].filter(({ 0: found, index }) => addresses.every((w) => w.end <= index || w.start >= index + found.length || w.text === found))
    .map(({ 0: found, index }) => ({ offset: index, length: found.length, message: 'There is no space before this sentence.' }));
  return [...joined, ...lines.flatMap(({ words }) => {
    const first = words.findIndex((w) => !OPENS.test(w.text));
    return words.flatMap((word, i) => {
      const [before, last, next] = [words[i - 2], words[i - 1], words[i + 1]];
      if (word.text === '.' && word.space && last && last.text !== '.' && (!next || (next.space && next.text !== '.'))) return [{ offset: last.start, length: word.end - last.start, message: 'Remove the space before the full stop.' }];
      // A sentence with a small letter does not start a sentence in words.js. After a short word with a dot, it can be an abbreviation.
      const starts = i === first || (word.space && last && (/^[!?]$/.test(last.text)
        || (last.text === '.' && !last.space && /^\p{Ll}{4,}$/u.test(before?.text ?? '') && !SHORTENED.test(before.text))));
      // Not a name such as "iPhone", and no sign of a list such as "a)".
      if (!starts || isLink(word) || !/^\p{Ll}[^\p{Lu}\p{N}]*$/u.test(word.text) || next?.text === ')' || (word.text.length === 1 && next?.text === '.')) return [];
      return [{ offset: word.start, length: word.text.length, message: 'This sentence starts with a small letter.' }];
    });
  })];
}
