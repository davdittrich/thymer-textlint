// @ts-check
// The 17 checks of slop.py in remove-slop-skill (3006c5d5), with its word lists and numbers. rules/manual/any.json and de.json have their messages.
import { beginning, firstWord, sentences, withoutLinks } from '../words.js';
import { whole } from './any.js';

/** @typedef {import('./any.js').Found} Found */
/** @typedef {import('./any.js').NoteLine} NoteLine */
/** @typedef {import('./any.js').Language} Language */
/** link: it holds a link, so some of its words are not known. @typedef {{ start: number, text: string, words: string[], first: { start: number, text: string } | undefined, link: boolean }} Sentence */

const WORD = /[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu;
const QUOTE = /„[^“”„]{1,300}[“”]|»[^«»]{1,300}«/g;
/** The source reads no quotation in German marks. Each sign keeps its place. @param {string} text */
const plain = (text) => withoutLinks(text).replace(QUOTE, (quote) => ' '.repeat(quote.length));

/** The line that was read last. Six rules read each line one after the other. @type {{ line?: string, language?: Language, found: Sentence[] }} */
let last = { found: [] };

/** @param {string} line @param {Language} language */
function parts(line, language) {
  if (last.line === line && last.language === language) return last.found;
  const text = plain(line);
  const found = sentences(text, language).map(({ start }, i, all) => {
    const own = text.slice(start, all[i + 1]?.start);
    const words = [...own.matchAll(WORD)].map(({ 0: word, index }) => ({ start: start + index, text: word }));
    const read = line.slice(start, start + own.length);
    return { start: start + own.length - own.trimStart().length, text: own.trim(), words: words.map((w) => w.text), first: words[0], link: withoutLinks(read) !== read };
  });
  last = { line, language, found };
  return found;
}

const ITEM = '\\p{L}[\\p{L}\\p{N}_-]*(?: [\\p{L}\\p{N}_-]+){0,2}?';
const THREE = new RegExp(`(?<![\\p{L}\\p{N}_-])(${ITEM}), (${ITEM}),? (?:und|oder|sowie|and|or) (${ITEM})(?![\\p{L}\\p{N}_-])`, 'gu');
/** Lists that have three parts for a reason. */
const KNOWN = new Set('daten zahlen fakten name vorname nachname straße plz ort rot gelb grün jahre monate tage stunden minuten'.split(' '));
const PARTICLES = new Set(`aus an auf ab bei durch für gegen in mit nach ohne über um unter von vor zu dann auch noch nur so da hier dort
the a to of on with for it is then too also`.split(/\s+/));
const capital = (/** @type {string} */ item) => /^\p{Lu}/u.test(/** @type {string} */ (item.split(' ').at(-1)));

/** @param {string} line @param {unknown} _ @param {Language} language @returns {Found[]} */
export function threeItems(line, _, language) {
  const text = plain(line);
  return [...text.matchAll(THREE)].flatMap(({ 0: match, 1: first, 2: second, 3: third, index }) => {
    // "We sell apples, pears and plums": only the last word belongs to the list.
    const cut = second.includes(' ') ? 0 : first.lastIndexOf(' ') + 1;
    const items = [first.slice(cut), second, third];
    const [start, end] = [index + cut, index + match.length];
    if (items.some((item) => /\p{N}/u.test(item) || PARTICLES.has(item.toLowerCase())) || items.filter((item) => KNOWN.has(item.toLowerCase())).length > 1) return [];
    if (text.slice(0, start).trimEnd().endsWith(',') || /^\s*,\s*\S/.test(text.slice(end))) return [];
    const same = language === 'en' ? items.every((item) => item.split(' ').length < 3) : items.every(capital) || !items.some((item) => item.includes(' ') || capital(item));
    return same ? [{ offset: start, length: end - start }] : [];
  });
}

/** The source marks 25 characters on each side of the dash. @param {string} line @returns {Found[]} */
export const dashes = (line) => [...plain(line).matchAll(/—|(?<=[\p{L}\p{N}_][ \u00A0])(?:–|--?)(?=[ \u00A0][\p{L}\p{N}_])/gu)].map(({ 0: dash, index }) => ({ offset: index, length: dash.length }));

/** A sentence can end with marks after its sign. @param {Sentence} s */
const asks = (s) => /\?["“”»«')\]]*$/.test(s.text);

/** @param {string} line @param {unknown} _ @param {Language} language @returns {Found[]} */
export const questionAnswer = (line, _, language) => parts(line, language).flatMap((s, i, all) => (asks(s) && s.words.length <= 8 && all[i + 1] && !asks(all[i + 1]) ? whole(s.first) : []));

/** The groups of neighbours that all pass a test. @template T @param {T[]} list @param {(item: T) => boolean} test @param {number} least the size of a group */
function runs(list, test, least) {
  /** @type {T[][]} */
  const groups = [[]];
  for (const item of list) {
    if (test(item)) /** @type {T[]} */ (groups.at(-1)).push(item);
    else groups.push([]);
  }
  return groups.filter((group) => group.length >= least);
}

/** @param {string} line @param {unknown} _ @param {Language} language @returns {Found[]} */
export const shortSentences = (line, _, language) => runs(parts(line, language), (s) => s.words.length > 0 && s.words.length <= 5 && !asks(s) && !s.link, 3).flatMap(([s]) => whole(s.first));

const NEGATIONS = new Set('kein keine keinen keiner keines nicht ohne no not never nie'.split(' '));

/** @param {string} line @param {unknown} _ @param {Language} language @returns {Found[]} */
export const negationRun = (line, _, language) => runs(parts(line, language), (s) => NEGATIONS.has(s.words[0]?.toLowerCase()) && s.words.length <= 10, 2).flatMap(([s]) => whole(s.first));

/** @typedef {{ de: string[], en: string[] }} Terms */
/** An undecided note uses both lists. @param {Terms} terms @param {Language} language */
const termsOf = (terms, language) => (language ? terms[language] : [...terms.de, ...terms.en]);
/** How often the terms stand in a text. @param {string} text @param {string[]} terms */
function countTerms(text, terms) {
  const words = ` ${(text.toLowerCase().match(WORD) ?? []).join(' ')} `;
  return terms.reduce((sum, term) => sum + words.split(` ${term} `).length - 1, 0);
}

/** @type {Terms} */
const HEDGES = {
  de: ['vielleicht', 'möglicherweise', 'eventuell', 'unter umständen', 'gegebenenfalls', 'wohl', 'vermutlich', 'scheinbar', 'anscheinend', 'gewissermaßen', 'in gewisser weise', 'tendenziell',
    'potenziell', 'potentiell', 'könnte', 'könnten', 'dürfte', 'dürften', 'mag', 'durchaus', 'irgendwie', 'relativ', 'eher'],
  en: ['perhaps', 'maybe', 'might', 'could', 'arguably', 'possibly', 'seemingly', 'potentially', 'somewhat', 'likely', 'may', 'conceivably', 'presumably'],
};

/** @param {string} line @param {unknown} _ @param {Language} language @returns {Found[]} */
export const stackedHedges = (line, _, language) => parts(line, language).flatMap((s) => (countTerms(s.text, termsOf(HEDGES, language)) >= 3 ? whole(s.first) : []));

/** @type {Terms} */
const QUALIFIERS = {
  de: ['zumindest', 'in der regel', 'meistens', 'meist', 'oft', 'häufig', 'natürlich', 'gewissermaßen', 'wenn auch', 'auch wenn', 'in den meisten fällen', 'mehr oder weniger', 'teilweise', 'im idealfall',
    'bis zu einem gewissen grad', 'sofern', 'jedenfalls'],
  en: ['at least', 'of course', 'admittedly', 'arguably', 'in most cases', 'usually', 'often', 'to some extent', 'more or less', 'ideally'],
};

/** @param {string} line @param {unknown} _ @param {Language} language @returns {Found[]} */
export const hedgeInBrackets = (line, _, language) => [...plain(line).matchAll(/\(([^()]{3,140})\)/g)].filter(([, inside]) => countTerms(inside, termsOf(QUALIFIERS, language)))
  .map(({ 0: match, index }) => ({ offset: index, length: match.length }));

const NOUN = /(?<![\p{L}\p{N}_])[A-ZÄÖÜ][a-zäöüß]{3,}(?:ung|heit|keit|ion|ität|ierung|ismus|nahme)(?:en)?(?![\p{L}\p{N}_])/gu;

/** Only for German. @param {string} line @returns {Found[]} */
export const nounHeavySentence = (line) => parts(line, 'de').flatMap((s) => {
  const nouns = s.text.match(NOUN)?.length ?? 0;
  return nouns >= 4 && nouns / s.words.length >= 0.2 ? whole(s.first) : [];
});

const BRAND = /(?<![\p{L}\p{N}_])(?:Netflix|Uber|Airbnb|Amazon|Apple|Google|Tesla|Kodak|Nokia|Blockbuster|Spotify|Facebook|Meta|Microsoft|OpenAI|Nvidia|Zalando|SAP|BlackBerry|Quelle|Schlecker)(?![\p{L}\p{N}_])/gu;

/** @param {string} line @param {unknown} _ @param {Language} language @returns {Found[]} */
export const brandParade = (line, _, language) => parts(line, language).flatMap((s) => (new Set(s.text.match(BRAND)).size >= 3 ? whole(s.first) : []));

const INVISIBLE = /[\u200B\u200C\u200D\u2060\uFEFF\u00AD\u202A-\u202E\u2066-\u2069]/;
/** This character is right between two parts of one emoji. */
const JOINED = /(?<=[\p{Extended_Pictographic}\p{Emoji_Modifier}\uFE0F])\u200D(?=\p{Extended_Pictographic})/gu;
const CITATION = /【[^】]{0,60}】|:?contentReference\[oaicite:\d+\](?:\{[^}]*\})?|\[oaicite:\d+\]|(?<![\p{L}\p{N}_])turn\d+(?:search|news|view|fetch)\d+(?![\p{L}\p{N}_])|[?&]utm_source=(?:chatgpt\.com|openai|copilot\.com|perplexity(?:\.ai)?|gemini)[^\s)\]"'>]*/gu;

