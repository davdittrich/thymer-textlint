// @ts-check
// The checks of proselint. proselint.py reads the Python files and prints JSON, so "npm run rules" needs python3 and the tests do not.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { sentences } from '../../src/words.js';
import { advice, expand, fixes, notLowered } from './lists.js';

/** @typedef {Omit<import('./lists.js').SourceRule, 'from'>} Rule */
/** @typedef {{ list: string, kind: 'texts' | 'expression' | 'pairs' | 'consistency' | 'restricted', items: (string | [string, string])[], message: string, case?: true }} Check case: upper and lower case matter */

const { raw } = String;
/** The expressions that name no short list of texts. They search for whole words, like the padding of the source. @type {Record<string, Rule[]>} */
const EXPRESSIONS = {
  // The source reports "very well" not. The rule for "very" of an earlier source does, and one word gets one rule.
  'very(?! well)': [{ pattern: 'very' }],
  [raw`(^|^\n|\n\n)But\b`]: [{ line: raw`^But\b` }],
  [raw`\d{1,2} ?[ap]m`]: [{ pattern: [{ word: [{ re: raw`\d{1,2}[ap]m`, case: true }] }] }, { pattern: [{ word: [{ re: raw`\d{1,2}` }] }, { word: [{ is: ['am', 'pm'] }] }] }],
  [raw`\d{1,2}[ap]\.?m\.?`]: [{ line: raw`\b\d{1,2}[ap]m\b` }],
  // Not "10:12 p.m."
  [raw`12 ?[ap]\.?m\.?`]: [{ line: raw`(?<!:)\b12 ?[ap]\.?m\b\.?` }],
  [raw`\d0\'s`]: [{ line: raw`\b\d0['’]s\b` }],
  [raw`\d\d\d0\'s`]: [{ line: raw`\b\d\d\d0['’]s\b` }],
  // Only a dash, because the source also reports "from 10:30". Not "from 2019-20 to 2022".
  [raw`from \d+[^ \t\n\r\f\v\w_\.]\d+`]: [{ line: raw`\bfrom \d+[-–—]\d+\b(?!\S* to\b)` }],
  [raw`up to \d{1,3}% ?[-\x{2014}\x{2013}]{0,3} ?(?:or|and) more\W?`]: [{ line: raw`\bup to \d{1,3}% ?[-–—]{0,3} ?(?:or|and) more\b`, message: '"Up to" and "or more" say the opposite.' }],
  [raw`\B\$[\d]* ?(?:dollars|usd|us dollars)\b`]: [{ line: raw`\B\$\d* ?(?:dollars|usd|us dollars)\b` }],
  // The words with a hyphen that start with an adverb. The rest of these words with "ly" are no adverbs.
  [raw`\s[^\s-]+ly-`]: [{ pattern: [{ word: [{ re: '[^-]+ly-[^-]+' }] }], not: [[{ word: [{ re: `(?:${[
    'ally', 'anomaly', 'apply', 'assembly', 'belly', 'bully', 'butterfly', 'curly', 'daily', 'deadly', 'early', 'elderly', 'family', 'fly', 'friendly', 'holy', 'hourly', 'italy', 'jelly', 'july', 'kindly',
    'likely', 'lively', 'lonely', 'lovely', 'monopoly', 'monthly', 'multiply', 'nightly', 'only', 'orderly', 'poly', 'quarterly', 'rally', 'reply', 'silly', 'supply', 'ugly', 'unlikely', 'weekly', 'yearly',
  ].join('|')})-.*` }] }]] }],
  [raw`i ?(?:feel|am feeling|am|'m|'m feeling) nauseous`]: ['i feel', 'i am feeling', 'i am', "i'm", "i'm feeling"].map((start) => ({ pattern: `${start} nauseous` })),
  [raw`\w*(?:!|\?){2,}`]: [{ line: raw`(?:\b\w+)?[!?]{2,}` }],
  [raw`\. {3}`]: [{ line: raw`\. {3}` }],
  // Not the hexadecimal number "0x10".
  [raw`\d+ ?x ?\d+`]: [{ line: raw`\b(?!0x)\d+ ?x ?\d+\b` }],
  [raw`\bthe 'take-home message'\B`]: [{ pattern: "the 'take-home message'" }],
  [raw`\bMeantime,\B`]: [{ pattern: [{ word: [{ is: ['Meantime'] }] }, ','], fix: ['Meanwhile,'] }],
  // The source puts the mark before "meantime" outside of the match.
  [raw`\b[;,] meantime,\B`]: [{ pattern: [{ word: [';', ','] }, 'meantime', ','], fix: [[{ n: 1 }, ' meanwhile,']] }],
  // Texts that the source reads as an expression, or with a wrong letter.
  'will wonders never cease?': [{ pattern: 'will wonders never cease' }],
  'heath care coverage': [{ pattern: 'health care coverage' }],
  'The preceeding discussion': [{ pattern: 'the preceding discussion' }],
  // Not a row of dots, as in a table of contents.
  [raw`\.\.\.`]: [{ line: raw`(?<!\.)\.{3}(?!\.)` }],
  // "We could of course go", and "it would of necessity end"
  ...Object.fromEntries(['could of', 'should of', 'would of'].map((text) => [text, [{ pattern: text, not: [`${text} course`, `${text} necessity`] }]])),
  [raw`\B'till?\b`]: [{ pattern: ["'", { word: ['til', 'till'] }], fix: ['till'] }],
};

