import test from 'node:test';
import assert from 'node:assert/strict';
import { commaCount, emptySection, repeatedWord, unmatchedPair } from '../src/coderules/any.js';
import { hedges, nounStyle, passiveDe } from '../src/coderules/de.js';
import { acronyms, consistentSpacing, consistentSpelling, consistentSpellingLt, exclamationMarks, headingCapitals, headingEnd, headingWording, mixedQuotes, paragraphLength, passive, readability, readabilityNote, sentenceLength, sentenceMarks, straightQuotes } from '../src/coderules/en.js';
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
const placesIn = (rule, ...texts) => {
  const lines = note(...texts);
  return rule(lines, FIRST).map((f) => [f.id, lines.find((l) => l.id === f.id).text.slice(f.offset, f.offset + f.length)]);
};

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

/** Text without a finding of any German code rule, from the tests of text-cli. */
const PLAIN = 'Die Abteilung prüft die Anträge. Wir schicken die Antwort am Montag. Das Team meldet den Stand jede Woche. Wir rufen die Kunden an, wenn wir etwas brauchen. Danach schließen wir den Vorgang und legen die Unterlagen ab.';

test('German passive voice: the cases of text-cli', () => {
  const found = (text) => marks(passiveDe, 'de')(text).map(([, mark]) => mark);
  for (const [text, mark] of [
    ['Die Anträge werden von der Abteilung geprüft.', 'werden von der Abteilung geprüft'], ['Die Einhaltung der Fristen muss sichergestellt werden.', 'sichergestellt werden'],
    ['Der Vertrag wurde von der Kanzlei überarbeitet.', 'wurde von der Kanzlei überarbeitet'], ['Die Prüfung wird kommende Woche durchgeführt.', 'wird kommende Woche durchgeführt'],
  ]) assert.deepEqual(found(text), [mark], text);
  for (const text of ['Die Abteilung prüft die Anträge der Kunden.', 'Wir werden die Anträge morgen prüfen.', 'Der Bericht wird über die bestehenden Regelungen informieren.', PLAIN]) assert.deepEqual(found(text), [], text);
});

test('German passive voice: a clause ends at a sign, a participle counts once, and 12 words can stand between', () => {
  const found = (text) => marks(passiveDe, 'de')(text).map(([, mark]) => mark);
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
  assert.deepEqual(placesIn(nounStyle, dense).map(([, mark]) => mark), ['Durchführung von', 'Schulungen', 'Anmeldung', 'Bearbeitung', 'Prüfung'], 'at most 5');
  assert.deepEqual(placesIn(nounStyle, PLAIN), []);
  assert.deepEqual(placesIn(nounStyle, 'Die Zeitung liegt auf dem Tisch. Die Wohnung ist hell und ruhig. Meine Erfahrung mit dem Gerät ist gut. Die Gesellschaft lädt zur Feier. Das Ergebnis der Rechnung stimmt. Die Wahrheit ist einfach.'), []);
});

test('stacked hedges: the cases of text-cli', () => {
  const hedged = 'Wir könnten die Anträge prüfen, sofern die Unterlagen vorliegen würden. Das Team sollte den Bericht schreiben, damit die Leitung entscheiden könnte. Es wäre gut, wenn die Frist verlängert würde und niemand von uns darauf lange warten müsste. Der Termin dürfte am Ende auch später liegen.';
  assert.deepEqual(placesIn(hedges, hedged).map(([, mark]) => mark), ['könnten', 'würden', 'sollte', 'könnte', 'wäre'], 'at most 5');
  assert.deepEqual(placesIn(hedges, 'Wir prüfen die Anträge und schicken die Antwort. Das Team meldet den Stand jede Woche. Vielleicht könnte der Termin am Montag stattfinden. Danach schließen wir den Vorgang und legen die Unterlagen ab.'), []);
});

test('noun style and hedges: from 3 hits and 40 words in the whole note on, and both limits can change', () => {
  for (const [rule, limit, first, word] of [[nounStyle, 'nounStyle', 0.06, 'Prüfung'], [hedges, 'hedges', 0.025, 'Könnte']]) {
    // One hit per line, and each other line holds only words without a hit.
    const found = (hits, words, share) => rule(note(...Array(hits).fill(word), null, ...Array(words - hits).fill('und, <seg/>')), share === undefined ? FIRST : { ...FIRST, [limit]: share }).length;
    assert.deepEqual([found(3, 39), found(3, 40), found(2, 40), found(2, 40, 0)], [0, 3, 0, 0], limit);
    assert.deepEqual([found(6, 6 / first), found(6, 6 / first + 1)], [5, 0], `${limit}: 6 hits are reported as 5`);
    assert.deepEqual([found(6, 6 / first, first + 0.01), found(6, 6 / first + 1, first / 2)], [0, 5], limit);
  }
  const nouns = (text) => placesIn(nounStyle, `${text} ${'Wartung '.repeat(3)}${'und '.repeat(40)}`)[0][1];
  assert.deepEqual(['Kenntnisnahme von', 'Freiheit', 'Datum', 'Dung', 'vermutung', 'Wartung, von', 'Eigentümer', 'Ereignisse'].map(nouns), ['Kenntnisnahme von', 'Wartung', 'Wartung', 'Wartung', 'Wartung', 'Wartung', 'Eigentümer', 'Ereignisse']);
});