/** It also reads quotations and addresses, as the source does. A mark on the invisible character alone would show nothing. @param {string} line @returns {Found[]} */
export const artifacts = (line) => [...[...line.matchAll(/[\S\uFEFF]+/g)].filter(([word]) => INVISIBLE.test(word.replace(JOINED, ''))), ...line.matchAll(CITATION)]
  .map(({ 0: match, index }) => ({ offset: index, length: match.length }));

/** The source reads no headings and list items in the checks of the whole note. @param {NoteLine} line */
const isParagraph = ({ type, text }) => text !== null && (type === 'text' || type === 'quote');
/** The sentences in the paragraphs of a note. @param {NoteLine[]} lines @param {Language} language */
const paragraphs = (lines, language) => beginning(lines).filter(isParagraph).map(({ id, text }) => parts(/** @type {string} */ (text), language).map((s) => ({ id, ...s })));

/** @param {NoteLine[]} lines @param {unknown} _ @param {Language} language */
export function shortLeadIn(lines, _, language) {
  const found = paragraphs(lines, language).flat().flatMap(({ id, start, text }) => {
    const [, lead, rest] = text.match(/^((?:\S+\s+){0,4}\S+?):\s+(.+)$/s) ?? [];
    return lead && !/\d:\d/.test(lead) && Number(rest.match(WORD)?.length) >= 6 ? [{ id, offset: start, length: lead.length + 1 }] : [];
  });
  return found.length > 1 ? found : [];
}

