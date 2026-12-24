import test from 'node:test';
import assert from 'node:assert/strict';
import { commaCount, emptySection, repeatedWord, unmatchedPair } from '../src/coderules/any.js';
import * as german from '../src/coderules/de.js';
import { acronyms, consistentSpacing, consistentSpelling, consistentSpellingLt, exclamationMarks, headingCapitals, headingEnd, headingWording, mixedQuotes, paragraphLength, passive, readability, readabilityNote, readabilitySlopless, sentenceLength, sentenceMarks, straightQuotes } from '../src/coderules/en.js';
import * as slop from '../src/coderules/slop.js';
import * as slopless from '../src/coderules/slopless.js';
import { THIN } from '../src/coderules/thinness.js';
import { FIRST } from '../src/limits.js';

/** The marked texts, each with its place in the line. */
const marks = (rule, language) => (text) => rule(text, FIRST, language).map((f) => [f.offset, text.slice(f.offset, f.offset + f.length)]);

test('unmatched pair: the cases of no-unmatched-pair', () => {
  const pair = marks(unmatchedPair, null);
  for (const text of ['{"{ABC}"}', 'test {"{ABC<seg/>}"} ok.', 'これは(秘密)です。', 'John said "Hello World!".', '<seg/> is ok.', '1) item 1',
    'Paul a dit : « Je viendrai demain » .', 'Elle a écrit: « L’article est intitulé ‹ La technologie aujourd’hui › » .']) assert.deepEqual(pair(text), [], text);
  assert.deepEqual(pair('これは（秘密)です。'), [[3, '（']]);
  assert.deepEqual(pair('John said "Hello World!\'.'), [[10, '"']]);
  assert.deepEqual(pair('クロージャー(関数閉包）と呼びます。'), [[6, '(']]);
  assert.deepEqual(pair('Paul a dit : « Je viendrai demain.'), [[13, '«']]);
  assert.deepEqual(pair('Elle a écrit: « L’article est intitulé ‹ La technologie aujourd’hui » .'), [[39, '‹']]);
});

test('unmatched pair: a pair can hold several sentences, a mark can stand in its own kind, and German marks point inwards', () => {
  const pair = marks(unmatchedPair, 'de');
  assert.deepEqual(pair('He said: "Go. Now." (It was late. We went.)'), []);
  assert.deepEqual(pair('We (all (two) of us.'), [[3, '(']]);
  assert.deepEqual(pair('Er sagte: »Geh ›jetzt‹.« Dann ging er. »Gut«'), []);
  assert.deepEqual(pair('Mehr dazu » hier'), []);
});

test('repeated word: the cases of write-good, and the exceptions of proselint', () => {
  const twice = marks(repeatedWord, 'en');
  for (const text of ['the the', 'The the']) assert.deepEqual(twice(text), [[4, 'the']], text);
  assert.deepEqual(twice('Many readers do not see that the the brain skips it.'), [[33, 'the']]);
  for (const text of ['// //', 'He had had enough.', 'I know that that works.', 'It is 5 5.', 'We go. Go home.', 'the, the', '<seg/> <seg/>', 'the theme', '- -']) assert.deepEqual(twice(text), [], text);
  assert.deepEqual(twice('The die die is in in the box.'), [[8, 'die'], [18, 'in']]);
});

test('repeated word: German words that can stand twice, also in a note without a language', () => {
  for (const language of ['de', null]) {
    const twice = marks(repeatedWord, language);
    for (const text of ['Die Frau, die die Tür schließt.', 'Ob sie sie sieht?', 'Das ist teils teils.', 'Moin Moin!', 'Wenn Fliegen fliegen, essen wir das Essen essen.', 'Reim: A B B A']) assert.deepEqual(twice(text), text.startsWith('Wenn') ? [[13, 'fliegen']] : [], text);
    assert.deepEqual(twice('Wir gehen gehen heute.'), [[10, 'gehen']]);
  }
});

test('comma count: the cases of max-comma, and the first word stands for the sentence', () => {
  const count = marks(commaCount, 'en');
  for (const text of ['<seg/>', 'This is text.', '0, 1, 2, 3', '0, 1, 2, 3, 4', 'This <seg/> is ok']) assert.deepEqual(count(text), [], text);
  assert.deepEqual(count('t0, t1, t2, t3, t4, t5'), [[0, 't0']]);
  assert.deepEqual(commaCount('First line, is ok. Second, this, is, not, ok, sentence.', FIRST, 'en'), [{ offset: 19, length: 6, whole: true }]);
  assert.deepEqual(count('<seg/> one, 1, 2, 3, 4, 5'), [[7, 'one']]);
});

test('comma count: German allows 6 commas, and a note without a language the higher number', () => {
  const commas = (n) => `Wort${', a'.repeat(n)}.`;
  for (const [language, most] of [['en', 4], ['de', 6], [null, 6]]) {
    const count = marks(commaCount, language);
    assert.deepEqual([count(commas(most)).length, count(commas(most + 1)).length], [0, 1], `${language}`);
  }
  assert.equal(commaCount(commas(5), { commasEn: 9, commasDe: 6 }, null).length, 0);
  assert.equal(commaCount(commas(8), { commasEn: 9, commasDe: 6 }, null).length, 0);
});

