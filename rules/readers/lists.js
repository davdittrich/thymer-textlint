// @ts-check
// Word lists of all sources that are plain lists. It parses a source and never runs it.
import { parse, parseExpressionAt } from 'acorn';

/**
 * The texts of the array that the variable `name` holds.
 * @param {string} code @param {string} name @returns {string[]}
 */
const list = (code, name) => texts(variable(code, name), name);

/** What the variable `name` holds. @param {string} code @param {string} name */
const variable = (code, name) => valueOf(parse(code, { ecmaVersion: 'latest', sourceType: 'module' }).body, name);

/** What the variable `name` holds. @param {import('acorn').Program['body']} body @param {string} name */
function valueOf(body, name) {
  const statements = body.map((s) => (s.type === 'ExportNamedDeclaration' && s.declaration ? s.declaration : s));
  return statements.flatMap((s) => (s.type === 'VariableDeclaration' ? s.declarations : [])).find((d) => d.id.type === 'Identifier' && d.id.name === name)?.init;
}

/** @param {import('acorn').Node | null | undefined} node @param {string} name @returns {string[]} */
function texts(node, name) {
  return items(node, name).map((e) => text(e, name));
}

/** @param {import('acorn').Node | null | undefined} node @param {string} name */
function items(node, name) {
  const array = /** @type {import('acorn').Expression | null | undefined} */ (node);
  if (array?.type !== 'ArrayExpression') throw new Error(`no list "${name}"`);
  return array.elements;
}

