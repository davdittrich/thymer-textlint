// @ts-check
// The language of a text, from the common short words of English and German.
import { SEGMENT_MARK } from 'thymer-languagetool/src/text.js';

const list = (/** @type {string} */ words) => new Set(words.trim().split(/\s+/));
/** No word stands in both lists. "in", "so" and "was" are common in both languages, so they decide nothing. */
const WORDS = {
  de: list(`der die das den dem des ein eine einen einem einer und oder aber auch noch nur nicht ist sind sein ihre haben hatte
wird wurde werden mit von zu zum zur auf für aus bei nach über unter vor durch gegen ohne um im beim vom als dass weil
wenn dann sich ich er sie es wir uns ihr mir mich kann können muss sehr wie wo hier dort diese dieser dieses jede alle
alles heute immer wieder zwischen bis dabei damit dazu doch schon seit sowie`),
  en: list(`the of and to a is it that for on are as with be at this have from or by not but what all were we when there can which
how out about many then them some would like into has more see people than been who find down did come made over only
very after our just think where much before too any same well must because here why my you your his her him she its
they i`),
};
/** Texts in other languages also hold some of these words. In a measurement with six of them, this share kept them out. */
const PERCENT = 15;

/** The language with more common words than the other, if they are enough of all words. Null: undecided. @param {string[]} texts @returns {import('./words.js').Language} */
export function detect(texts) {
  const words = texts.flatMap((text) => text.replaceAll(SEGMENT_MARK, ' ').toLowerCase().match(/\p{L}+/gu) ?? []);
  const [de, en] = [WORDS.de, WORDS.en].map((common) => words.filter((word) => common.has(word)).length);
  if (de === en || Math.max(de, en) * 100 < PERCENT * words.length) return null;
  return de > en ? 'de' : 'en';
}