/** The lines of a note, from texts such as "## Title". A text without "#" is a line of the type "text", and null stands for an image. */
const note = (...texts) => texts.map((t, i) => {
  const [, marks, text] = /^(#*) ?(.*)$/.exec(t ?? '');
  return { id: `l${i}`, type: marks ? 'heading' : t === null ? 'image' : 'text', level: marks.length, depth: 0, text: t === null ? null : text, bold: [] };
});
const empty = (...texts) => emptySection(note(...texts)).map((f) => f.id);

test('empty section: the cases of no-empty-section', () => {
  assert.deepEqual(empty('text'), []);
  assert.deepEqual(empty('text', '', '# Header', '', 'text'), []);
  assert.deepEqual(empty('# Header1', '', '## Header 2', '', 'text.'), []);
  assert.deepEqual(empty('# Header A', 'text.', '# Header B', 'text.'), []);
  assert.deepEqual(emptySection(note('# Header1')), [{ id: 'l0', offset: 0, length: 7, whole: true }]);
  assert.deepEqual(empty('# Header1', 'text.', '', '## Header2'), ['l3']);
});

test('empty section: the two cases where the design differs from the source', () => {
  assert.deepEqual(empty('# A', '## B', '# C', 'text'), ['l1']);
  assert.deepEqual(empty('## A', '# B', 'text'), ['l0']);
});

test('empty section: a line that is not checked and a link are content, and a blank line is none', () => {
  assert.deepEqual(empty('# A', null), []);
  assert.deepEqual(empty('# A', '<seg/>', '# B', ' '), ['l2']);
  assert.deepEqual(empty('# <seg/>', '#'), []);
  assert.deepEqual(emptySection(note('# <seg/> Plan')), [{ id: 'l0', offset: 7, length: 4, whole: true }]);
});

test('passive voice: the cases of passive-voice and write-good', () => {
  const voice = marks(passive, 'en');
  assert.deepEqual(voice('He was judged.'), [[3, 'was judged']]);
  assert.deepEqual(voice('She was given an apple.'), [[4, 'was given']]);
  assert.deepEqual(voice('This sentence is indeed active.'), []);
  assert.deepEqual(voice('It has been said that few developers write well.'), [[7, 'been said']]);
  assert.deepEqual(voice('A transfer visa may be requested at check-in between any connecting flight.'), [[20, 'be requested']]);
});

test('passive voice: one adverb may stand between, the participles of rousseau count, and a link does not', () => {
  const voice = marks(passive, 'en');
  assert.deepEqual(voice('It WAS  quickly Taken, and it was being judged.'), [[3, 'WAS  quickly Taken'], [34, 'being judged']]);
  for (const word of ['beaten', 'shaved', 'undergone', 'withdrawn']) assert.equal(voice(`It was ${word}.`).length, 1, word);
  for (const text of ['It was <seg/> taken.', 'It was. Taken by surprise, he left.', 'It was not a well-kept secret.', 'It was red-headed.', 'We have taken it.']) assert.deepEqual(voice(text), [], text);
});

test('readability: the cases of rousseau, and the first word stands for the sentence', () => {
  const hard = marks(readability, 'en');
  const [one, two] = ['Rousseau highlights long, complex sentences and common errors; if you see a warning highlight, shorten the sentence or split it.',
    'If you see an error highlight, your sentence is so dense and complicated that your readers will get lost trying to follow its meandering, splitting logic — try editing this sentence to remove the error.'];
  assert.deepEqual(hard(`${one} ${two}`), [[0, 'Rousseau'], [one.length + 1, 'If']]);
  assert.deepEqual(readability(one, FIRST, 'en'), [{ offset: 0, length: 8, whole: true }]);
  // A sentence with a link is still one sentence.
  assert.deepEqual(hard('When an x86-based computer is turned on, it begins a complex path to get to the stage where control is transferred to our kernel\'s "main" routine (<seg/>). For this course, we are only going to consider the BIOS boot method and not it\'s successor (UEFI).'), [[0, 'When']]);
  for (const text of ['', '<seg/>', '...', 'I go to the shop to buy a cup of tea and a bun for us all.', 'Internationalization considerations notwithstanding.']) assert.deepEqual(hard(text), [], text);
});

test('readability: both limits, the word count of the source, and no address in it', () => {
  // 15 words with 5 letters each and a dot: 4.75 * 76 / 15 + 0.5 * 15 - 21.43 = 10.14.
  const text = `${Array(15).fill('Words').join(' ')}.`;
  const count = (t, limits) => readability(t, { ...FIRST, ...limits }, 'en').length;
  assert.deepEqual([count(text), count(text, { readabilityScore: 11 }), count(text, { readabilityScore: 10 }), count(text, { readabilityScore: 10, readabilityWords: 15 })], [0, 0, 1, 0]);
  // "well-read" is two words and "don't" is one.
  assert.deepEqual([`${text.slice(0, -6)} well-read.`, `${text.slice(0, -6)} don't.`].map((t) => count(t, { readabilityScore: 5, readabilityWords: 15 })), [1, 0]);
  assert.equal(count(`Go to https://example.com/${'a'.repeat(300)} ${Array(14).fill('and').join(' ')}.`), 0);
});

/** The marked texts, each with its place and its message. */
const told = (text) => sentenceMarks(text, FIRST, 'en').map((f) => [f.offset, text.slice(f.offset, f.offset + f.length), /space before this sentence|space before the full stop|small letter/.exec(f.message)[0]]);

test('sentence marks: the cases of rousseau', () => {
  assert.deepEqual(told('Hello Barney.The bird in the word./nThis is after a new line.'), [[6, 'Barney.The', 'space before this sentence']]);
  assert.deepEqual(told('Hello Barney. The bird in the word .'), [[30, 'word .', 'space before the full stop']]);
  assert.deepEqual(told('The bird in the word !'), []);
  assert.deepEqual(told('hello Barney. The bird in the word !'), [[0, 'hello', 'small letter']]);
  assert.deepEqual(told('Hello Barney! the bird in the word !'), [[14, 'the', 'small letter']]);
});

test('sentence marks: a missing space also after another mark, and no finding in names, abbreviations and paths', () => {
  assert.deepEqual(told('Is it so?Yes. "It is."Then he left!He did.').map(([, text]) => text), ['so?Yes', 'is."Then', 'left!He']);
  for (const text of ['Node.js and example.com and src/Old.Name/x and U.S.A. in 3.5 steps.', 'See https://example.com/a.Then or Mr.X now.', 'A .NET app, e.g. this one, i.e. mine.', 'He left. I did not.', 'So... And so on.', '<seg/>. Next one.']) assert.deepEqual(told(text), [], text);
});

test('sentence marks: a space before the full stop', () => {
  assert.deepEqual(told('He saw it . Then "that" . and more.').map(([, text]) => text), ['it .', '" .']);
  assert.deepEqual(told('See <seg/> .').map(([, text]) => text), ['<seg/> .']);
  for (const text of ['. A dot', 'Well . . . it is.', 'A .5 mm gap.', 'Wait ... yes.', '<seg/>.']) assert.deepEqual(told(text), [], text);
});

test('sentence marks: a small first letter, but not in a name, a link, a list sign or after an abbreviation', () => {
  assert.deepEqual(told('"it works," he said. (<seg/>)').map(([, text]) => text), ['it']);
  assert.deepEqual(told('We are ready. the rest follows? no.').map(([, text]) => text), ['the', 'no']);
  for (const text of ['iPhone sales rose.', '<seg/> is here.', 'src/a.js is here.', 'a) one', '(ii) They go.', 'b. two', 'i.e. this', '... and so on', '. and so on', '- item', 'Ask Dr. van Dyke, etc. and so on, approx. ten.', '"Why?" he asked.', '5 of them.', 'Is it (really?) true?'].filter(Boolean)) assert.deepEqual(told(text), [], text);
});

/** The marked texts of a rule for the whole note, each with its line. A line that is no text is null. */
const inNote = (rule, texts) => rule(texts.map((text, i) => ({ id: `l${i}`, type: 'text', level: 0, depth: 0, text, bold: [] })), FIRST, 'en').map((f) => [f.id, texts[Number(f.id.slice(1))].slice(f.offset, f.offset + f.length)]);

test('consistent spelling: the rarer spelling in a note, and the first one of the pair if both occur equally often', () => {
  assert.deepEqual(inNote(consistentSpelling, ['The Centre and the center.', 'A center.', 'No centre, colour or centred.']), [['l0', 'Centre'], ['l2', 'centre']]);
  assert.deepEqual(inNote(consistentSpelling, ['One center, two centres.', 'A centre-left center and a centre.']), [['l1', 'centre'], ['l1', 'centre']]);
  for (const texts of [['The centre.', 'A centre.'], ['The centre.', null, 'See center.css and https://example.com/center and concenter.'], []]) assert.deepEqual(inNote(consistentSpelling, texts), []);
  const [found] = consistentSpelling([{ id: 'a', text: 'colour and color' }]);
  assert.deepEqual(found, { id: 'a', offset: 0, length: 6, message: 'This note also has "color". Use one spelling.' });
});

test('consistent spelling: 6 of the 14 pairs belong to the rule that rests beside LanguageTool', () => {
  const pairs = [['advisor', 'adviser'], ['analyse', 'analyze'], ['emphasise', 'emphasize'], ['finalise', 'finalize'], ['organise', 'organize'], ['recognise', 'recognize'],
    ['centre', 'center'], ['chocolatey', 'chocolaty'], ['colour', 'color'], ['focussed', 'focused'], ['labour', 'labor'], ['learnt', 'learned'], ['organised', 'organized'], ['organising', 'organizing']];
  pairs.forEach(([one, two], i) => assert.deepEqual([consistentSpellingLt, consistentSpelling].map((rule) => inNote(rule, [`${one} and ${two}`]).length), i < 6 ? [1, 0] : [0, 1], one));
});

test('consistent spacing: the rarer number of spaces after a sentence', () => {
  assert.deepEqual(inNote(consistentSpacing, ['One. Two.  Three? Four.', 'Five!  Six.  Seven.']), [['l0', '. T'], ['l0', '? F']]);
  for (const texts of [['One. Two. Three.'], ['One.  Two.  Three.'], ['One.   Two. Three.']]) assert.deepEqual(inNote(consistentSpacing, texts), []);
});

test('exclamation marks: the first one above 30 in a million characters, and never the first in the note', () => {
  assert.deepEqual(inNote(exclamationMarks, ['Stop!', 'Go! Now!']), [['l1', 'Go!']]);
  assert.deepEqual(inNote(exclamationMarks, ['Stop! !']), []);
  // Of 70,000 characters, 30 in a million are 2.1, so the third one counts.
  assert.deepEqual(inNote(exclamationMarks, ['a '.repeat(35000), 'Stop! Go! Now!']), [['l1', 'Now!']]);
});

test('straight quotes: around words only, as in the source, and the mark of inches is none', () => {
  const quotes = marks(straightQuotes, 'en');
  assert.deepEqual(quotes('He said "yes sir" and "It\'s so" and "no".'), [[8, '"yes sir"'], [36, '"no"']]);
  for (const text of ['He said “yes”.', 'It is 5" by 6" wide.', 'An empty "" pair.', 'A "<seg/>" link.']) assert.deepEqual(quotes(text), [], text);
});

test('no code rule reads the parts of an address or a path as prose', () => {
  assert.deepEqual(marks(unmatchedPair, null)('See https://example.com/a[1]?b={c} and src/(old).js, or (src/a.js).'), []);
  assert.deepEqual(marks(unmatchedPair, null)('See (src/a.js and [b.js](https://example.com/c).'), [[4, '(']]);
  assert.deepEqual(marks(repeatedWord, 'en')('cp a/the/the src/a.js src/a.js the the'), [[35, 'the']]);
  assert.deepEqual(marks(commaCount, 'en')('Go to https://example.com/1,2,3,4,5,6 now'), []);
  assert.deepEqual(marks(passive, 'en')('It is example.ly used, and src/is taken/was/used.'), []);
  assert.deepEqual(emptySection(note('# src/interface.js')), [{ id: 'l0', offset: 0, length: 16, whole: true }]);
});

test('sentence length: more than 25 words, and neither signs nor parts of words count', () => {
  const words = (n) => `${'Word '.repeat(n - 1)}end.`;
  const long = marks(sentenceLength, 'en');
  assert.deepEqual([long(words(25)), long(words(26)), long(`${words(25)} ${words(26)}`)], [[], [[0, 'Word']], [[125, 'Word']]]);
  assert.deepEqual(long(`It isn't here, (and) it's – "so" – gone: ${words(17)}`), []);
  assert.deepEqual(long(`<seg/> ${words(25)}`), [[7, 'Word']], 'a link is one word, and another word has the mark');
  assert.deepEqual(sentenceLength(words(26), { ...FIRST, sentenceWords: 26 }, 'en'), []);
  assert.equal(sentenceLength(words(26), FIRST, 'en')[0].whole, true);
});

/** The marked texts of a rule for the whole note, each with its line. The texts are as in note(). */
const placesIn = (rule, ...texts) => places(rule, note(...texts));
const places = (rule, lines, language) => rule(lines, FIRST, language).map((f) => [f.id, lines.find((l) => l.id === f.id).text.slice(f.offset, f.offset + f.length)]);

test('acronyms: the first place of each one that the note does not explain', () => {
  assert.deepEqual(placesIn(acronyms, 'We use XYZ and ABCD.', null, 'XYZ again, and QRS.'), [['l0', 'XYZ'], ['l0', 'ABCD'], ['l2', 'QRS']]);
  assert.deepEqual(placesIn(acronyms, 'WHO helps.', 'The World Health Organization (WHO) and IMF (International Monetary Fund).'), [], 'explained at any place');
  assert.deepEqual(placesIn(acronyms, 'The API sends JSON. Part VIII. An OK, ABCDEF, XYZs, <seg/> and /opt/XYZ/bin.'), []);
  assert.deepEqual(placesIn(acronyms, 'The codes: (XYZ).'), [['l0', 'XYZ']]);
});

test('heading capitals: a heading in which each long word has a capital', () => {
  assert.deepEqual(placesIn(headingCapitals, '# How to Write a Better Report', 'How to Write a Better Report'), [['l0', 'How']]);
  for (const text of ['Write a better report', 'A trip to Berlin with Anna', 'Windows, Docker and Linux', 'Use the Visual Studio Code', 'Install macOS', 'Plan: Next steps', 'Berlin', 'NASA and ESA', '1 History', '2.4 Distribution', '']) assert.deepEqual(placesIn(headingCapitals, `# ${text}`), [], text);
  assert.equal(headingCapitals(note('# Write Better Reports'))[0].whole, true);
});

test('heading end: a sign of the sentence at the end of a heading', () => {
  assert.deepEqual(placesIn(headingEnd, '# Start here.', '# Why?', '## Go! ', '# Steps:', 'Text.'), [['l0', '.'], ['l1', '?'], ['l2', '!'], ['l3', ':']]);
  assert.deepEqual(placesIn(headingEnd, '# Start here', '# Wait...', '# See <seg/>', '# (Why?)', '# src/main.js'), []);
});

test('heading wording: an acronym, and a small letter after a colon', () => {
  assert.deepEqual(placesIn(headingWording, '# The new CLI', '# Plan: next steps', 'The CLI: next'), [['l0', 'CLI'], ['l1', 'n']]);
  assert.deepEqual(placesIn(headingWording, '# The Client', '# Plan: Next steps', '# NASDAQ', '# At 10:30'), []);
  assert.deepEqual(headingWording(note('# The CLI', '# A: b')).map((f) => f.message), ['Avoid an acronym in a heading.', 'Consider a capital after the colon.']);
});

test('passive: the exceptions of Red Hat and PlainLanguage', () => {
  const find = marks(passive, 'en');
  assert.deepEqual(find('It is deprecated. She was married. It is often located there. They are gone.'), []);
  assert.deepEqual(find('It is written.'), [[3, 'is written']]);
});

test('acronyms: the exceptions of Red Hat and PlainLanguage', () => {
  assert.deepEqual(placesIn(acronyms, 'Use a VPN on RHEL. The FBI and a CEO in the USA.'), []);
});

test('heading capitals: the names of Red Hat, also those of several words', () => {
  assert.deepEqual(placesIn(headingCapitals, '# Install Ansible Galaxy', '# Use Red Hat Advanced Cluster Management', '# Update Jira', '# Use Red Hat Advanced Stuff'), [['l3', 'Use']]);
});

test('heading wording: "how to", a list of questions, and a first word with "-ing"', () => {
  assert.deepEqual(placesIn(headingWording, '# How to get a permit', '# Frequently asked questions', '# FAQs', '# Installing the tool'), [['l3', 'Installing'], ['l0', 'How to'], ['l1', 'Frequently asked questions'], ['l2', 'FAQs']]);
  assert.deepEqual(placesIn(headingWording, '# How do I get a permit?', '# String of pearls', '# Missing files', '# Get the setting', 'How to get a permit'), []);
});

test('paragraph length: more than 150 words in all sentences of a line', () => {
  const words = (n) => 'One two three. '.repeat(n / 3);
  const long = marks(paragraphLength, 'en');
  assert.deepEqual([long(words(150)), long(`${words(150)}End.`), long(`<seg/> ${words(150)}<seg/>`)], [[], [[0, 'One']], [[7, 'One']]]);
  assert.deepEqual(paragraphLength(`${words(150)}End.`, { ...FIRST, paragraphWords: 151 }, 'en'), []);
});

test('mixed quotes: the rarer form of the two, for each kind of mark', () => {
  assert.deepEqual(placesIn(mixedQuotes, 'A “good” day and a "bad.', 'It’s here, isn\'t it, and it\'s 6\' long.'), [['l0', '"'], ['l1', '’']]);
  assert.deepEqual(placesIn(mixedQuotes, 'A “good” day, isn\'t it? It is 6" wide.'), [], 'one form of each kind');
});

test('reading score of a note: a low reading ease or a high school grade', () => {
  // Two sentences, 13 words, 14 syllables: ease 206.835 - 1.015 * 6.5 - 84.6 * 14 / 13 = 109.1, grade 0.39 * 6.5 + 11.8 * 14 / 13 - 15.59 = -0.3
  assert.deepEqual(placesIn(readabilityNote, 'The cat sat on the mat.', '', null, 'The people like the dog a lot.'), []);
  // One sentence, 6 words, 31 syllables: ease -236.4, grade 47.7
  assert.deepEqual(placesIn(readabilityNote, 'Institutional administration necessitates considerable organizational responsibility.'), [['l0', 'Institutional']]);
  // One sentence, 32 short words: ease 89.8, grade 8.7. With 7 more, ease 82.7 and grade 11.4.
  // Ease below 70 needs more syllables: the second one has 11 words and 18 syllables, ease 57.2 and grade 8.0. The first one has 15 syllables, ease 80.3.
  const text = (n) => `${'The cat sat on the mat and '.repeat(n).trim()} it is a red.`;
  assert.deepEqual([4, 5].map((n) => placesIn(readabilityNote, text(n)).length), [0, 1]);
  assert.deepEqual(placesIn(readabilityNote, 'The boxes wanted a table, and she used a bigger one.'), []);
  assert.deepEqual(placesIn(readabilityNote, 'The nation wanted a table, and she needed a bigger animal.'), [['l0', 'The']]);
  assert.deepEqual(readabilityNote([]), []);
});

test('the three formulas of slopless: each one alone is enough', () => {
  const found = (text) => placesIn(readabilitySlopless, ...text).length;
  assert.equal(found(['The cat sat on the mat.', '', null, 'The people like the dog a lot.']), 0);
  // 11 words, 18 syllables, 46 letters, 1 word of 3 syllables: reading ease 57.2, Coleman-Liau 5.8, Gunning fog 8.0
  assert.equal(found(['The nation wanted a table, and she needed a bigger animal.']), 1);
  // One syllable less: reading ease 64.9
  assert.equal(found(['The nation wanted a table, and she needed a big animal.']), 0);
  // 32 short words: ease 89.8, fog 12.8. With 25 words, fog 10.
  const text = (n) => [`${'The cat sat on the mat and '.repeat(n).trim()} it is a red.`];
  assert.deepEqual([3, 4].map((n) => found(text(n))), [0, 1]);
  // 5 words of one syllable and 39 letters: Coleman-Liau 23.5, ease 117.2, fog 2
  assert.equal(found(['Straight thoughts reached brought strengths.']), 1);
  // 16 words, and 3 of them are "animal". The source counts it once, so fog is 8.9 and not 13.9.
  assert.equal(found(['The animal saw a cat and the animal ran to the red bus with the animal.']), 0);
  assert.deepEqual(placesIn(readabilitySlopless, 'Institutional administration necessitates considerable organizational responsibility.'), [['l0', 'Institutional']]);
  assert.deepEqual(readabilitySlopless([]), []);
});

/** Text without a finding of any German code rule, from the tests of text-cli. */
const PLAIN = 'Die Abteilung prüft die Anträge. Wir schicken die Antwort am Montag. Das Team meldet den Stand jede Woche. Wir rufen die Kunden an, wenn wir etwas brauchen. Danach schließen wir den Vorgang und legen die Unterlagen ab.';

test('German passive voice: the cases of text-cli', () => {
  const found = (text) => marks(german.passiveDe, 'de')(text).map(([, mark]) => mark);
  for (const [text, mark] of [
    ['Die Anträge werden von der Abteilung geprüft.', 'werden von der Abteilung geprüft'], ['Die Einhaltung der Fristen muss sichergestellt werden.', 'sichergestellt werden'],
    ['Der Vertrag wurde von der Kanzlei überarbeitet.', 'wurde von der Kanzlei überarbeitet'], ['Die Prüfung wird kommende Woche durchgeführt.', 'wird kommende Woche durchgeführt'],
  ]) assert.deepEqual(found(text), [mark], text);
  for (const text of ['Die Abteilung prüft die Anträge der Kunden.', 'Wir werden die Anträge morgen prüfen.', 'Der Bericht wird über die bestehenden Regelungen informieren.', PLAIN]) assert.deepEqual(found(text), [], text);
});

test('German passive voice: a clause ends at a sign, a participle counts once, and 12 words can stand between', () => {
  const found = (text) => marks(german.passiveDe, 'de')(text).map(([, mark]) => mark);
  assert.deepEqual(found('Es wird kalt, sagte er gelassen.'), []);
  assert.deepEqual(found('Der Bericht ist geprüft worden, und er wurde gelobt.'), ['geprüft worden', 'wurde gelobt']);
  assert.deepEqual(found('Er wurde von uns überarbeitet worden.'), ['wurde von uns überarbeitet']);
  const between = (n) => found(`Es wird ${'so '.repeat(n)}geprüft.`).length;
  assert.deepEqual([between(11), between(12)], [1, 0]);
  // The exceptions of the source, a noun, a Partizip I and an address.
  for (const text of ['Es wird gegen den Wind gestern.', 'Es wird genau besonderen vielen.', 'Es wird die Gebühren.', 'Es werden die geltenden.', 'Es wird geheim.dat.gelt']) assert.deepEqual(found(text), [], text);
});

test('noun style: the cases of text-cli', () => {
  const dense = 'Die Durchführung von Schulungen erfolgt nach Anmeldung. Die Bearbeitung der Anträge und die Prüfung der Unterlagen liegen in der Verantwortung der Fachabteilung. Die Genehmigung der Auszahlung setzt die Vorlage der Bescheinigung voraus. Die Einhaltung der Vorgaben unterliegt der Kontrolle der Leitung des Bereichs.';
  assert.deepEqual(placesIn(german.nounStyle, dense).map(([, mark]) => mark), ['Durchführung von', 'Schulungen', 'Anmeldung', 'Bearbeitung', 'Prüfung'], 'at most 5');
  assert.deepEqual(placesIn(german.nounStyle, PLAIN), []);
  assert.deepEqual(placesIn(german.nounStyle, 'Die Zeitung liegt auf dem Tisch. Die Wohnung ist hell und ruhig. Meine Erfahrung mit dem Gerät ist gut. Die Gesellschaft lädt zur Feier. Das Ergebnis der Rechnung stimmt. Die Wahrheit ist einfach.'), []);
});

test('stacked hedges: the cases of text-cli', () => {
  const hedged = 'Wir könnten die Anträge prüfen, sofern die Unterlagen vorliegen würden. Das Team sollte den Bericht schreiben, damit die Leitung entscheiden könnte. Es wäre gut, wenn die Frist verlängert würde und niemand von uns darauf lange warten müsste. Der Termin dürfte am Ende auch später liegen.';
  assert.deepEqual(placesIn(german.hedges, hedged).map(([, mark]) => mark), ['könnten', 'würden', 'sollte', 'könnte', 'wäre'], 'at most 5');
  assert.deepEqual(placesIn(german.hedges, 'Wir prüfen die Anträge und schicken die Antwort. Das Team meldet den Stand jede Woche. Vielleicht könnte der Termin am Montag stattfinden. Danach schließen wir den Vorgang und legen die Unterlagen ab.'), []);
});

test('noun style and hedges: from 3 hits and 40 words in the whole note on, and both limits can change', () => {
  for (const [rule, limit, first, word] of [[german.nounStyle, 'nounStyle', 0.06, 'Prüfung'], [german.hedges, 'hedges', 0.025, 'Könnte']]) {
    // One hit per line, and each other line holds only words without a hit.
    const found = (hits, words, share) => rule(note(...Array(hits).fill(word), null, ...Array(words - hits).fill('und, <seg/>')), share === undefined ? FIRST : { ...FIRST, [limit]: share }).length;
    assert.deepEqual([found(3, 39), found(3, 40), found(2, 40), found(2, 40, 0)], [0, 3, 0, 0], limit);
    assert.deepEqual([found(6, 6 / first), found(6, 6 / first + 1)], [5, 0], `${limit}: 6 hits are reported as 5`);
    assert.deepEqual([found(6, 6 / first, first + 0.01), found(6, 6 / first + 1, first / 2)], [0, 5], limit);
  }
  const nouns = (text) => placesIn(german.nounStyle, `${text} ${'Wartung '.repeat(3)}${'und '.repeat(40)}`)[0][1];
  assert.deepEqual(['Kenntnisnahme von', 'Freiheit', 'Datum', 'Dung', 'vermutung', 'Wartung, von', 'Eigentümer', 'Ereignisse'].map(nouns), ['Kenntnisnahme von', 'Wartung', 'Wartung', 'Wartung', 'Wartung', 'Wartung', 'Eigentümer', 'Ereignisse']);
});

test('slop, three items: one shape, no number, no known list and no part of a longer list', () => {
  const de = marks(slop.threeItems, 'de');
  assert.deepEqual(de('Es ist schnell, einfach und sicher.'), [[7, 'schnell, einfach und sicher']]);
  assert.deepEqual(de('Wir liefern Tempo, Klarheit und Ruhe.'), [[12, 'Tempo, Klarheit und Ruhe']]);
  for (const text of ['Es ist schnell und sicher.', 'Es ist neu, schnell, einfach und sicher.', 'Es ist neu, schnell und sicher, aber teuer.', 'Rot, gelb und blau.', 'Um 10, 20 und 30 Uhr.', 'Er ging mit, ohne und auch.', 'Das Tempo, klar und ruhig.', '„Schnell, einfach und sicher“ steht da.']) assert.deepEqual(de(text), [], text);
  const en = marks(slop.threeItems, 'en');
  assert.deepEqual(en('It is fast, simple, and safe.'), [[6, 'fast, simple, and safe']]);
  assert.deepEqual(en('We sell green apples, red pears and plums.'), [], 'three words in one item');
  assert.deepEqual(en('It is fast and safe.'), []);
});

test('slop, dashes: each long one, and a short one between two words', () => {
  for (const [language, text, clean] of [['de', 'Das ist gut – wirklich gut — und neu -- ja - so.', 'Eine E-Mail von 10–12 Uhr, „so – genau“, <seg/> – hier und – "da".'], ['en', 'It is good – very good — and new -- yes - so.', 'An e-mail from 10–12, <seg/> – here and – "there".']]) {
    const found = marks(slop.dashes, language);
    assert.deepEqual([found(text).map(([, mark]) => mark), found(clean)], [['–', '—', '--', '-'], []]);
  }
});

test('slop, question and answer: a question of up to 8 words with an answer in the same line', () => {
  for (const [language, text, long, other] of [
    ['de', 'Das Ergebnis? Ein Desaster für alle.', 'Was machen wir jetzt mit all den alten Listen? Nichts.', 'Warum? Wieso? '],
    ['en', 'The result? A disaster for all.', 'What do we do with all of the lists? Nothing.', 'Why? What for? '],
  ]) {
    const found = marks(slop.questionAnswer, language);
    assert.deepEqual([found(text), found(long), found(other), found(text.split('? ')[0] + '?')], [[[0, text.split(' ')[0]]], [], [], []]);
  }
  assert.deepEqual(marks(slop.questionAnswer, 'en')('What do we do with all of it? Nothing.'), [[0, 'What']], '8 words');
});

test('slop, short sentences: three or more in a row with up to 5 words', () => {
  for (const [language, text, clean] of [
    ['de', 'Das wird gut für uns alle. Weniger Meetings. Mehr Fokus. Bessere Ergebnisse.', ['Weniger Meetings. Mehr Fokus.', 'Weniger Meetings. Mehr Fokus. Bessere Ergebnisse?', 'Kurz. Nun kommt ein Satz mit sieben Wörtern. Kurz. Kurz.', 'Siehe <seg/>. Siehe <seg/>. Siehe <seg/>.']],
    ['en', 'It will be good for all. Fewer meetings. More focus. Better results.', ['Fewer meetings. More focus.', 'Fewer meetings. More focus. Better results?', 'Short. Now one with six words comes. Short. Short.', 'See <seg/>. See <seg/>. See <seg/>.']],
  ]) {
    const found = marks(slop.shortSentences, language);
    assert.deepEqual(found(text).map(([, mark]) => mark), [language === 'de' ? 'Weniger' : 'Fewer']);
    for (const line of clean) assert.deepEqual(found(line), [], line);
  }
});

test('slop, negations: two or more sentences in a row that start with one and have up to 10 words', () => {
  for (const [language, text, clean] of [
    ['de', 'Es ist so. Kein Hype. Keine Floskeln. Nur Ergebnisse.', ['Kein Hype. Nur Ergebnisse.', 'Kein Hype. Nur Ruhe. Keine Floskeln.', 'Kein Hype. Keine der Listen von gestern hilft uns heute noch bei der Arbeit.']],
    ['en', 'It is so. No hype. Never a delay. Only results.', ['No hype. Only results.', 'No hype. Only calm. Not now.', 'No hype. Not one of the lists of last week helps us with this now.']],
  ]) {
    const found = marks(slop.negationRun, language);
    assert.deepEqual(found(text).map(([, mark]) => mark), [language === 'de' ? 'Kein' : 'No']);
    for (const line of clean) assert.deepEqual(found(line), [], line);
  }
});

test('slop, stacked hedges: three in one sentence', () => {
  const de = marks(slop.stackedHedges, 'de');
  assert.deepEqual(de('Gut. Das könnte möglicherweise unter Umständen helfen.'), [[5, 'Das']]);
  assert.deepEqual(de('Das könnte vielleicht helfen. Eher nicht.'), []);
  assert.deepEqual(de('Das ist gewissermaßen vielleicht gut.'), [], 'the source has this word twice in its list');
  const en = marks(slop.stackedHedges, 'en');
  assert.deepEqual(en('It could possibly help, perhaps.'), [[0, 'It']]);
  assert.deepEqual(en('It could possibly help. Perhaps.'), []);
  assert.deepEqual([en('Vielleicht könnte es eher so sein.'), marks(slop.stackedHedges, null)('Vielleicht could it eher be.')], [[], [[0, 'Vielleicht']]], 'an undecided note uses both lists');
});

test('slop, hedge in brackets: up to 140 characters with a word such as "meistens"', () => {
  for (const [language, hedge, clean] of [['de', 'zumindest in den meisten Fällen', 'siehe Seite 3'], ['en', 'at least in theory', 'see page 3']]) {
    const found = marks(slop.hedgeInBrackets, language);
    assert.deepEqual(found(`So (${hedge}) ist (${clean}) es.`), [[3, `(${hedge})`]]);
    assert.deepEqual([139, 140].map((n) => found(`(${hedge.padEnd(n + 1, '.')})`).length), [1, 0]);
  }
});

test('slop, nouns in place of verbs: four in a German sentence and a fifth of its words', () => {
  const found = marks(slop.nounHeavySentence, 'de');
  const nouns = 'Die Durchführung der Bearbeitung und die Prüfung der Datenverarbeitung';
  assert.deepEqual(found(`Gut. ${nouns} dauert.`), [[5, 'Die']]);
  assert.deepEqual(found('Die Durchführung der Bearbeitung und die Prüfung dauert.'), [], 'three');
  assert.deepEqual([20, 21].map((n) => found(`${nouns} ${'und '.repeat(n - 9)}.`).length), [1, 0], 'n words');
});

test('slop, famous brands: three different ones in one sentence', () => {
  for (const [language, text, clean] of [
    ['de', 'Netflix, Uber und Airbnb haben es gezeigt.', ['Netflix und Uber, und wieder Netflix.', 'Netflix und Uber. Dann Airbnb.', 'netflix, uber und airbnb.', 'Metall von Teslas SAPs.']],
    ['en', "Netflix, Uber and Apple's team did it.", ['Netflix and Uber, and Netflix again.', 'Netflix and Uber. Then Airbnb.', 'netflix, uber and airbnb.']],
  ]) {
    const found = marks(slop.brandParade, language);
    assert.deepEqual(found(text), [[0, 'Netflix']]);
    for (const line of clean) assert.deepEqual(found(line), [], line);
  }
});

test('slop, artifacts: invisible characters with the word around them, and marks of a chatbot', () => {
  for (const language of ['de', 'en']) {
    const found = (text) => marks(slop.artifacts, language)(text).map(([, mark]) => mark);
    assert.deepEqual(found('Ein ver\u200Bbor\u00ADgenes Wort\uFEFF, und \u2060 hier.'), ['ver\u200Bbor\u00ADgenes', 'Wort\uFEFF,', '\u2060']);
    assert.deepEqual(found('A【12†source】 b :contentReference[oaicite:3]{index=3} c [oaicite:4] turn0search12 https://a.de/?utm_source=chatgpt.com.'), ['【12†source】', ':contentReference[oaicite:3]{index=3}', '[oaicite:4]', 'turn0search12', '?utm_source=chatgpt.com.']);
    assert.deepEqual(found('Eine Familie 👨\u200D👩\u200D👧 und 👩🏽\u200D🚀 und ❤️\u200D🔥, siehe https://a.de/?utm_source=news und „dies“.'), []);
  }
});

test('slop, short start before a colon: two in the paragraphs of a note', () => {
  for (const [language, one, two] of [['de', 'Das Ergebnis: Wir haben heute viel mehr Zeit.', 'Der Grund ist ganz klar: Wir haben nun viel weniger Listen.'], ['en', 'The result: We have much more time now.', 'The reason is quite clear: We have many fewer lists now.']]) {
    const found = (...texts) => places(slop.shortLeadIn, note(...texts), language);
    assert.deepEqual(found(`So. ${one}`, null, two), [['l0', one.split(' W')[0]], ['l2', two.split(' W')[0]]]);
    for (const other of [`# ${two}`, 'So.', 'Um 10:30 Uhr: Wir haben nun weniger Listen hier.', 'Der Grund ist nun ganz klar: Wir haben nun viel weniger Listen.', 'Das hier: Wir haben nun weniger Listen.']) assert.deepEqual(found(one, other), [], other);
  }
});

test('slop, same start: three sentences in a row, also over several paragraphs', () => {
  for (const [language, one, other] of [['de', 'Wir glauben daran', 'Wir hoffen es'], ['en', 'We believe it', 'We hope so']]) {
    const found = (...texts) => places(slop.sameStart, note(...texts), language);
    const [first] = one.split(' ');
    assert.deepEqual(found(`${other}. ${one}. ${one}!`, '# Titel', `${one}. ${one}.`), [['l0', first]]);
    assert.deepEqual(found(`${one}. ${one}.`, `# ${one}`), [], 'a heading does not count');
    assert.deepEqual(found(`${one}. ${other}. ${one}. ${one}.`), []);
    assert.deepEqual(found('So. So. So.'), [], 'one word');
  }
});

test('slop, even rhythm: 8 sentences or 4 paragraphs of almost the same length', () => {
  for (const [language, word] of [['de', 'gut'], ['en', 'good']]) {
    const found = (...texts) => places(slop.evenRhythm, note(...texts), language);
    const s = (n) => `So ${`${word} `.repeat(n - 2)}${word}.`;
    const all = (...sizes) => sizes.map(s).join(' ');
    assert.deepEqual(found('# Titel', all(5, 5, 5, 5), all(5, 5, 5, 5)), [['l1', 'So']]);
    assert.deepEqual(found(all(5, 5, 5, 5, 5, 5, 5), 'So.', `# ${all(5)}`), [], '7 sentences, one with a word and a heading');
    // Mean 5: a deviation of 1 in each is 0.2, and one of 2 is 0.4.
    assert.deepEqual([[4, 6], [3, 7]].map((pair) => found(all(...pair, ...pair, ...pair, ...pair)).length), [1, 0]);
    // Paragraphs of 18 and 22 words: 0.1. With 16 and 24: 0.2. The sentences are uneven.
    const paragraph = (n) => all(3, n - 3);
    assert.deepEqual([[18, 22], [16, 24]].map(([a, b]) => found(...[a, b, a, b].map(paragraph)).length), [1, 0]);
    assert.deepEqual([found(...[20, 20, 20].map(paragraph)), found(...[14, 14, 14].map(paragraph))], [[], []]);
  }
});

test('slop, connectors: two sentences in the paragraphs that start with one', () => {
  for (const [language, one, two, small] of [['de', 'Darüber hinaus ist es gut.', 'Zudem, so heißt es, ist es neu.', 'Daherkommen ist gut.'], ['en', 'In addition it is good.', 'Moreover, it is new.', 'Thusly it is good.']]) {
    const found = (...texts) => places(slop.connectorStarts, note(...texts), language);
    assert.deepEqual(found(`So. ${one}`, two), [['l0', one.match(/^(Darüber hinaus|In addition)/)[0]], ['l1', two.split(',')[0]]]);
    for (const other of ['So.', `# ${two}`, two.toLowerCase(), small]) assert.deepEqual(found(one, other), [], other);
  }
  assert.deepEqual([places(slop.connectorStarts, note('Zudem ist es. Moreover it is.'), 'en'), places(slop.connectorStarts, note('Zudem ist es. Moreover it is.'), null).length], [[], 2]);
});

/** The lines of a list, each as its text or [text, depth, bold]. */
const list = (type, ...items) => items.map((item, i) => {
  const [text, depth = 0, bold = []] = [item].flat(1);
  return { id: `i${i}`, type, level: 0, depth, text, bold };
});

test('slop, even list: exactly 3, 5, 7 or 10 items of about the same length, or a list in a paragraph', () => {
  for (const [language, word, first, second] of [['de', 'gut', 'Erstens', 'Zweitens'], ['en', 'good', 'First,', 'Second,']]) {
    const found = (lines) => places(slop.evenList, lines, language);
    const items = (...sizes) => sizes.map((n) => `So ${`${word} `.repeat(n - 1)}`);
    const sizes = Array.from({ length: 11 }, (_, i) => i + 1).filter((n) => found(list('ulist', ...items(...Array(n).fill(4)))).length);
    assert.deepEqual(sizes, [3, 5, 7, 10]);
    assert.deepEqual(found(list('ulist', ...items(4, 5, 6))), [['i0', 'So']]);
    assert.deepEqual([found(list('ulist', ...items(4, 5, 7))), found(list('task', ...items(4, 4, 4)))], [[], []]);
    assert.equal(found(list('olist', ...items(3, 5, 5))).length, 1, 'the number of an item counts as a word');
    // A nested item counts for the length and not for the number, and a line below an item does not end the list.
    const [a, b, c] = items(4, 4, 4);
    assert.equal(found([...list('ulist', a, b, [`So ${word}`, 1], c)]).length, 0);
    assert.deepEqual(found([...list('ulist', a, b, [b, 1]), { ...list('text', [word, 1])[0], id: 't' }, { ...list('ulist', c)[0], id: 'u' }]), [['i0', 'So']]);
    assert.deepEqual(found([...list('ulist', a, b), ...note(word), { ...list('ulist', c)[0], id: 'u' }]), []);
    assert.deepEqual(found(note(`So. ${first} ${word}.`, null, `# ${second} ${word}.`)), [['l0', first]]);
    assert.deepEqual(found(note(`${second} ${word}. ${first} ${word}.`)), []);
    assert.deepEqual(found(list('ulist', `${first} ${word}`, `${second} ${word}`, `So ${word}`)).length, 1, 'one finding per place');
  }
  assert.deepEqual(places(slop.evenList, note('The first is new. The second is old. Der erste geht. Der zweite nicht.'), 'en').map(([, mark]) => mark), ['Der erste', 'The first']);
});

test('slop, decoration: list items with a bold start, emoji and arrows as signs, and three bold parts in a paragraph', () => {
  for (const [language, one, two] of [['de', 'Tempo: schnell', 'Ruhe: leise'], ['en', 'Speed: fast', 'Calm: quiet']]) {
    const found = (lines) => places(slop.decoration, lines, language);
    const bold = (text) => [text, 0, [[0, text.indexOf(':')]]];
    assert.deepEqual(found(list('ulist', bold(one), bold(two))), [['i0', one.split(':')[0]]]);
    assert.deepEqual([found(list('ulist', bold(one), two)), found(list('ulist', [one, 0, [[7, 9]]], [two, 0, [[6, 8]]])), found(list('text', bold(one), bold(two))), found(list('task', bold(one), bold(two)))], [[], [], [], []]);
    assert.deepEqual(found(note(`🚀 ${one}`, `${one} 🚀`, `# ${one} 🚀`, `${one} → ${two} ➡ x`, `➡ ${one}`)), [['l0', '🚀'], ['l2', '🚀'], ['l3', '→'], ['l3', '➡'], ['l4', '➡']]);
    const parts = (n) => Array.from({ length: n }, (_, i) => [i * 2, i * 2 + 1]);
    assert.deepEqual([2, 3].map((n) => found(list('text', [one, 0, parts(n)])).length), [0, 1]);
    assert.deepEqual(found(list('heading', [one, 0, parts(3)])), []);
  }
});

test('slop, dramatic fragment: a paragraph of up to 4 words, but not the first one of the note', () => {
  for (const [language, short, five] of [['de', 'Alles anders.', 'Das war es für heute.'], ['en', 'All is different.', 'That was it for now.']]) {
    const found = (...texts) => places(slop.dramaticFragment, note(...texts), language);
    assert.deepEqual(found('', short, '', short), [['l3', short.split(' ')[0]]]);
    for (const other of [five, `# ${short}`, short.slice(0, -1), '...', 'Siehe <seg/>.']) assert.deepEqual(found('So.', other), [], other);
  }
});

// humanizer-de. The numbers are those of its scripts, or those of docs/decision-list.md.
const inLine = (rule) => (text) => marks(rule, 'de')(text).map(([, mark]) => mark);

test('humanizer-de 4: two connectors in one line', () => {
  const found = inLine(german.connectorPile);
  assert.deepEqual(found('Außerdem ist es neu. Zudem ist es billig.'), ['Außerdem', 'Zudem']);
  assert.deepEqual(found('Des Weiteren wächst die Stadt, und in der heutigen Zeit hilft das.'), ['Des Weiteren', 'in der heutigen']);
  for (const text of ['Außerdem ist es neu und billig.', 'Er sagte „außerdem“ und „zudem“.', 'Der ferne Hafen und die Fernerkundung sind neu.']) assert.deepEqual(found(text), [], text);
});

test('humanizer-de 40: three conditions in one line', () => {
  const found = inLine(german.conditionPile);
  assert.deepEqual(found('Wenn das stimmt und wenn es hält, sofern niemand widerspricht, gilt es.'), ['Wenn', 'wenn', 'sofern']);
  assert.deepEqual(found('Wenn das stimmt, falls es hält, gilt es. Keinesfalls sonst.'), []);
});

test('humanizer-de 58: three words such as "Maßnahme" in a note', () => {
  assert.deepEqual(placesIn(german.abstractNouns, 'Maßnahmen, Aspekte und Lösungen stehen im Plan.'), [['l0', 'Maßnahmen'], ['l0', 'Aspekte'], ['l0', 'Lösungen']]);
  assert.deepEqual(placesIn(german.abstractNouns, '# Prozesse', 'Ein Faktor zählt.', 'Die Herausforderung bleibt.').map(([id]) => id), ['l0', 'l1', 'l2'], 'in the whole note');
  assert.deepEqual(placesIn(german.abstractNouns, 'Der Prozessor hat zwei Aspekte.', 'Eine Lösung fehlt.'), []);
});

test('humanizer-de 64: three words such as "vielschichtig" in a note', () => {
  assert.deepEqual(placesIn(german.markerWords, 'Wir beleuchten das spannende, vielschichtige Thema.').map(([, mark]) => mark), ['beleuchten', 'spannende', 'vielschichtige']);
  assert.deepEqual(placesIn(german.markerWords, 'Die Beleuchtung und die Unterstreichung sind dynamisch.', 'Die digitale Landschaft wächst.'), [], 'a noun of another meaning does not count');
});

test('humanizer-de 65: two forms in a note that stand for "ist" or "hat"', () => {
  assert.deepEqual(placesIn(german.insteadOfIs, 'Das Haus dient als Büro. Es fungiert als Lager.').map(([, mark]) => mark), ['dient als', 'fungiert als']);
  assert.deepEqual(placesIn(german.insteadOfIs, 'Das stellt für alle ein Problem dar.', 'Es verfügt über Strom.').map(([, mark]) => mark), ['stellt für alle ein Problem dar', 'verfügt über']);
  assert.deepEqual(placesIn(german.insteadOfIs, 'Sie stellt den Stuhl hin. Er dient als Koch.'), []);
});

test('humanizer-de 13: five bold parts in a note', () => {
  const bold = (...counts) => counts.map((n, i) => ({ id: `b${i}`, type: 'text', level: 0, depth: 0, text: 'Ziel und Plan und Team', bold: [[0, 4], [9, 13], [18, 22], [0, 0]].slice(0, n) }));
  assert.deepEqual(places(german.manyBold, bold(0, 3, 2)), [['b1', 'Ziel']], 'one finding for the note');
  assert.deepEqual(places(german.manyBold, bold(2, 2, 0)), []);
  assert.deepEqual(places(german.manyBold, bold(4, 1, 0)), [], 'an empty part does not count');
});

test('humanizer-de 16: many dashes in one line, or three in each of four lines', () => {
  const found = (...texts) => placesIn(german.dashCluster, ...texts).map(([id]) => id);
  const three = 'Der Plan – neu – gilt - ab Mai.';
  assert.deepEqual(found('Eins.', 'Der Plan – neu – gilt – ab Mai – für alle – sofort.'), ['l1']);
  assert.deepEqual(found(`Der Plan – neu – gilt – ab Mai – für alle – sofort.${' Er gilt nun auch.'.repeat(90)}`), [], 'below 15 for 1,000 words');
  assert.deepEqual(found(three, three, 'Ja.', three, three), ['l0', 'l1', 'l3', 'l4']);
  assert.deepEqual(found(three, three, three), []);
  assert.deepEqual(found('Von 1 – 2, 3–4, 5 - 6, 7–8 und 9 – 10 bis „a – b – c – d – e – f“.', '# A – b – c – d – e – f'), [], 'no numbers, quotations and headings');
});

test('humanizer-de 22: the address of a search', () => {
  const found = inLine(german.searchAddress);
  assert.deepEqual(found('Quelle: https://duckduckgo.com/?q=hafen (neu).'), ['https://duckduckgo.com/?q=hafen']);
  assert.deepEqual(found('Siehe www.google.de/search?hl=de&q=hafen+stadt.'), ['www.google.de/search?hl=de&q=hafen+stadt']);
  assert.deepEqual(found('Siehe https://www.google.com/maps und https://example.com/?q=hafen.'), []);
});

test('humanizer-de 29: the last line stops in the middle of a sentence', () => {
  const found = (...texts) => placesIn(german.cutOff, ...texts);
  assert.deepEqual(found('Eins.', 'Die Gründung der Stadt war', ''), [['l1', 'war']]);
  for (const texts of [['Die Gründung der Stadt war', 'Ende.'], ['Die Stadt ist alt.'], ['Er sagte: „Die Stadt ist alt.“'], ['Die alte Stadt'], ['# Die Gründung der Stadt war'], ['Die Gründung der Stadt war', null],
    ['Die Quelle steht auf <seg/>'], ['Das Bild der Stadt (2024)'], []]) assert.deepEqual(found(...texts), [], texts.join('/'));
});

test('humanizer-de 50: a list with and without full stops', () => {
  const found = (...items) => places(german.mixedListEnd, list('ulist', ...items));
  assert.deepEqual(found('Obst.', 'Brot', 'Käse.'), [['i0', 'Obst']]);
  assert.deepEqual(found('Obst.', 'Brot'), [], 'two items');
  assert.deepEqual(found('Obst.', 'Brot.', 'Käse.'), []);
  assert.deepEqual(found('Obst', 'Brot?', 'Käse usw.'), [], 'other marks and "usw." do not count');
  assert.deepEqual(found('Obst', ['Apfel.', 1], ['Birne.', 1], ['Kirsche.', 1], 'Brot', 'Käse'), [], 'each level is a list');
  assert.deepEqual(found('Obst', ['Apfel.', 1], ['Birne.', 1], 'Brot', ['Weiß', 1], ['Schwarz', 1]), [], 'a list below another item is another one');
  assert.deepEqual(places(german.mixedListEnd, [...list('ulist', 'Obst.', 'Brot.'), ...note('Text'), ...list('ulist', 'Käse')]), []);
});

test('humanizer-de 57: a heading that skips a level, and a divider before a heading', () => {
  const found = (...texts) => placesIn(german.headingSteps, ...texts);
  assert.deepEqual(found('# Installation', '### Voraussetzungen', 'Text.'), [['l1', 'Voraussetzungen']]);
  assert.deepEqual(found('Text.', '---', '', '## Ziel', 'Text.', '***', 'Text.'), [['l1', '---']]);
  assert.deepEqual(found('### Eins', '# Zwei', '## Drei', '## Vier', '# Fünf'), [], 'the first heading can have any level');
});

test('humanizer-de 54: two headings with a colon', () => {
  const found = (...texts) => placesIn(german.colonHeadings, ...texts).map(([id]) => id);
  assert.deepEqual(found('# Archive: die zweite Zeitbombe', 'Text.', '### Daten: der neue Hafen'), ['l0', 'l2']);
  assert.deepEqual(found('# Archive: die zweite Zeitbombe', '# Start um 10:30', '# Ziele:', '#### Daten: der Hafen', 'Rat: Lies es.'), []);
});

test('humanizer-de 61: four paragraphs with almost the same number of sentences', () => {
  const found = (...texts) => placesIn(german.evenParagraphs, ...texts);
  const two = 'Es regnet. Es stürmt.';
  assert.deepEqual(found('# Wetter', two, two, '', two, `${two} ${two}`), [['l1', 'Es']]);
  assert.deepEqual(found(two, two, two), []);
  assert.deepEqual(found(two, two, two, `${two} ${two} Es taut.`), []);
  assert.deepEqual(found(two, two, two, two, 'Es taut.'), [], 'lines of one sentence are normal in a note');
});

test('humanizer-de 55: sentences of the same length, with the subject first, or with the same start', () => {
  const found = (...texts) => placesIn(german.rhythm, ...texts);
  const even = 'Das Team las den Bericht. Die Chefin prüfte alle Zahlen. Der Rat wählte einen Termin. Die Firma baute ein Lager. Das Amt gab die Erlaubnis. Der Bus fuhr zum Hafen. Die Stadt zahlte die Miete. Der Verein bekam neue Räume.';
  assert.deepEqual(found('# Wetter', even), [['l1', 'Das']]);
  assert.deepEqual(found(even.replace(/ [^.]*\.$/, '')), [], 'seven sentences');
  // Lengths 3 and 9: a variation of 0.5.
  const [short, long] = ['Team las lange.', 'Rat wählte nach der Pause einen neuen Termin aus.'];
  const eight = (first, second) => Array.from({ length: 4 }, (_, i) => `${first[i]} ${short} ${second[i]} ${long}`).join(' ');
  const [subject, other] = [['Das', 'Ihr', 'Kein', 'Unser'], ['Der', 'Ein', 'Dieser', 'Jener']];
  assert.deepEqual(found(eight(subject, other)), [['l0', 'Das']]);
  assert.deepEqual(found(eight(subject, ['Dort', 'Gestern', 'Danach', 'Damals'])), [], 'half of them start with another word');
  assert.deepEqual(found('Der Hafen ist alt. Der Hafen ist groß. Er wächst. Der Hafen ist neu.'), [['l0', 'Der'], ['l0', 'Der']]);
  assert.deepEqual(found('Der Hafen ist alt. Der Hafen ist groß. Er wächst. Sie auch. Der Hafen ist neu.'), [], 'only one is near');
  assert.deepEqual(placesIn(german.rhythm, '# Der Hafen', '# Der Hafen', '# Der Hafen'), [], 'headings are no sentences');
});

test('humanizer-de 43: the other invisible characters, but not those of a flag or an emoji', () => {
  const found = inLine(slop.artifacts);
  const tags = (text) => String.fromCodePoint(...[...text].map((c) => 0xE0000 + c.codePointAt(0)));
  assert.deepEqual(found('Der Ha\u2063fen ist alt.'), ['Ha\u2063fen']);
  assert.deepEqual(found(`Der Hafen${tags('abc')} ist alt.`), [`Hafen${tags('abc')}`]);
  assert.deepEqual(found('Der Ha\uFE0Ffen ist alt.'), ['Ha\uFE0Ffen']);
  assert.deepEqual(found(`\u{1F3F4}${tags('gbsct')}\u{E007F} und \u2764\uFE0F und 1\uFE0F\u20E3 und 10\u00A0Euro`), []);
});

// slopless ships no tests. These cases come from its messages, its lists and its numbers.

test('slopless em-dashes: each dash without spaces', () => {
  const found = marks(slopless.emDashes, 'en');
  assert.deepEqual(found('We won—at last—and left.'), [[6, '—'], [14, '—']]);
  for (const text of ['We won — at last.', 'We won –at last.', '— a list']) assert.deepEqual(found(text), [], text);
});

test('slopless exclamation-density: two marks in a line', () => {
  const found = marks(slopless.exclamationDensity, 'en');
  assert.deepEqual(found('Go! Now! Fast!'), [[2, '!']]);
  assert.deepEqual(found('Go! Now.'), []);
});

test('slopless hidden-unicode-controls: the word with the character, but no emoji', () => {
  const found = inLine(slopless.hiddenCharacters);
  for (const code of [0xAD, 0x200B, 0x200C, 0x200D, 0x200E, 0x200F, 0x202A, 0x202B, 0x202C, 0x202D, 0x202E, 0x2060, 0x2066, 0x2067, 0x2068, 0x2069, 0xFEFF]) assert.deepEqual(found(`The har${String.fromCodePoint(code)}bour is old.`).length, 1, code.toString(16));
  assert.deepEqual(found('A \u{1F468}\u200D\u{1F469}\u200D\u{1F467} and 10\u00A0km.'), []);
});

test('slopless smart-quotes: one finding in each sentence with a curly mark', () => {
  const found = marks(slopless.curlyQuotes, 'en');
  assert.deepEqual(found('We say “yes” and “no”. It’s old. It is "new".'), [[7, '“'], [25, '’']]);
  assert.deepEqual(found('It\'s a "test".'), []);
});

test('slopless paragraph-length: seven sentences', () => {
  const found = inLine(slopless.paragraphSentences);
  assert.deepEqual(found('We go. '.repeat(7)), ['We']);
  assert.deepEqual(found('We go. '.repeat(6)), []);
});

test('slopless word-repetition: six uses of a word with four letters, but not "that"', () => {
  const found = marks(slopless.wordRepetition, 'en');
  assert.deepEqual(found(`A ${'harbour '.repeat(5)}Harbour.`), [[2, 'harbour']]);
  for (const word of ['harbour ', 'that ', 'the ']) assert.deepEqual(found(word.repeat(word === 'harbour ' ? 5 : 6)), [], word);
});

test('slopless sentence-case: three words with a capital in a heading of level 1 or 2', () => {
  assert.deepEqual(placesIn(slopless.sentenceCase, '# How Good Teams Work', 'How Good Teams Work'), [['l0', 'How']]);
  assert.deepEqual(placesIn(slopless.sentenceCase, '# How Good Teams work', '# The API and JSON and HTTP', '# How good teams work'), []);
  const deep = note('# How Good Teams Work').map((line) => ({ ...line, level: 3 }));
  assert.deepEqual(places(slopless.sentenceCase, deep), []);
});

test('slopless colon-dramatic: a short reveal after one of ten markers', () => {
  const found = inLine(slopless.colonReveal);
  assert.deepEqual(found('Then the lesson is clear: ship it now. We did.'), ['ship it now']);
  assert.deepEqual(found('And then it hit me: "Wait until 9 a.m. today."'), ['"Wait until 9 a.m']);
  for (const text of ['The truth is: one two three four five six.', 'The truth is: apples, pears.', 'We need this: ship it.', 'The truth is: ', 'The truth is://x']) assert.deepEqual(found(text), [], text);
});

test('slopless fake-timestamps: a clock time without a date', () => {
  const found = inLine(slopless.clockTimes);
  assert.deepEqual(found('At 3:47 AM the server fell. At 4:10pm and 5:10pm it ran.'), ['3:47 AM', '4:10pm']);
  for (const text of ['On Monday at 3:47 AM it fell.', 'Sent: 3:47 AM', 'It fell in 2024 at 3:47 AM.', 'At 15:47 it fell.', 'A ratio of 3:47 amazed us.']) assert.deepEqual(found(text), [], text);
});

test('slopless artifact-placeholders: eight texts and two citation marks, but not in double quotes', () => {
  const found = inLine(slopless.placeholders);
  for (const text of ['oai_citation', 'sandbox:/mnt/data/', 'utm_source=chatgpt.com', 'utm_source=openai', '[CITATION NEEDED]', '[insert text]', '[PLACEHOLDER]', 'Lorem ipsum', ':contentReference[oaicite:2]{index=2}', '[oaicite:3]']) assert.deepEqual(found(`We know it ${text} now.`), [text]);
  for (const text of ['The text "Lorem ipsum" is old.', 'He says “[PLACEHOLDER]”.', 'A placeholder for a citation.']) assert.deepEqual(found(text), [], text);
  assert.deepEqual(found('A 5" pipe with [PLACEHOLDER].'), ['[PLACEHOLDER]'], 'a mark without a partner');
});

test('slopless actually-overuse and quietly-overuse: two uses in the paragraphs of a note', () => {
  assert.deepEqual(placesIn(slopless.actuallyOveruse, 'It actually works.', 'Actually, no.'), [['l0', 'actually'], ['l1', 'Actually']]);
  assert.deepEqual(placesIn(slopless.actuallyOveruse, '# It actually works', 'Actually, no.'), []);
  assert.deepEqual(placesIn(slopless.quietlyOveruse, 'It quietly works.', 'They left quietly.'), [['l0', 'quietly']]);
  assert.deepEqual(placesIn(slopless.quietlyOveruse, 'It quietly works.', 'They left.'), []);
  assert.deepEqual(placesIn(slopless.quietlyOveruse, 'It quietly works quietly.', 'word '.repeat(1996)), [], 'one in 1,000 words');
});

test('slopless hedge-stacking: two of eight words in one sentence', () => {
  const found = inLine(slopless.hedgePair);
  assert.deepEqual(found('We go. It might possibly work.'), ['It']);
  assert.deepEqual(found('It might work. Perhaps not.'), []);
});

test('slopless llm-vocabulary, its density rule and simplicity: some words close together', () => {
  for (const [rule, least, words] of [[slopless.stockWords, 3, ['delve', 'vibrant', 'tapestry']], [slopless.stockWordsDensity, 4, ['holistic', 'nuanced', 'synergies', 'seamless']], [slopless.complexWords, 2, ['utilize', 'numerous']]]) {
    const found = inLine(rule);
    assert.deepEqual(found(`We ${words.join(' and ')}.`), [words[0]]);
    assert.deepEqual(found(`We ${words.slice(1).join(' and ')}.`), [], `${least - 1}`);
    const long = `${'Go '.repeat(80)}on.`;
    assert.deepEqual(found(`${long} We ${words[0]}. We ${words.slice(1).join(' and ')} now.`), [words[0]], 'in some sentences of a long line');
    assert.deepEqual(found(`We ${words[0]}. ${long} ${long} We ${words.slice(1).join(' and ')} now.`), [], 'far from each other');
  }
});

test('slopless llm-vocabulary: a sentence about the word, or about its literal field, does not count', () => {
  const found = inLine(slopless.stockWords);
  assert.deepEqual(found('Press the key. A vibrant realm.'), []);
  assert.deepEqual(found('The key is a vibrant realm.'), ['key']);
  assert.deepEqual(found('The detector finds delve and vibrant and realm.'), []);
  assert.deepEqual(found('A style guide lists delve and vibrant and realm.'), []);
  assert.deepEqual(found('The peacock boasts feathers in a vibrant realm.'), []);
});

test('slopless response-wrapper: 17 starts, 9 phrases, and the frames for ability and limits', () => {
  const found = inLine(slopless.responseWrapper);
  for (const text of ['Great question! Now we go.', 'However, feel free to ask.', 'We can go. Let’s break this down.', 'This is not an exhaustive list.', 'Ask me: is there anything else I can help with?', 'I can offer some general suggestions.',
    'I cannot provide real-time information.', 'I don\'t have medical expertise.', 'But I can\'t give personalized advice.', 'I do not have the ability to provide a diagnosis.', 'I cannot diagnose this.']) assert.equal(found(text).length, 1, text);
  for (const text of ['A great question helps.', 'Feel free to asking.', 'I can offer a room.', 'I cannot provide a boat.', 'He says "great question" often.', 'We cannot provide information.']) assert.deepEqual(found(text), [], text);
});

test('slopless summative-closer: a sentence with one of 37 starts, but not with a reason or a number', () => {
  const found = inLine(slopless.summativeCloser);
  assert.deepEqual(found('We won. Ultimately, in conclusion, it works. And that’s what makes it good.'), ['Ultimately', 'And']);
  for (const text of ['At the end of the day, we go.', 'The takeaway here is hope.', 'When all is said and done, we go.', 'What it all comes down to is hope.']) assert.equal(found(text).length, 1, text);
  for (const text of ['In summary, it fell because of rain.', 'In summary: it fell.', 'All in all, 3 fell.', 'In short, it works.', 'The point is where we go: north.']) assert.deepEqual(found(text), [], text);
});

test('slopless formulaic-challenges: a concession, and a recovery in one of the next four sentences', () => {
  const found = inLine(slopless.formulaicChallenge);
  const challenge = 'Despite its growth, the city faces several challenges.';
  assert.deepEqual(found(`It is old. ${challenge} It waits. Looking ahead, continued investment helps.`), ['Despite']);
  assert.deepEqual(found('Although its success is not without its challenges, it stays. Nevertheless, the future is open.'), ['Although']);
  for (const text of [challenge, `${challenge} ${'It waits. '.repeat(4)}Looking ahead, continued investment helps.`, 'Despite its growth, the city faces 3 significant challenges. Yet the future is open.', 'Despite rain, the city faces several challenges. Yet the future is open.']) assert.deepEqual(found(text), [], text);
});

test('slopless false-question: the last sentence of a section', () => {
  const found = (...texts) => placesIn(slopless.falseQuestion, ...texts);
  assert.deepEqual(found('We go. Isn’t that the whole point?', '# Next', 'Are those not our goals?', ''), [['l0', 'Isn’t'], ['l2', 'Are']]);
  assert.deepEqual(found('And isn\'t that what we all want?'), [['l0', 'And']]);
  assert.deepEqual(found('Isn\'t that the point? The report answers it.'), []);
  assert.deepEqual(found('Isn\'t that the point?', 'The report answers it.'), []);
  assert.deepEqual(found('Is that the point?', '# Isn\'t that the point?'), []);
});

test('slopless affirmation-closers: a closer at the end of a section, or a formula anywhere', () => {
  const found = (...texts) => placesIn(slopless.affirmationClosers, ...texts);
  assert.deepEqual(found('We go, and that\'s the key.', '# Next', 'Rest: that’s what matters.'), [['l0', 'We'], ['l2', 'Rest']]);
  assert.deepEqual(found('That\'s the real shift. We go on.', 'That is the good stuff!', 'We go.'), [['l0', 'That\'s'], ['l1', 'That']]);
  for (const text of ['We rest: that\'s what matters. We go.', 'That\'s the point where the road ends today.', 'That\'s the monkey. We go.']) assert.deepEqual(found(text), [], text);
});

test('slopless boilerplate-conclusion: most frames only in the last three sentences of a note', () => {
  const found = (...texts) => placesIn(slopless.boilerplateConclusion, ...texts).map(([id]) => id);
  for (const text of ['Ultimately, this is the point of it.', 'The real lesson is patience.', 'The most important step comes now.', 'Decades of research support us.', 'Rest is not a luxury.']) {
    assert.deepEqual(found('We go.', text, 'One.', 'Two.'), ['l1'], text);
    assert.deepEqual(found(text, 'One. Two.', 'Three.'), [], text);
  }
  assert.deepEqual(found('The practical response is plain.', 'The basic rule is simple.', 'That is the whole trick.', 'One.', 'Two.', 'Three.'), ['l0', 'l1', 'l2']);
  assert.deepEqual(found('The core fact stands in the database.', 'The basic rule is simple to read.', 'The answer is 42.'), [], 'concrete details');
});

test('slopless blame-reframe: a blame noun, a cause and a growth noun', () => {
  const found = inLine(slopless.blameReframe);
  assert.deepEqual(found('We go. But this habit comes from steady practice, not shame.'), ['But']);
  assert.deepEqual(found('See errors as learning instead of guilt.'), ['See']);
  for (const text of ['This comes from practice.', 'This comes from rain, not shame.', 'All of the many old habits here come from practice, not shame.', 'See errors as rain instead of guilt.']) assert.deepEqual(found(text), [], text);
});

test('slopless contrastive-aphorism: slogans in one sentence', () => {
  const found = (text) => placesIn(slopless.contrastiveAphorism, text).length;
  for (const text of ['Better tools create better teams.', 'And it changes everything.', 'The habit is the part that sticks.', 'This is the part most people miss.', 'Bring a plan, not a vibe.', 'I would expect a queue, not a buffet.', 'Kids get reps in daily, not revelations.', 'Mostly by treating rules like tools, not virtues.',
    'Watch for the pattern, not one bad day.', 'Treat this habit like a design problem, not a people problem.', 'The answer is not speed but patience.', 'Good work is less about speed than care.', 'Strategy is not talk; it is shared discipline.']) assert.equal(found(text), 1, text);
  for (const text of ['Better tools cost more.', 'Bring a plan, not a boat.', 'The answer is not the speed but the patience.', 'The boat is not old but new.', 'The parser fix is not speed but patience.', 'Good work is about care.']) assert.equal(found(text), 0, text);
});

test('slopless contrastive-aphorism: slogans in two sentences', () => {
  const found = (...texts) => placesIn(slopless.contrastiveAphorism, ...texts);
  for (const text of ['One hour is enough for this. One hour is the curriculum.', 'It is less talk. It is more rest.', 'The report gives you numbers. The plan gives you hope.', 'The test gets one hour. The plan gets another day.', 'The plan is good. The report is late.', 'The data shows growth. It tells us little.', 'The surveys show growth. They do not settle the case.']) {
    assert.deepEqual(found(text), [['l0', text.match(/^\w+/)[0]]], text);
  }
  for (const text of ['It is less talk. It is rest.', 'The boat gives you wind. The sail gives you hope.', 'The boat is good. The car is late.', 'The surveys show growth. It tells us little.', 'The data shows growth. It does not settle it because it rains.', 'The boat shows growth. It tells us little.']) assert.deepEqual(found(text), [], text);
  assert.deepEqual(found('The data shows growth.', 'It tells us little.'), [['l0', 'The']], 'evidence and its limit can stand in two lines');
  assert.deepEqual(found('It is less talk.', 'It is more rest.'), []);
});

const negation = (...texts) => placesIn(slopless.negationReframe, ...texts);

test('slopless negation-reframe: in one sentence', () => {
  for (const text of ['It is not a failure, it is a signal.', 'It\'s not broken; it\'s a bridge.', 'Not because of growth, but because of care.', 'This is not just talk and it is work.', 'She didn\'t wait.', 'This is progress, not perfection.', 'We pay for problems we see, not problems we count.',
    'We want not a failure, but a signal.', 'The page was not selected — it was never selected.']) assert.deepEqual(negation(`We go. ${text}`).length, 1, text);
  for (const text of ['It is not only old but a signal.', 'It is a boat, not a car.', 'It is not old.', 'It did not work because the point moved.', 'The code comment is not a signal, but noise.', 'The server is red, not a signal.', 'We didn\'t wait for them today.']) assert.deepEqual(negation(text), [], text);
});

test('slopless negation-reframe: in two or three sentences', () => {
  for (const text of ['The goal is not speed. The goal is care.', 'The goal isn’t speed. It’s care.', 'We are not late. Rather, we chose this.', 'This does not mean rest. It means work.', 'Teams don\'t need speed. They need care.', 'Rules don\'t help. Rules helped.', 'It does not sing. It does, however, dance.',
    'This won\'t fix the past. It shows the way.', 'The plan was no longer a guess. It moved on.', 'The agent is not browsing. It never reached the page.', 'Not a tool. It is a friend.', 'The team did not argue. They walked home.', 'The board did not vote. It set the policy.', 'Not because it is old. Because it is ours.',
    'The problem is not money. Time is.', 'It is not just a tool. It changes us.',
    'Search used to be retrieval. Now it is recommendation.', 'Nobody reads the page anymore. Agents read the page.', 'Skip the metadata, and the system does not fail loudly. It never enters the results.', 'The page never says so. It was never compared and never selected.', 'The page never says so. Silence. It was never compared and never selected.']) {
    assert.deepEqual(negation(text), [['l0', text.match(/^\w+/)[0]]], text);
  }
  for (const text of ['The goal is speed. The goal is care.', 'The goal is not speed. We go.', 'The team did not argue because it rained. They walked home.', 'The valve is not intended for steam in 3 of our plants. It is owned by the harbour in 2 of them.', 'Search used to be heavy. Now it is light.', 'Nobody reads the page anymore. Agents buy the boat.',
    'The plan did not change. The boat left', 'It does not sing. It does, however, dance 3 times.', 'She doesn\'t just sing. She just fell.']) assert.deepEqual(negation(text), [], text);
});

test('slopless negation-reframe: in several lines', () => {
  assert.deepEqual(negation('The question is not:', 'Can we go?', 'The question is:', 'Do we go?'), [['l0', 'The']]);
  assert.deepEqual(negation('But this is not just:', 'One', 'Two', 'Three', 'It is:'), [['l0', 'But']]);
  assert.deepEqual(negation('This is not:', 'One', 'Two', 'Three', 'Four', 'It is:'), [], 'the fifth line');
  assert.deepEqual(negation('The rule does not make us slow.', 'It means that we think.'), [['l0', 'The']]);
  assert.deepEqual(negation('The rule does not make us slow.', 'We think.'), []);
  assert.deepEqual(negation('# It is not a failure, it is a signal'), [], 'a heading alone');
});

test('slopless generic-signposting: a role and a component side by side', () => {
  const found = inLine(slopless.componentAssignment);
  for (const text of ['We go. The writer is the editor. The input is the draft.', 'The agent is the author; the source is research.', 'The output is a report, the model is the writer.']) assert.equal(found(text).length, 1, text);
  for (const text of ['The writer is the editor. The boat is old.', 'The writer is the editor.', 'The model is the agent. The input is a tensor.', 'The model is the writer. The input is a json file.', 'The writer is the editor. The input is a draft from the team.', 'The writer is the editor (2). The input is the draft.']) assert.deepEqual(found(text), [], text);
});

/** For each rule: a text with a finding, the marks of this text, and texts without a finding. */
const SECOND_HALF = {
  authorityPadding: ['We go. The research clearly shows a gain in trust.', ['The'], ['The research shows a gain in rain.', 'The evidence is clear on pricing.', 'We read the research.']],
  uncitedAuthority: ['We go. Many recent studies show that tea helps.', ['Many'], ['Studies show that 40 people sleep.', 'Studies show that.', 'Studies show that tea helps (Smith et al.).', 'Studies show that tea helps, says the CDC.', 'Studies show that tea helps, see [link](https://a.example/b).', 'Our studies show that tea helps.']],
  softeningLanguage: ['We go. This may usually work.', ['This'], ['This may work.', 'This usually works.', 'In some cases it works.', 'The word "may" is usually short.']],
  universalizingClaims: ['We go. Everyone wants a quiet room.', ['Everyone'], ['Everyone in the room at the lake here wants tea.', 'Does everyone want a room?', 'Everyone wants 2 rooms.', 'The team wants a room.']],
  boilerplateFraming: ['We go. When it comes to tea, we wait.', ['When'], ['It comes to tea when we wait.', 'One reason was rain.', 'I keep coming back to Rome.', 'I keep coming back to this because it rains.', 'The fact is old.']],
  formalTransitionDensity: ['However, we go. Moreover, we wait. Thus, we sleep.', ['However'], ['However, we go. Moreover, we wait. We sleep.', 'We go, however. We wait, moreover. We sleep, thus.']],
  lessonFraming: ['We go. The main lesson here is simple.', ['The'], ['The main lesson here is simple because we wait.', 'The main lesson is in the cache and simple.', 'The lesson was about rain.', 'The lesson is simple in 3 steps.']],
  observerGuidance: ['We go. That is where most teams get stuck.', ['That'], ['That is where the boat sleeps.', 'Teams get stuck where that is.', 'That is where most teams get the token.']],
  emptyEmphasis: ['We go. That last part really matters.', ['That'], ['That last part really matters to us.', 'That boat matters.', 'That is rain.']],
  repeatedSentenceStarts: ['The boat is old. The boat is red. We wait. The boat is wet.', ['The'], ['The boat is old. The boat is red. We wait. The boat sinks.', 'The boat is old. The boat is red.']],
  tripleSentenceRepeat: ['We go. Water falls. Water runs. Water stops.', ['Water'], ['We go. We run. We stop.', 'Water falls. Water runs. Rain stops.', 'Step one. Step two. Step six.', 'The answer is rain. The goal is sun.', 'Tea can still help. Rain can still fall. Sun may still shine.']],
  tripleWordRepeat: ['We go. The platform is bold, clear, and simple.', ['is'], ['The platform is bold, red, and simple.', 'The boat is bold, clear, and simple.', 'The platform is bold, clear, simple.', 'The platform is old, bold, clear, and simple.']],
  bodyActionDensity: ['She stepped in. He turned. They sat up.', ['stepped'], ['She stepped in. He turned. They slept.', 'She stepped in. He turned to her hand.']],
  emotionTelling: ['We go. Anna was very sad about it.', ['Anna'], ['Anna was very tall.', 'Something was sad.', 'Anna was sad, so she left.', 'The sad woman left.', '"Anna was sad."', 'Anna was sad 3 times.']],
  emptyBeat: ['We go. She paused for a moment.', ['She'], ['She paused for a moment because it rained.', 'The boat paused for a week.', 'It rained for a moment.']],
  lowInformationBeatDensity: ['He blinked. She looked at the floor. Her stomach was empty.', ['blinked'], ['He blinked. She looked at the floor.', 'He blinked. She looked at the floor. Her stomach was empty. The nurse left.']],
  perceptionVerbDensity: ['She watched him. He stared back. They glanced away.', ['watched'], ['She watched him.', 'She looked for him. He looked up. They looked into it.']],
  superficialAnalysis: ['The bridge opened in May, highlighting its lasting impact on the region.', ['highlighting its lasting impact on the region'], ['The bridge opened in May, highlighting its red paint.', 'We like highlighting the lasting impact.', 'The bridge opened, and it reflects light.', 'The bridge opened and reflects its lasting impact in 1990.']],
  semanticThinness: ['We go. The event marks a significant milestone.', ['The'], ['Figure 2 reflects a wider debate.', 'The event marks a street.', '"It marks a significant milestone" is a quote.']],
  fragmentStacking: ['We go. No tea. No rain.', ['No'], ['No tea. We wait.', 'We go. We wait. We sleep.', 'The boat drives home. The boat stops here. The boat sinks fast.']],
};

test('slopless, second half: a finding and texts without one for each rule for lines', () => {
  for (const [rule, [text, found, clean]] of Object.entries(SECOND_HALF)) {
    assert.deepEqual(inLine(slopless[rule])(text), found, `${rule}: ${text}`);
    for (const other of clean) assert.deepEqual(inLine(slopless[rule])(other), [], `${rule}: ${other}`);
  }
});

const hits = (rule, ...texts) => { for (const text of texts) assert.equal(inLine(slopless[rule])(text).length, 1, `${rule}: ${text}`); };

test('slopless: the other forms of authority and broad claims', () => {
  hits('authorityPadding', 'The evidence is clear.', "But Mary's work is famous for a reason.", 'Researchers keep finding this in teams.', 'The strongest recent evidence points north.');
  hits('uncitedAuthority', 'However, it is well known that tea helps.', 'The science is clear on tea.', "It's no secret that tea helps.");
  hits('softeningLanguage', 'It is believed that some people sleep.', 'Results vary from person to person and might change.', 'Generally, many parents wait here.');
  hits('universalizingClaims', 'Many of the best ideas in life come from failure.', 'Most people keep asking.', 'For most parents, we know rain.', 'In the end, every customer needs tea.', 'None of us really knows.');
  hits('boilerplateFraming', 'The following sections will explore tea.', 'There are certain types of tea.', 'Common reasons include rain.', 'One reason is rain.', "Here's the thing: it rains.", 'The reality is that it rains.', 'To be brutally honest, it rains.', 'On some days, I keep coming back to tea.');
});

test('slopless: the other forms of empty lines', () => {
  hits('observerGuidance', 'You can see it everywhere now.', 'Watch how it goes.', 'And this is where the real magic happens.');
  hits('lessonFraming', 'The lesson here is patience.', 'So the takeaway is not complicated.');
  hits('emptyEmphasis', 'And this one change helped a lot.', 'That is telling us something.', 'This is discipline.', 'That is how the cycle weakens.', 'What helps is not brilliant.', 'This is still real change.');
  hits('superficialAnalysis', 'The bridge opened in May and reflects a growing culture.', 'It opened; underscoring its importance.');
  hits('emptyBeat', 'She stood near him.', 'They kept pace with him.', 'He ran, his ears flattened.');
  hits('emotionTelling', "And she's so happy.", 'He felt a little ashamed again.');
  hits('tripleWordRepeat', 'The team builds trust, clarity, and growth.', 'Our strategy drives growth, builds trust, and shapes culture.');
  hits('tripleSentenceRepeat', 'What matters is rain. What matters is sun.', 'Tea can still help. Rain can still fall. Sun can still shine.');
});

test('slopless: a cluster of words needs its number of hits in a short span', () => {
  const far = `We go ${'and go '.repeat(60)}home. `;
  assert.deepEqual(inLine(slopless.perceptionVerbDensity)(`${far}She watched him. He stared back.`), ['watched'], 'two in some sentences');
  assert.deepEqual(inLine(slopless.perceptionVerbDensity)(`She watched him. ${far}He stared back. We go.`), []);
  assert.deepEqual(inLine(slopless.bodyActionDensity)('His jaw tightened. Her hands shook. He took a deep breath.'), ['jaw'], 'the body');
  assert.deepEqual(inLine(slopless.bodyActionDensity)('His tail flicked. She stepped in. He turned.'), [], 'one phrase is no movement too');
  assert.deepEqual(inLine(slopless.formalTransitionDensity)(`However, ${far}Moreover, we wait. Thus, we sleep.`), []);
  assert.deepEqual(inLine(slopless.repeatedSentenceStarts)(`${far}${'We wait here. '.repeat(3)}`), ['We'], 'after a long sentence');
});

test('slopless semantic-thinness: templates, and what excuses a sentence', () => {
  hits('semanticThinness', 'The gate stands as a lasting symbol of hope.', 'It remains a focal point for us.', 'The club is deeply rooted in tradition.', 'The answer for most of us is boring.', 'Everything got harder.', 'But everything got harder.', 'The deal sets the stage for a new era.');
  for (const text of ['Everything got harder because it rained.', 'Everything got harder in the parser.', 'Everything got harder at a.example.', 'Everything got harder and we left.', 'The answer for the last 3 days is boring.']) assert.deepEqual(inLine(slopless.semanticThinness)(text), [], text);
});

test('slopless semantic-thinness: a sentence of each template is found', () => {
  const excused = /\b(?:raw|service|signal|source|when|which)\b/;
  let count = 0;
  for (const { templates, slots } of Object.values(THIN)) for (const template of templates.replaceAll('\n', '').split('|')) {
    const [, own, text] = template.match(/^(?:(\w+): )?(.*)$/);
    const words = text.split(' ').map((part) => (part.startsWith('{') ? slots[part.slice(1, -1)].replaceAll('\n', '').split('|').at(-1) : part));
    const sentence = `${words.join(' ')}${own === 'connector' ? ' and we go' : ''}.`;
    if (excused.test(sentence)) continue;
    count++;
    assert.equal(slopless.semanticThinness(sentence, FIRST, 'en').length, 1, sentence);
  }
  assert.ok(count > 200, String(count));
});

test('slopless fragment-stacking: fragments, a last sentence, and a sentence that goes on', () => {
  hits('fragmentStacking', 'Too loud. Too late. Too bright.', 'Old bread. Cold tea. Then a long walk home.', 'She crossed the room. Slowly now. Past the red door.');
  for (const text of ['Old bread. Cold tea.', 'She crossed the room. Slowly now.', 'She crossed the room. We waited here. Past the door.', 'Old bread! We have tea. Cold tea.', 'Open the door. Close the window. Leave the house.', 'Red patch. Blue patch. Small patch.']) assert.deepEqual(inLine(slopless.fragmentStacking)(text), [], text);
});

test('slopless llm-openers: the first sentence of each section', () => {
  const found = (...texts) => placesIn(slopless.llmOpeners, ...texts);
  assert.deepEqual(found("In today's digital age, we wait.", '# A', 'I used to think it was rain, but it was sun.', '# B', 'I used to read like a normal person.'), [['l0', 'In'], ['l2', 'I'], ['l4', 'I']]);
  assert.deepEqual(found("We go. In today's digital age, we wait.", "In today's digital age, we wait.", '# A', 'I used to think the parser was wrong.', '# B', 'I used to think of rain.'), []);
});

test('slopless significance-density: three signposts, and three in 1,000 words', () => {
  const texts = ['We go. Notably, it rains.', "It's worth noting that we wait.", 'It is important to note the sun.'];
  assert.deepEqual(placesIn(slopless.significanceDensity, ...texts), [['l0', 'Notably']]);
  for (const other of [texts.slice(1), [...texts, 'rain '.repeat(1000)]]) assert.deepEqual(placesIn(slopless.significanceDensity, ...other), []);
});

test('slopless demonstrative-emphasis: three short lines of emphasis in a note', () => {
  const found = (...texts) => placesIn(slopless.demonstrativeEmphasis, ...texts).map(([id]) => id);
  assert.deepEqual(found('That is why we wait.', 'We go.', 'This looks good.', 'But that is hard work.', 'The point is the rain.', 'That part is not red.', 'This part matters.'), ['l0', 'l2', 'l3', 'l4', 'l5', 'l6']);
  assert.deepEqual(found('That is why we wait.', 'This looks good.'), [], 'two are fine');
  assert.deepEqual(found('That is a boat.', 'This looks good in the cache.', 'The boat is red.', 'The boat in May is the Anna.', 'That is why we wait for the long rain to end at the old gate.', 'This works.'), []);
});

test('slopless repeated-predicate-end: three near sentences with the same end', () => {
  const found = (...texts) => placesIn(slopless.repeatedPredicateEnd, ...texts);
  assert.deepEqual(found('Rain is enough. We go.', 'Sun is enough.', 'Tea is enough.'), [['l0', 'is enough']]);
  for (const texts of [['Rain is enough.', 'Sun is enough.', 'Tea helps.'], ['This rule matters.', 'That test matters.', 'The dose matters.'], ['Rain matters.', 'rain '.repeat(90), 'Sun matters.', 'Tea matters.']]) assert.deepEqual(found(...texts), []);
});

test('slopless: the lists of terms are empty at first, and one finding names what a note lacks', () => {
  const lines = note('# Tea', 'We drink milk and Green Tea.', 'We go.');
  const run = (rule, limits) => rule(lines, { ...FIRST, ...limits }, 'en');
  assert.deepEqual([run(slopless.requiredTerms), run(slopless.recommendedTerms)], [[], []]);
  assert.deepEqual(run(slopless.requiredTerms, { requiredTerms: ['tea', 'green tea', 'MILK', '!'] }), []);
  const [missing, ...more] = run(slopless.requiredTerms, { requiredTerms: ['milk', 'coffee', 'milk tea'] });
  assert.deepEqual([missing.id, missing.offset, missing.length, more], ['l0', 0, 3, []]);
  assert.match(missing.message, /"coffee", "milk tea"/);
  const recommended = (count) => run(slopless.recommendedTerms, { recommendedTerms: ['milk', 'coffee'], recommendedCount: count }).map((f) => f.message);
  assert.deepEqual([recommended(0), recommended(1)], [[], []]);
  assert.match(recommended(2)[0], /1 .*2/);
});

test('unmatched pair: a mark of inches opens no pair', () => {
  assert.deepEqual(marks(unmatchedPair, 'de')('Ein 27" Monitor steht hier.'), []);
});

test('unmatched pair: a quotation mark after a mark of the sentence closes, one after a colon opens', () => {
  const pair = marks(unmatchedPair, 'en');
  for (const text of ['He left," she said.', 'Go.", then', 'Go!" he said.', 'Why?" he asked.', 'So;" then', 'So…" then', '(a)" then']) assert.deepEqual(pair(text), [], text);
  assert.deepEqual(pair('Label:"unfinished'), [[6, '"']]);
});

test('slopless terms: a term with signs in an address or a quotation counts as present', () => {
  const run = (text, term) => slopless.requiredTerms(note(text), { ...FIRST, requiredTerms: [term] }, 'en').length;
  for (const [text, term] of [['A well‑known fact.', 'well-known'], ['A well-known fact.', 'well‑known']]) assert.equal(run(text, term), 0, 'a non-breaking hyphen');
  for (const [text, term] of [['We use Node.js here.', 'Node.js'], ['See example.com today.', 'example.com'], ['It is in src/old/api now.', 'src/old/api'], ['Der „Wert“ zählt.', 'Wert'], ['We drink green-tea.', 'green tea']]) assert.equal(run(text, term), 0, term);
  assert.equal(run('We use Node.js here.', 'Node js'), 1);
});

test('a note that is longer than the rules read: no finding about its end or about what it lacks', () => {
  // 22 lines of 4,500 characters are 99,000, and a line of 10,000 more is after the cut.
  const filler = (n) => Array(n).fill('word '.repeat(900));
  const rest = 'word '.repeat(2000);
  const two = 'Es regnet. Es stürmt.';
  assert.deepEqual(placesIn(german.cutOff, ...filler(21), 'Die Gründung der Stadt war', rest, 'Ende.'), []);
  assert.deepEqual(placesIn(slopless.falseQuestion, ...filler(22), 'Isn’t that the whole point?', rest), []);
  assert.deepEqual(placesIn(slopless.affirmationClosers, ...filler(22), 'We go, and that’s the key.', rest), []);
  assert.equal(placesIn(slopless.falseQuestion, ...filler(22), 'Isn’t that the whole point?', `# ${rest}`).length, 1, 'a heading after the cut ends the section');
  assert.deepEqual(placesIn(slopless.boilerplateConclusion, ...filler(22), 'Ultimately, this is the point of it.', rest), []);
  assert.deepEqual(placesIn(german.evenParagraphs, two, two, two, two, `# ${'word '.repeat(20000)}`, 'Es taut.'), []);
  const items = (n) => list('ulist', ...Array(n).fill(`So ${'gut '.repeat(4899)}`));
  assert.deepEqual(places(slop.evenList, items(8), 'de'), []);
  assert.equal(places(slop.evenList, [...list('ulist', 'So gut', 'So gut', 'So gut'), ...note(...filler(22), rest)], 'de').length, 1, 'a list before the cut');
  const lacks = (...texts) => slopless.requiredTerms(note(...texts), { ...FIRST, requiredTerms: ['milk'] }, 'en').length;
  assert.equal(lacks(...filler(22), rest, 'milk'), 0);
  assert.equal(slopless.requiredTerms([...note('We go.'), { ...note('')[0], id: 'n', text: null, skipped: true }], { ...FIRST, requiredTerms: ['milk'] }, 'en').length, 0, 'a line that was too long to read');
  assert.equal(lacks('We go.', null), 1, 'an image has no prose');
  assert.equal(slopless.requiredTerms([...note('We go.'), { ...note('')[0], id: 'c', text: null }], { ...FIRST, requiredTerms: ['milk'] }, 'en').length, 1, 'a line of a code block is no skipped prose');
});
