// @ts-check
// The code rules for German. Each one gives the places of one problem, and rules/manual/de.json has its message. The word lists and numbers are those of text-cli 0.7.0.
import { beginning, sentences } from '../words.js';

/** A letter or a digit starts it. Not a sign, a link or an address. @param {import('../words.js').Word} w */
const isWord = (w) => /^[\p{L}\p{N}]/u.test(w.text) && !w.address;

const WERDEN = new Set(['werden', 'wird', 'wurde', 'wurden', 'worden']);
/** With "ge-", with a prefix and without "ge-", or with both. "bestehenden" is none, and a word with a capital is a noun. */
const PARTICIPLE = new RegExp(`^(?=.*(?:t|en)$)(?!.*enden$)(?:ge.{3,}|(?:be|ver|er|ent|zer|emp|miss|über|unter|wider).{4,}|(?:${`durch zurück weiter gegen unter über auseinander zusammen voran voraus
hinter nach vor bei ein aus auf ab an mit um zu fest frei los statt teil wahr weg her hin dar empor sicher gleich klar hoch heim voll offen wieder`.replace(/\s/g, '|')})ge.{3,})$`, 'u');
/** Words with the form of a participle. */
const NO_PARTICIPLE = new Set(`gegen gegenüber gerade gern gerne genug gemäß gesamt gestern gewiss genau general getreu gesund besonderen besonderes beiden beides vielen entgegen
verschieden verschiedenen besten ersten erst`.split(/\s+/));
/** The words after a form of "werden" in which its participle can stand. */
const REACH = 12;

/** A form of "werden" with the last participle after it in its clause, or with the one directly before it. @param {string} text @param {unknown} _ @param {import('../words.js').Language} language @returns {import('./any.js').Found[]} */
export function passiveDe(text, _, language) {
  return sentences(text, language).flatMap(({ words }) => {
    /** A participle belongs to one form only, as in "wurde geprüft worden". @type {Set<unknown>} */
    const used = new Set();
    const free = (/** @type {import('../words.js').Word | undefined} */ w) => Boolean(w && isWord(w) && PARTICIPLE.test(w.text) && !NO_PARTICIPLE.has(w.text) && !used.has(w));
    return words.flatMap((form, i) => {
      if (!WERDEN.has(form.text.toLowerCase())) return [];
      const clause = [];
      for (let k = i + 1; k < words.length && clause.length < REACH && !/^[,;:–—()]$/.test(words[k].text); k++) if (isWord(words[k])) clause.push(words[k]);
      const participle = clause.reverse().find(free) ?? [words[i - 1]].find(free);
      if (!participle) return [];
      used.add(participle);
      const [start, end] = [Math.min(form.start, participle.start), Math.max(form.end, participle.end)];
      return [{ offset: start, length: end - start }];
    });
  });
}

/** The first words of a kind in a note with many of them: 3 or more in 40 words or more, and at least this share. @param {import('./any.js').NoteLine[]} lines @param {(w: import('../words.js').Word) => boolean} test @param {number} share */
function dense(lines, test, share) {
  const read = beginning(lines).flatMap(({ id, text }) => sentences(text ?? '', 'de').map(({ words }) => ({ id, words })));
  const count = read.reduce((sum, { words }) => sum + words.filter(isWord).length, 0);
  const found = read.flatMap(({ id, words }) => words.flatMap((word, i) => (test(word) ? [{ id, word, next: words[i + 1] }] : [])));
  return found.length >= 3 && count >= 40 && found.length / count >= share ? found.slice(0, 5) : [];
}

/** The endings of nouns made from verbs and adjectives, and such nouns without one of them. */
const NOUN = /.(?:(?:ung|heit|keit|schaft)(?:en)?|nis(?:se)?|tum|tümer|ism(?:us|en))$|^(?:inanspruchnahme|inbetriebnahme|(?:zur)?kenntnisnahme)$/;
const COMMON_NOUN = new Set(`zeitung zeitungen wohnung wohnungen rechnung rechnungen erfahrung erfahrungen ordnung ordnungen nahrung achtung kleidung wahrheit freiheit gesundheit
krankheit zeugnis ergebnis ergebnisse erlebnis erlebnisse verhältnis verhältnisse eigentum reichtum wirtschaft gesellschaft landschaft mannschaft botschaft herrschaft
wissenschaft`.split(/\s+/));

/** Many nouns in place of verbs. A "von" after the noun belongs to it, as in "Durchführung von Tests". @param {import('./any.js').NoteLine[]} lines @param {import('../limits.js').Limits} limits */
export const nounStyle = (lines, limits) => dense(lines, ({ text }) => {
  const word = text.toLowerCase();
  return /^\p{Lu}/u.test(text) && word.length >= 6 && NOUN.test(word) && !COMMON_NOUN.has(word);
}, limits.nounStyle).map(({ id, word, next }) => ({ id, offset: word.start, length: (next?.text.toLowerCase() === 'von' ? next : word).end - word.start }));

const HEDGES = new Set('könnte könnten würde würden sollte sollten müsste müssten dürfte dürften hätte hätten wäre wären'.split(' '));

/** Many verbs that make a statement a "maybe". One is only polite. @param {import('./any.js').NoteLine[]} lines @param {import('../limits.js').Limits} limits */
export const hedges = (lines, limits) => dense(lines, ({ text }) => HEDGES.has(text.toLowerCase()), limits.hedges).map(({ id, word }) => ({ id, offset: word.start, length: word.text.length }));
