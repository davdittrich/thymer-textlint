// @ts-check
// The code rules for German. Each one gives the places of one problem, and rules/manual/de.json has its message. The word lists and numbers are those of text-cli 0.7.0, and from `connectorPile` on those of humanizer-de 0d6f4f9e.
import { beginning, isRead, latin, sentences, withoutLinks } from '../words.js';
import { whole } from './any.js';
import { even, isItem, isParagraph, markLine, parts, plain, WORD } from './shared.js';

/** A letter or a digit starts it. Not a sign, a link or an address. @param {import('../words.js').Word} w */
const isPlainWord = (w) => /^[\p{L}\p{N}]/u.test(w.text) && !w.address;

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
    const free = (/** @type {import('../words.js').Word | undefined} */ w) => Boolean(w && isPlainWord(w) && PARTICIPLE.test(w.text) && !NO_PARTICIPLE.has(w.text) && !used.has(w));
    return words.flatMap((form, i) => {
      if (!WERDEN.has(form.text.toLowerCase())) return [];
      const clause = [];
      for (let k = i + 1; k < words.length && clause.length < REACH && !/^[,;:–—()]$/.test(words[k].text); k++) if (isPlainWord(words[k])) clause.push(words[k]);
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
  const count = read.reduce((sum, { words }) => sum + words.filter(isPlainWord).length, 0);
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

/** @typedef {import('./any.js').Found} Found */
/** @typedef {import('./any.js').NoteLine} NoteLine */

/** All words of a list. @param {string} list */
const anyOf = (list) => new RegExp(latin(`\\b(?:${list})\\b`), 'giu');
/** The places of an expression, not in links and quotations. @param {string} text @param {RegExp} re @returns {Found[]} */
const placesOf = (text, re) => [...plain(text).matchAll(re)].map(({ 0: match, index }) => ({ offset: index, length: match.length }));
/** @param {NoteLine[]} lines @param {RegExp} re */
const placesInNote = (lines, re) => beginning(lines).flatMap(({ id, text }) => placesOf(text ?? '', re).map((f) => ({ id, ...f })));
/** One of these words is normal, so they count only from a number on. The first five show the problem. @template T @param {number} least @param {T[]} found */
const from = (least, found) => (found.length >= least ? found.slice(0, 5) : []);

const CONNECTOR = anyOf('darüber hinaus|zudem|außerdem|ferner|des weiteren|ebenfalls|gleichzeitig|überdies|in der heutigen|zusammenfassend|insgesamt');
/** humanizer-de 4. @param {string} line */
export const connectorPile = (line) => from(2, placesOf(line, CONNECTOR));

const CONDITION = anyOf('wenn|falls|sofern');
/** humanizer-de 40. @param {string} line */
export const conditionPile = (line) => from(3, placesOf(line, CONDITION));

const ABSTRACT = anyOf('(?:ma(?:ß|ss)nahm|l(?:ö|oe)sung|herausforderung|faktor)\\w*|(?:aspekt|prozess)(?:e[ns]?)?');
/** humanizer-de 58. @param {NoteLine[]} lines */
export const abstractNouns = (lines) => from(3, placesInNote(lines, ABSTRACT));

const MARKER = anyOf('(?:beleucht(?!ung|er)|(?:eintauch|unterstreich|aufzeig)(?!ung)|spannend|entscheidend|ma(?:ß|ss)(?:geblich|geschneidert)|nahtlos|vielschichtig|facettenreich|dynamisch|ganzheitlich|digitale landschaft|zusammenspiel)\\w*');
/** humanizer-de 64. @param {NoteLine[]} lines */
export const markerWords = (lines) => from(3, placesInNote(lines, MARKER));

const COPULA = anyOf('fungiert als|dient als|verf(?:ü|ue)gt (?:ü|ue)ber|zeichnet sich|erweist sich als|repr(?:ä|ae)sentiert\\w*|stell(?:te?|te?n|en)(?: [^\\s.!?]+){0,6}? dar|darstell(?:te?|te?n|en)|dargestellt|darzustellen');
/** humanizer-de 65. @param {NoteLine[]} lines */
export const insteadOfIs = (lines) => from(2, placesInNote(lines, COPULA));

/** humanizer-de 13. @param {NoteLine[]} lines */
export const manyBold = (lines) => from(5, beginning(lines).flatMap(({ id, bold }) => bold.filter(([start, end]) => end > start).map(([start, end]) => ({ id, offset: start, length: end - start })))).slice(0, 1);

const DASH = /(?<!\d\s*)(?:[–—]|(?<=\s)--?(?=\s))|(?:[–—]|(?<=\s)--?(?=\s))(?!\s*\d)/gu;
/** humanizer-de 16. @param {NoteLine[]} lines */
export function dashCluster(lines) {
  const read = beginning(lines).filter(({ type }) => type !== 'heading').map(({ id, text }) => ({ id, places: placesOf(text ?? '', DASH), size: text?.match(WORD)?.length ?? 0 }));
  const often = read.filter(({ places }) => places.length >= 3);
  return read.filter((line) => (line.places.length >= 5 && line.places.length * 1000 >= 15 * line.size) || (often.length >= 4 && often.includes(line))).map(({ id, places: [first] }) => ({ id, ...first }));
}

/** humanizer-de 22. A link is no text here, so it finds only an address that someone typed. @param {string} line @returns {Found[]} */
export const searchAddress = (line) => [...line.matchAll(/(?:https?:\/\/)?(?:www\.)?(?:google\.[a-z.]{2,6}\/search|duckduckgo\.com\/)\?(?:[^\s?&=]{1,40}=[^\s&]*&)*q=[^\s<>"“”)]*[^\s<>"“”).,;:!?]/giu)]
  .map(({ 0: match, index }) => ({ offset: index, length: match.length }));

/** humanizer-de 29. The mark is the last word. @param {NoteLine[]} lines */
export function cutOff(lines) {
  const line = lines.filter(({ text }) => text === null || text.trim()).at(-1);
  const text = line?.text?.trimEnd() ?? '';
  const found = placesOf(text, WORD);
  const end = found.at(-1);
  return line && end && isParagraph(line) && found.length >= 4 && /^[,–-]?$/.test(text.slice(end.offset + end.length).trim()) ? [{ id: line.id, ...end }] : [];
}

/** humanizer-de 50. The mark is the start of the list. @param {NoteLine[]} lines */
export function mixedListEnd(lines) {
  /** @type {NoteLine[][]} */
  const lists = [];
  /** The lists that can still get an item, by their depth. @type {NoteLine[][]} */
  let open = [];
  for (const line of beginning(lines)) {
    open.length = Math.min(open.length, isItem(line) ? line.depth + 1 : 0);
    if (!isItem(line)) continue;
    if (!open[line.depth]) lists.push(open[line.depth] = []);
    open[line.depth].push(line);
  }
  return lists.filter((items) => {
    const texts = items.map(({ text }) => text?.trimEnd() ?? '');
    return items.length >= 3 && texts.some((text) => /\.["“”»«')\]]*$/.test(text) && !/\b(?:usw|etc)\.$/.test(text)) && texts.some((text) => /[\p{L}\p{N}]$/u.test(text));
  }).flatMap(([first]) => markLine(first));
}

/** humanizer-de 57. Thymer names no type for a divider, so it reads a line with these signs. @param {NoteLine[]} lines */
export function headingSteps(lines) {
  const read = beginning(lines).filter(({ text }) => text === null || text.trim());
  const headings = read.filter(({ type }) => type === 'heading');
  return [
    ...headings.filter(({ level }, i) => level > (headings[i - 1]?.level ?? level) + 1).flatMap(markLine),
    ...read.filter(({ text }, i) => /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(text ?? '') && read[i + 1]?.type === 'heading').map(({ id, text }) => ({ id, offset: 0, length: String(text).length })),
  ];
}

/** humanizer-de 54. @param {NoteLine[]} lines */
export const colonHeadings = (lines) => from(2, beginning(lines).filter(({ type, level, text }) => type === 'heading' && level <= 3 && /\S:\s+\S/.test(plain(text ?? '')))).flatMap(markLine);

/** humanizer-de 61. The source also reports paragraphs of one sentence, but many notes have only such lines. @param {NoteLine[]} lines */
export function evenParagraphs(lines) {
  const read = beginning(lines).filter((line) => isParagraph(line) && line.text?.trim());
  const sizes = read.map(({ text }) => parts(/** @type {string} */ (text), 'de').length);
  return isRead(lines) && sizes.length >= 4 && Math.min(...sizes) >= 2 && Math.max(...sizes) - Math.min(...sizes) <= 2 ? markLine(read[0]) : [];
}

/** The first words that are no subject: the word list of rhythm_lint.py. */
const NO_SUBJECT = new Set(`weil obwohl dass nachdem wenn falls sofern während sodass damit ob als bevor seit seitdem bis indem dann dort hier heute gestern morgen zudem außerdem dennoch trotzdem dabei danach davor
deshalb daher darum inzwischen mittlerweile schließlich zunächst erst später gleichzeitig allerdings natürlich vielleicht häufig insbesondere so in an auf bei mit nach von vor zu über unter
durch für gegen ohne um aus trotz wegen laut ab am im ins ans zum zur vom beim aufs fürs ums übers durchs neben zwischen hinter innerhalb außerhalb oberhalb unterhalb entlang gegenüber
angesichts aufgrund anhand mithilfe mittels bezüglich hinsichtlich infolge dank gemäß zufolge binnen seitens entgegen abseits jenseits anlässlich mangels zwecks pro per samt inklusive
einschließlich statt anstatt anstelle außer ungeachtet zugunsten inmitten da obgleich obschon solange sobald sooft soweit wobei wohingegen zumal ehe wie wenngleich je warum weshalb wieso
wann wo wozu woher wohin dem den des einem einen eines diesem diesen jedem jeden meinem meinen deinem deinen seinem seinen ihrem ihren unserem unseren eurem euren mir mich dir dich ihm ihn
ihnen uns euch wem wen wessen jetzt nun bald damals früher seither bisher bislang derzeit aktuell momentan zurzeit kürzlich neulich jüngst zuletzt zuerst zuvor vorher nachher anschließend
daraufhin sofort gleich plötzlich endlich lange längst oft meist meistens selten immer nie stets täglich wöchentlich monatlich jährlich künftig zukünftig vorerst wieder erneut morgens
mittags abends nachts tagsüber montags dienstags mittwochs donnerstags freitags samstags sonntags derweil zugleich parallel anfangs letztlich letztendlich schlussendlich abschließend vorab
nebenbei zwischendurch bereits schon noch daheim überall nirgends nirgendwo oben unten draußen drinnen links rechts vorne hinten dorthin dahin hierher weltweit bundesweit deutschlandweit
europaweit vielerorts mancherorts deswegen also folglich somit demnach demzufolge ansonsten sonst jedoch indes gleichwohl nichtsdestotrotz immerhin ohnehin sowieso übrigens ferner weiterhin
weiter zusätzlich ebenso genauso einerseits andererseits andrerseits erstens zweitens drittens viertens fünftens zwar freilich wohl überhaupt vielmehr umgekehrt entsprechend dementsprechend
insofern insoweit kurzum zusammenfassend insgesamt grundsätzlich generell prinzipiell eigentlich tatsächlich wirklich selbstverständlich sicher sicherlich gewiss zweifellos offenbar
offensichtlich anscheinend scheinbar wahrscheinlich vermutlich womöglich eventuell hoffentlich leider gewöhnlich zumindest mindestens wenigstens höchstens beispielsweise teilweise
ausnahmsweise schrittweise zeitweise stellenweise vorzugsweise anders gemeinsam zusammen gern gerne lieber kurz bitte desto umso hinzu klar unklar wichtig entscheidend richtig interessant
spannend neu schade fraglich möglich denkbar fest`.split(/\s+/));
/** "dazu", "worauf", "möglicherweise", "damals": no subject either. */
const ADVERB = /^(?:da|dar|hier|wo|wor)(?:an|auf|aus|bei|durch|für|gegen|hinter|in|mit|nach|neben|über|um|unter|von|vor|zu|zwischen)$|^.{2,}(?:erweise|mals|falls|dessen|wärts)$/;
/** The sentence starts after these words, and after the others only with a comma. */
const JOINS = new Set('und aber doch denn oder sondern'.split(' '));
const BEFORE_COMMA = new Set('ja nein doch nun also gut klar okay ok na ach tja kurz zugegeben ehrlich sicher richtig stimmt bitte danke übrigens apropos'.split(' '));
/** One of these in the second place shows that a verb is in the first, but not after the words of the second list. */
const PRONOUN = new Set('ich du er sie es wir ihr man mich mir dich dir uns euch sich'.split(' '));
const NO_VERB = new Set('auch nur selbst sogar gerade besonders ausgerechnet allein einzig lediglich eben genau nicht wer was welche welcher welches'.split(' '));

/** A guess from word lists, as in the source. @param {import('./shared.js').Sentence} s */
function subjectFirst({ text, words }) {
  const all = words.map((word) => word.toLowerCase());
  const gaps = text.split(WORD);
  const comma = (/** @type {number} */ i) => gaps[i + 1].includes(',');
  const start = Number(all.length > 1 && (JOINS.has(all[0]) || (BEFORE_COMMA.has(all[0]) && comma(0))));
  const [first, second] = all.slice(start);
  return !NO_SUBJECT.has(first) && !ADVERB.test(first) && !(PRONOUN.has(second) && !NO_VERB.has(first) && !comma(start));
}

/** humanizer-de 55. One finding for the note, or one for each repeated start. @param {NoteLine[]} lines */
export function rhythm(lines) {
  const all = beginning(lines).filter(({ type }) => type !== 'heading').flatMap(({ id, text }) => parts(text ?? '', 'de').map((s) => ({ id, ...s }))).filter(({ words }) => words.length);
  const starts = all.map(({ words: [one, two] }) => (two && !/^\d+ \d+$/.test(`${one} ${two}`) ? `${one} ${two}`.toLowerCase() : undefined));
  const repeated = all.filter((_, i) => starts[i] && starts.slice(Math.max(0, i - 2), i).includes(starts[i]));
  const sizes = all.map(({ words }) => words.length);
  const flat = even(sizes, 8, 0.4) || (even(sizes, 8, 0.6) && all.filter(subjectFirst).length > 0.7 * all.length);
  return (flat ? all.slice(0, 1) : from(2, repeated)).flatMap(({ id, first }) => whole(first).map((f) => ({ id, ...f })));
}