/** @param {NoteLine[]} lines @param {unknown} _ @param {Language} language */
export function sameStart(lines, _, language) {
  const all = paragraphs(lines, language).flat();
  const starts = all.map(({ words: [one, two] }) => two && `${one} ${two}`.toLowerCase());
  return all.flatMap(({ id, first }, i) => (starts[i] && starts[i] !== starts[i - 1] && starts[i] === starts[i + 1] && starts[i] === starts[i + 2] ? whole(first).map((f) => ({ id, ...f })) : []));
}

/** Whether there are at least `least` numbers with a coefficient of variation below `limit`. @param {number[]} sizes @param {number} least @param {number} limit */
function even(sizes, least, limit) {
  const mean = sizes.reduce((a, b) => a + b, 0) / sizes.length;
  return sizes.length >= least && Math.sqrt(sizes.reduce((sum, n) => sum + (n - mean) ** 2, 0) / sizes.length) / mean < limit;
}

/** @param {NoteLine[]} lines @param {unknown} _ @param {Language} language */
export function evenRhythm(lines, _, language) {
  const all = paragraphs(lines, language);
  const sizes = all.map((sentences) => sentences.map(({ words }) => words.length));
  const found = even(sizes.flat().filter((n) => n >= 3), 8, 0.3) || even(sizes.map((s) => s.reduce((a, b) => a + b, 0)).filter((n) => n >= 15), 4, 0.15);
  const start = all.flat().find(({ first }) => first);
  return found && start ? whole(start.first).map((f) => ({ id: start.id, ...f })) : [];
}

/** @type {Terms} */
const CONNECTORS = {
  de: ['Darüber hinaus', 'Zudem', 'Außerdem', 'Ferner', 'Des Weiteren', 'Zusätzlich', 'Überdies', 'Ebenso', 'Gleichzeitig', 'Nicht zuletzt', 'Hinzu kommt', 'Dabei', 'Folglich', 'Somit', 'Daher'],
  en: ['Furthermore', 'Moreover', 'Additionally', 'In addition', 'Also', 'Likewise', 'Consequently', 'Thus', 'Hence', 'Notably'],
};