/** @param {import('acorn').Expression | import('acorn').SpreadElement | null | undefined} node @param {string} name */
function text(node, name) {
  if (node?.type !== 'Literal' || typeof node.value !== 'string') throw new Error(`"${name}" holds more than texts`);
  return node.value;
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
export function fixes(alternatives) {
  const fix = alternatives.filter((text) => !remark(text)).map((text) => (text === 'remove' ? '' : text));
  return fix.length ? fix : undefined;
}

/** @typedef {import('../../src/engine.js').Position} Position */
/** @typedef {{ from: string[], pattern?: string | Position[], line?: string, not?: (string | Position[])[], fix?: string[], message?: string }} SourceRule a text is a phrase, also inside a list of positions. line: an expression in place of the pattern, and then each text in `not` is one too */
/** @typedef {{ bad: { text: string, start?: number, end?: number, fixes?: string[] }[], good?: string[] }} Examples start and end: the marked part of a wrong text */
/** reason: why this entry has no rule. examples: by entry ID. @typedef {{ entries: { id: string, reason?: string }[], rules: SourceRule[], examples?: Record<string, Examples> }} Read */

/** @param {string} name @param {string[]} texts */
const phrases = (name, texts) => texts.map((entry) => ({ list: name, entry, pattern: entry }));

/** The words of a `weasel.js`. Its exceptions give no finding after the word `too`. @param {string} code @param {string} name @param {string} too */
function weasels(code, name, too) {
  const exceptions = list(code, 'exceptions');
  return phrases(name, list(code, 'weasels')).map((e) => (exceptions.includes(e.entry) ? { ...e, not: [`${too} ${e.entry}`] } : e));
}

/** The words of retext-equality that have a hyphen or an apostrophe in a text. The source removes these signs from the text before it compares. */
const WRITTEN = new Map(`able-bodied bug-report cleft-lipped deaf-mute dummy-object dummy-value dummy-variable feeble-minded hare-lip hare-lipped he-she king-size
man-hour man-hours man-made man-sized non-white one-upmanship pow-wow pseudo-hermaphrodite pseudo-hermaphroditic queen-size sex-change she-he she-male straight-forward
straight-forwardly white-space white-spaces wife-beater black-hat white-hat black-list black-listed black-listing white-list white-listed white-listing
down's man's tourette's tradesman's`.split(/\s+/).map((word) => [word.replace(/[-']/g, ''), word]));

/** The patterns of a phrase of retext-equality. @param {string} phrase @returns {Position[][]} */
function forms(phrase) {
  const words = phrase.split(' ');
  // With a capital letter, the source wants the same letters: "ADD" is no "add".
  if (phrase !== phrase.toLowerCase()) return [words.map((word) => ({ word: [{ is: [word] }] }))];
  /** @param {string} sign */
  const written = (sign) => words.map((word) => (WRITTEN.get(word)?.includes(sign) ? /** @type {string} */ (WRITTEN.get(word)) : word));
  const hyphens = written('-');
  /** @type {Position[]} */
  const own = words.map((word, i) => (word === '*' ? { word: [{ re: '[\\p{L}\\p{N}].*' }] } : word === hyphens[i] ? word : { word: [word, hyphens[i]] }));
  // "down's" is two words, so it needs a pattern of its own.
  return words.some((word, i) => word !== written("'")[i]) ? [own, written("'")] : [own];
}

/** What can stand between both sides, as in "he or she". Without a word, it is "gave her his book". @type {Position[][]} */
const JOINS = [[], [{ word: ['and', 'or', '/'] }], ['and/or']];

/**
 * The exceptions of a pattern with two sides, such as "he" and "she": one phrase of each side, in both orders.
 * @param {string[][]} sides
 */
function bothSides(sides) {
  /** The phrases of a side. All single words are one position. @param {string[]} phrases @returns {Position[]} */
  const starts = (phrases) => {
    const words = phrases.filter((phrase) => !/[ ']/.test(phrase)).flatMap((word) => [word, ...(WRITTEN.has(word) ? [/** @type {string} */ (WRITTEN.get(word))] : [])]);
    return [...(words.length > 1 ? [{ word: words }] : words), ...phrases.filter((phrase) => /[ ']/.test(phrase))];
  };
  /** The end of an exception needs no "he'd", because "he" covers it. @param {string[]} phrases */
  const ends = (phrases) => starts(phrases.filter((phrase) => !phrases.some((other) => phrase.startsWith(`${other} `) || phrase.startsWith(`${other}'`))));
  return [sides, [sides[1], sides[0]]].flatMap(([a, b]) => starts(a).flatMap((start) => ends(b).flatMap((end) => JOINS.map((join) => [start, ...join, end]))));
}

/** A pattern of retext-equality. @param {import('acorn').Expression | import('acorn').SpreadElement | null} node */
function equality(node) {
  const { id, type, categories, inconsiderate, considerate, condition, note, apostrophe, ...more } = Object.fromEntries(pairs(/** @type {import('acorn').Expression} */ (node), 'patterns'));
  const entry = text(id, 'patterns');
  /** One item can hold two phrases: "front man, frontman". */
  const phrases = pairs(inconsiderate, 'patterns').flatMap(([key, side]) => key.split(', ').map((phrase) => ({ phrase, side: text(side, 'patterns') })));
  const sides = [...new Set(phrases.map((p) => p.side))].map((side) => phrases.filter((p) => p.side === side).map((p) => p.phrase));
  const kind = text(type, 'patterns');
  if (Object.keys(more).length || !['basic', 'or'].includes(kind) || (kind === 'or' && sides.length !== 2)) throw new Error(`"patterns" has an unknown form at "${entry}"`);
  const better = considerate ? pairs(considerate, 'patterns').slice(0, 3).map(([key]) => `"${key}"`) : [];
  const when = condition ? ` ${text(condition, 'patterns')}` : '';
  const not = kind === 'or' ? bothSides(sides) : undefined;
  return { list: 'equality', entry, rules: phrases.flatMap(({ phrase }) => forms(phrase).map((pattern) => ({
    pattern, ...(not && { not }), ...(better.length && { message: `Consider ${better.join(', ').replace(/, (?="[^"]*"$)/, ' or ')} instead of "{text}"${when}.` }),
  }))) };
}

/** Rows of plainlanguage.gov with a mistake: "inspite", "method" from another row, and "command" without its "this". The phrases, and the replacements. @type {Record<string, [string, string]>} */
const CORRECTED = {
  notwithstanding: ['notwithstanding', 'in spite of, still'],
  minimize: ['minimize', 'decrease'],
  'this activity, command': ['this activity, this command', 'us, we'],
};

/** rules: if the entry has more than one. @type {Record<string, (files: Record<string, string>) => (Partial<Omit<SourceRule, 'from'>> & { list: string, entry: string, rules?: Omit<SourceRule, 'from'>[] })[]>} */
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
    return pairs(variable(files['package/lib/patterns.js'], 'patterns'), 'patterns').map(([entry, value]) => {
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
  'writing-style': (files) => {
    const settings = Object.fromEntries(pairs(parseExpressionAt(files['SublimeWritingStyle.sublime-settings'], 0, { ecmaVersion: 'latest' }), 'settings'));
    return [
      ...phrases('weasel', texts(settings.weasel_words, 'weasel_words')),
      ...phrases('extra', texts(settings.extra_words, 'extra_words')),
      { list: 'passive', entry: 'passive' },
      { list: 'repeated-word', entry: 'repeated-word' },
    ];
  },
  alex: (files) => [
    ...items(variable(files['package/lib/en.js'], 'patterns'), 'patterns').map(equality),
    ...pairs(variable(files['package/index.js'], 'cuss'), 'cuss').map(([entry, rating]) => {
      if (rating.type !== 'Literal' || ![0, 1, 2].includes(/** @type {number} */ (rating.value))) throw new Error(`"cuss" has an unknown rating at "${entry}"`);
      return { list: rating.value === 0 ? 'cuss-mild' : 'cuss', entry, pattern: entry };
    }),
  ],
  hedges: (files) => phrases('list', list(files['package/index.js'], 'hedges')),
  fillers: (files) => phrases('list', list(files['package/index.js'], 'fillers')),
  plainlanguage: (files) => Object.values(files)[0].split('\n---- | ----\n')[1].split('\n').filter((line) => line.includes('|')).map((line) => {
    const [entry, second] = line.replaceAll('**', '').split('|').map((cell) => cell.trim());
    const [phrases, better] = CORRECTED[entry] ?? [entry, second];
    const fix = fixes(better.split(', ').map((text) => (text === '(omit)' ? 'remove' : text)));
    // Such a phrase is no plain words, and decisions.json has its reason.
    return { list: 'list', entry, rules: /[/_]/.test(entry) ? [] : phrases.split(', ').map((pattern) => ({ pattern, ...(fix && { fix }) })) };
  }),
  'weasel-words-german': (files) => weasels(files['package/weasel.js'], 'list', 'zu'),
};

/** @param {Record<string, string>} files path -> text @param {{ name: string }} source @returns {Read} */
export function read(files, { name }) {
  const found = SOURCES[name](files).map(({ list, entry, pattern, rules, ...rest }) => ({ id: `${name}:${list}:${entry}`, rules: rules ?? (pattern === undefined ? [] : [{ pattern, ...rest }]) }));
  return {
    entries: found.map(({ id }) => ({ id })),
    rules: found.flatMap(({ id, rules }) => rules.map((rule) => ({ from: [id], ...rule }))),
  };
}
