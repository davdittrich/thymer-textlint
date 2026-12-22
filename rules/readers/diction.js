// @ts-check
// The lists of GNU Diction. A line is one entry: the phrase, a tab, and what the source says about it. A space at the start means "at the start of a word".
import { fixes } from './lists.js';

/** @typedef {import('./lists.js').SourceRule} SourceRule */
/** @typedef {{ text: string, inside: boolean, advice: string }} Entry inside: it matches only at the end of a longer word */

/** The current German spelling. @param {string} text */
const current = (text) => text.replace(/(da|mu)ß/g, '$1ss');
/** A phrase, and in the current spelling if that is another one. @param {string} text */
const spellings = (text) => [...new Set([text, current(text)])];

/** A capital letter fits only a capital letter, and a small one fits both. @param {string} phrase @returns {SourceRule['pattern']} */
const pattern = (phrase) => (phrase === phrase.toLowerCase() ? phrase
  : phrase.split(' ').map((word) => (word === word.toLowerCase() ? word : { word: [{ is: [word, word.toUpperCase()] }] })));

/** What the source says, as a sentence in the message. Most of it is a remark, so it never looks like a replacement. @param {string} advice */
function message(advice) {
  const text = advice.replace(/^\(([^)]*)\)$/, '$1');
  return text && `GNU Diction on "{text}": ${text}${/[.?!]["”]?$/.test(text) ? '' : '.'}`;
}

/** @param {Record<string, string>} files path -> text @param {{ name: string }} source @returns {import('./lists.js').Read} */
export function read(files, { name }) {
  /** @type {Entry[]} */
  const entries = Object.values(files)[0].split('\n').filter(Boolean).map((line) => {
    const [phrase, advice = ''] = line.split('\t');
    return { text: phrase.trim(), inside: !phrase.startsWith(' '), advice: current(advice).replace(/\s+/g, ' ').trim() };
  });
  const id = (/** @type {Entry} */ { text }) => `${name}:list:${text}`;
  /** "=phrase" stands for the text of that entry. Without such an entry, it is a text. @param {string} advice @returns {string} */
  const resolve = (advice) => {
    if (!advice.startsWith('=')) return advice;
    const target = advice.slice(1).trim();
    const other = entries.find((e) => e.text === target);
    return other ? resolve(other.advice) : target;
  };
  /** "!" means that the source reports nothing here, also no shorter entry. */
  const silent = entries.filter((e) => e.advice === '!');
  const rules = entries.flatMap(/** @returns {SourceRule[]} */ (entry) => {
    const { text, inside } = entry;
    // A capital letter inside a word is almost never text. decisions.json has the reason for "Und".
    if (silent.includes(entry) || (inside && text !== text.toLowerCase())) return [];
    const stops = silent.filter((e) => e.text !== text && (inside ? e.text.endsWith(text) : ` ${e.text} `.includes(` ${text} `)));
    const not = [...new Set(stops.flatMap((e) => spellings(e.text)))].map((phrase) => (inside ? `\\b${phrase}\\b` : phrase));
    const advice = resolve(entry.advice);
    const fix = advice.includes(',') ? undefined : fixes([advice].filter(Boolean));
    const more = { ...(not.length && { not }), ...(fix && { fix }), ...(advice && { message: message(advice) }) };
    const from = [id(entry), ...stops.map(id)];
    return inside ? [{ from, line: `\\b\\w{2,}${text}\\b`, ...more }] : spellings(text).map((phrase) => ({ from, pattern: pattern(phrase), ...more }));
  });
  return { entries: entries.map((e) => ({ id: id(e) })), rules };
}
