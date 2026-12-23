import test from 'node:test';
import assert from 'node:assert/strict';
import { latin, prose, sentences, withoutLinks } from '../src/words.js';

const words = (text, language = 'en') => sentences(text, language).map((s) => s.words.map((w) => w.text));

test('a word is a run of letters, digits and marks with inner hyphens, and each other sign is one word', () => {
  assert.deepEqual(words('Größe 3x, a well-known cafe\u0301 (snake_case)!'), [['Größe', '3x', ',', 'a', 'well-known', 'cafe\u0301', '(', 'snake_case', ')', '!']]);
});

test('each word knows its place and whether a space comes before it', () => {
  assert.deepEqual(sentences('So,  go. Stop', 'en'), [
    { start: 0, words: [
      { text: 'So', key: 'So', start: 0, end: 2, space: false },
      { text: ',', key: ',', start: 2, end: 3, space: false },
      { text: 'go', key: 'go', start: 5, end: 7, space: true },
      { text: '.', key: '.', start: 7, end: 8, space: false },
    ] },
    { start: 9, words: [{ text: 'Stop', key: 'Stop', start: 9, end: 13, space: false }] },
  ]);
});

test('English contractions are two words, with a straight apostrophe in the key', () => {
  for (const mark of ["'", '’']) {
    const [{ words: found }] = sentences(`I don${mark}t, it${mark}s, we${mark}LL`, 'en');
    assert.deepEqual(found.map((w) => w.key), ['I', 'do', "n't", ',', 'it', "'s", ',', 'we', "'LL"]);
    assert.deepEqual([found[2].text, found[2].start, found[2].end], [`n${mark}t`, 4, 7]);
  }
  assert.deepEqual(words("the dogs' bed, o'clock"), [['the', 'dogs', "'", 'bed', ',', 'o', "'", 'clock']]);
});

test('other languages and undecided notes keep the parts of a contraction apart', () => {
  for (const language of ['de', null]) assert.deepEqual(words("geht's", language), [['geht', "'", 's']]);
});

test('a sentence ends at a mark, a space and a capital, a digit, or an opening quote or bracket', () => {
  assert.equal(words('One. Two! "Three?" (Four)… 5 is five.').length, 5);
  assert.equal(words('One. two, v1.2 and etc.) three').length, 1);
});

test('abbreviations, initials and German ordinals do not end a sentence', () => {
  assert.equal(words('See e.g. Berlin with Dr. Smith and J. Doe.').length, 1);
  assert.equal(words('Am 3. Mai kam z. B. Anna.', 'de').length, 1);
  assert.equal(words('We have 3. Then we go.').length, 2);
  // A note without a language uses the abbreviations of both.
  assert.equal(words('Am 3. Mai kam Mrs. Doe.', null).length, 1);
});

test('the mark for a link is one word', () => {
  assert.deepEqual(words('See <seg/>, or a<b'), [['See', '<seg/>', ',', 'or', 'a', '<', 'b']]);
});

test('an address or a path is one word, without the mark of the sentence at its end', () => {
  assert.deepEqual(sentences('Is it src/a.js? Yes', 'en')[0].words.slice(2), [
    { text: 'src/a.js', key: 'src/a.js', start: 6, end: 14, space: true, address: true },
    { text: '?', key: '?', start: 14, end: 15, space: false },
  ]);
  assert.deepEqual(words("(https://example.com/a_(b)), example.com's **a.js** node.js."), [['(', 'https://example.com/a_(b)', ')', ',', 'example.com', "'s", '*', '*', 'a.js', '*', '*', 'node.js', '.']]);
});

test('one slash, single letters, numbers and a missing word make no address', () => {
  const all = (text, language) => sentences(text, language).flatMap((s) => s.words).filter((w) => w.address).map((w) => w.text);
  for (const text of ['and/or, he/she, km/h, TCP/IP', 'e.g., i.e., z.B. a.m./p.m. U.S.A.', '3.5 10.30 24.12.2026 24/12/2026 1/2', 'wait...what a / b // C++ 50% +/- x@ @', 'end. Then etc.) go']) assert.deepEqual(all(text, 'en'), [], text);
});

test('an expression knows the letters of English and German in \\b, \\w and \\W', () => {
  const fits = (source, text) => [...text.matchAll(new RegExp(latin(source), 'giu'))].map((m) => m[0]);
  assert.deepEqual(fits('\\büber\\b', 'über Brücke, darüber'), ['über']);
  assert.deepEqual(fits('\\w+heit', 'die Schönheit'), ['Schönheit']);
  assert.deepEqual(fits('[\\w-]+', 'süß-sauer!'), ['süß-sauer']);
  assert.deepEqual(fits('a\\W', 'aä a!'), ['a!']);
  // An escaped backslash, and the backspace that \b means inside brackets.
  assert.deepEqual([latin('\\\\b'), latin('[\\b]'), latin('\\[\\d')], ['\\\\b', '[\\b]', '\\[\\d']);
  assert.throws(() => latin('[^\\W]'), SyntaxError);
});

test('a text without a sign of an address gives the same words as the full search', () => {
  const texts = ['Node.js and node. js, or e.g. a.b.', 'See example.com, www.thymer.com and https://x.org/a?b=1.', 'Mail name@example.com or @home.', 'Open src/old/interface.js, /usr, ./run, ~/notes and .env.',
    'C:\\notes\\a, and/or "Zum Beispiel". Er kam... Dann ging er.', 'Version 2.5 of file_name.txt<seg/>here.', 'No sign at all: a sentence. Another one!', 'Dots at the end.. . .', 'Ende.Anfang und Übung.Ärger', ''];
  const tail = ' and x@y';
  for (const language of ['en', 'de', null]) for (const text of texts) {
    // The tail has a sign, so the second text always gets the full search.
    const words = (t) => sentences(t, language).flatMap((s) => s.words).filter((w) => w.start < text.length);
    assert.deepEqual(words(text), words(text + tail), text);
    assert.equal(withoutLinks(text), withoutLinks(text + tail).slice(0, text.length), text);
    assert.equal(prose(text).join('|'), prose(text + tail).slice(0, -1).join('|').slice(0, -' and '.length), text);
  }
});
