// @ts-check
// slopless: its phrases, its templates and its frames for a generic lead-in. It parses the files and never runs them.
import { parse } from 'acorn';
import { sentences } from '../../src/words.js';

/** @typedef {import('./lists.js').SourceRule} SourceRule */
/** Entries with the same rules. @typedef {{ entries: string[], rules: Omit<SourceRule, 'from'>[] }} Item */

/** The value of a node that holds only texts and numbers, and undefined for all others. A set and a map become lists. @param {any} node @returns {any} */
function valueOf(node) {
  if (node?.type === 'Literal') return node.value;
  if (node?.type === 'ArrayExpression') return node.elements.map(valueOf);
  if (node?.type === 'ObjectExpression') return Object.fromEntries(node.properties.map((/** @type {any} */ p) => [p.key.name ?? p.key.value, valueOf(p.value)]));
  return node?.type === 'NewExpression' ? valueOf(node.arguments[0]) : undefined;
}

/** What the variables of a file hold. @param {string} code @returns {Record<string, any>} */
const constants = (code) => Object.fromEntries(parse(code, { ecmaVersion: 'latest', sourceType: 'module' }).body
  .map((s) => (s.type === 'ExportNamedDeclaration' ? s.declaration : s))
  .flatMap((s) => (s?.type === 'VariableDeclaration' ? s.declarations.map((d) => [/** @type {any} */ (d.id).name, valueOf(d.init)]) : [])));

/** The source looks only at words, so a "?" at the end of a phrase counts for nothing. @param {string} entry @returns {Item} */
const phrase = (entry) => ({ entries: [entry], rules: [{ pattern: entry.replace(/\?$/, '') }] });

/**
 * The values of a slot as positions. Values that differ in only one word share them, so a mixture of two values, such as "in part of", never fits.
 * @param {string[]} values @returns {string[][][]}
 */
function shared(values) {
  /** @type {string[][][]} */
  const out = [];
  for (const words of values.map((value) => sentences(value, 'en').flatMap((s) => s.words.map((w) => w.key.toLowerCase())))) {
    const wide = (/** @type {string[][]} */ group) => group.flatMap((list, i) => (list.length > 1 || !list.includes(words[i]) ? [i] : []));
    const group = out.find((g) => g.length === words.length && wide(g).length < 2);
    if (!group) out.push(words.map((word) => [word]));
    else for (const i of wide(group)) if (!group[i].includes(words[i])) group[i].push(words[i]);
  }
  return out;
}

/** A template such as "in {noun} of" as word patterns that fit exactly its texts. @param {string} entry @param {Record<string, string[]>} slots @returns {Item} */
function template(entry, slots) {
  /** @type {import('../../src/engine.js').Position[][]} */
  let patterns = [[]];
  entry.split(/\{([^}]+)\}/).forEach((part, i) => {
    const groups = shared(i % 2 ? slots[part] : [part]);
    // The compiler splits a text into words again, and "n't" would become three.
    patterns = patterns.flatMap((before) => groups.map((group) => [...before, ...group.map((words) => (words.length > 1 || words[0].includes("'") ? { word: words } : words[0]))]));
  });
  return { entries: [entry], rules: patterns.map((pattern) => ({ pattern })) };
}

/** @param {{ slots: Record<string, string[]>, templates: string[] }[]} groups */
const templates = (groups) => groups.flatMap(({ slots, templates }) => templates.map((entry) => template(entry, slots)));

/** An expression for one of these phrases, with both kinds of apostrophe. @param {string[]} phrases */
const oneOf = (phrases) => `(?:${phrases.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/'/g, "['’]").replace(/ /g, '\\s+')).join('|')})`;
/** @param {string[]} words */
const wordOf = (words) => `\\b${oneOf(words)}\\b`;
/** A whole sentence with something in it. As an exception, it stops each match in this sentence. @param {string} inside */
const sentenceWith = (inside) => `(?<![^.!?])[^.!?]*${inside}[^.!?]*`;
/** A phrase that is right in some sentences. @param {string} entry @param {string[]} insides what these sentences hold @returns {Item} */
const unlessBeside = (entry, insides) => ({ entries: [entry], rules: [{ line: `\\b${entry}\\b`, not: insides.map(sentenceWith) }] });

/** Before the first word of a sentence, and after its last word. */
const [START, END] = ['(?<=^|[.!?…]["”’)\\]]?\\s)', '(?=\\s*(?:[.!?…]|$))'];
/** A word, and what separates two words of a sentence. The source sees no sign and no hyphen. */
const [WORD, GAP] = ["[\\w'’]+", "[^\\w'’.!?…]+"];
/** The words that the source skips at the start of a sentence. */
const SKIPPED = '(?:(?:however,|but|and|so)\\s+)?';

