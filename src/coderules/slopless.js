// @ts-check
// The checks of slopless 0.2.42 that need code, with its word lists and numbers. rules/manual/en.json has their messages.
import { beginning, firstWord, isRead } from '../words.js';
import { whole } from './any.js';
import { isParagraph, markLine, parts, plain, withHidden } from './shared.js';
import { THIN } from './thinness.js';

/** @typedef {import('./any.js').Found} Found */
/** @typedef {import('./any.js').NoteLine} NoteLine */
/**
 * low: in lower case, with straight marks. words: `key` is the word in this form. w: all keys, with one space before and after each one, so an expression needs no word boundaries.
 * @typedef {{ low: string, words: { start: number, text: string, key: string }[], w: string }} View
 */
/** @typedef {Omit<ReturnType<typeof parts>[number], 'words'> & View} Sentence */

/** As in the source, "well-known" is two words. */
const TOKEN = /[\p{L}\p{N}_]+(?:['’][\p{L}\p{N}_]+|(?<=\p{N})[.,]\p{N}+)*/gu;
const normal = (/** @type {string} */ text) => text.toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim();

/** @param {string} text @returns {View} */
function view(text) {
  const words = [...text.matchAll(TOKEN)].map(({ 0: word, index }) => ({ start: index, text: word, key: normal(word) }));
  return { low: normal(text), words, w: ` ${words.map(({ key }) => key).join(' ')} ` };
}

const split = (/** @type {string} */ list) => list.trim().split(/\s+/);
/** The source of an expression for one of these words, with the space after it. @param {string} list */
const any = (list) => `(?:${split(list).join('|')}) `;
/** An expression that finds one of these words in `w`. @param {string} list */
const one = (list) => new RegExp(` ${any(list)}`);
/** As `any`, for phrases with commas between them. @param {string} list */
const phrases = (list) => `(?:${list.trim().split(/\s*,\s*/).join('|')}) `;

/** The line that was read last, because many rules read each line one after the other. @type {{ line?: string, found: Sentence[] }} */
let last = { found: [] };
/** @param {string} line */
function read(line) {
  if (last.line !== line) last = { line, found: parts(line, 'en').map((s) => ({ ...s, ...view(s.text) })) };
  return last.found;
}

/** The mark of each sentence that passes a test. @param {(s: Sentence) => boolean} test @returns {(line: string) => Found[]} */
const sentencesThat = (test) => (line) => read(line).filter(test).flatMap((s) => whole(s.first));

// Signs and length

/** @param {string} line @returns {Found[]} */
export const emDashes = (line) => [...line.matchAll(/(?<=\S)—(?=\S)/g)].map(({ index }) => ({ offset: index, length: 1 }));

/** @param {string} line @returns {Found[]} */
export function exclamationDensity(line) {
  const [first, second] = plain(line).matchAll(/!/g);
  return second ? [{ offset: first.index, length: 1, whole: true }] : [];
}

const HIDDEN = /[\u00AD\u200B-\u200F\u202A-\u202E\u2060\u2066-\u2069\uFEFF]/;
/** The source also reports the joiner inside an emoji, but without it the emoji falls apart. @param {string} line @returns {Found[]} */
export const hiddenCharacters = (line) => withHidden(line, HIDDEN);

/** @param {string} line @returns {Found[]} */
export const curlyQuotes = (line) => read(line).flatMap(({ start, text }) => {
  const at = text.search(/[“”‘’]/);
  return at < 0 ? [] : [{ offset: start + at, length: 1, whole: true }];
});

/** @param {string} line */
export function paragraphSentences(line) {
  const found = read(line).filter(({ words }) => words.length);
  return found.length > 6 ? whole(found[0].first) : [];
}

/** The first use of each word that stands there six times. @param {string} line @returns {Found[]} */
export function wordRepetition(line) {
  /** @type {Map<string, Found[]>} */
  const uses = new Map();
  for (const { start, words } of read(line)) for (const w of words) if (w.key.length > 3 && w.key !== 'that') uses.set(w.key, [...(uses.get(w.key) ?? []).slice(0, 5), { offset: start + w.start, length: w.text.length, whole: true }]);
  return [...uses.values()].flatMap((found) => (found.length > 5 ? found.slice(0, 1) : []));
}

/** @param {NoteLine[]} lines */
export const sentenceCase = (lines) => lines.filter(({ type, level, text }) => type === 'heading' && level <= 2 && Number(text?.trim().split(/\s+/).slice(1).filter((word) => /^\p{Lu}.*\p{Ll}/u.test(word)).length) > 2)
  .flatMap(({ id, text }) => whole(firstWord(text ?? '')).map((f) => ({ id, ...f })));

const REVEAL = /(?:hit me|one thing was clear|saw it|the (?:(?:answer|problem) is simple|(?:lesson|point|takeaway) is clear|truth is|verdict was simple))[^a-z0-9:]*:(?!\/)\s*((?:[^.?!]|(?<=[ap])\.(?=m))+)/gi;
/** @param {string} line @returns {Found[]} */
export const colonReveal = (line) => [...plain(line).matchAll(REVEAL)].flatMap(({ 0: match, 1: rest, index }) => {
  const reveal = rest.trim();
  return reveal && !reveal.includes(',') && split(reveal).length <= 5 ? [{ offset: index + match.length - rest.length, length: reveal.length }] : [];
});

const DATE = /january|february|march|april|june|july|august|september|october|november|december|(?:mon|tues|wednes|thurs|fri|satur|sun)day|date:|sent:|received:|posted|published|updated|timestamp|(?:19|20)\d\d/;
/** The first clock time in each sentence without a date. @param {string} line @returns {Found[]} */
export const clockTimes = (line) => read(line).flatMap(({ start, text, low }) => {
  const time = DATE.test(low) ? null : text.match(/(?<!\d)\d{1,2}:\d{2} ?[ap]m\b/i);
  return time ? [{ offset: start + Number(time.index), length: time[0].length }] : [];
});

const PLACEHOLDER = /:contentReference\[oaicite:(?:[^}]*\})?|\[oaicite:(?:[^\]]*\])?|oai_citation|sandbox:\/mnt\/data\/|utm_source=(?:chatgpt\.com|openai)|\[(?:citation needed|insert text|placeholder)\]|lorem ipsum/gi;
/** @param {string} line @returns {Found[]} */
export const placeholders = (line) => [...line.replace(/["“][^"”]*(["”]|$)/g, (quote, end) => (end ? ' '.repeat(quote.length) : quote)).matchAll(PLACEHOLDER)].map(({ 0: match, index }) => ({ offset: index, length: match.length }));

// Words

/** The uses of a word in the paragraphs of a note. @param {NoteLine[]} lines @param {RegExp} word */
const usesOf = (lines, word) => beginning(lines).filter(isParagraph).flatMap(({ id, text }) => [...plain(text ?? '').matchAll(word)].map(({ 0: match, index }) => ({ id, offset: index, length: match.length })));

/** @param {NoteLine[]} lines */
export function actuallyOveruse(lines) {
  const found = usesOf(lines, /(?<![\p{L}\p{N}_'’])actually(?![\p{L}\p{N}_'’])/giu);
  return found.length > 1 ? found : [];
}

/** More than one use in 1,000 words. @param {NoteLine[]} lines */
export function quietlyOveruse(lines) {
  const found = usesOf(lines, /(?<![\p{L}\p{N}_'’])quietly(?![\p{L}\p{N}_'’])/giu);
  return found.length > 1 && found.length * 1000 > usesOf(lines, TOKEN).length ? [{ ...found[0], whole: true }] : [];
}

/** How many words of a list stand in a sentence. @param {View} s @param {Set<string>} list */
const count = (s, list) => s.words.filter(({ key }) => list.has(key)).length;

const HEDGES = new Set(split('might maybe perhaps possibly likely probably seems apparently'));
export const hedgePair = sentencesThat((s) => count(s, HEDGES) > 1);

/**
 * The first hit of some that stand close together: in the whole text if it is short, or else in some sentences after each other.
 * @template T @param {{ size: number, hits: T[] }[]} all the sentences @param {[number, number]} text the most words and the least hits @param {[number, number, number]} part the same, after the number of sentences
 */
function dense(all, [most, least], [length, mostNear, leastNear]) {
  const fits = (/** @type {typeof all} */ group, /** @type {number} */ words, /** @type {number} */ found) => group.reduce((sum, { size }) => sum + size, 0) <= words && group.reduce((sum, { hits }) => sum + hits.length, 0) >= found;
  const group = fits(all, most, least) ? all : all.map((_, i) => all.slice(i, i + length)).find((next) => next.length > 1 && fits(next, mostNear, leastNear));
  return group?.flatMap(({ hits }) => hits).slice(0, 1) ?? [];
}

/** The mark of a word that stands for more text. @param {Sentence} s @param {View['words'][number]} word */
const wordOf = (s, { start, text }) => ({ offset: s.start + start, length: text.length, whole: /** @type {const} */ (true) });

/**
 * Some words of a list in a line of at most 90 words, or else in four sentences with at most 65 words. The first word has the mark.
 * @param {string} list @param {number} least @param {(s: Sentence, word: string) => boolean} [literal] whether a use does not count
 * @returns {(line: string) => Found[]}
 */
function cluster(list, least, literal = () => false) {
  const words = new Set(split(list));
  return (line) => dense(read(line).map((s) => ({ size: s.words.length, hits: s.words.filter(({ key }) => words.has(key) && !literal(s, key)).map((w) => wordOf(s, w)) })), [90, least], [4, 65, least]);
}

const META_STRONG = new Set(split('detector enum fixture imported literal prompt quoted span'));
const META = new Set(split('banned code column detector enum example field fixture guide imported literal member name negative prompt quoted request says span stored style test word written'));
/** Words that show the literal use of the words before the colon. */
const LITERAL = new Map(`authentic: label shellac signature signatures
catalyze catalyzed catalyzes catalyzing: catalyst chemistry palladium reaction substrate
comprehensive: bicarbonate chloride panel potassium sodium
confidence: interval level statistic
boast boasted boasting boasts: animal feathers peacock plumage train
bolster bolstered bolstering bolsters: beam retaining slope support wall
causal: cohort estimate experiment instrument regression trial weighting
correlate correlated correlates correlating: coefficient measurement pressure sample statistic temperature variable
engagement: active divided product requirement seats weekly
frictionless: bearing physics surface track
empirical: cohort data measurement measurements participants sample study trial
highlight highlighted highlighting highlights: button click color menu paragraph rgb row selected syntax text token yellow
ai native: file format header metadata model
next generation: cpu cpus device manual processor
key: account button code dialog door encryption escape foreign hash keyboard map opens press primary
operationalize: define lesson plan sentence
stakeholders: contract governance rights voting
landscape: drawing drainage exterior legend map orientation portrait retaining slope wall
meticulous meticulously: archivist charter conservator copyist manuscript restoration scribe
robust: antibiotic cotton cycle cycles physician response sample wash
seamless: concrete hydraulic joints line match migration poured schemas tube walkway
showcase showcased showcases showcasing: bronze display exhibition fair museum prototype trade
testament: admitted evidence hearing probate witness
underscore underscored underscores underscoring: account character code identifier music name region score separator violin
valuable: asset auction eur insured painting price priced`.split('\n').flatMap((line) => {
  const [words, near] = line.split(':');
  return split(words).map((word) => /** @type {const} */ ([word, new Set(split(near))]));
}));
/** A sentence about the word itself, or with a word of its literal field. @param {Sentence} s @param {string} word */
const isLiteral = (s, word) => count(s, META_STRONG) > 0 || count(s, META) > 1 || count(s, LITERAL.get(word) ?? new Set()) > 0;

export const stockWords = cluster(`additionally align aligned aligning aligns boast boasted boasting boasts bolster bolstered bolstering bolsters comprehensive crucial delve embark emphasize emphasized
emphasizes emphasizing enduring enhance enhanced enhances enhancing excels foster fostered fostering fosters garner garnered garnering garners highlight highlighted highlighting highlights intricate
intricacies interplay key landscape meticulous meticulously moreover pivotal realm showcase showcased showcases showcasing tapestry testament underscore underscored underscores underscoring valuable
vibrant vital`, 3, isLiteral);

export const stockWordsDensity = cluster(`ai amplified amplifies amplify amplifying approach approaches authentic catalyze catalyzed catalyzes catalyzing causal complexities complexity confidence
correlate correlated correlates correlating ecosystem ecosystems elevate elevated elevates elevating empirical empower empowered empowering empowers engagement frictionless generation holistic impact
impacts insight insights intentional learnings native navigate navigates navigating next nuance nuanced operationalize operationalized operationalizes operationalizing resonant robust scale scalable
scales seamless stakeholder stakeholders strategic strategies strategy sustainable synergies touchpoint touchpoints transform transformation transformative unlock unlocking unlocks workflow
workflows`, 4, isLiteral);

export const complexWords = cluster('utilize implement facilitate numerous commence', 2);

// Closers and the text of an assistant

/** The sentence without its text in double quotes, without single quotes around it, and without one of these starts. @param {Sentence} s @param {RegExp} starts */
const clean = ({ low }, starts) => view(low.replace(/"[^"]*(?:"|$)/g, '').replace(/^'(.*)'$/, '$1').replace(starts, ''));

/** @typedef {{ id: string, first: boolean, last: boolean, sentences: Sentence[] }} Paragraph first and last: no other one stands between it and the heading before or after it */
/** Several rules read the same note one after the other. @type {WeakMap<NoteLine[], Paragraph[]>} */
const notes = new WeakMap();
/** All lines with text but the headings. The source reads list items here too. @param {NoteLine[]} lines */
function paragraphs(lines) {
  const known = notes.get(lines);
  if (known) return known;
  const read = beginning(lines);
  const filled = read.filter(({ text }) => text?.trim());
  const next = lines.slice(read.length).find(({ text }) => text?.trim());
  const found = filled.flatMap(({ id, type, text }, i) => (type === 'heading' ? [] : [{ id, first: (filled[i - 1]?.type ?? 'heading') === 'heading', last: ((filled[i + 1] ?? next)?.type ?? 'heading') === 'heading', sentences: parts(text ?? '', 'en').map((s) => ({ ...s, ...view(s.text) })) }]));
  notes.set(lines, found);
  return found;
}
/** The mark of a sentence in a note. @param {string} id @param {Sentence} s */
const markOf = (id, s) => whole(s.first).map((f) => ({ id, ...f }));

const LOCATED = /(?: (?:defined|described|documented|listed|recorded|specified|stored|tracked) (?:at|in|on|under)) /;
const TECHNICAL = one(`api authentication cache batteries database export flags inhaler invoice fuse motor locale microscope nurse offsets parser rotate rpm repayment signing staging token tokens voltage`);
const EVENT = one('assigned cancel cancels crawler falls february improved load ownership pricing recurring saw status');
/** A sentence with a detail is a summary and no empty frame. @param {View} s */
const isConcrete = ({ low, w }) => /\d/.test(low) || LOCATED.test(w) || TECHNICAL.test(w) || (EVENT.test(w) && one('because that when where why').test(w));

const WRAPPER = new RegExp(`^(?:let's delve into|okay,? let's delve|let's break this down|break (?:this|it) down step by step|(?:please )?feel free to ask|great question|here are (?:a few|some) options|if you'd like, i can
|please let me know|would you like me to|let me know if you'd like|hope this message finds you well|this is not an exhaustive list)(?=[ ,.:;!?]|$)
|want me to delve deeper|would you like me to delve|like me to delve deeper|delve deeper into (?:a|any) specific|let me know if you have any (?:further |other )?questions|anything else i can help
|^i can (?:provide|offer|share|give) .*general (?:information|guidance|suggestions|advice)
|^i (?:cannot|can't|do not|don't) (?:(?:provide|give|offer) .*(?:information|(?:medical|specific|personalized) advice|diagnos[ei]s?|treatment plan)|diagnose |.*medical expertise)
|^i (?:do not|don't) have the ability to provide .*(?:diagnos[ei]s?|treatment plan)`.replaceAll('\n', ''));
export const responseWrapper = sentencesThat((s) => WRAPPER.test(clean(s, /^(?:however, |but |that being said, |as such, )/).low));

const SUMMARY = new RegExp(`^(?:(?:and|but|so) |(?:ultimately|however|overall|again|still), |ultimately )?(?:(?:and )?that's what makes|all in all|at its core|at the end of the day|in a nutshell|in conclusion|in summary|long story short|put simply
|simply put|(?:that's|that is|this is) the reason|(?:that|this) is what makes|(?:what )?it all comes down to|the (?:bottom line|big picture|(?:key |main |practical )?takeaway|(?:real )?lesson|takeaway here|lesson here|moral|net effect|point|upshot) is
|the moral of the story|to sum up|to summarize|what this means is|when all is said and done)(?![\\p{L}\\p{N}_])`.replaceAll('\n', ''), 'u');
export const summativeCloser = sentencesThat(({ low }) => SUMMARY.test(low) && !/\d|:|because|since/.test(low));

const PROMISE = one(`adoption achievement achievements applications appeal expansion gains growth influence innovation momentum popularity promise progress promising prosperity recognition relevance remarkable results strength
strengths success successful traction`);
const STRUGGLE = one('battle battles contend contends confront confronts encounter encounters face faces facing grapple grapples navigate navigates struggle struggles wrestle wrestles');
const HURDLE = one('barriers challenges constraints difficulties hurdles limitations obstacles pressures');
const VAGUE = one('complex considerable evolving host inherent many myriad numerous ongoing persistent range several set significant substantial unique variety various');
const HOPE = one(`adapt adoption collaboration commitment continue continued continues development efforts evolve expansion future growth innovation investment leadership momentum opportunities opportunity positioned potential
progress relevance resilience resilient success sustainable support thrive well`);
const RECOVERY = /^(?:despite th[eo]se |even with th[eo]se |going forward|in the years ahead|looking ahead|moving forward|nevertheless|nonetheless|still[ ,]|with continued |yet |continued )| (?:remains well positioned|stands poised|will allow |can ensure |help it realize )/;

/** @param {string} line */
export function formulaicChallenge(line) {
  const all = read(line);
  const isChallenge = (/** @type {Sentence} */ { low, w }) => {
    const without = /not without (?:its )?challenges/.test(low);
    return /^(?:although|despite|even with|while) /.test(low) && PROMISE.test(w) && HURDLE.test(w) && (without || (STRUGGLE.test(w) && VAGUE.test(w))) && !/[\d:]/.test(low);
  };
  const isRecovery = (/** @type {Sentence} */ { low, w }) => RECOVERY.test(low) && HOPE.test(w) && !/[\d:]/.test(low);
  const found = all.find((s, i) => isChallenge(s) && all.slice(i + 1, i + 5).some(isRecovery));
  return found ? whole(found.first) : [];
}

const NOUN_ASKED = any('answer answers ask goal goals idea job lesson lessons point points priority problem question questions reason story takeaway truth');
const FALSE_QUESTION = new RegExp(` (?:(?:is|are|was|were)n't (?:that|this|it|those|these) |(?:is|are|was|were) (?:that|this|it|those|these) not )(?:${any('what why how')}|(?:(?:the|our|your|my) )?(?:${any('actual basic bigger entire main obvious real simple true ultimate underlying whole')})?${NOUN_ASKED})`);
/** @param {NoteLine[]} lines */
export const falseQuestion = (lines) => paragraphs(lines).filter(({ last }) => last).flatMap(({ id, sentences }) => sentences.slice(-1).filter(({ low, w }) => low.endsWith('?') && FALSE_QUESTION.test(w)).flatMap((s) => markOf(id, s)));

const FORMULA = /^ (?:that's|that is) the (?:\S+ )*?(?:key|point|real shift|thing|answer)s? /;
/** The source finds "key" in "monkey" too. @param {NoteLine[]} lines */
export const affirmationClosers = (lines) => paragraphs(lines).flatMap(({ id, last, sentences }) => sentences.filter(({ low, w, words }, i) => (last && i === sentences.length - 1 && /(?:and that's the key|that's what matters)\.$/.test(low))
  || /^that(?:'s| is) the good stuff[.!?]*$/.test(low) || (words.length <= 6 && FORMULA.test(w))).flatMap((s) => markOf(id, s)));

const FORMULA_CLOSE = new RegExp(`^ (?:that|this|it) is the ${any('answer fact frame game idea lesson method move point rule test thing trick')}`);
const FRAME_CLOSE = /^ the (?:(?:real|practical|useful|simple|main|big) )?(?:answer|lesson|point|reason|takeaway|truth) (?:is|was) /;
const AUTHORITY_CLOSE = /the research is clear|science is clear|decades of research|research leaves no doubt|not something you (?:have|need) to accept as normal|is not a luxury/;
const COMPRESSION = /the (?:whole trick|core fact|useful part|important part|practical point|practical takeaway|rest is detail)/;
/** @param {NoteLine[]} lines */
export function boilerplateConclusion(lines) {
  const all = paragraphs(lines).flatMap(({ id, sentences }) => sentences.map((s) => ({ id, s })));
  const end = isRead(lines) ? all.length - 3 : all.length;
  return all.filter(({ s }, i) => {
    const text = clean(s, /^(?:(?:ultimately|overall|in the end|in short), |and |but )/);
    const { low, w, words } = text;
    const atEnd = i >= end && ((words.length <= 12 && FORMULA_CLOSE.test(w)) || (FRAME_CLOSE.test(w) && !isConcrete(text)) || (/most important|deepest|powerful/.test(low) && /insight|reason|idea|step|method/.test(low)) || AUTHORITY_CLOSE.test(low));
    return atEnd || /the practical response is plain|^the basic rule is simple\.?$/.test(low) || (COMPRESSION.test(low) && !isConcrete(text));
  }).flatMap(({ id, s }) => markOf(id, s));
}

// Contrasts

const BLAME = '(?:malice|shame|guilt|blame|humiliation)';
const GROWTH = '(?:development|skill-building|learning|practice)';
const NOT_BLAME = new RegExp(`^(?:\\S+ ){0,4}(?:comes?|stems?) from (?:(?!, not ).)*?${GROWTH}.*not ${BLAME}\\.?$`);
const AS_GROWTH = new RegExp(` as ${GROWTH}`);
const INSTEAD_OF_BLAME = new RegExp(` instead of ${BLAME}`);
export const blameReframe = sentencesThat((s) => {
  const { low } = clean(s, /^(?:and|but|so) /);
  return NOT_BLAME.test(low) || (AS_GROWTH.test(low) && INSTEAD_OF_BLAME.test(low));
});

const CORRECTION = new Set(split('actuator amber audit api cancelled closed code delayed diabetic endpoint exit export hypertensive invoice package patient red sensor server systemd valve'));
/** Two words of a technical field, or one with a number: this corrects a fact. @param {View} s */
const isCorrection = (s) => count(s, CORRECTION) > (/\d/.test(s.low) ? 0 : 1);

const ART = '(?:a|an|the) ';
const FRAME_NOUN = any('alignment answer choice change clarity execution fix focus move momentum plan point problem strategy work');
const VIRTUE = '(?:revelations|vibe|virtues) ';
/** Each one with the most words of its sentence. @type {[RegExp, number][]} */
const APHORISMS = [
  [/^ better \S+ creates? better /, 6],
  [/ it changes everything $/, 8],
  [/^ (?:\S+ \S+ is the part that sticks|(?:that|this|it) is the part most \S+ miss) /, Infinity],
  [new RegExp(`^ (?:bring ${ART}\\S+ not ${ART}${VIRTUE}|i would (?:give|expect) ${ART}\\S+ not ${ART}(?:buffet|elegance) |(?:kids|children|people) get \\S+ in \\S+ not ${VIRTUE})`), Infinity],
  [new RegExp(`^ mostly by treating (?=.* like )(?=.* not ).* ${VIRTUE}$`), 10],
  [new RegExp(`^ (?:watch for ${ART}pattern not one bad \\S|(?:\\S+ ){3}like ${ART}\\S+ problem not ${ART}\\S+ problem )`), Infinity],
  [new RegExp(`^ (?:(?!not )\\S+ ){0,4}(?<= )${FRAME_NOUN}(?:(?!not |but )\\S+ )*not (?:(?!but )\\S+ )*but (?!(?:a|an|the|this|that) )`), 14],
  [/^ \S+ \S+ is (?:less|more) about .*(?<= )than /, 10],
  [new RegExp(`^ (?=.* (?:coordinated|discipline|intention|motion|shared) )${FRAME_NOUN}is not (?:\\S+ ){1,2}it `), 12],
];

const PAIR_SUBJECT = any('advice answer approach choice content decision decisions diagnosis engagement fix focus panel plan prompt problem process report question search spreadsheet strategy test traffic visibility');
const PAIR_OBJECT = any('answer clarity confidence decision direction feeling fix judgment measurement mood option path plan response signal solution story strategy visibility');
/** An abstract noun before two words, or after them. @param {string} two */
const abstract = (two) => new RegExp(` (?:${PAIR_SUBJECT}(?:\\S+ )*?${two} |${two} (?:\\S+ )*?${PAIR_OBJECT})`);
const [GIVES_YOU, GETS_ONE, GETS_ANOTHER, JUDGES] = ['gives you', 'gets one', 'gets another', '(?:is|feels|gets?|becomes) \\S+'].map(abstract);

const EVIDENCE = any(`analysis audit audits award awards benchmark benchmarks case cases comment comments dashboard dashboards data demo demos evidence example examples experiment experiments findings guidance metric metrics
model models number numbers paper papers rating ratings report reports research result results review reviews sample score scores screenshot screenshots signal signals studies study survey surveys testimonial testimonials trial trials`);
const PLURAL = /^(?:audits|awards|benchmarks|cases|comments|dashboards|demos|examples|experiments|findings|metrics|models|numbers|papers|ratings|reports|results|reviews|scores|screenshots|signals|studies|surveys|testimonials|trials)$/;
const STARTER = any('a an her his its my our that the their these this those your');
const ASSERTS = any(`analyze analyzed analyzes compare compared compares cover covered covers describe described describes examine examined examines inform informed informs measure measured measures modeled offer offered offers
predict predicted predicts reported test tested tests track tracked tracks confirm confirmed confirms demonstrate demonstrated demonstrates document documented documents establish established establishes imply implied implies indicate
indicated indicates prove proved proven proves reveal revealed reveals show showed shown shows signal signaled signalled signals suggest suggested suggests support supported supports tell told validate validated validates verified
verifies verify`);
const RELATION = any('about against among around as at beside between by compared containing for from in including near of on or over under with without and');
const EVIDENCE_CLAIM = new RegExp(`^ (?!that ${STARTER})(?=${STARTER}|${EVIDENCE})(?:(?!${RELATION}|${ASSERTS})\\S+ )*?(?!${ASSERTS})(${EVIDENCE})(?:${any('can could had has have may might will would')})?${ASSERTS}\\S`);
const REPORTS = any(`communicate communicated communicates convey conveyed conveys demonstrate demonstrated demonstrates establish established establishes explain explained explains indicate indicated indicates offer offered offers
provide provided provides prove proved proves reveal revealed reveals say said says show showed shows signal signaled signalled signals suggest suggested suggests tell told tells`);
/** What follows the pronoun in "it tells us little". */
const TELLS_LITTLE = new RegExp(`^(?:${REPORTS}(?:(?:buyers|readers|us|you) )?(?:(?:(?:very )?little|nothing|not much|only so much|something) (?:about |$)|no (?:context|evidence|information|insight) (?:(?:about|into) |$))
|(?:(?:did|does) not |didn't |doesn't )${REPORTS}(?:anything|much) (?:about |$))`.replaceAll('\n', ''));
/** The same for "it does not settle the case". */
const NO_VERDICT = new RegExp(`^(?:${any("can't cannot couldn't didn't doesn't don't won't wouldn't")}|${any('can could did do does will would')}not )${any('account address answer capture confirm cover decide determine establish guarantee justify measure predict resolve settle speak support tell')}(?:(?!${any('because if since unless until when while')})\\S+ )+$`);

/** A sentence about evidence, and one about its limits. @param {View} a @param {View} b */
function isEvidenceLimit(a, b) {
  const head = a.w.match(EVIDENCE_CLAIM)?.[1].trim();
  const [, pronoun, rest] = b.w.match(/^ (it|that|this|these|they|those) (.*)$/) ?? [];
  if (!head || !pronoun) return false;
  const same = PLURAL.test(head) === /^the|^those/.test(pronoun);
  return (same && TELLS_LITTLE.test(rest)) || ((same || head === 'data') && NO_VERDICT.test(rest) && !/\d/.test(b.low) && !isCorrection(b));
}

/** @param {View} a @param {View} b */
function isSloganPair(a, b) {
  const both = `${a.w}|${b.w}`;
  if (/^ (.+ )is enough for (?:this|that) \| \1is the curriculum $/.test(both) || /^ it is less .*\| it is more /.test(both) || (GETS_ONE.test(a.w) && GETS_ANOTHER.test(b.w))) return true;
  return a.words.at(-1)?.key !== b.words.at(-1)?.key && ((GIVES_YOU.test(a.w) && GIVES_YOU.test(b.w)) || (JUDGES.test(a.w) && JUDGES.test(b.w)));
}

/** @param {NoteLine[]} lines */
export function contrastiveAphorism(lines) {
  const all = paragraphs(lines).flatMap(({ id, sentences }) => sentences.map((s) => ({ id, s, c: clean(s, /^(?:and|but|so|because) /) })));
  return all.filter(({ id, c }, i) => {
    const next = all[i + 1];
    return (APHORISMS.some(([re, most]) => c.words.length <= most && re.test(c.w)) && !isConcrete(c)) || (next && (isEvidenceLimit(c, next.c) || (next.id === id && isSloganPair(c, next.c))));
  }).flatMap(({ id, s }) => markOf(id, s));
}

/** The sentence with "it is" for "it's" at its start. @param {View} s */
const full = ({ w }) => w.replace(/^ (now )?(i'm|(?:he|it|she|that)'s|(?:they|we|you)'re) /, (_, now = '', short) => ` ${now}${short.replace("'m", ' am').replace("'s", ' is').replace("'re", ' are')} `);

const ADVERB = any('actually automatically just necessarily really usually');
/** All adverbs, so the next word is another one. */
const ADVERBS = `(?:${ADVERB})*(?!${ADVERB})`;
const DO_NOT = "(?:(?:do|does|did) not |(?:don't|doesn't|didn't) )";
const ACT_NOT = `(?:(?:do|does|did) not |${any("don't doesn't didn't can't couldn't hadn't hasn't haven't mightn't mustn't needn't shan't shouldn't won't wouldn't")})`;
const NEGATION = any("not never isn't aren't wasn't weren't don't doesn't didn't can't couldn't hadn't hasn't haven't mightn't mustn't needn't shan't shouldn't won't wouldn't cannot");
const JOINING = 'because if since though until when while';
const CONNECTOR = any(JOINING);
const HAS_CONNECTOR = one(JOINING);
const CONNECTORS = new Set(split(`${JOINING} after`));
const PRONOUN_IS = '(?:i am|(?:he|she|this|that) is|it (?:is|was)|they (?:are|were)|(?:you|we) are) ';
/** The subject before a negated verb: one to eight words. @param {string} not */
const subject = (not) => `((?:(?!${not})[^ |]+ ){1,8}?)${not}`;

const NEGATED = new RegExp(`^ ((?:\\S+ )*?)(?:(is|are|was|were)n't |(am|is|are|was|were) (?:(?:${ADVERB})*not |(?=(?:never|nobody|none|nothing|nowhere|no(?! longer)) )))(.*)$`);
/** The first form of "is not": what stands before it, the verb, and what stands after it. @param {string} text */
function negated(text) {
  const [, who, short, verb, rest] = text.match(NEGATED) ?? [];
  return rest === undefined ? undefined : { who, verb: short ?? verb, rest, short: /^(?:\S+ ){1,8}$/.test(who) };
}

const FRAMING = one('answer fix goal issue key point problem solution strategy');
const PASSIVE = any('associated caused classified created entered linked owned paid passed produced recorded regulated sent stored used defined described marked');
const EXPLAINS = new RegExp(`^ (?:${PRONOUN_IS}${PASSIVE}|(?:(?!${any('and but that when where which while')})\\S+ )*?${PASSIVE}${any('as by for from in to with')})`);
const RELATES = new RegExp(`^ ${PRONOUN_IS}${any('best better critical essential important necessary recommended safest')}to | (?:amount of|defined to be|derived from|intended for|owned by|property of|symptom of|unit of|used to) |^ \\S+ use[sd] (?:\\S+ )*?(?:created|produced) (?:by|from|in) `);
const QUANTITY = new Set(split('half one two three four five six seven eight nine ten'));
const TIME = one('today tomorrow tonight yesterday noon midnight monday tuesday wednesday thursday friday saturday sunday');
const digits = (/** @type {View} */ s) => s.words.filter(({ key }) => /\d/.test(key)).length;

/** Names, numbers or codes in both sentences together. @param {View} a @param {View} b @param {string} text */
function hasReference(a, b, text) {
  const numbers = digits(a) + digits(b);
  const words = [a, b].flatMap(({ words: own }) => own.map(({ text: word }, i) => ({ word, i })));
  const names = words.filter(({ word, i }) => i && /^[A-Z]/.test(word) && word !== word.toUpperCase()).length;
  return numbers > 1 || /[/_@]/.test(text) || (numbers > 0 && words.some(({ word }) => word.length > 1 && word === word.toUpperCase() && word !== word.toLowerCase())) || names > 2 || (names > 1 && numbers + count(a, QUANTITY) + count(b, QUANTITY) > 0);
}

/** No finding if the second part explains a fact, unless both are short or the first one names a frame such as "the goal". @param {View} a @param {View} b @param {string} text */
function isStaged(a, b, text) {
  const { who = '', rest = '' } = negated(full(a)) ?? {};
  if ((a.words.length <= 6 && b.words.length <= 6) || FRAMING.test(` ${who}`) || FRAMING.test(` ${rest.split(' ').slice(0, 4).join(' ')} `)) return true;
  const next = full(b);
  const reason = HAS_CONNECTOR.test(a.w);
  return !(RELATES.test(next) || (!a.w.includes(' caused ') && next.includes(' caused by ')) || (reason && (EXPLAINS.test(next) || digits(b) + count(b, QUANTITY) > 0 || TIME.test(next))) || (EXPLAINS.test(next) && hasReference(a, b, text)));
}

const STARTS_PRONOUN = new RegExp(`^ ${PRONOUN_IS}`);
const STARTS_PRONOUN_NOT = new RegExp(`^ ${PRONOUN_IS}(?:${ADVERB})*${NEGATION}`);
/** "The goal is not X", and then "The goal is Y" or "It is Y". @param {View} a @param {View} b */
function isCopular(a, b) {
  const first = negated(full(a));
  const second = full(b);
  return Boolean(first?.short && (second.startsWith(` ${first.who}${first.verb} `) || (STARTS_PRONOUN.test(second) && !STARTS_PRONOUN_NOT.test(second))));
}

const ABSTRACT = one('alignment answer change clarity comfort complexity direction execution failure fix focus growth impact intention lesson meaning momentum perfection point progress purpose signal solution strategy truth value work');
const ABOUT_TEXT = one('code comment commit coverage detector diff example expected filename fixture implementation literal markdown matcher normalized output prompt production quoted raw screenshot sentence string tag');
const JUDGED = one('bad broken empty incomplete messy sloppy untidy useless');
const METAPHOR = new RegExp(`^ ${PRONOUN_IS}(?:${ART})?${any('barrier bottleneck bridge door gate market shelf wall window')}`);
const FUNCTION = new Set(split('a about an and are as at been but by for from have her his in into its just like more most not of on only or our some than that the their them these they this those to was were what when which will with your'));
const NOT_WORDS = new Set(split(NEGATION.slice(3, -2).replaceAll('|', ' ')));

/** Two halves around ", not" that share two words in a row, or one long word. @param {Sentence} s @param {number} at */
function isParallel({ words, low }, at) {
  const [before, after] = [words.slice(0, at), words.slice(at + 1)].map((half) => half.map(({ key }) => key));
  if (before.length < 3 || after.length < 3) return false;
  const pairs = (/** @type {string[]} */ half) => half.slice(1).flatMap((word, i) => (FUNCTION.has(word) && FUNCTION.has(half[i]) ? [] : [`${half[i]} ${word}`]));
  const known = new Set(pairs(before));
  return pairs(after).some((pair) => known.has(pair)) || (!/\d/.test(low) && after.some((word) => word.length > 3 && !FUNCTION.has(word) && before.includes(word)));
}

/** @param {Sentence} s */
function isInlineReframe(s) {
  const { text, words, w } = s;
  const own = negated(full(s));
  const clauses = text.split(';');
  if (clauses.length === 2 && JUDGED.test(` ${negated(full(view(clauses[0])))?.rest ?? ''}`) && METAPHOR.test(full(view(clauses[1])))) return true;
  const at = words.findIndex(({ key }) => NOT_WORDS.has(key));
  if (!own && at < 0) return false;
  if (/^ \S+ (?:didn't|did not) wait $/.test(w)) return true;
  if (isCorrection(s)) return false;
  const comma = own ? text.indexOf(',') : -1;
  if (comma >= 0) {
    const [a, b] = [view(text.slice(0, comma)), view(text.slice(comma + 1))];
    if (!/ (?:because|if|since|though|until|when|while|and|but|or) /.test(a.w) && !STARTS_PRONOUN_NOT.test(full(b)) && isStaged(a, b, text) && isCopular(a, b)) return true;
  }
  if (at < 0) return false;
  if (/^ not because .* but because /.test(w) && ABSTRACT.test(w)) return true;
  const after = ` ${words.slice(at + 1).map(({ key }) => key).join(' ')} `;
  if (HAS_CONNECTOR.test(after)) return false;
  if (own?.rest.startsWith('just ') && (own.rest.includes(` ${own.who}${own.verb} `) || own.rest.includes(` it ${own.verb} `))) return true;
  if (words[at].key !== 'not' || ABOUT_TEXT.test(w) || /^ (?:all|any|every|only|too) /.test(after)) return false;
  const isAbstract = ABSTRACT.test(w);
  if (/,\s*$/.test(text.slice(0, words[at].start)) && (isAbstract || isParallel(s, at))) return true;
  return isAbstract && / (?:also|but|instead|rather) /.test(after) && !after.startsWith(' help but ');
}

const PAYOFF = any('becomes creates depends exposes lands means moves needs points requires reveals shifts shows turns');
/** Pairs of sentences, with "|" between them. The second one takes the subject again, or a pronoun. */
const STAGED_PAIRS = [
  // "This does not mean X. It means Y."
  `^ ${subject(DO_NOT)}${ADVERBS}(?:mean|make) [^|]*\\| (?:\\1(?:means? |(?:does|do) mean )|(?:it|this|that) (?:means|does mean) )`,
  `^ ${subject(DO_NOT)}need [^|]*\\| (?:\\1needs? |(?:they|you|we) need )`,
  // "It does not X. It does, however, Y."
  `^ ${subject(DO_NOT)}${ADVERBS}(?:(?!${CONNECTOR}|(?:but|however|yet) )[^ |]+ )+\\| (?:instead )?(?:\\1|(?:he|i|it|she|that|they|this|we|you) )(?:do|does|did) (?:(?:also|however|instead|nonetheless|still|though) )*${ADVERBS}(?!${NEGATION}|(?:also|however|instead|nonetheless|still|though) )\\S+ (?:(?!${CONNECTOR})\\S+ )*$`,
  `^ ${subject(ACT_NOT)}${ADVERBS}${any('avoid change create end erase fix guarantee make mean remove replace require skip solve')}(?:(?!${CONNECTOR})[^ |]+ )*\\| (?:instead )?(?:it|this|that|they|we|you) ${ADVERBS}${PAYOFF}`,
  '^ not because .*\\| because ',
].map((source) => new RegExp(source));
const SAME_VERB = new RegExp(`^ ${subject(ACT_NOT)}${ADVERBS}([^ |]+?)(y?) [^|]*\\| (?:instead )?\\1(?:\\2\\3(?:e?s|e?d)?|\\2ies) `);
const NO_LONGER = new RegExp(`^ ((?:${PRONOUN_IS})(?=no longer )|(?:[^ |]+ ){1,8}?was )no longer `);
const PASSIVE_NEXT = new RegExp(`^ ${PRONOUN_IS}${ADVERBS}\\S*ed `);
const NOT_JUST = /^ ((?:\S+ ){1,8}?)(?:am|is|are|was|were) (?:not|no longer) (?:just|merely|only) /;
const ACTED_NOT = new RegExp(`^ ((?:(?!${ACT_NOT}|${any('believed explained reckoned reported said thought')})\\S+ ){1,8}?)${ACT_NOT}(?:(?!and )\\S+ )+$`);
const ACTS = new RegExp(`^ ${ADVERBS}${any(`asked built called checked checks compare compared compares crossed decided decides followed follows found gave kept left looked made moved opened pointed pulled raised rank ranked ranks read reads reached reasoned
reasons returned returns said sat shifted started stood stopped took turned walked went`)}`);
const SETS_POLICY = new RegExp(`^ ${ADVERBS}sets? (?:(?:a|an|one|that|the|this) )?(?:${any('access approval business content deployment editorial governance launch operating pricing quality release review safety security service spending technical testing usage')})?${any('condition criterion policy principle requirement rule standard threshold')}$`);
const NEVER_MET = new RegExp(`^ (?:it|they) (?:\\S+ ){0,2}never ${any('compared considered encountered entered evaluated found met qualified ranked reached reviewed selected seen')}`);

/** What follows the subject if the sentence starts with it. A pronoun can stand for several words. @param {string} who @param {string} text @param {RegExp} pronoun */
const afterSubject = (who, text, pronoun) => (text.startsWith(` ${who}`) ? text.slice(who.length) : who.trim().includes(' ') && pronoun.test(text) ? text.replace(/^ \S+/, '') : undefined);

/** @param {Sentence} a @param {Sentence} b */
function isPairReframe(a, b) {
  const [first, second] = [full(a), full(b)];
  const own = negated(first);
  if (!/[.!?]$/.test(a.text) || !/[.!?:]$/.test(b.text) || !(own || new RegExp(` (?:${NEGATION}|no longer )`).test(first))) return false;
  const [calm, calmNext] = [a, b].map(({ words }) => !words.some(({ key }) => CONNECTORS.has(key)));
  const next = second.replace(/^ instead /, ' ');
  // "The board did not vote. It set the policy."
  const actor = own?.short && /^\S+ing /.test(own.rest) ? own.who : first.match(ACTED_NOT)?.[1];
  const rest = actor && a.words.length <= 14 && !HAS_CONNECTOR.test(first) && calmNext ? afterSubject(actor, next, /^ (?:they|it|he|she) /) : undefined;
  if (rest && SETS_POLICY.test(rest)) return true;
  if (b.text.endsWith(':')) return false;
  if (rest && ACTS.test(rest)) return true;
  const both = `${first}|${second}`;
  const text = `${a.text} ${b.text}`;
  if (STAGED_PAIRS.some((re, i) => re.test(both) && (i !== 2 || !/\d/.test(text)))) return true;
  if (SAME_VERB.test(both) && (calmNext || b.words.every(({ key }) => !CONNECTORS.has(key) || (!calm && a.w.includes(` ${key} `))))) return true;
  if (own && /(?:^| )(?:agent|assistant|engine|model|system|tool) $/.test(own.who) && /^\S+ing /.test(own.rest) && NEVER_MET.test(second) && b.words.length <= 10 && !HAS_CONNECTOR.test(second)) return true;
  if (/^ not (?:a|an|the) /.test(first) && a.words.length <= 8 && (STARTS_PRONOUN.test(second) || /^ (?:a|an|the) /.test(second))) return true;
  if (/^ the problem is not | not the problem $/.test(first) && b.words.length <= 8 && / (?:is|was|are|were) $/.test(second)) return true;
  const was = first.match(NO_LONGER)?.[1].replace(/\S+ $/, '');
  if (was && afterSubject(was, second, /^ (?:they|it) /) !== undefined && !PASSIVE_NEXT.test(second)) return true;
  const pivot = first.match(NOT_JUST)?.[1];
  return isStaged(a, b, text) && (isCopular(a, b) || (/^ (?:instead|rather) /.test(second) && !isCorrection(view(text))) || Boolean(pivot && !STARTS_PRONOUN_NOT.test(second) && afterSubject(pivot, second, /^ (?:they|it) /) !== undefined));
}

const FRAMED = any('audit content data feed index indexing metadata page product search seo visibility');
const LABEL = `(?:${ART})?((?:[^ |]+ ){1,4})`;
const USED_TO_BE = [[`((?:[^ |]+ ){0,3}${FRAMED})`, '(?:\\1|(?:it|that|this) )'], ['((?:it|that|this) )', '\\1']].map(([who, again]) => new RegExp(`^ ${who}used to be ${LABEL}\\| (?:now )?${again}is ${LABEL}$`));
const CATEGORY = new RegExp(`(?:^| )${any(`acquisition administration advertising analytics answer automation awareness brand channel commerce compliance content control conversion copy decision delivery demand discoverability discovery distribution
documentation editorial enablement engagement execution experience governance growth hygiene implementation indexing infrastructure management maintenance market marketing media merchandising operations optimization page plumbing policy
positioning procurement product production publishing ranking recommendation regulation reporting retrieval retention revenue risk sales search security service sourcing storefront strategy support trust visibility workflow work`)}$`);
const DETAIL = one(`after although because before if since therefore until when while above at behind below beside between by from in inside into near of on outside through to under with within
blue cold dry empty full green heavy hot large light local long optional red required shared short small tall warm weekly wet wide`);
/** "Search used to be X. Now it is Y." @param {Sentence} a @param {Sentence} b */
function isTemporal(a, b) {
  if (!a.w.includes(' used to be ') || [a, b].some(({ low }) => !/[.!?]$/.test(low) || /["`\d]|(?<!\p{L})'|'(?!\p{L})/u.test(low))) return false;
  const [, who, old, now] = USED_TO_BE.map((re) => `${a.w}|${full(b)}`.match(re)).find(Boolean) ?? [];
  return Boolean(who) && (CATEGORY.test(old) || CATEGORY.test(now)) && !DETAIL.test(` ${who}${old}${now}`) && !/^\S+e[dn] /.test(old) && !/^\S+e[dn] /.test(now);
}

/** Each form, and the verb. */
const LOOKS = new Map([['buy buys bought', 'choose chooses chose', 'compare compares compared', 'evaluate evaluates evaluated', 'find finds found', 'inspect inspects inspected', 'purchase purchases purchased', 'read reads', 'review reviews reviewed',
  'search searches searched', 'select selects selected', 'scan scans scanned']].flat().flatMap((forms) => split(forms).map((form) => /** @type {const} */ ([form, forms]))));
const LOOK = `(${[...LOOKS.keys()].join('|')}) `;
const PEOPLE = new RegExp(`^ (?:(?:nobody|no one) |(?:(?:the|most|many) )?${any('buyers customers people readers researchers shoppers users visitors')}(?:don't |doesn't |didn't |do not |(no longer )))${LOOK}((?:\\S+ )+?)((?:anymore|now|any longer|these days) )?$`);
const MACHINE = new RegExp(`^ (?:${ART})?(?:${any('agent agents ai algorithm algorithms assistant assistants bot bots crawler crawlers machine machines model models system systems')}){1,2}${LOOK}((?:\\S+ )+)$`);
const CAUSE = one('after because if since therefore until when while');
const OBJECT_PRONOUN = new Set(split('he her him it me she them they us we you'));
const FILLER = new Set([...OBJECT_PRONOUN, ...split('a an and at for from in its my of on our the their to your')]);
const SURFACE = new Set(split('catalog dashboard database feed index listing page report site'));
/** "Nobody reads X anymore. Agents read X." @param {Sentence} a @param {Sentence} b */
function isAudience(a, b) {
  const [, longer, look, object, time] = a.w.match(PEOPLE) ?? [];
  const [, again, next] = b.w.match(MACHINE) ?? [];
  if (!(longer || time) || !next || LOOKS.get(look) !== LOOKS.get(again) || a.words.length > 24 || b.words.length > 20 || [a, b].some(({ low, w }) => /["`\d]/.test(low) || CAUSE.test(w))) return false;
  if (split(next).every((word) => OBJECT_PRONOUN.has(word))) return false;
  const contents = [object, next].map((words) => new Set(split(words).filter((word) => !FILLER.has(word))));
  const same = ([one, two] = contents) => one.size === two.size && [...one].every((word) => two.has(word));
  const cores = contents.map((words) => new Set([...words].filter((word) => !SURFACE.has(word))));
  return same() || (cores[0].size > 0 && same(cores));
}

const ARTIFACT = any('attribute catalog content description document evidence feed field listing metadata page profile record report');
const ARTIFACTS = new RegExp(` ${ARTIFACT}`);
const TECHNICAL_FACT = one('backup bytes checksum citation citations code database debug debugging disk error measurement measurements parser pressure psi records schema semicolon stack tank trace valve voltage');
/** @param {Sentence} s */
const isFact = ({ low, w }) => /["`\d]/.test(low) || CAUSE.test(w) || TECHNICAL_FACT.test(w);
const FAILS_NOT = new RegExp(` ${any("aren't cannot can't didn't doesn't don't hadn't hasn't haven't isn't not wasn't weren't won't wouldn't")}(?:\\S+ ){0,2}${any('fail fails failed lose loses lost miss misses missed')}`);
const NEVER_ENTERS = new RegExp(`^ \\S.* never (?:\\S+ )*?${any('appear appears compare compares enter enters include includes qualify qualifies rank ranks reach reaches recommend recommends select selects')}`);
const OUTCOME = one('comparison consideration decision discoverability distribution market ranking recommendation results selection visibility');
/** "Skip the metadata, and it does not fail. It never enters the results." @param {Sentence} a @param {Sentence} b */
const isOmission = (a, b) => FAILS_NOT.test(a.w) && NEVER_ENTERS.test(b.w) && a.words.length <= 32 && b.words.length <= 16 && (OUTCOME.test(a.w) || OUTCOME.test(b.w)) && !isFact(a) && !isFact(b)
  && ((/^ (?:drop|leave|omit|remove|skip) /.test(a.w) && ARTIFACTS.test(view(a.text.split(',')[0]).w)) || new RegExp(` no (?:\\S+ ){0,2}${ARTIFACT}`).test(a.w));

const NEVER_SAYS = new RegExp(`^ (?=(?:\\S+ ){1,5}never )(?:(?!never )\\S+ )*?${ARTIFACT}(?:(?!never )\\S+ )*never ${any('describe described describes explain explained explains include included includes list listed lists mention mentioned mentions say said says show showed shown shows state stated states')}\\S`);
const CHOSEN = any('appeared compared considered included qualified ranked reached recommended rejected selected shown');
const NOT_THEN_NEVER = new RegExp(` not (?:\\S+ ){0,2}(${CHOSEN})(?:\\S+ )*?never (?:\\S+ ){0,2}\\1`);
const NEVER_CHOSEN = new RegExp(`(?<= never (?:\\S+ ){0,2})${CHOSEN}`, 'g');
/** "It was not selected — it was never selected", and beside another claim also "never X, never Y". @param {Sentence} s @param {boolean} [beside] */
const isSelection = (s, beside = false) => s.words.length <= 14 && !isFact(s) && ((/[–—]|(?:^|\s)-|-(?:\s|$)/.test(s.text) && NOT_THEN_NEVER.test(s.w)) || (beside && [...s.w.matchAll(NEVER_CHOSEN)].length > 1));

const PIVOT = '(?:(?:and|but|so) )?';
const IS = "(?:am|(?:is|are|was|were)(?:n't)?) ";
/** Two of some lines: "The question is not:" and "The question is:". */
const COLONS = new RegExp(`^ ${PIVOT}((?:[^ |]+ ){1,8}?)${IS}not (?:(?:just|only|merely) )?\\| ${PIVOT}(?:\\1|(?:it|this|that) )${IS}$`);
const MAKES = new RegExp(`^ ${PIVOT}${subject(DO_NOT)}${ADVERBS}make [^|]*\\| ${PIVOT}(?:\\1(?:does|do) mean |(?:it|this) (?:means|does mean) )`);

/** The first sentence of each group that stands in no longer one. @param {[number, number][]} found the first and the last sentence of each group */
const outermost = (found) => [...new Set(found.filter(([start, end]) => !found.some(([from, to]) => from <= start && to >= end && to - from > end - start)).map(([start]) => start))];

/** Staged negations, such as "It is not X. It is Y." @param {NoteLine[]} lines */
export function negationReframe(lines) {
  const all = paragraphs(lines);
  return all.flatMap(({ id, sentences }, at) => {
    /** The first and the last sentence of each one. @type {[number, number][]} */
    const found = [];
    sentences.forEach((s, i) => {
      const [next, third] = sentences.slice(i + 1);
      if (isInlineReframe(s) || isSelection(s)) found.push([i, i]);
      if (next && (isTemporal(s, next) || isAudience(s, next) || isOmission(s, next) || isPairReframe(s, next))) found.push([i, i + 1]);
      if (next && s.words.length <= 18 && NEVER_SAYS.test(s.w) && !isFact(s)) {
        if (isSelection(next, true)) found.push([i, i + 1]);
        else if (third && next.words.length > 0 && next.words.length <= 3 && !isFact(next) && !next.w.includes(' never ') && isSelection(third, true)) found.push([i, i + 2]);
      }
    });
    const line = (/** @type {Paragraph | undefined} */ p) => (p?.sentences.length ? full(p.sentences[0]) : '');
    const opens = (/** @type {Paragraph} */ p) => p.sentences.length === 1 && p.sentences[0].text.endsWith(':');
    if ((opens(all[at]) && all.slice(at + 1, at + 5).some((next) => opens(next) && COLONS.test(`${line(all[at])}|${line(next)}`))) || MAKES.test(`${line(all[at])}|${line(all[at + 1])}`)) found.push([0, sentences.length - 1]);
    return outermost(found).flatMap((i) => markOf(id, sentences[i]));
  });
}

// Lead-ins

const ROLE = any('agent analyst author creator editor model producer researcher writer');
const TO_BE = any('are is was were');
const ASSIGNS = new RegExp(`^ (?=(?:(?!${TO_BE})\\S+ ){1,3}${TO_BE}(?:\\S+ ){1,4}$)(?:${ART})?((?:\\S+ )+?)${TO_BE}(?:${ART})?((?:\\S+ )+)$`);
const EXPLAINED = one('although because if since so therefore unless when where which while who after at before by from in into of on through to under with');
const ENDS_ROLE = new RegExp(`(?:^| )${ROLE}$`);
const WRITES = one('author creator editor producer writer');
const COMPONENT = /(?:^| )(?:basis|context|goal|input|material|output|source) $/;
const MATERIAL = /(?:^| )(?:article|brief|content|copy|draft|evidence|findings|interviews|notes|recommendation|report|research|transcript) $/;
const INTERFACE = one('array bytes classifier csv event file image interface json object request response schema service string tensor vector');

/** The two sides of "X is Y" in a clause, or in its part before the first sign. @param {string} text */
function assignment(text) {
  for (const part of [text, text.split(/[,;]| [-–—] /)[0]]) {
    const [, one, two] = /[`()[\]{}=<>/\\\d]/.test(part) ? [] : view(part).w.match(ASSIGNS) ?? [];
    if (two && !EXPLAINED.test(` ${one}${two}`)) return { one, two };
  }
  return undefined;
}

/** "The writer is the editor. The input is the draft." @param {string} first @param {string} second */
function isAssignmentPair(first, second) {
  const both = [assignment(first), assignment(second)];
  const actor = both.find((a) => a && ENDS_ROLE.test(a.one) && ENDS_ROLE.test(a.two));
  const component = both.find((a) => a && COMPONENT.test(a.one));
  return Boolean(both[0] && both[1] && actor && component && (WRITES.test(` ${actor.one}${actor.two}`) || MATERIAL.test(component.two)) && !INTERFACE.test(` ${actor.two}${component.two}`));
}

/** The frame of generic-signposting that looks at two sentences, or at two parts of one. @param {string} line */
export const componentAssignment = (line) => read(line).flatMap((s, i, all) => {
  const clauses = s.text.split(/[,;]|(?<=\s)[-–—](?=\s)/);
  return (clauses.length === 2 && isAssignmentPair(clauses[0], clauses[1])) || (all[i + 1] && isAssignmentPair(s.text, all[i + 1].text)) ? whole(s.first) : [];
});

/** An expression over several lines, for `w` or `low`. @param {string} source */
const long = (source) => new RegExp(source.replaceAll('\n', ''));
const THE = `(?:${ART})?`;

const TRANSITION = new RegExp(`^ ${phrases(`accordingly, additionally, as a result, consequently, conversely, crucially, furthermore, hence, however, in addition, in conclusion, in contrast, in turn, indeed, moreover, nevertheless, nonetheless, notably, overall, similarly,
therefore, thus, ultimately`)}`);
/** @param {string} line */
export const formalTransitionDensity = (line) => dense(read(line).map((s) => ({ size: s.words.length, hits: TRANSITION.test(s.w) ? whole(s.first) : [] })), [120, 3], [5, 80, 3]);

const SIGNPOST = new RegExp(`^ (?:${any('notably importantly crucially significantly interestingly remarkably curiously tellingly strikingly')}|(?:(?:it's|it is) )?worth noting |(?:it's|it is) important to (?:note|remember) |it bears mentioning )`);
/** At least three, and at least three in 1,000 words. @param {NoteLine[]} lines */
export function significanceDensity(lines) {
  const all = paragraphs(lines).flatMap(({ id, sentences }) => sentences.map((s) => ({ id, s })));
  const found = all.filter(({ s }) => SIGNPOST.test(s.w));
  return found.length > 2 && found.length * 1000 >= all.reduce((sum, { s }) => sum + s.words.length, 0) * 3 ? markOf(found[0].id, found[0].s) : [];
}

const CATEGORIES = any('examples types reasons factors foods triggers ways steps sections parts points things');
const FRAMING_OPENER = long(`^ (?:when it comes to |${any('one another')}${any('reason factor point thing')}is |to be (?:${any('brutally completely entirely perfectly quite really totally very')})?${any('blunt candid clear frank honest real transparent')}
|${phrases(`let me be clear, let me be honest, in all honesty, here's the thing, here's the kicker, honestly, frankly, candidly, truth be told, if i'm being honest, if i'm being perfectly honest, let me level with you, i'll be straight with you, i'll be frank,
no sugarcoating, i won't sugarcoat it, not to put too fine a point on it, let's be real, here's the deal, here's what's really going on, the fact of the matter is, the bottom line is, here's the truth, here's where it gets interesting,
in the grand scheme of things, it is worth considering that, it's fair to say, let's be honest, there are no easy answers, this is the important part, we are at an inflection point, make no mistake, here's the reality, let's face it, no doubt about it,
it goes without saying, as we all know`)})`);
const PREVIEW = new RegExp(` following (?:\\S+ )*?${any('sections section parts part pages page')}(?:\\S+ )*?${any('explore discuss examine cover')}| there (?:\\S+ )*?are (?:\\S+ )*?${any('certain common')}(?:\\S+ )*?${CATEGORIES}`);
const VAGUE_LIST = [one('some common certain several following many key main'), new RegExp(` ${CATEGORIES}`), one('include includes')];
const ANNOUNCES = /^the (?:reality|fact|simple truth|hard truth|harsh truth) is *(?:that |:)/;
const RETURNS = /^(?:[^,]{1,59}, )?i keep (?:coming back to|returning to|circling back to|going back to|landing on|thinking about)/;
/** A real place, after "I keep coming back to". */
const PLACE = / (?:at|from|in|near|to) (?!(?:January|February|March|April|May|June|July|August|September|October|November|December)(?![a-z]))[A-Z][a-z]/;
export const boilerplateFraming = sentencesThat((s) => {
  const { low, w } = clean(s, /^(?:however, |but |and |so |that being said, )/);
  return FRAMING_OPENER.test(w) || PREVIEW.test(w) || VAGUE_LIST.every((re) => re.test(w)) || ANNOUNCES.test(low)
    || (RETURNS.test(low) && !/ (?:because|since|until|which) /.test(w) && !PLACE.test(s.text.slice(s.text.search(/i keep /i))));
});

const OBSERVES = long(`^ (?:you (?:can )?see it everywhere |you see it after almost every |you can watch it happen in real time |you can tell the difference quickly |if this hits home |you (?:can )?see (?:this|it) when |you see (?:this|it) in |watch (?:how|what happens) 
|(?:this|that) is (?:where|when) (?:(?:most|many|some|a lot of|plenty of) )?(?:${any('people parents kids children couples teams founders writers readers managers leaders companies startups organizations marketers engineers developers students beginners clients brands agencies users we you i')}
${any('get gets got go goes went miss overreach stumble struggle fail lose slip stall stop give trip fall')}
|(?:the )?(?:${any('real actual hard true big quiet')})?${any('confusion guilt trouble work progress misunderstanding culture magic value damage friction risk learning growth leverage problems trust fun money story difference shift gap danger')}
${phrases('slips in, creeps in, starts, begins, lives, happens, gets lost, gets made, becomes visible, shows up, comes in, breaks down, falls apart, kicks in, pays off, hides, sits')}))`);
export const observerGuidance = sentencesThat((s) => {
  const text = clean(s, /^(?:and|but|so) /);
  return OBSERVES.test(text.w) && !isConcrete(text);
});

const LESSON = long(`^ the (?:lesson here is |(?:${any('big bigger biggest core first hard hardest honest important key main obvious only practical real simple useful')}){0,2}${any('answer conclusion fix insight lesson lessons message move point rule solution strategy takeaway takeaways trick truth')}
(?:${phrases('here, there, for me, for us, for them, in practice, from this, from that, from all this')})?${any('became becomes is remains seems stays turned turns was')}(?:${any('almost always fairly mostly often pretty quite rather really surprisingly usually very')}){0,2}
${phrases('boring, clear, dull, easy, modest, mundane, obvious, plain, short, simple, simpler, small, smaller, straightforward, unglamorous, not (?:complicated|dramatic|exciting|glamorous|heroic|magic|new|what you think)')}(?!because |since ))`);
export const lessonFraming = sentencesThat((s) => {
  const text = clean(s, /^(?:and |but |so |however, )/);
  return LESSON.test(text.w) && !isConcrete(text);
});

const OPENS = /^ (?:the interesting part is |in the (?:ever evolving landscape|realm of|world of) |in today's (?:digital age|fast paced world) |i used to (?=.* like a (?:normal|technical) person ))/;
const REVERSAL = new RegExp(`^ i used to ${any('assume believe call explain look read see talk think treat write')}(?:\\S+ )*?${any('actually but now then until wrong')}`);
const PROGRAMS = one('api cache canonical endpoint export html invoice job key list locale log logs offset parser request response server socket systemd token utc worker');
/** @param {NoteLine[]} lines */
export const llmOpeners = (lines) => paragraphs(lines).filter(({ first }) => first).flatMap(({ id, sentences }) => sentences.slice(0, 1).filter(({ w }) => OPENS.test(w) || (REVERSAL.test(w) && !PROGRAMS.test(w))).flatMap((s) => markOf(id, s)));

// Authority and broad claims

const FIRMLY = `(?:${any('clearly consistently strongly')})?`;
const THE_EVIDENCE = `(?:the (?:(?:strongest|recent|broader|available) )?)?evidence ${FIRMLY}`;
const THE_RESEARCH = `(?:the (?:broader |recent )?research|what the research|the (?:science|data|dataset|literature)|data|research|studies) ${FIRMLY}`;
const AUTHORITY_IS = new RegExp(`'s work is famous for a reason |^ (?:${THE_EVIDENCE}is (?:clear|strongest|not subtle)|the strongest recent evidence points|the broader research backs|${THE_RESEARCH}is (?:clear|not mysterious)) `);
const AUTHORITY_SAYS = new RegExp(`^ (?:${THE_EVIDENCE}(?:backs|points|shows|suggests)|${THE_RESEARCH}(?:backs|confirms|does show is|points|proves|shows|suggests)|${any('experts researchers scientists specialists')}${FIRMLY}(?:agree|keep (?:finding|saying|showing)|say)) `);
const CLAIMED = one('alignment aligned claim content decision engagement launch meeting meetings owner owners progress retention rollback strategy teams trust visibility');
export const authorityPadding = sentencesThat((s) => {
  const { w } = clean(s, /^(?:however, |but |and |so )/);
  return (AUTHORITY_IS.test(w) || (AUTHORITY_SAYS.test(w) && CLAIMED.test(w))) && !EVENT.test(w);
});

const AUTHORITY = new RegExp(`^ (?:${any('a body current growing latest many most multiple new numerous of recent several some the')}){0,4}?${phrases(`according to (?:experts|researchers|scientists), (?:data|evidence) (?:shows|suggests), experts (?:agree|recommend|say|warn|believe|suggest),
it is (?:commonly believed|considered|known for|regarded as|well established|widely accepted), many believe, research (?:confirms|indicates|proves|shows|suggests|has shown|has found), researchers (?:agree|have found|say|warn), science (?:says|shows),
scientists (?:agree|say|warn), some (?:critics )?argue, studies (?:confirm|indicate|prove|show|suggest|have shown), psychologists say, doctors (?:recommend|say), economists agree, the (?:science|data|evidence) is clear, (?:it is|it's) (?:no secret|well known) that`)}`);
/** The source finds "who" in "whole" too. */
const CITED = /\d|\[.*\]\(|doi:|et al|https?:\/\/|pmid:|source:|american academy of pediatrics|american psychological association|centers for disease control|cdc|fda|medlineplus|mayo clinic|national institutes of health|nih|who|world health organization/;
export const uncitedAuthority = sentencesThat((s) => {
  const { low, w, words } = clean(s, /^(?:however, |but |and |so )/);
  return words.length > 4 && !s.link && AUTHORITY.test(w) && !CITED.test(low);
});

const VARIES = / (?:in some (?:individuals|people|children|cases)|from person to person|(?:may )?not necessarily|not all (?:individuals|people)) /;
const SOFT = [one('could may might'), one('broadly generally largely typically commonly potentially relatively usually'), VARIES,
  / (?:(?:is|are) believed|generally considered|(?:is|are) often (?:seen|treated)|(?:has|have) been reported|it is thought|research suggests|studies (?:suggest|have suggested)|more research is needed) /];
const SOME_PEOPLE = new RegExp(` ${any('many most some certain various')}${any('adults children couples families people individuals kids moms parents experts research studies foods factors types cases patients patterns problems ways')}`);
/** Two of five kinds of hedges. "in some cases" is only one of them. */
export const softeningLanguage = sentencesThat((s) => {
  const { w } = clean(s, /^$/);
  return SOFT.filter((re) => re.test(w)).length + Number(SOME_PEOPLE.test(w.replace(VARIES, ' | '))) > 1;
});

const GROUP = '(?:adult|brand|buyer|client|couple|customer|dad|developer|employee|engineer|founder|human|kid|leader|manager|marketer|mom|organization|parent|reader|student|teacher|team|user|worker|writer)';
const GROUPS = `(?:${GROUP}s|businesses|children|companies|families|men|people|women) `;
const UNIVERSAL = long(`^ (?:(?:for )?(?:${phrases('everyone, everybody, we all, all of us, most of us, many of us, none of us, no one, nobody, anyone, anybody')}|(?:most|many|every|all|no|any) (?:of )?${GROUPS}|(?:every|any|no) ${GROUP} )(?:\\S+ ){0,5}?
${any(`want wants hope hopes deserve deserves crave craves look looks reach reaches try tries need needs wish wishes love loves hate hates fear fears prefer prefers struggle struggles assume assumes expect expects know knows believe believes think thinks
understand understands agree agrees feel feels tend tends forget forgets ignore ignores underestimate underestimates overestimate overestimates fail fails realize realizes`)}
|(?:many|most) ${GROUPS}keep ${any('asking looking reaching trying waiting hoping wondering')}
|(?:some|many) of the (?:most (?:important|meaningful|useful|valuable)|biggest|best|deepest|greatest|strongest) ${any('advances breakthroughs changes decisions ideas improvements insights lessons shifts skills')}
(?:in ${any('business careers design growth leadership life management strategy technology work writing')})?(?:(?:come|came|grow|grew|emerged?) from|(?:start|started|begin|began) with) 
${phrases('experiences outside work, unexpected places, ordinary moments, adversity, challenges?, discomfort, elsewhere, experiences?, failures?, setbacks?')}$)`);
export const universalizingClaims = sentencesThat((s) => {
  const { low, w } = clean(s, /^(?:however, |but |and |so |ultimately, |after all, |in the end, )/);
  return UNIVERSAL.test(w) && !/\d/.test(low) && !s.text.endsWith('?');
});

// Repetition

/** The items whose label at least three of them have, in groups. @template {{ s: Sentence }} T @param {T[]} all @param {(s: Sentence) => string | undefined} labelOf @returns {T[][]} */
function repeated(all, labelOf) {
  /** @type {Map<string | undefined, T[]>} */
  const groups = new Map();
  for (const item of all) {
    const label = labelOf(item.s);
    groups.set(label, groups.get(label) ?? []);
    groups.get(label)?.push(item);
  }
  return [...groups].flatMap(([label, group]) => (label && group.length > 2 ? [group] : []));
}

const SUBJECT_ENDS = / (?:changes|does|gets|is|matters|still|works) /;
/** Three or more sentences about a dose, a patch, a rule or a test are a list of facts. @param {View[]} all */
function isInventory(all) {
  const heads = all.flatMap(({ w }) => split(w.split(SUBJECT_ENDS)[0]).filter((word) => !/^(?:an?|the|this|that|)$/.test(word)).slice(-1));
  return heads.length > 2 && heads.every((head) => /^(?:dose|patch|rule|test)$/.test(head));
}

/** The first two words, or three with "is" and the like. @param {Sentence} s */
const startOf = ({ words }) => (words.length > 1 ? words.slice(0, /^(?:are|is|was|were)$/.test(words[2]?.key) ? 3 : 2).map(({ key }) => key).join(' ') : undefined);
/** @param {string} line */
export function repeatedSentenceStarts(line) {
  const all = read(line).map((s) => ({ s }));
  const found = new Set(repeated(all, startOf).flat());
  return dense(all.map((item) => ({ size: item.s.words.length, hits: found.has(item) ? whole(item.s.first) : [] })), [120, 3], [5, 70, 3]);
}

const ENDING = / (?:can (?:help|matter|work)|changes|does the work|gets worse|is (?:enough|the job|the point|useful)|matters|helps|works) $/;
/** @param {NoteLine[]} lines */
export function repeatedPredicateEnd(lines) {
  const all = paragraphs(lines).flatMap(({ id, sentences }) => sentences.map((s) => ({ id, s })));
  const found = new Set(repeated(all, ({ w }) => w.match(ENDING)?.[0]).filter((group) => !isInventory(group.map(({ s }) => s))).flat());
  return dense(all.map((item) => ({ size: item.s.words.length, hits: found.has(item) ? [item] : [] })), [90, 3], [7, 90, 3]).map(({ id, s }) => {
    const [first, ...more] = s.words.slice(-split(String(s.w.match(ENDING))).length);
    const end = more.at(-1) ?? first;
    return { id, offset: s.start + first.start, length: end.start + end.text.length - first.start, whole: /** @type {const} */ (true) };
  });
}

const COMMON = new Set(split(`a an the this that these those each every some any no all both another such i you he she it we they me him her us them his hers its our ours your yours their theirs my mine there here in on at of to for from with by as into onto over
under after before during through between among about against within without upon across around and but or nor so yet because although though while if when whenever since unless until whereas however therefore thus also moreover furthermore meanwhile instead still
besides later soon now today once first second third finally overall generally typically often usually sometimes eventually initially subsequently is was are were be being been has have had do does did will would can could should may might must shall
chapter section part appendix figure table page step verse item`));
const SAME_FRAME = /^ (?:the (?:answer|fix|goal|lesson|point|result|trick) is|the useful move|what (?:helps|matters) is) /;
/** Not in the text of a program, and not at the start of a quotation. @param {Sentence} s */
const stillFrame = ({ low, w }) => (/`|^["']/.test(low) ? undefined : w.match(/^ (?:\S+ ){1,4}?((?:can|could|may|might|must|should|will|would) still )\S/)?.[1]);
/** @param {Sentence} s */
const openerOf = ({ words: [first] }) => (first && !COMMON.has(first.key) && !/^(?:.|\d+)$/u.test(first.key) ? first.key : undefined);
/** @param {string} line */
export const tripleSentenceRepeat = (line) => read(line).flatMap((s, i, all) => {
  const three = all.slice(i, i + 3);
  const two = three.slice(0, 2);
  const same = (/** @type {(s: Sentence) => string | undefined} */ labelOf, /** @type {Sentence[]} */ group) => Boolean(labelOf(s)) && group.every((other) => labelOf(other) === labelOf(s));
  const isTriple = three.length > 2 && ((same(openerOf, three) && !isInventory(three)) || same(stillFrame, three));
  const isPair = two.length > 1 && two.every(({ text }) => text.length <= 120) && same(({ w }) => w.match(SAME_FRAME)?.[0], two);
  return isTriple || isPair ? whole(s.first) : [];
});

const EVALUATES = one(`accessible adaptable agile ambitious authentic bold clear collaborative compelling comprehensive connected consistent credible deliberate diverse durable dynamic effective efficient empowering engaging equitable fast flexible frictionless
future friendly holistic impactful inclusive innovative integrated intentional intuitive meaningful modern nuanced powerful practical reliable resonant ready resilient responsive robust scalable seamless secure simple strategic streamlined sustainable
thoughtful transformative transparent valuable vibrant`);
const VALUES = any(`accountability action adoption agility accessibility alignment awareness change clarity collaboration connection confidence consistency creativity culture dedication diversity engagement equity excellence experience flexibility friction growth
impact inclusion influence innovation integration leadership mission momentum opportunity progress purpose quality reach recognition relevance resilience reliability scalability security simplicity sustainability synergy transformation trust value visibility`);
const LINKS = new Set(split('are became become becomes feel feels felt is remain remained remains seem seemed seems was were'));
/** The verbs that both lists of the source have. */
const GIVES = `advance advances build builds create creates cultivate cultivates deliver delivers drive drives enable enables facilitate facilitates generate generates improve improves inspire inspires promote promotes promise promises shape shapes spark sparks
strengthen strengthens support supports transform transforms unlock unlocks`;
const LISTS = new Set(split(`${GIVES} combine combines offer offers promised`));
const RHETORICAL = `${GIVES} deepen deepens foster fosters reduce reduces`;
const RHETORICALS = new Set(split(RHETORICAL));
const VALUE = new RegExp(` ${VALUES}`);
const GIVES_VALUE = new RegExp(`^ ${any(RHETORICAL)}(?:\\S+ )*?${VALUES}`);
const DISCOURSE = one(`agency approach brand business campaign company concept culture ecosystem event experience field framework initiative journey launch leader method mission model movement organization partnership platform process product program project proposal
redesign relationship roadmap service solution strategy system team technology tool vision work`);
/** "The platform is bold, clear, and simple." The mark starts at the verb. @param {string} line @returns {Found[]} */
export const tripleWordRepeat = (line) => read(line).flatMap((s) => {
  const pieces = s.text.split(',');
  for (let i = 0, at = 0; i < pieces.length - 2; at += pieces[i].length + 1, i++) {
    const rest = pieces[i + 2].match(/^\s*and(\s.*)$/i)?.[1];
    const verb = rest && view(pieces[i]).words.filter(({ key }) => LINKS.has(key) || LISTS.has(key) || RHETORICALS.has(key)).at(-1);
    if (!verb || !DISCOURSE.test(view(s.text.slice(0, at + verb.start)).w)) continue;
    const [one, two, three] = [pieces[i].slice(verb.start + verb.text.length), pieces[i + 1], [rest, ...pieces.slice(i + 3)].join(',')].map((text) => view(text).w);
    const each = (/** @type {RegExp} */ re) => [one, two, three].every((w) => re.test(w));
    if ((LINKS.has(verb.key) && each(EVALUATES)) || (LISTS.has(verb.key) && each(VALUE)) || (RHETORICALS.has(verb.key) && VALUE.test(one) && GIVES_VALUE.test(two) && GIVES_VALUE.test(three))) return [wordOf(s, { ...verb, start: at + verb.start })];
  }
  return [];
});

const EMPHASIS = long(`^ (?:(?:that|this) (?:(?:${any('last first main small little one second final next')})?${any('part bit detail piece moment step distinction difference')}(?:${any('really still also actually truly always')})*${any('matters counts sticks lands mattered')}
|one change helped a lot |is (?:telling (?:you|us) something .*|still real change |how the ${any('pattern cycle loop habit story')}weakens 
|${any('discipline patience leverage craft judgment taste focus trust clarity courage maturity ownership rigor restraint growth progress leadership')}))|what helps is not brilliant )$`);
export const emptyEmphasis = sentencesThat((s) => EMPHASIS.test(clean(s, /^(?:and|but|so|because) /).w));

const POINTING = '(?:that|this|these|those) ';
const DEFINITE = '(?:the|that|this|these|those) ';
const BE = '(?:is|are|was|were) ';
const ASKING = any('where how why what when who');
const SMALL = any('the a an it he she they we you i of in on at by for to from with about into than as and or but');
const COUNTS = any('matters mattered counts counted');
const LASTS = any('matters mattered counts counted helps helped works worked fails failed hurts hurt sticks stuck lasts lasted applies applied holds held wins won dies died burns burned stops stopped ends ended begins began remains remained follows followed');
/** "That is why", "This looks good", "That is hard work", and "That part is not". */
const POINTS = new RegExp(`^ ${POINTING}(?:${BE}(?:${ASKING}\\S|(?!${ASKING}|${SMALL})\\S)|${any('looks look seems seem sounds sound feels feel appears appear')}|(?:\\S+ ){1,2}?${BE}(?:not |${ASKING}|(?!${SMALL})\\S))`);
/** "That matters", also before "when". */
const EMPHATIC = new RegExp(`^ (?:${POINTING}(?:(?!${LASTS})\\S+ ){0,3}${LASTS}|the (?:(?!${COUNTS})\\S+ ){0,3}${COUNTS})(?:$|(?:for|when|whenever|where) )`);
/** "The point is the rain." */
const DEFINES = new RegExp(`^ ${DEFINITE}((?:(?!${BE})\\S+ ){1,3})${BE}(?=${DEFINITE})`);
const hasName = (/** @type {{ text: string }[]} */ words) => words.slice(1).some(({ text }) => /^[A-Z][a-z]/.test(text));
/** At most five words up to the next sign, unless the subject is a word such as "point". @param {Sentence} s @param {string} w */
function isDefinition({ text, words }, w) {
  const who = w.match(DEFINES)?.[1];
  if (!who || hasName(words)) return false;
  return / (?:answer|fact|lesson|line|point|problem|question|takeaway|truth) $/.test(` ${who}`) || view(text.replace(/^.*?(?<!\S)(?:is|are|was|were)(?!\S)/i, '').split(/[-;,]/)[0]).words.length <= 5;
}
/** @param {NoteLine[]} lines */
export function demonstrativeEmphasis(lines) {
  const found = paragraphs(lines).flatMap(({ id, sentences }) => sentences.filter((s) => {
    const w = s.w.replace(/^ (?:so|but|and|however) /, ' ');
    const length = split(w).length;
    if (length < 3 || length > 12) return false;
    return isConcrete(s) ? !/\d/.test(w) && EMPHATIC.test(w) : POINTS.test(w) || EMPHATIC.test(w) || isDefinition(s, w);
  }).map((s) => ({ id, s })));
  return found.length > 2 ? found.flatMap(({ id, s }) => markOf(id, s)) : [];
}

const HELPER = 'am are be been being can could did do does had has have is may might must shall should was were will would';
const HELPERS = one(HELPER);
const ACTION = any(`${HELPER} answer ask call check choose climb close compare consider count cross crouch examine face follow gaze glance hear inspect lead list listen look move notice observe open pick point pull reach read rest review run scan search see shift stare
step study sweep take track turn walk watch became began broke brought came caught chose drew drove ate fell felt flew forgot found gave got grew heard held hurt kept knew lay led left lost made met paid put ran rose said sat saw shook showed shot slept spoke stood
struck swept told took threw went won wrote checks chooses considers counts examines faces follows gazes glances hears inspects lists listens looks moves notices observes picks points reaches reads reviews scans searches sees shifts stares studies sweeps takes
tracks turns watches`);
const STARTS_SEQUENCE = new RegExp(`^ ${any('afterward afterwards also finally first later lastly next now second subsequently third then')}`);
const GOES_ON = any(`above across after against along apart aside among around at away back before behind below beneath beside between beyond by down forward for from in inside into near off on onto out outside over past right left straight through throughout to toward
towards under underneath up ahead here home there with within without`);
/** A verb among the words two to six. One with "-ed" needs an object or a place after it. */
const HAS_VERB = new RegExp(`^ (?:\\S+ ){1,5}?(?:${ACTION}|\\S{2,}[^e ]ed (?:$|${GOES_ON}|${any('a all an any each every her his its my no one our several some the their three two your')}))`);
/** @param {Sentence} s */
const isClause = ({ text, words, w }) => words.length > 2 && words.length < 25 && !/[?!]$/.test(text) && !STARTS_SEQUENCE.test(w) && HAS_VERB.test(w);
const COMMAND = new RegExp(`^ ${any('accept add build call check choose compare continue create cut drop feed find flow follow get give go hold keep leave let look make move notice pick read reduce run show start stop take think try use watch write')}\\S`);
const INVERTED = new RegExp(`^ (?:here|there) ${any('came come comes go goes lay lies remain remains sat sits stand stands stood went')}`);
const SUBJECT = one("he i it let's she they we you");
const STARTS_ON = new RegExp(`^ (?:${GOES_ON}|\\S*(?:ing|ed|ly) |${any('again almost another both each harder less more one once slowly softly separately still together')})`);
/** Whether a sentence without a subject goes on with the one before it. @param {Sentence} s */
function goesOn({ text, words, w }) {
  if (/[?!]$/.test(text) || words.length < 2 || words.length > 9) return false;
  const body = w.replace(STARTS_SEQUENCE, ' ');
  if (COMMAND.test(view(text.match(/.*[,:](.*)$/)?.[1] ?? '').w) || INVERTED.test(body) || / chapter [ivxlcdm]+ $/.test(w) || SUBJECT.test(body) || HAS_VERB.test(body) || HELPERS.test(body)) return false;
  return body !== w || STARTS_ON.test(body);
}

const PRONOUNS = 'i you we they he she it this that these those';
const NO_FRAGMENT = one(`${PRONOUNS} ${HELPER}`);
const LEAD = new RegExp(`^ (?:${any('too most more less deeply completely possibly probably maybe weird strange odd pure total incredibly')}|\\S*ly \\S|\\S+ \\S*(?:ive|ous|al|ful|less) )`);
const LITTLE = '(?:the|a|an|and|or|but|to|of|in|on|at|for) ';
const OWNED = '(?:the|a|an|my|your|his|her|its|our|their) ';
/** Sentences that only look like a fragment. The source asks a language library for the last two. Here the form of the words decides. */
const COMPLETE = [
  // "Birds came home."
  `(?!${LITTLE})\\S+ (?:\\S*ed |${any('ran went came felt heard found made took kept left thought knew got put said told held stood sat became wrote spoke won lost paid met read saw grew fell broke')})`,
  // "Take her home."
  `${any('feed leave notice stop start take keep get look think try make let give accept hold reduce')}(?:${any('me him her us them it my your our their')}|${LITTLE}|\\S*(?:er|ly) )`,
  // "Open the door."
  `(?!no )\\S+ ${OWNED}`,
  // "The boat sinks fast."
  `${OWNED}\\S+ (?:\\S+ )*?\\S*[^su ]s \\S`,
].map((source) => new RegExp(`^ ${source}`));
/** The kind of a sentence without a verb, or ''. @param {Sentence} s */
function fragment(s) {
  const words = s.low.split(' ').map((word) => word.replace(/^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu, ''));
  const w = ` ${words.join(' ')} `;
  if (words.length < 2 || words.length > 6 || words.includes('') || NO_FRAGMENT.test(w) || isClause(s)) return '';
  if (LEAD.test(w)) return 'other';
  if (COMPLETE.some((re) => re.test(w))) return '';
  return words[0] === 'no' && words.length < 6 ? 'no' : 'other';
}
const HAS_PRONOUN = one(PRONOUNS);
/** The last sentence of a stack. @param {Sentence} s */
const isPayoff = ({ low, w, words }) => words.length > 2 && words.length < 29 && /^(?:more like|most|then|instead) /.test(low) && !HAS_PRONOUN.test(w);

/** @param {string} line */
export function fragmentStacking(line) {
  const all = read(line);
  const kinds = all.map(fragment);
  /** The first and the last sentence of each stack. @type {[number, number][]} */
  const found = [];
  all.forEach((s, i) => {
    let end = i + 1;
    if (isClause(s)) while (end < all.length && goesOn(all[end])) end++;
    if (end - i > 2) found.push([i, end - 1]);
    if (kinds[i] === 'no' && kinds[i + 1] === 'no') found.push([i, i + 1]);
    if (!kinds[i] || kinds[i - 1]) return;
    while (kinds[end]) end++;
    const isStack = end - i > 1;
    if (all[end] && isPayoff(all[end])) end++;
    if (isStack && end - i > 2 && !isInventory(all.slice(i, end))) found.push([i, end - 1]);
  });
  return outermost(found).flatMap((i) => whole(all[i].first));
}

// Stories

/** The place of a match of `w` in the words. @param {View} s @param {number} index */
const placeOf = ({ w }, index) => w.slice(0, index).split(' ').length - 1;
/** Some words or phrases, by their own numbers. @param {RegExp} words over `w`, without the space at the end @param {[number, number]} text @param {[number, number, number]} part @param {(match: RegExpMatchArray) => boolean} [use] */
const beats = (words, text, part, use = () => true) => (/** @type {string} */ line) => dense(read(line).map((s) => ({
  size: s.words.length, hits: [...s.w.matchAll(words)].filter(use).map(({ index }) => wordOf(s, s.words[placeOf(s, index)])),
})), text, part);

/** The group: movement. The phrases stand before the words, so their words do not count again. */
const BODY = new RegExp(long(` (?:(looked up at|rested (?:her|his|their) (?:paws|hands)|(?:step|walk|stand|turn|climb|wait|pull|lean|swallow|pick|flatten|flick)(?:s|ed|ing)?|stepped|stepping|stood|sits?|sat|sitting|cross(?:es|ed|ing)?|crouch(?:es|ed|ing)?|stop(?:s|ped|ping)?|pause[sd]?|pausing)
|(?:couldn't|could not) (?:help but feel|shake the feeling)|eyes never leaving|felt a (?:surge|profound sense)|ghost of a smile|(?:mischievous|dangerous) glint|voice was low|lowered (?:her|his|their) voice|smile played on (?:her|his|their) lips
|smile spread(?:ing)? across (?:her|his|their) face|looked tired|ears flattened|tail flicked|(?:ear|tail|chest|stomach|heart|breath|paw|hand|shoulder|jaw|throat|pulse|spine|neck)s?|skin|blink(?:s|ed|ing)?)(?= )`), 'g');
const [MOVES, FEELS] = [true, false].map((moves) => beats(BODY, [95, 3], [4, 60, 3], ([, movement]) => Boolean(movement) === moves));
/** Three cues of one kind. @param {string} line */
export const bodyActionDensity = (line) => [MOVES, FEELS].map((group) => group(line)).find((found) => found.length) ?? [];

const WEAK_BEATS = beats(/ (?:blinked|breath|chest|fingers|flicked|floor|eyes|face|felt|found|gaze|glanced|heart|lean|look|looked|narrowed|shifted|shoulders|stepped|stomach|swallowed|tail|throat|tightened|turned|waited)(?= )/g, [95, 4], [5, 65, 4]);
const REAL_ACTION = one('arrow copied count counted cuff den drank drill field gate guards kits logged map measured nurse pulse recorded stage symbol');
/** @param {string} line */
export const lowInformationBeatDensity = (line) => (read(line).some(({ w }) => REAL_ACTION.test(w)) ? [] : WEAK_BEATS(line));

export const perceptionVerbDensity = beats(/ (?:look(?:s|ed|ing)?(?! (?:for|up|under|into) )|watch(?:es|ed|ing)?|star(?:es?|ed|ing)|gaz(?:es?|ed|ing)|glanc(?:es?|ed|ing)|peered|squint(?:s|ed|ing)?|saw|focused|focusing|observed?|observing|study|studied|studying|noticed?|noticing|scan(?:ned|ning)?)(?= )/g, [80, 3], [3, 45, 2]);

/** A pronoun, or a word that can be a name. @param {View['words'][number] | undefined} word */
const isPerson = (word) => Boolean(word) && (/^(?:he|i|she|they|we)$/.test(word?.key ?? '') || /^\p{Lu}/u.test(word?.text ?? ''));
const FEELING = long(`^ ((?:(?:and|but|so|then) )?(?:(?:i'm|he's|she's|they're|we're|you're) |(?!${any("cannot don't everything it nothing one something that there this what which")})(\\S+) ${any('am are be became become becomes been being feel feeling feels felt get gets got is looked looks seem seemed seems was were')})
(?:${any('a bit completely deeply little pretty quite really so still suddenly too truly utterly very')})*)${any(`afraid angry annoyed anxious ashamed bitter bored confused delighted depressed desperate devastated disappointed disgusted eager embarrassed excited frightened frustrated furious glad grateful
 happy heartbroken helpless hopeful hopeless hurt irritated jealous lonely mad miserable nervous overwhelmed panicked pleased proud relieved sad scared shocked stunned surprised tense terrified thrilled uneasy unhappy upset worried`)}(?:${any('again already now then too')})*(?:$|${any('about at by for of toward towards with')})`);
export const emotionTelling = sentencesThat((s) => {
  const [, before, who] = s.w.match(FEELING) ?? [];
  if (!before || (who && who !== 'you' && !isPerson(s.words.find(({ key }) => key === who)))) return false;
  return !/^["']|\d/.test(s.low) && !/[,;]/.test(s.text.slice(s.words[split(before).length].start));
});

const NO_CAUSE = `(?!(?:\\S+ )*?${any('after as because before if since to until when while')})`;
const STANDS_STILL = new RegExp(`^ \\S+ (?:(?:hesitated|lingered|paused|stopped|waited) for (?:a|one) (?:beat|moment|second) ${NO_CAUSE}|(?:lingered|remained|stood|waited) ${NO_CAUSE}(?:\\S+ )*?${any('at beside by in near next outside')}|kept pace (?:$|(?=(?:beside|behind|near|next|with) )${NO_CAUSE}))`);
const BODY_TAG = new RegExp(` (?:her|his|its|my|our|their|your) (?:ears?|tails?|whiskers?) (?:angled|angling|drooped|drooping|flicked|flicking|flattened|flattening|twitched|twitching) ${NO_CAUSE}`);
/** Also a tag such as "his ears flattened", with its own mark. @param {string} line @returns {Found[]} */
export const emptyBeat = (line) => read(line).flatMap((s) => {
  const found = STANDS_STILL.test(s.w) && isPerson(s.words[0]) ? whole(s.first) : [];
  const tag = s.w.match(BODY_TAG);
  if (!tag) return found;
  const [first, , end] = s.words.slice(placeOf(s, Number(tag.index)));
  return [...found, { offset: s.start + first.start, length: end.start + end.text.length - first.start }];
});

// Thin content

const APPENDS = new Set(split(`aligning confirming contributing creating cultivating demonstrating driving embodying emphasizing encompassing enhancing ensuring evoking facilitating fostering highlighting illustrating marking offering reflecting reinforcing resonating
shaping showcasing signaling symbolizing underscoring`));
const CONCLUDES = new Set(split(`aligns aligned confirms confirmed contributes contributed cultivates cultivated demonstrates demonstrated drives drove embodies embodied emphasizes emphasized encompasses encompassed enhances enhanced ensures ensured evokes evoked
facilitates facilitated fosters fostered highlights highlighted illustrates illustrated marks marked offers offered reflects reflected reinforces reinforced resonates resonated shapes shaped showcases showcased signals signaled symbolizes symbolized underscores
underscored`));
/** These need no praise. */
const HEAVY = one('commitment dedication impact importance influence future relevance significance');
const TARGET = one(`alignment authenticity beauty change cohesion collaboration connection creativity culture development diversity engagement excellence experience evolution growth heritage identity inclusion innovation legacy movement moment momentum
notability opportunity potential progress purpose recognition resilience role shift simplicity solidarity success sustainability transformation trend unity value vision`);
const PRAISES = one(`broader collective continued cultural deep diverse dynamic enduring evolving fundamental growing historic historical inclusive innovative key lasting meaningful ongoing pivotal profound regional rich shared significant social sustainable
transformative unique vital`);
/** A last part such as ", highlighting its lasting impact". The mark is this part. @param {string} line @returns {Found[]} */
export const superficialAnalysis = (line) => read(line).flatMap((s) => {
  const { text, words } = s;
  const from = words.findIndex(({ key, start }, i) => {
    const finite = CONCLUDES.has(key);
    if (finite ? i < 3 || !/^(?:and|which|thereby|thus)$/.test(words[i - 1].key) : !APPENDS.has(key) || !/[,;]\s*$/.test(text.slice(0, start))) return false;
    const rest = words.slice(i);
    const w = ` ${rest.map((word) => word.key).join(' ')} `;
    return (HEAVY.test(w) || (TARGET.test(w) && PRAISES.test(w))) && !(finite && (/\d/.test(w) || hasName(rest)));
  });
  if (from < 0) return [];
  const last = words[words.length - 1];
  return [{ offset: s.start + words[from].start, length: last.start + last.text.length - words[from].start }];
});

const SHIFTS = any('change conversation debate evolution landscape movement shift transformation transition trend');
const SIGNIFICANT = long(` (?:(?:constitute|mark|represent|signal)s? ${THE}${any('defining historic important key major meaningful notable pivotal profound significant transformative')}
(?:${any('chapter development evolution milestone moment movement shift stage transition trend')}|turning point )
|(?:demonstrate|emphasize|highlight|illustrate|reinforce|reflect|underscore)s? (?:(?:\\S+ )?|(?:\\S+ ){0,5}${any('continued crucial cultural enduring growing historic historical key lasting profound significant vital')})${any('impact importance influence legacy need potential power relevance role significance value')}
|(?:(?:mark|reflect|represent|signal)s?|contributes? to|forms? part of) ${THE}(?:broader|larger|wider) ${SHIFTS}
|(?:shape|shaped|shapes|shaping) ${THE}(?:${any('broader cultural emerging entire evolving future global modern regional social whole')})?(?:${SHIFTS}|${any('budget career careers decade decision decisions outcome outcomes quarter year')})
|deeply rooted in (?:${any('cultural historical local shared social')})?${any('community culture heritage history identity tradition traditions values')}
|sets? the stage for ${THE}${any('broader important major new next significant transformative')}
|(?:leave|leaves|left|made) an? (?:enduring|indelible|lasting|significant) mark on 
|(?:serves?|stands?) as ${THE}(?:${any('compelling enduring important lasting powerful stark timely vivid')})?(?:beacon|reminder|symbol|testament) (?:of|to) 
|(?:became|is|remains?) ${THE}(?:${any('central enduring important key lasting major vital')})?focal point (?:for|in|of) )`);
const DRAWN = new RegExp(`^ ${any('arrow equation figure marker pointer table')}`);
const { linkingVerb, solutionNoun, solutionQualifier } = THIN['solution-boring-frame'].slots;
const BORING = new RegExp(`^ (?:that|the|this) (?:(?:${solutionQualifier}) )*(?:${solutionNoun}) (?=${any('about across among behind beneath beyond for from in of on over that through to under within without')})(?:(?!boring )\\S+ ){1,6}(?:${linkingVerb}) boring `);
/** What stands before and after a template. */
const ENDS = { full: ['^ ', '$'], contains: [' ', ''], suffix: [' ', '$'], prefix: ['^ ', ''], connector: ['^ ', '(?:and|but|so|yet) '] };
/**
 * The templates as one test. The expressions are large, and few sentences need one: a template can only fit if the
 * sentence has each of its words, and one entry of each slot. An entry with a sign of an expression does not count.
 * @param {import('./thinness.js').Thin} own
 */
function templatesOf({ mode, templates, slots }) {
  const all = templates.replaceAll('\n', '').split('|').map((template) => {
    const [, own = mode, text] = /** @type {RegExpMatchArray} */ (template.match(/^(?:(\w+): )?(.*)$/));
    const [start, end] = ENDS[/** @type {keyof typeof ENDS} */ (own)];
    const parts = text.split(' ').map((part) => (part.startsWith('{') ? slots[part.slice(1, -1)].replaceAll('\n', '') : part));
    const needs = parts.map((part) => part.split('|')).filter((entries) => entries.every((entry) => /^[\w' -]+$/.test(entry)));
    return {
      needs: needs.sort((a, b) => a.length - b.length).map((entries) => entries.map((entry) => ` ${entry} `)),
      source: `${start}${parts.map((part) => `(?:${part}) `).join('')}${end}`,
      re: /** @type {RegExp | undefined} */ (undefined),
    };
  });
  return {
    /** @param {string} w */
    test: (w) => all.some((one) => one.needs.every((entries) => entries.some((entry) => w.includes(entry))) && (one.re ??= new RegExp(one.source)).test(w)),
  };
}
/** Made at the first use, because most users do not turn this rule on. @type {(import('./thinness.js').Thin & { re: { test(w: string): boolean } })[] | undefined} */
let thin;
const MARKED = /:\/\/|@|`|[a-z]\.[a-z]/;
const NUMERIC = '(?:date|days?|dollars?|failed|percent|percentage|quarterly|score|years?)';
const MEASURED = new RegExp(` (?:\\S*\\d\\S* ${NUMERIC}|${NUMERIC} \\S*\\d\\S*) `);
const CONNECTED = one('because therefore unless when whenever whereas which while');
const EXCUSES = one(`api archive assigned auditor billing bids crew decibels dns document doctor email endpoint facilities export generator html hydration hinge invoice key ledger lists masonry mark meter named offset parser qualified raw rebate removed repayment
recording router screening seam server sensor signed signatures signal service socket speaker split tagged temperature tax token trademark transcript trial volume wall`);
export const semanticThinness = sentencesThat((s) => {
  const all = clean(s, /^$/).w;
  if (SIGNIFICANT.test(all) && !DRAWN.test(all)) return true;
  const { low, w, words } = clean(s, /^(?:and|but|so) /);
  if (MARKED.test(low) || MEASURED.test(w)) return false;
  const linked = CONNECTED.test(w);
  const cause = low.includes(':') && (/\d/.test(low) || TECHNICAL.test(w) || EVENT.test(w));
  if (words.length <= THIN['solution-boring-frame'].most && !linked && !cause && BORING.test(w)) return true;
  const excused = cause || EXCUSES.test(w);
  thin ??= Object.values(THIN).map((own) => ({ ...own, re: templatesOf(own) }));
  return thin.some((own) => words.length <= own.most && !(linked && !own.linked) && !(excused && own.broad) && own.re.test(w));
});

// Terms of the user

/** Each term that has a word, and whether the note has it. @param {NoteLine[]} lines @param {string[]} list */
function termsIn(lines, list) {
  if (!isRead(lines)) return [];
  const words = (/** @type {string} */ text) => view(text.replace(/[-‑]/g, ' '));
  const all = lines.map(({ text }) => words(text ?? ''));
  return list.map((term) => ({ term: `"${term}"`, ...words(term) })).filter(({ words }) => words.length).map(({ term, w, low }) => ({ term, has: all.some((line) => line.w.includes(w) && line.low.includes(low)) }));
}
/** @param {ReturnType<typeof termsIn>} all */
const missing = (all) => all.filter(({ has }) => !has).map(({ term }) => term).join(', ');
/** One finding at the first word of the note. @param {NoteLine[]} lines @param {string} message */
const markNote = (lines, message) => lines.flatMap(markLine).slice(0, 1).map((f) => ({ ...f, message }));

/** @param {NoteLine[]} lines @param {import('../limits.js').Limits} limits */
export function requiredTerms(lines, limits) {
  const names = missing(termsIn(lines, limits.requiredTerms));
  return names ? markNote(lines, `This note does not have ${names} from your list of required terms. Consider using each of them, or change the list in the settings.`) : [];
}

/** @param {NoteLine[]} lines @param {import('../limits.js').Limits} limits */
export function recommendedTerms(lines, limits) {
  const all = termsIn(lines, limits.recommendedTerms);
  const used = all.filter(({ has }) => has).length;
  return all.length && used < limits.recommendedCount ? markNote(lines, `This note has ${used} of your recommended terms, and you want at least ${limits.recommendedCount}. Consider using some of these: ${missing(all)}.`) : [];
}
