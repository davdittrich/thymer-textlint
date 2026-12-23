// @ts-check
// The checks of slopless 0.2.42 that need code, with its word lists and numbers. rules/manual/en.json has their messages.
import { beginning, firstWord } from '../words.js';
import { whole } from './any.js';
import { isParagraph, JOINED, parts, plain } from './shared.js';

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
export const hiddenCharacters = (line) => [...line.matchAll(/[\S\uFEFF]+/g)].filter(([word]) => HIDDEN.test(word.replace(JOINED, ''))).map(({ 0: word, index }) => ({ offset: index, length: word.length }));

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
 * Some words of a list in a line of at most 90 words, or else in four sentences with at most 65 words. The first word has the mark.
 * @param {string} list @param {number} least @param {(s: Sentence, word: string) => boolean} [literal] whether a use does not count
 * @returns {(line: string) => Found[]}
 */
function cluster(list, least, literal = () => false) {
  const words = new Set(split(list));
  return (line) => {
    const all = read(line).map((s) => ({ size: s.words.length, hits: s.words.filter(({ key }) => words.has(key) && !literal(s, key)).map((w) => ({ offset: s.start + w.start, length: w.text.length, whole: true })) }));
    const fits = (/** @type {typeof all} */ group, /** @type {number} */ most) => group.reduce((sum, { size }) => sum + size, 0) <= most && group.reduce((sum, { hits }) => sum + hits.length, 0) >= least;
    const group = fits(all, 90) ? all : all.map((_, i) => all.slice(i, i + 4)).find((next) => next.length > 1 && fits(next, 65));
    return group?.flatMap(({ hits }) => hits).slice(0, 1) ?? [];
  };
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

/** @typedef {{ id: string, last: boolean, sentences: Sentence[] }} Paragraph last: no other one stands between it and the next heading */
/** Several rules read the same note one after the other. @type {WeakMap<NoteLine[], Paragraph[]>} */
const notes = new WeakMap();
/** All lines with text but the headings. The source reads list items here too. @param {NoteLine[]} lines */
function paragraphs(lines) {
  const known = notes.get(lines);
  if (known) return known;
  const filled = beginning(lines).filter(({ text }) => text?.trim());
  const found = filled.flatMap(({ id, type, text }, i) => (type === 'heading' ? [] : [{ id, last: (filled[i + 1]?.type ?? 'heading') === 'heading', sentences: parts(text ?? '', 'en').map((s) => ({ ...s, ...view(s.text) })) }]));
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
  return all.filter(({ s }, i) => {
    const text = clean(s, /^(?:(?:ultimately|overall|in the end|in short), |and |but )/);
    const { low, w, words } = text;
    const atEnd = i >= all.length - 3 && ((words.length <= 12 && FORMULA_CLOSE.test(w)) || (FRAME_CLOSE.test(w) && !isConcrete(text)) || (/most important|deepest|powerful/.test(low) && /insight|reason|idea|step|method/.test(low)) || AUTHORITY_CLOSE.test(low));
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
  const fits = PLURAL.test(head) === pronoun.startsWith('the') || PLURAL.test(head) === (pronoun === 'those');
  const same = PLURAL.test(head) === /^the|^those/.test(pronoun);
  return (fits && same && TELLS_LITTLE.test(rest)) || ((same || head === 'data') && NO_VERDICT.test(rest) && !/\d/.test(b.low) && !isCorrection(b));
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
const CONNECTOR = any('because if since though until when while');
const CONNECTORS = new Set(split('because if since though until when while after'));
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
  const reason = one('because if since though until when while').test(a.w);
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
  if (one('because if since though until when while').test(after)) return false;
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
  const rest = actor && a.words.length <= 14 && !one('because if since though until when while').test(first) && calmNext ? afterSubject(actor, next, /^ (?:they|it|he|she) /) : undefined;
  if (rest && SETS_POLICY.test(rest)) return true;
  if (b.text.endsWith(':')) return false;
  if (rest && ACTS.test(rest)) return true;
  const both = `${first}|${second}`;
  const text = `${a.text} ${b.text}`;
  if (STAGED_PAIRS.some((re, i) => re.test(both) && (i !== 2 || !/\d/.test(text)))) return true;
  if (SAME_VERB.test(both) && (calmNext || b.words.every(({ key }) => !CONNECTORS.has(key) || (!calm && a.w.includes(` ${key} `))))) return true;
  if (own && /(?:^| )(?:agent|assistant|engine|model|system|tool) $/.test(own.who) && /^\S+ing /.test(own.rest) && NEVER_MET.test(second) && b.words.length <= 10 && !one('because if since though until when while').test(second)) return true;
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
    const outer = found.filter(([start, end]) => !found.some(([from, to]) => from <= start && to >= end && to - from > end - start));
    return [...new Set(outer.map(([start]) => start))].flatMap((i) => markOf(id, sentences[i]));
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