/** The frames of generic-signposting that need no word classes, as two expressions. @param {(path: string) => string} file */
function signposts(file) {
  /** @type {Record<string, any>} */
  const words = Object.assign({}, ...['generic-signposting', 'private/abstract-cost-frame', 'private/discourse-evaluation', 'private/discourse-vocabulary', 'private/evaluative-colon-frame', 'private/evaluative-frame', 'private/reaction-frame', 'private/relative-discourse-frame'].map((name) => constants(file(`rules/syntactic-patterns/lead-ins/${name}.js`))));
  const concrete = constants(file('shared/matchers/concrete-evidence.js'));
  // What the source takes as a sign of a real statement.
  const not = [`(?:\\d|${wordOf(concrete.LOCATION_PASSIVES)}\\s+${wordOf(concrete.LOCATION_LINKS)}|${wordOf([...concrete.MEDICAL_PLACE_TOKENS, ...concrete.IMPLEMENTATION_SUMMARY_TOKENS])})`,
    `(?:${wordOf(concrete.AUTHORITY_CONCRETE_TOKENS)}[^.!?]*${wordOf(concrete.SUMMARY_CONNECTORS)}|${wordOf(concrete.SUMMARY_CONNECTORS)}[^.!?]*${wordOf(concrete.AUTHORITY_CONCRETE_TOKENS)})`].map(sentenceWith);
  const [adjective, noun] = [words.FRAME_ADJECTIVES, words.FRAME_NOUNS].map(oneOf);
  const be = wordOf(words.ABSTRACT_FRAME_VERBS);
  const frames = [
    `the\\s+(?:${adjective}\\s+)?${noun}\\s+worth\\s+(?:noticing|watching|tracking|caring\\s+about|paying\\s+attention\\s+to)\\b`,
    `the\\s+${adjective}\\s+${noun}\\s+${oneOf(words.VAGUE_FRAME_VERBS)}\\s+${oneOf(words.VAGUE_FRAME_LOCATIONS)}${END}`,
    `${oneOf(words.FRAME_DETERMINERS)}\\s+${adjective}\\s+${noun}s?\\s+(?:${oneOf(words.FRAME_LOCATORS.map((/** @type {string[]} */ l) => l.join(' ')))}\\s+)?${oneOf(words.FRAME_LINKING_VERBS)}\\b`,
    'the\\s+useful\\s+alternative(?:\\s+is|s\\s+are)\\b',
    // At most 8 words, with a judgement at the end.
    `(?=${WORD}(?:${GAP}${WORD}){2,7}${END})(?:this|that|it|the(?:${GAP}(?!${be})${WORD}){0,4}${GAP}${oneOf(words.DISCOURSE_SUBJECT_HEADS)})(?:${GAP}${WORD}){0,5}?${GAP}${be}(?:${GAP}${WORD}){0,5}?${GAP}${oneOf(words.EVALUATION_TAILS)}${END}`,
    `the\\s+${oneOf(words.POINT_NOUNS)}\\s+is\\s+to\\s+${WORD}`,
    `what\\s+(?:helps|works|changes)\\s+is\\s+${oneOf(words.WHAT_FRAME_TAIL_STARTERS)}\\b`,
    'what\\s+matters\\s+most\\b',
    `what\\s+(?:helped|worked|changed)\\s+(?:more|most)${END}`,
    `here(?:['’]s|\\s+is)\\s+the\\s+${oneOf(words.REACTION_NOUNS)}\\s+that\\s+(?:got|hit|surprised|stuck\\s+with)\\s+(?:me|us)${END}`,
    `in\\s+a\\s+world\\s+where\\b[^.!?]*\\bbecomes\\b[^.!?]*\\b${oneOf(words.EMPTY_ADVANTAGE_WORDS)}${END}`,
    `if\\s+we\\s+(?=(?:want|care)\\b)(?=[^.!?]*${wordOf(words.CONDITIONAL_ABSTRACTIONS)})(?=[^.!?]*\\b(?:need|care)\\b)${WORD}`,
    `(?:it|this)\\s+is\\b[^.!?]*${wordOf(words.PROFOUND_TAILS)}`,
    'this\\s+is\\s+the\\s+moment\\s+to\\b[^.!?]*\\bover\\b',
    'the\\s+fun\\s+part\\s+is\\s*:',
  ];
  const head = `${oneOf(words.DETERMINERS)}\\s+(?:${oneOf(words.RELATIVE_FRAME_MODIFIERS)}\\s+)?${oneOf(words.RELATIVE_FRAME_HEADS)}`;
  // These count also with concrete details.
  const always = [
    `each\\s+(?=[^.!?]*\\shas\\s+a\\s+source)(?=[^.!?]*\\sa\\s+reveal)(?=[^.!?]*(?:next\\s+move|buyer))${WORD}`,
    `${head}\\s+that\\s+${oneOf(words.RELATIVE_HELPER_VERBS)}\\s*:`,
    `${head}\\s+that\\s+(?:made|makes)(?:${GAP}${WORD}){1,5}?${GAP}${oneOf(words.RELATIVE_USEFULNESS_ADJECTIVES)}\\s+(?:are|is|was|were)\\s+${oneOf(words.RELATIVE_EVALUATIONS)}${END}`,
    `(?:here|this|that)(?:['’]s|\\s+(?:is|was))\\s+(?:an?|the)\\s+${oneOf(words.DEICTIC_EVALUATIVE_ADJECTIVES)}\\s+${oneOf(words.DEICTIC_DISCOURSE_NOUNS)}(?=[.!?:;,]|$)`,
    `what\\s+matters\\s+is\\s+(?!${oneOf(words.WHAT_MATTERS_CLAUSE_STARTERS)}\\b)${WORD}`,
  ];
  const { SUBJECT_HEADS, EVALUATIVE_LINKS, EVALUATIVE_ADJECTIVES, DISCOURSE_PREFIX_ADJECTIVES, DISCOURSE_PREFIX_NOUNS, QUANTITY_WORDS, MONTHS_AND_TIMES } = words;
  const judged = `\\s+${oneOf(EVALUATIVE_LINKS)}\\s+${oneOf(EVALUATIVE_ADJECTIVES)}`;
  // One colon in the sentence, and after the second form no number and no date.
  const colon = [
    `the\\s+(?:most\\s+)?${oneOf(DISCOURSE_PREFIX_ADJECTIVES)}\\s+${oneOf(DISCOURSE_PREFIX_NOUNS)}(?:${judged})?\\s*:(?=[^.!?:]*${WORD}[^.!?:]*(?:[.!?]|$))`,
    `(?:${WORD}\\s+){0,2}${oneOf(SUBJECT_HEADS)}${judged}\\s*:(?!\\s*["“'‘]|[^.!?]*(?:[\\d=<>+×÷\`:]|${wordOf([...QUANTITY_WORDS, ...MONTHS_AND_TIMES])}))(?=\\s*${WORD}${GAP}${WORD})`,
  ];
  const { determiner, modifier, link } = words.PATTERN.slots;
  const cost = `\\b${oneOf(determiner)}\\s+(?:${oneOf(modifier)}\\s+)?${oneOf(words.HEADS)}(?:['’]s|\\s+${oneOf(link)})\\s+(?:(?:lost|less|more|a\\s+loss\\s+of)\\s+)?${oneOf(words.PAYOFFS)}(?=\\s*(?:[.,;:!?]|$))`;
  const message = '"{text}" only announces a point. Write the point itself.';
  return [
    { line: [`${START}${SKIPPED}(?:${frames.join('|')})`, ...[...words.QUESTION_PATTERNS, ...words.ANSWER_PATTERNS, ...words.FRAME_PATTERNS].map((p) => wordOf([p]))].join('|'), not, message },
    { line: [`${START}${SKIPPED}(?:${always.join('|')})`, `${START}(?:${colon.join('|')})`, cost, ...[...words.TRANSITION_PATTERNS, ...words.CONSULTATION_PATTERNS, ...words.NOTE_PATTERNS, ...words.SEQUENCE_PATTERNS].map((p) => wordOf([p]))].join('|'), message },
  ];
}