/** What src/coderules/ reports. rules/manual/ names these entries. */
const CODE = ['lexical_illusions', 'typography.punctuation.exclamation', 'typography.symbols.curly_quotes'];

/** The lists whose message says no more than the name of its group, or insults the reader. */
const NO_MESSAGE = /^(?:cliches|weasel_words|misc\.(?:greylist|pretension|debased|tense_present)|social_awareness)(?:\.|$)/;

/** Replacements with a wrong letter or a sign that does not belong to them. @type {Record<string, string>} */
const CORRECTED = {
  contigency: 'contingency', vaipidity: 'vapidity', transshiped: 'transshipped', cranded: 'craned', 'statute of limitationas': 'statute of limitations', 'charged with...': 'charged with', 'strange.': 'strange',
};

/** The words of a phrase with exactly these letters. @param {string} phrase @returns {import('./lists.js').Position[]} */
const exact = (phrase) => sentences(phrase, 'en').flatMap((s) => s.words.map((w) => ({ word: [{ is: [w.text] }] })));

/** The rules of one item. @param {Check} check @param {string} item @param {string} [better] @returns {Rule[]} */
function rules({ list, kind, message, case: cased }, item, better) {
  if (CODE.includes(list) || kind === 'consistency' || kind === 'restricted') return [];
  const fix = better === undefined ? undefined : fixes((CORRECTED[better] ?? better).replaceAll('\\', '').split(/' or '?| \/ /));
  const text = fix ? advice(fix.join('" or "')) : NO_MESSAGE.test(list) ? undefined : message.replace(/'?\{\}'?/, '"{text}"').replace(' a a ', ' a ').replace('aquiescence', 'acquiescence');
  // expand() does not know "\d", "." and "{2,4}".
  const found = EXPRESSIONS[item] ?? (/\\d|\{/.test(item) ? [{ line: raw`\b(?:${item})\b` }] : expand(item).map((phrase) => ({
    pattern: cased ? exact(phrase) : phrase,
    // "Winter" to "winter"
    ...(cased && better === phrase.toLowerCase() && { not: notLowered(better) }),
    // "at most complete" is right
    ...(list === 'uncomparables' && /^(?:most|least) /.test(phrase) && { not: [`at ${phrase}`] }),
  })));
  return found.map((rule) => ({ ...rule, ...(fix && { fix: rule.fix ?? fix }), ...(text && { message: text }) }));
}

/** @param {Check[]} checks what proselint.py prints @param {{ name: string }} source @returns {import('./lists.js').Read} */
export function rulesOf(checks, { name }) {
  const found = checks.flatMap((check) => check.items.map((item) => {
    const [entry, better] = typeof item === 'string' ? [item] : item;
    // Both spellings of such a pair are equal.
    return { id: `${name}:${check.list}:${check.kind === 'consistency' ? `${entry}/${better}` : entry}`, rules: rules(check, entry, better) };
  }));
  return { entries: found.map(({ id }) => ({ id })), rules: found.flatMap(({ id, rules }) => rules.map((rule) => ({ from: [id], ...rule }))) };
}

/** @param {Record<string, string>} files path -> text @param {{ name: string }} source */
export function read(files, source) {
  const script = fileURLToPath(new URL('proselint.py', import.meta.url));
  return rulesOf(JSON.parse(execFileSync('python3', ['-I', script], { input: JSON.stringify(files), encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })), source);
}
