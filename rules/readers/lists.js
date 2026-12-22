// @ts-check
// Word lists of all sources that are plain lists. It parses a source and never runs it.
import { parse } from 'acorn';

/**
 * The texts of the array that the variable `name` holds.
 * @param {string} code @param {string} name @returns {string[]}
 */
function list(code, name) {
  const { body } = parse(code, { ecmaVersion: 'latest', sourceType: 'script' });
  return texts(valueOf(body, name), name);
}

/** What the variable `name` holds. @param {import('acorn').Program['body']} body @param {string} name */
function valueOf(body, name) {
  const statements = body.map((s) => (s.type === 'ExportNamedDeclaration' && s.declaration ? s.declaration : s));
  return statements.flatMap((s) => (s.type === 'VariableDeclaration' ? s.declarations : [])).find((d) => d.id.type === 'Identifier' && d.id.name === name)?.init;
}

/** @param {import('acorn').Node | null | undefined} node @param {string} name @returns {string[]} */
function texts(node, name) {
  const array = /** @type {import('acorn').Expression | null | undefined} */ (node);
  if (array?.type !== 'ArrayExpression') throw new Error(`no list "${name}"`);
  return array.elements.map((e) => {
    if (e?.type !== 'Literal' || typeof e.value !== 'string') throw new Error(`"${name}" holds more than texts`);
    return e.value;
  });
}

/** The keys and values of an object literal. @param {import('acorn').Expression | null | undefined} node @param {string} name @returns {[string, import('acorn').Expression][]} */
function pairs(node, name) {
  if (node?.type !== 'ObjectExpression') throw new Error(`no object "${name}"`);
  return node.properties.map((p) => {
    if (p.type !== 'Property' || p.computed || (p.key.type !== 'Identifier' && p.key.type !== 'Literal')) throw new Error(`"${name}" holds more than keys and values`);
    return [p.key.type === 'Identifier' ? p.key.name : String(p.key.value), p.value];
  });
}

/** Whether an alternative is a remark about the phrase and no text for the note. */
const remark = (/** @type {string} */ text) => /[=()[\]?!;…"“”„]| (?:or|oder) |^(?:avoid|rewrite)\b/i.test(text) || text.split(' ').length > 7;

/**
 * The replacements of a phrase, or undefined if none is left. An empty text deletes the phrase.
 * @param {string[]} alternatives
 */
function fixes(alternatives) {
  const fix = alternatives.filter((text) => !remark(text)).map((text) => (text === 'remove' ? '' : text));
  return fix.length ? fix : undefined;
}

/** @typedef {{ from: string[], pattern: string | import('../../src/engine.js').Position[], not?: string[], fix?: string[] }} SourceRule a text is a phrase */
/** @typedef {{ bad: { text: string, start?: number, end?: number, fixes?: string[] }[], good?: string[] }} Examples start and end: the marked part of a wrong text */
/** reason: why this entry has no rule. examples: by entry ID. @typedef {{ entries: { id: string, reason?: string }[], rules: SourceRule[], examples?: Record<string, Examples> }} Read */

/** @param {string} name @param {string[]} texts */
const phrases = (name, texts) => texts.map((entry) => ({ list: name, entry, pattern: entry }));

/** The words of a `weasel.js`. Its exceptions give no finding after the word `too`. @param {string} code @param {string} name @param {string} too */
function weasels(code, name, too) {
  const exceptions = list(code, 'exceptions');
  return phrases(name, list(code, 'weasels')).map((e) => (exceptions.includes(e.entry) ? { ...e, not: [`${too} ${e.entry}`] } : e));
}

/** @type {Record<string, (files: Record<string, string>) => { list: string, entry: string, pattern?: SourceRule['pattern'], not?: string[], fix?: string[] }[]>} */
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
  'retext-simplify': (files) => {
    const { body } = parse(files['package/lib/patterns.js'], { ecmaVersion: 'latest', sourceType: 'module' });
    return pairs(valueOf(body, 'patterns'), 'patterns').map(([entry, value]) => {
      const { replace, omit, ...more } = Object.fromEntries(pairs(value, 'patterns'));
      if (Object.keys(more).length || (omit && !(omit.type === 'Literal' && omit.value === true))) throw new Error(`"patterns" has an unknown key at "${entry}"`);
      const fix = fixes([...(omit ? ['remove'] : []), ...texts(replace, 'patterns')]);
      return { list: 'list', entry, pattern: entry, ...(fix && { fix }) };
    });
  },
  // Each of these sources is one check, and src/coderules/any.js has its code.
  'max-comma': () => [{ list: 'list', entry: 'max-comma' }],
  'no-empty-section': () => [{ list: 'list', entry: 'no-empty-section' }],
  'no-unmatched-pair': () => [{ list: 'list', entry: 'no-unmatched-pair' }],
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