/** The rules that are one list of phrases, and the file of each. */
const PHRASES = {
  'academic-boilerplate': 'academic-slop/data/academic-boilerplate',
  'tortured-phrases': 'academic-slop/data/tortured-phrases',
  'genre-cliches': 'phrases/data/genre-cliches',
  'prohibited-phrases': 'phrases/data/prohibited-phrases',
  redundancy: 'phrases/data/redundancy-patterns',
  'self-help-cliches': 'phrases/data/self-help-cliches',
  'seo-filler': 'phrases/data/seo-filler',
  'skunked-terms': 'phrases/data/skunked-terms',
  'weasel-attribution': 'phrases/data/weasel-attribution',
  wordiness: 'phrases/data/wordiness-patterns',
};

/** The items of each rule that is a list. file: the text of a file, json: the value of a data file. @type {Record<string, (file: (path: string) => string, json: (path: string) => any) => Item[]>} */
const LISTS = {
  ...Object.fromEntries(Object.entries(PHRASES).map(([name, path]) => [name, (/** @type {unknown} */ _, /** @type {(path: string) => any} */ json) => json(path).map(phrase)])),
  'academic-formula-frames': (_, json) => templates(json('academic-slop/data/academic-formula-frames')),
  cliches: (_, json) => [...json('phrases/data/cliches').map(phrase), ...templates(json('phrases/data/cliche-templates'))],
  'corporate-speak': (file, json) => {
    const { LITERAL_DOUBLE_CLICK_CONTEXT, LEGAL_ENTITY_CONTEXT } = constants(file('rules/phrases/corporate-speak.js'));
    /** @type {Record<string, string[]>} */
    const usual = { 'double-click on': LITERAL_DOUBLE_CLICK_CONTEXT, 'next-generation growth': LEGAL_ENTITY_CONTEXT };
    return [...json('phrases/data/corporate-speak').map((/** @type {string} */ entry) => (usual[entry] ? unlessBeside(entry, [wordOf(usual[entry])]) : phrase(entry))), ...templates(json('phrases/data/corporate-abstraction-patterns'))];
  },
  'humble-bragger': (file) => constants(file('rules/phrases/humble-bragger.js')).HUMBLE_BRAGGER_PHRASES.map(phrase),
  'jargon-faker': (file) => {
    const { JARGON_FAKER_PHRASES, DEBUG_LITERAL_OBJECTS, OPTIMIZE_LITERAL_TARGETS } = constants(file('rules/phrases/jargon-faker.js'));
    const literal = (/** @type {string} */ entry) => (entry.startsWith('debug') ? DEBUG_LITERAL_OBJECTS : entry === 'optimizing for' ? OPTIMIZE_LITERAL_TARGETS : undefined);
    return JARGON_FAKER_PHRASES.map((/** @type {string} */ entry) => ({ entries: [entry], rules: [{ pattern: entry, ...(literal(entry) && { not: [[entry, { word: literal(entry) }]] }) }] }));
  },
  'llm-disclaimer': (file, json) => {
    const { START_PATTERNS, CONTAINS_PATTERNS, PREFIXES } = constants(file('rules/phrases/llm-disclaimer.js'));
    const more = json('phrases/data/llm-disclaimer-expansions');
    const message = '"{text}": an assistant wrote this about itself. Delete the sentence.';
    /** @type {import('../../src/engine.js').Position} */
    const start = { word: [{ at: 'start' }] };
    return [...[...START_PATTERNS, ...more.startsWith].map((entry) => ({ entries: [entry], rules: ['', ...PREFIXES].map((prefix) => ({ pattern: [start, prefix + entry], message })) })),
      ...[...CONTAINS_PATTERNS, ...more.contains].map((entry) => ({ entries: [entry], rules: [{ pattern: entry, message }] }))];
  },
  'narrative-cliches': (_, json) => templates(json('narrative-slop/data/narrative-cliches')),
  'prohibited-words': (file, json) => {
    const { META_CONTEXT_WORDS, STRONG_META_CONTEXT_WORDS, DOMAIN_CONTEXT_BY_WORD } = constants(file('rules/words/private/vocabulary-context.js'));
    const [about, field] = [wordOf(META_CONTEXT_WORDS), new Map(DOMAIN_CONTEXT_BY_WORD)];
    return json('words/data/prohibited-words').map((/** @type {string} */ entry) => unlessBeside(entry, [wordOf(STRONG_META_CONTEXT_WORDS), `${about}[^.!?]*${about}`, ...(field.has(entry) ? [wordOf(field.get(entry))] : [])]));
  },
  uncomparables: (_, json) => {
    const { comparators, fancyComparators, adjectives, exceptions } = json('phrases/data/uncomparables');
    // The code of the source adds the last exception, and "at least" and "at most".
    const excepted = [...exceptions, ['least', 'possible']].map((pair) => pair.join(' '));
    return [...comparators, ...fancyComparators].map((word) => {
      const words = adjectives.filter((/** @type {string} */ adjective) => !excepted.includes(`${word} ${adjective}`));
      return { entries: words.map((/** @type {string} */ adjective) => `${word} ${adjective}`), rules: [{ pattern: [word, { word: words }], ...(fancyComparators.includes(word) && { not: [`at ${word}`] }), message: '"{text}": this has no degrees. Write only the adjective.' }] };
    });
  },
};

/** @param {Record<string, string>} files path -> text @returns {import('./lists.js').Read} */
export function read(files) {
  const file = (/** @type {string} */ path) => files[`package/dist/${path}`];
  const json = (/** @type {string} */ path) => JSON.parse(file(`rules/${path}.json`));
  const names = Object.keys(constants(file('presets/everything.js')).everything.rules);
  const items = names.flatMap((name) => (Object.hasOwn(LISTS, name) ? LISTS[name](file, json).map(({ entries, rules }) => ({ from: entries.map((entry) => `slopless:${name}:${entry}`), rules }))
    : [{ from: [`slopless:check:${name}`], rules: name === 'generic-signposting' ? signposts(file) : [] }]));
  return { entries: items.flatMap(({ from }) => from.map((id) => ({ id }))), rules: items.flatMap(({ from, rules }) => rules.map((rule) => ({ from, ...rule }))) };
}
