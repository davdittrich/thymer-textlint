// @ts-check
// The user's own phrases and expressions: what the engine can use, and why not.
import { hyphens, isLink, latin, sentences } from './words.js';

/**
 * regex: `text` is an expression, or else a phrase. fix, message: '' if there is none. language: `any` also runs in an undecided note.
 * @typedef {{ id: string, text: string, regex: boolean, fix: string, message: string, language: 'en' | 'de' | 'any', off: boolean }} Own
 */

/** Stands for * while the phrase is cut into words. It is a letter that no English or German text has. */
const STAR = '\u{10380}';
const LETTERS = '[\\p{L}\\p{N}\\p{M}]*';

/**
 * An expression for a word with *. Each part between two of them takes its first place and never another one (that is `(?=(...))\1`),
 * so many * do not hang. No sign needs a backslash, because a word has only letters, digits, "_" and hyphens.
 * @param {string} word
 */
function wildcard(word) {
  const [first, ...parts] = word.split(/\u{10380}+/u);
  const last = parts.pop();
  return `${first}${parts.map((part, i) => `(?=(${LETTERS}?${part}))\\${i + 1}`).join('')}${LETTERS}${last}`;
}

/** The pattern of a phrase. Throws the reason if it can never fit. @param {string} text @param {import('./words.js').Language} language @returns {import('./engine.js').Position[]} */
export function phrase(text, language) {
  const [{ words }, more] = sentences(hyphens(text.normalize()).trim().replaceAll('*', STAR), language);
  if (!words.length) throw new Error('Type a phrase first.');
  if (more) throw new Error('A phrase cannot go over the end of a sentence.');
  if (words.some(isLink)) throw new Error('Prose does not check links, addresses and paths, such as node.js.');
  return words.map(({ key }) => {
    if (!key.replaceAll(STAR, '')) throw new Error('* stands for letters inside a word, so it cannot stand alone.');
    return key.includes(STAR) ? { word: [{ re: wildcard(key) }] } : key;
  });
}

/** The expression of the user. Throws if it is not readable. @param {string} text */
export const expression = (text) => new RegExp(latin(text.normalize()), 'giu');

/** Why the engine cannot use a pattern, or ''. @param {Pick<Own, 'text' | 'regex' | 'language'>} own */
export function refusal({ text, regex, language }) {
  try {
    if (!regex) for (const l of language === 'any' ? /** @type {const} */ ([null, 'en', 'de']) : [language]) phrase(text, l);
    else if (!text.trim()) return 'Type an expression first.';
    else {
      // First as typed, because the reason names no part of the longer form.
      RegExp(text, 'giu');
      expression(text);
    }
    return '';
  } catch (error) {
    const { message } = /** @type {Error} */ (error);
    return regex && !message.startsWith('\\W') ? `JavaScript cannot read this expression: ${message.split(': ').at(-1)}` : message;
  }
}
