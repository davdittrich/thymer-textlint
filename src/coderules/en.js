// @ts-check
// The code rules for English. Each one gives the places of one problem, and rules/manual/en.json has its message.
import { SEGMENT_MARK } from 'thymer-languagetool/src/text.js';
import { firstWord, isLink, latin, prose, sentences } from '../words.js';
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

/** The hits of an expression outside of links, addresses and paths. @param {string} text @param {RegExp} re */
function outside(text, re) {
  const hits = [...text.matchAll(re)];
  const links = hits.length ? sentences(text, 'en').flatMap(({ words }) => words.filter(isLink)) : [];
  return hits.filter(({ 0: hit, index }) => links.every((w) => w.end <= index || w.start >= index + hit.length));
}

/** The hits of an expression in a note. @param {import('./any.js').NoteLine[]} lines @param {RegExp} re */
const hitsIn = (lines, re) => lines.flatMap(({ id, text }) => (text === null ? [] : outside(text, re).map(({ 0: hit, index }) => ({ id, hit, offset: index, length: hit.length }))));

/**
 * The hits of the rarer form of each pair, if the note has both. If both occur equally often, it is the first one, as in proselint.
 * @template {{ hit: string }} T @param {T[]} hits @param {[string, string][]} pairs @param {(hit: string) => string} form
 */
const rarer = (hits, pairs, form) => pairs.flatMap((pair) => {
  const [one, two] = pair.map((name) => hits.filter(({ hit }) => form(hit) === name));
  if (!one.length || !two.length) return [];
  return one.length <= two.length ? one.map((hit) => ({ ...hit, other: pair[1] })) : two.map((hit) => ({ ...hit, other: pair[0] }));
});

/** @param {string} words the pairs of proselint 0.16.0, each as "one/two" */
function spelling(words) {
  const pairs = /** @type {[string, string][]} */ (words.split(' ').map((pair) => pair.split('/')));
  const re = new RegExp(latin(`\\b(?:${pairs.flat().join('|')})\\b`), 'giu');
  return (/** @type {import('./any.js').NoteLine[]} */ lines) => rarer(hitsIn(lines, re), pairs, (hit) => hit.toLowerCase())
    .map(({ id, offset, length, other }) => ({ id, offset, length, message: `This note also has "${other}". Use one spelling.` }));
}
/** The pairs that LanguageTool also has in its coherency.txt. */
export const consistentSpellingLt = spelling('advisor/adviser analyse/analyze emphasise/emphasize finalise/finalize organise/organize recognise/recognize');
export const consistentSpelling = spelling('centre/center chocolatey/chocolaty colour/color focussed/focused labour/labor learnt/learned organised/organized organising/organizing');

/** One or two spaces after a sentence. @param {import('./any.js').NoteLine[]} lines */
export const consistentSpacing = (lines) => rarer(hitsIn(lines, /[.?!] {1,2}[\p{L}\p{N}_]/gu), [['1', '2']], (hit) => String(hit.length - 2)).map(({ id, offset, length }) => ({ id, offset, length }));

/** The first exclamation mark above 30 in a million characters. One in a note is always allowed. @param {import('./any.js').NoteLine[]} lines */
export function exclamationMarks(lines) {
  const size = lines.reduce((sum, { text }) => sum + (text?.length ?? 0), 0);
  const allowed = Math.max(Math.ceil(size * 30 / 1e6), 2) - 1;
  return hitsIn(lines.filter(({ text }) => text?.includes('!')), /(?<![\p{L}\p{N}_])[\p{L}\p{N}_]+!/gu).slice(allowed, allowed + 1).map(({ id, offset, length }) => ({ id, offset, length }));
}

/** Straight quotation marks around words. After a letter or a digit, the mark is the end of a quotation, or stands for inches. @param {string} text @returns {import('./any.js').Found[]} */
export function straightQuotes(text) {
  return [...text.matchAll(/(?<![\p{L}\p{N}])"([^"]*)"/gu)].filter(([, inside]) => /^[\p{L}\p{N}\p{M}_\s]+$/u.test(inside)).map(({ 0: { length }, index }) => ({ offset: index, length }));
}

