// @ts-check
// Word lists of all sources that are plain lists. It parses a source and never runs it.
import { parse, parseExpressionAt } from 'acorn';
import { sentences } from '../../src/words.js';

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

/** What `module.exports` holds. @param {string} code */
const exported = (code) => parse(code, { ecmaVersion: 'latest' }).body.map((s) => (s.type === 'ExpressionStatement' && s.expression.type === 'AssignmentExpression' ? s.expression.right : undefined))[0];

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
/** @typedef {{ from: string[], pattern?: string | Position[], line?: string, case?: true, not?: (string | Position[])[], fix?: import('../../src/engine.js').Fix[], message?: import('../../src/engine.js').Fix,
 *   mark?: [number, number], id?: string, explains?: true, on?: boolean, lt?: true }} SourceRule explains: the message also holds beside a replacement. on: false if the source has the rule off. lt: LanguageTool has it on at first. pattern: a text is a phrase, also inside a list of positions. line: an expression in place of the pattern, and then each text in `not` is one too. case: upper and lower case matter in `line` */
/** @typedef {{ bad: { text: string, start?: number, end?: number, fixes?: string[] }[], good?: string[] }} Examples start and end: the marked part of a wrong text */
/** reason: why this entry has no rule. examples: by entry ID. @typedef {{ entries: { id: string, reason?: string }[], rules: SourceRule[], examples?: Record<string, Examples> }} Read */

/** @param {string} name @param {string[]} texts */
const phrases = (name, texts) => texts.map((entry) => ({ list: name, entry, pattern: entry }));

