// @ts-check
// Word lists of all sources that are plain lists. It parses a source and never runs it.
import { parse } from 'acorn';

/**
 * The texts of the array that the variable `name` holds.
 * @param {string} code @param {string} name @returns {string[]}
 */
function list(code, name) {
  const { body } = parse(code, { ecmaVersion: 'latest', sourceType: 'script' });
  const declared = body.flatMap((s) => (s.type === 'VariableDeclaration' ? s.declarations : [])).find((d) => d.id.type === 'Identifier' && d.id.name === name);
  if (declared?.init?.type !== 'ArrayExpression') throw new Error(`no list "${name}"`);
  return declared.init.elements.map((e) => {
    if (e?.type !== 'Literal' || typeof e.value !== 'string') throw new Error(`"${name}" holds more than texts`);
    return e.value;
  });
}

/** @typedef {{ from: string[], pattern: string | import('../../src/engine.js').Position[], not?: string[] }} SourceRule a text is a phrase */
/** @typedef {{ entries: { id: string }[], rules: SourceRule[] }} Read */

/** @param {string} name @param {string[]} texts */
const phrases = (name, texts) => texts.map((entry) => ({ list: name, entry, pattern: entry }));

/** The words of a `weasel.js`. Its exceptions give no finding after the word `too`. @param {string} code @param {string} name @param {string} too */
function weasels(code, name, too) {
  const exceptions = list(code, 'exceptions');
  return phrases(name, list(code, 'weasels')).map((e) => (exceptions.includes(e.entry) ? { ...e, not: [`${too} ${e.entry}`] } : e));
}

/** @type {Record<string, (files: Record<string, string>) => { list: string, entry: string, pattern?: SourceRule['pattern'], not?: string[] }[]>} */
const SOURCES = {
  'write-good': (files) => {
    const start = { word: [{ at: /** @type {const} */ ('start') }] };
    return [
      ...weasels(files['package/weasel.js'], 'weasel', 'too'),
      // The list holds stems, and the expression of the source adds the "y".
      ...phrases('adverb', [...list(files['package/adverbs.js'], 'adverbs').map((stem) => `${stem}y`), ...list(files['package/adverbs.js'], 'weakens')]),
      ...phrases('too-wordy', list(files['package/too-wordy.js'], 'wordyWords')),
      ...phrases('cliches', list(files['package/cliches.js'], 'cliches')),
      ...phrases('e-prime', list(files['package/e-prime.js'], 'toBe')),
      { list: 'so', entry: 'so', pattern: [start, 'so'] },
      { list: 'there-is', entry: 'there-is', pattern: [start, 'there', { word: ['is', 'are'] }] },
      { list: 'passive', entry: 'passive' },
      { list: 'illusion', entry: 'illusion' },
    ];
  },
  'weasel-words-german': (files) => weasels(files['package/weasel.js'], 'list', 'zu'),
};

/** @param {Record<string, string>} files path -> text @param {{ name: string }} source @returns {Read} */
export function read(files, { name }) {
  const found = SOURCES[name](files).map(({ list, entry, ...rule }) => ({ id: `${name}:${list}:${entry}`, rule }));
  return {
    entries: found.map(({ id }) => ({ id })),
    rules: found.flatMap(({ id, rule: { pattern, ...rest } }) => (pattern === undefined ? [] : [{ from: [id], pattern, ...rest }])),
  };
}