/** A sentence with many words. A link is one word, and "n't" is none. @param {string} text @param {import('../limits.js').Limits} limits @param {import('../words.js').Language} language @returns {import('./any.js').Found[]} */
export const sentenceLength = (text, { sentenceWords }, language) => sentences(text, language)
  .flatMap(({ words }) => (words.filter((w) => isLink(w) || (/^[\p{L}\p{N}]/u.test(w.text) && w.key !== "n't")).length > sentenceWords ? whole(words.find((w) => /^[\p{L}\p{N}]/u.test(w.text) && !isLink(w))) : []));

/** The exceptions of the files "Acronyms" of Microsoft and Google. Both have the same ones. */
const KNOWN = new Set(`API ASP CLI CPU CSS CSV DEBUG DOM DPI FAQ GCC GDB GET GPU GTK GUI HTML HTTP HTTPS IDE JAR JSON JSX LESS LLDB NET NOTE NVDA OSS PATH PDF PHP POST
RAM REPL RSA SCM SCSS SDK SQL SSH SSL SVG TBD TCP TODO URI URL USB UTF XML XSS YAML ZIP`.split(/\s+/));

/** The first place of each acronym that no place in the note explains: "Two Words (TW)" or "TW (Two Words)". "VIII" is a number. @param {import('./any.js').NoteLine[]} lines */
export function acronyms(lines) {
  const known = new Set(KNOWN);
  for (const { text } of lines) for (const [, one, two] of text?.matchAll(/\p{Ll} \((\p{Lu}{3,5})\)|(?<![\p{L}\p{N}_])(\p{Lu}{3,5}) \(\p{Lu}?\p{Ll}/gu) ?? []) known.add(one ?? two);
  return hitsIn(lines, /(?<![\p{L}\p{N}_])[A-Z]{3,5}(?![\p{L}\p{N}_])/gu).filter(({ hit }) => !known.has(hit) && !/^[IVX]+$/.test(hit) && known.add(hit)).map(({ id, offset, length }) => ({ id, offset, length }));
}

/** @param {import('./any.js').NoteLine[]} lines */
const headings = (lines) => lines.filter(({ type }) => type === 'heading');

/** The exceptions of the files "Headings" of Microsoft and Google that have one capital, at the start. */
const NAMES = new Set('Azure Code Cosmos Docker Emmet Kubernetes Linux Marketplace Studio Visual Windows'.split(' '));

/** Headings such as "Write a Better Report": more than a fifth of the words have a capital that they do not need, and each long word has one. @param {import('./any.js').NoteLine[]} lines */
export const headingCapitals = (lines) => headings(lines).flatMap(({ id, text }) => {
  const words = prose(text ?? '').join(' ').replace(/^[^\p{L}]+/u, '').match(/:|[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? [];
  // A word after a colon can have a capital, and "API", "GitHub" and "I" always have theirs.
  const later = words.filter((word, i) => i && word !== ':' && words[i - 1] !== ':' && /^\p{L}[\p{Ll}'’-]*$/u.test(word) && word !== 'I' && !NAMES.has(word));
  const extra = later.filter((word) => /^\p{Lu}/u.test(word));
  if (extra.length * 5 <= words.length || later.some((word) => word.length > 3 && !extra.includes(word))) return [];
  return whole(firstWord(text ?? '')).map((found) => ({ id, ...found }));
});

/** The sign at the end of a heading. @param {import('./any.js').NoteLine[]} lines */
export const headingEnd = (lines) => hitsIn(headings(lines), /(?<=[\p{L}\p{N}])[.!?:](?=\s*$)/gu).map(({ id, offset, length }) => ({ id, offset, length }));

/** Two checks of the words of a heading. @param {import('./any.js').NoteLine[]} lines */
export const headingWording = (lines) => /** @type {[RegExp, string][]} */ ([
  [/(?<![\p{L}\p{N}_])[A-Z]{2,4}(?![\p{L}\p{N}_])/gu, 'Avoid an acronym in a heading.'],
  [/(?<=:\s)\p{Ll}/gu, 'Consider a capital after the colon.'],
]).flatMap(([re, message]) => hitsIn(headings(lines), re).map(({ id, offset, length }) => ({ id, offset, length, message })));