/** The words of a `weasel.js`. Its exceptions give no finding after the word `too`. @param {string} name @param {string[]} words @param {string[]} exceptions @param {string} too */
function weasels(name, words, exceptions, too) {
  return phrases(name, words).map((e) => (exceptions.includes(e.entry) ? { ...e, not: [`${too} ${e.entry}`] } : e));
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

/**
 * All texts that a short expression fits. It knows letters, sets such as "[- ]", groups, "|" and "?".
 * @param {string} source @param {number} [limit] more texts are an error
 */
export function expand(source, limit = Infinity) {
  let i = 0;
  /** @returns {string[]} */
  const group = () => {
    /** @type {string[]} */
    const done = [];
    let texts = [''];
    while (i < source.length && source[i] !== ')') {
      const sign = source[i++];
      if (sign === '|') {
        done.push(...texts);
        texts = [''];
        continue;
      }
      let next = [sign];
      if (sign === '\\') next = [source[i++]];
      if (sign === '[') {
        const end = source.indexOf(']', i);
        next = [...source.slice(i, end)];
        i = end + 1;
      }
      if (sign === '(') {
        if (source.startsWith('?:', i)) i += 2;
        next = group();
        i++;
      }
      if (source[i] === '?') {
        i++;
        next.unshift('');
      }
      texts = texts.flatMap((text) => next.map((end) => text + end));
      if (texts.length > limit) throw new RangeError(`over ${limit} texts`);
    }
    return [...done, ...texts];
  };
  return group();
}

/** Pairs of terminology that make no word, such as "colocatee", or that fit no word, such as "code basees". */
const CORRECTED_TERMS = /** @type {Record<string, [string, string]>} */ ({
  'co[- ]locat(ion|ing|e|ed)': ['co[- ]locat(ion|ing|e|ed)', 'colocat$1'],
  'code[- ]base(es)?': ['code[- ]base(s)?', 'codebase$1'],
  'copy[- ]past(e|ed|ing)?': ['copy[- ]past(e|ed|ing)', 'copypast$1'],
  'open-?source(ed?)': ['open-?source(d)', 'open source$1'],
});

/** Names that are also a word, a first name or a command. In small letters they are only advice. */
const ALSO_WORDS = new Set(`Android Ansible AVA AWK Azure Bash cURL Docker DOM Electron Git GNU Homebrew ID IDE Java Jest LaTeX Markdown McConnell McKenzie MIME RESTful Sass Slack Yarn ZIP Zsh`.split(' '));

/** Phrases of terminology that often have another meaning or another place in a sentence: "a house built in 1990", "tests change logs". They are only advice. */
const OFTEN_OTHER = new RegExp(`^(?:${[
  '(?:front|back) ends?', 'end to end', 'built ins?', 'by products?', '(?:client|server) side', 'higher order', 'key value', 'off by one', 'trade offs?', '3rd party', 'change logs?', 'check box(?:es)?',
  'lock files?', 'touch screens?', 'over engineer(?:ing|ed)', 'local[ -]storage', 'styled components', 'common\\.js', 'react\\.js', 'angular.?js', 'salesforces?', 'saleforces', 'os x', 'mac os', "(?:api|id|url)['’]s",
  'he or she', 'he/she', '\\(s\\)he', 'indexes', 'function arguments?',
].join('|')})$`, 'i');

/** Other names with the letters of an entry of terminology or stop-words: the trademark UNIX, Cisco IOS, Uri Geller, an IDS, the Amazon Appstore, a file README. A rule never reports them. @type {Record<string, string[]>} */
const OTHER_NAMES = {
  Unix: ['UNIX'], iOS: ['IOS'], GUI: ['Gui'], URI: ['Uri'], URIs: ['Uris'], "API['’]?s": ['Apis'], tilda: ['Tilda'], e2e: ['E2E'], "id['’]?s": ['IDS'], 'to-?do(s)?(?=[ ,.])': ['TODO', 'TODOS'], 'readme(s)?': ['README', 'READMEs'], AppStore: ['Appstore'],
  weblog: ['Weblog'],
  grok: ['Grok'], ie: ['IE'], 'ie.': ['IE'], eg: ['EG'], 'eg.': ['EG'], us: ['US'],
};
/** Phrases around an entry that have another meaning. @type {Record<string, (string | Position[])[]>} */
const OTHER_PHRASES = {
  '\\bHTTP(?!:)': ['http:'], '\\bHTTPS(?!:)': ['https:'], 'V[ -]?S[ -]?Code': [[{ word: [{ is: ['vs', 'Vs'] }] }, 'code']],
  'outside of': ['the outside of'], furthermore: [[{ word: [{ re: '[\\p{L}\\p{N}].*' }] }, 'furthermore']],
};
/** What gives no finding of an entry. @param {string} entry @returns {(string | Position[])[]} */
export const exceptions = (entry) => [...(OTHER_NAMES[entry] ? [[{ word: [{ is: OTHER_NAMES[entry] }] }]] : []), ...(OTHER_PHRASES[entry] ?? [])];

/** The words of a phrase with exactly these letters. @param {string} phrase @returns {Position[]} */
export const exact = (phrase) => sentences(phrase, 'en').flatMap((s) => s.words.map((w) => ({ word: [{ is: [w.text] }] })));

/** Where a rule that only lowers a capital says nothing: after the start of the sentence or a sign, and beside a word with a capital, because "Internet Archive" and "Alexa Internet" are names. @param {string} word @returns {(string | Position[])[]} */
export function notLowered(word) {
  /** @param {string} re @returns {Position} */
  const cased = (re) => ({ word: [{ re, case: true }] });
  return [[{ word: [{ at: 'start' }, { re: '[^\\p{L}\\p{N}]+' }] }, word], [cased('(?!(?:The|An?)$)\\p{Lu}.*'), word], [word, cased('\\p{Lu}.*')], [word, '&'], `${word} explorer`];
}

/** The message for a replacement that is only advice. @param {string} fix */
export const advice = (fix) => `Consider "${fix}" instead of "{text}" if it means the same here.`;

/** An entry of terminology: a name, or an expression with its replacement. @param {import('acorn').Expression | import('acorn').SpreadElement | null} node */
function term(node) {
  const [source, put] = node?.type === 'ArrayExpression' ? texts(node, 'terms') : [text(node, 'terms'), undefined];
  // In JSON, "\b" is a control character, and two entries hold it by mistake.
  const entry = source.replaceAll('\b', '\\b');
  const not = exceptions(entry);
  if (put === undefined) {
    const rule = ALSO_WORDS.has(entry) ? { pattern: [{ word: [{ is: [entry.toLowerCase()] }] }], message: advice(entry) } : { pattern: entry, fix: [entry] };
    return { list: 'list', entry, rules: [{ ...rule, ...(not.length && { not }) }] };
  }
  const [expression, better] = CORRECTED_TERMS[entry] ?? [entry, put];
  // Whole words need no "\b", and no look at what stands beside them. notLowered and OTHER_PHRASES have the rest.
  const find = expression.replace(/^\(\?<=.* \)/, '').replace(/\\b|\(\?[=!][^)]*\)/g, '');
  /** @type {Omit<SourceRule, 'from'>[]} */
  const rules = [];
  /** The texts with a fix, by the words before the last one. @type {Map<string, { last: string, fix: string }[]>} */
  const groups = new Map();
  for (const form of expand(find.replace('(\\w*)', '(s)?'))) {
    const fix = form.replace(new RegExp(find, 'i'), better);
    const words = sentences(form, 'en')[0].words.map((w) => w.key.toLowerCase());
    const last = /** @type {string} */ (words.pop());
    if (fix === form.toLowerCase()) {
      if (!words.length) rules.push({ pattern: form, not: [...not, ...notLowered(form)], fix: [fix] });
    } else if (OFTEN_OTHER.test(form)) rules.push({ pattern: [...words, last].map((word) => one([word])), message: advice(fix) });
    else {
      const key = JSON.stringify(words);
      const group = groups.get(key) ?? groups.set(key, []).get(key);
      if (!group?.some((item) => item.last === last)) group?.push({ last, fix });
    }
  }
  for (const [key, items] of groups) {
    const words = JSON.parse(key);
    /** @param {{ last: string }[]} some @param {import('../../src/engine.js').Fix} fix @param {Position} [position] */
    const add = (some, fix, position = one(some.map((item) => item.last))) => rules.push({ pattern: [...words.map((/** @type {string} */ word) => one([word])), position], ...(not.length && { not }), fix: [fix] });
    const [{ last, fix }] = items;
    const start = fix.slice(0, -last.length);
    if (items.every((item) => item.fix === fix)) add(items, fix);
    // The last word stays: "web sites" to "sites".
    else if (words.length && items.every((item) => item.fix === start + item.last)) add(items, [...(start && [start]), { n: words.length + 1, letters: 'alllower' }]);
    else if (words.length) for (const item of items) add([item], item.fix);
    else {
      const more = find.includes('(\\w*)') ? [{ re: `${last}\\w+` }] : [];
      add(items, [{ n: 1, find, put: better }], { word: [...items.map((item) => item.last), ...more] });
    }
  }
  return { list: 'list', entry, rules: [...new Map(rules.map((rule) => [JSON.stringify(rule), rule])).values()] };
}

