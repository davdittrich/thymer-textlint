// @ts-check
// The code rules for every language. Each one gives the places of one problem, and rules/manual/any.json has its message.
import { SEGMENT_MARK } from 'thymer-languagetool/src/text.js';
import { firstWord, sentences } from '../words.js';

/** @typedef {import('../words.js').Language} Language */
/** @typedef {import('../limits.js').Limits} Limits */
/** @typedef {{ offset: number, length: number, whole?: boolean, message?: string }} Found whole: the mark stands for a whole sentence, section or note. message: in place of that of the rule */
/**
 * text: null if the line is not checked. level: the heading size, or 0. depth: the number of parents in the note. bold: start and end of each bold part.
 * @typedef {{ id: string, type: string, level: number, depth: number, text: string | null, bold: [number, number][], skipped?: true }} NoteLine
 */

/** The first word that is no link, as the mark of the whole. @param {{ start: number, text: string } | undefined} word @returns {Found[]} */
export function whole(word) {
  return word ? [{ offset: word.start, length: word.text.length, whole: true }] : [];
}

/** The marks of no-unmatched-pair 2.0.4. */
const PAIRS = new Map(['""', '[]', '()', '{}', '「」', '（）', '『』', '｛｝', '［］', '〚〛', '【】', '«»', '‹›'].map(([start, end]) => [start, end]));
/** German text also uses »these« marks. A lone one can be an arrow, as in "Home » Notes", so it is no finding. */
const INWARDS = new Map([['»', '«'], ['›', '‹']]);

const MARK = new RegExp(`[${[...PAIRS].flat().join('').replace(/[[\]]/g, '\\$&')}]`, 'g');

/** An opening mark without its partner. The source accepts a lone closing mark, as in "1) first". A pair can hold several sentences. A straight mark after a letter or a mark of a sentence closes; after ":" it can open. @param {string} text @returns {Found[]} */
export function unmatchedPair(text) {
  /** The open marks, by the mark that closes them. @type {Map<string, { offset: number, lone: boolean }[]>} */
  const open = new Map([...PAIRS.values(), ...INWARDS.values()].map((end) => [end, []]));
  for (const { 0: mark, index } of text.matchAll(MARK)) {
    const end = PAIRS.get(mark) ?? INWARDS.get(mark);
    if (!open.get(mark)?.pop() && end && !(mark === '"' && /[\p{L}\p{N}.,!?;)…]/u.test(text[index - 1] ?? ''))) open.get(end)?.push({ offset: index, lone: INWARDS.has(mark) });
  }
  return [...open.values()].flat().filter((o) => !o.lone).map(({ offset }) => ({ offset, length: 1 }));
}

/** @param {string} text @param {Limits} limits @param {Language} language @returns {Found[]} */
export function commaCount(text, { commasEn, commasDe }, language) {
  const most = language ? { en: commasEn, de: commasDe }[language] : Math.max(commasEn, commasDe);
  return sentences(text, language).flatMap(({ words }) => (words.filter((w) => w.text === ',').length > most ? whole(words.find((w) => w.text !== SEGMENT_MARK)) : []));
}

/** Correct in English, from proselint. */
const TWICE = new Set(['had', 'that']);
/** Correct in German, from GermanWordRepeatRule.java of LanguageTool. Many of its conditions need word classes, so each pair is allowed everywhere. */
const TWICE_DE = new Set(`late robben bora tuk miu dee phi sapiens please klein moin na la ha teils marsch hip möp gout piep bla blah oh klopf ne cha zack
peng bye fragen fakten top toi und man arbeit üben nicht leben stellen ferne essen das in wer sie der die ihr waren`.split(/\s+/));

/** The second one of two equal words. @param {string} text @param {Limits} _ @param {Language} language @returns {Found[]} */
export function repeatedWord(text, _, language) {
  // A single letter is a word that German can repeat, as in "A B B A".
  const allowed = (/** @type {string} */ word) => TWICE.has(word) || (language !== 'en' && (word.length === 1 || TWICE_DE.has(word)));
  return sentences(text, language).flatMap(({ words }) => words.filter(({ key, address }, i) => {
    const word = key.toLowerCase();
    return word === words[i - 1]?.key.toLowerCase() && word !== SEGMENT_MARK && !address && /\p{L}/u.test(word) && !allowed(word);
  }).map((w) => ({ offset: w.start, length: w.text.length })));
}

/** A heading that only blank lines divide from the end of the note or from a heading of the same or a higher level. @param {NoteLine[]} lines @returns {(Found & { id: string })[]} */
export function emptySection(lines) {
  const filled = lines.filter((l) => l.text === null || l.type === 'heading' || l.text.trim());
  return filled.flatMap(({ id, type, level, text }, i) => {
    const next = filled[i + 1];
    if (type !== 'heading' || text === null || (next && (next.type !== 'heading' || next.text === null || next.level > level))) return [];
    return whole(firstWord(text)).map((f) => ({ id, ...f }));
  });
}