/** @param {NoteLine[]} lines @param {unknown} _ @param {Language} language */
export function connectorStarts(lines, _, language) {
  const connector = new RegExp(`^(?:${termsOf(CONNECTORS, language).join('|')})(?=[ ,])`);
  const found = paragraphs(lines, language).flat().flatMap(({ id, start, text }) => (text.match(connector) ?? []).map((match) => ({ id, offset: start, length: match.length })));
  return found.length > 1 ? found : [];
}

/** A list of tasks is no text, so it does not count. @param {NoteLine | undefined} line */
const isItem = (line) => line?.type === 'ulist' || line?.type === 'olist';
/** One finding per place, as in the source. @template {{ id: string, offset: number }} T @param {T[]} found */
const once = (found) => {
  const seen = new Set();
  return found.filter(({ id, offset }) => seen.size < seen.add(`${id}:${offset}`).size);
};
/** The first word of a line as the mark of more than this line. @param {NoteLine} line */
const markLine = ({ id, text }) => whole(firstWord(text ?? '')).map((f) => ({ id, ...f }));

const PAIRS = [[/\bErstens\b/, /\bZweitens\b/], [/\bFirst(?:ly)?,/, /\bSecond(?:ly)?,/], [/\b(?:Der|Die|Das) erste\b/, /\b(?:Der|Die|Das) zweite\b/], [/\bThe first\b/, /\bThe second\b/]];

/** @param {NoteLine[]} lines */
export function evenList(lines) {
  const read = beginning(lines);
  const texts = read.map(({ text }) => plain(text ?? ''));
  /** @type {(Found & { id: string })[]} */
  const found = [];
  for (let i = 0; i < read.length; i++) {
    if (!isItem(read[i])) continue;
    const { depth } = read[i];
    const [start, sizes] = [i, /** @type {number[]} */ ([])];
    let count = 0;
    for (; i < read.length && (isItem(read[i]) || (read[i].depth > depth && (read[i].text === null || texts[i].trim()))); i++) {
      if (!isItem(read[i])) continue;
      if (read[i].depth === depth) count++;
      sizes.push((texts[i].match(WORD)?.length ?? 0) + Number(read[i].type === 'olist'));
    }
    i--;
    if ([3, 5, 7, 10].includes(count) && Math.min(...sizes) > 0 && Math.max(...sizes) <= 1.5 * Math.min(...sizes)) found.push(...markLine(read[start]));
  }
  /** The first place of an expression in the note. @param {RegExp} re */
  const place = (re) => {
    const i = texts.findIndex((text) => re.test(text));
    const match = texts[i]?.match(re);
    return match && { i, offset: Number(match.index), length: match[0].length };
  };
  for (const [first, second] of PAIRS) {
    const [a, b] = [place(first), place(second)];
    if (a && b && (a.i < b.i || (a.i === b.i && a.offset < b.offset))) found.push({ id: read[a.i].id, offset: a.offset, length: a.length });
  }
  return once(found);
}

const EMOJI = /[\u{1F300}-\u{1FAFF}\u2600-\u27BF\u2B50]/u;
const ARROW = /[→⇒➜➔➡⟶↳]/g;

/** @param {NoteLine[]} lines */
export function decoration(lines) {
  const read = beginning(lines);
  const items = runs(read, (line) => isItem(line) && line.bold.some(([start, end]) => end > start && !line.text?.slice(0, start).trim()), 2).flatMap(([line]) => markLine(line));
  return once([...items, ...read.flatMap((line) => {
    const { id, type, bold } = line;
    const text = line.text ?? '';
    const emoji = text.match(EMOJI);
    const sign = emoji && (type === 'heading' || [...text.slice(0, emoji.index)].length < 4) ? [{ id, offset: Number(emoji.index), length: emoji[0].length }] : [];
    const arrows = [...plain(text).matchAll(ARROW)].map(({ index }) => ({ id, offset: index, length: 1 }));
    return [...sign, ...arrows, ...(isParagraph(line) && bold.filter(([start, end]) => end > start).length >= 3 ? markLine(line) : [])];
  })]);
}

/** A paragraph with a link gives no finding, because the words of the link are not known. @param {NoteLine[]} lines */
export function dramaticFragment(lines) {
  const filled = beginning(lines).flatMap((line) => {
    const text = plain(line.text ?? '');
    return text.trim() ? [{ line, text }] : [];
  });
  return filled.slice(1).flatMap(({ line, text }) => {
    const words = text.match(WORD)?.length ?? 0;
    return isParagraph(line) && words > 0 && words <= 4 && /[.!?…]\s*$/.test(text) && withoutLinks(/** @type {string} */ (line.text)) === line.text ? markLine(line) : [];
  });
}