/** A position for these words. A word with a hyphen is a list, because "life-cycle" and "life cycle" would get the same ID, and so is "'s", because the compiler would cut it in two. @param {string[]} words @returns {Position} */
const one = (words) => (words.length > 1 || /['-]/.test(words[0]) ? { word: words } : words[0]);

export const START = { word: [{ at: /** @type {const} */ ('start') }] };
/** "So" at the start of a sentence, for all sources that report it. */
export const SO = { pattern: [START, 'so'], not: ['so that', 'so on', 'so as to'] };

/** rules: if the entry has more than one. @type {Record<string, (files: Record<string, string>) => (Partial<Omit<SourceRule, 'from'>> & { list: string, entry: string, rules?: Omit<SourceRule, 'from'>[] })[]>} */
const SOURCES = {
  'write-good': (files) => {
    return [
      ...weasels('weasel', list(files['package/weasel.js'], 'weasels'), list(files['package/weasel.js'], 'exceptions'), 'too'),
      // The list holds stems, and the expression of the source adds the "y".
      ...phrases('adverb', [...list(files['package/adverbs.js'], 'adverbs').map((stem) => `${stem}y`), ...list(files['package/adverbs.js'], 'weakens')]),
      ...phrases('too-wordy', list(files['package/too-wordy.js'], 'wordyWords')),
      ...phrases('cliches', list(files['package/cliches.js'], 'cliches')),
      ...phrases('e-prime', list(files['package/e-prime.js'], 'toBe')),
      { list: 'so', entry: 'so', ...SO },
      { list: 'there-is', entry: 'there-is', pattern: [START, 'there', { word: ['is', 'are'] }] },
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
  terminology: (files) => items(parseExpressionAt(Object.values(files)[0], 0, { ecmaVersion: 'latest' }), 'terms').map(term),
  'stop-words': (files) => Object.values(files)[0].split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => {
    // The source knows only ">", so its line "typically -> usually" never matches there.
    const [entry, better] = line.split(/\s*-?>\s*/);
    const [not, fix] = [exceptions(entry), better && fixes([better])];
    // The source takes "bur(y|ied) the hatchet" as a text.
    return { list: 'list', entry, rules: (entry.includes('|') ? expand(entry) : [entry]).map((pattern) => ({ pattern, ...(not.length && { not }), ...(fix && { fix }) })) };
  }),
  'weasel-words-german': (files) => weasels('list', list(files['package/weasel.js'], 'weasels'), list(files['package/weasel.js'], 'exceptions'), 'zu'),
  rousseau: (files) => {
    const file = (/** @type {string} */ name) => exported(files[`package/lib/en/${name}.js`]);
    const weasel = Object.fromEntries(pairs(file('data/weasel'), 'weasel'));
    /** Some texts hold the invisible character U+FEFF. @param {import('acorn').Expression | import('acorn').SpreadElement | null} node @param {string} name */
    const clean = (node, name) => text(node, name).replaceAll('\uFEFF', '').trim();
    /** @param {import('acorn').Expression | undefined} node @param {string} name */
    const objects = (node, name) => items(node, name).map((item) => Object.fromEntries(pairs(/** @type {import('acorn').Expression} */ (item), name)));
    const lists = {
      weasel: weasels('weasel', texts(weasel.list, 'weasel'), texts(weasel.exceptions, 'weasel'), 'too'),
      // src/coderules/en.js has these words. The second text is the past tense, and no replacement.
      passive: objects(Object.fromEntries(pairs(file('data/passive'), 'passive')).list, 'passive').map(({ value }) => ({ list: 'passive', entry: clean(value, 'passive') })),
      simplicity: objects(file('data/simpler'), 'simplicity').map(({ value, replace }) => {
        const [entry, better] = [clean(value, 'simplicity'), clean(replace, 'simplicity')];
        // With ";", the text is a remark about several replacements.
        const fix = better.includes(';') ? undefined : fixes(better.split(', ').map((s) => (s.charAt(0).toLowerCase() + s.slice(1)).replace(/^omit$/, 'remove').replace(/^or /, '')));
        return { list: 'simplicity', entry, pattern: entry.replace(/,$/, ''), ...(fix && { fix }) };
      }),
      // The list holds stems, and the expression of the source adds the "y".
      adverbs: phrases('adverbs', texts(file('data/adverbs'), 'adverbs').map((stem) => `${stem}y`)),
    };
    const checks = pairs(file('index'), 'checks').map(([name]) => name).filter((name) => !Object.hasOwn(lists, name));
    return [...Object.values(lists).flat(), ...checks.map((entry) => ({ list: 'check', entry, ...(entry === 'so' && SO) }))];
  },
};

/** @param {Record<string, string>} files path -> text @param {{ name: string }} source @returns {Read} */
export function read(files, { name }) {
  const found = SOURCES[name](files).map(({ list, entry, pattern, rules, ...rest }) => ({ id: `${name}:${list}:${entry}`, rules: rules ?? (pattern === undefined ? [] : [{ pattern, ...rest }]) }));
  return {
    entries: found.map(({ id }) => ({ id })),
    rules: found.flatMap(({ id, rules }) => rules.map((rule) => ({ from: [id], ...rule }))),
  };
}
