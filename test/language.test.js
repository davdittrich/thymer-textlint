import test from 'node:test';
import assert from 'node:assert/strict';
import { detect } from '../src/language.js';

const EN = 'We went to the market in the morning because there was nothing left at home.';
const DE = 'Wir sind am Morgen zum Markt gegangen, weil zu Hause nichts mehr da war.';

test('English and German, also as one sentence, in capitals, and with umlauts', () => {
  assert.equal(detect([EN]), 'en');
  assert.equal(detect([DE]), 'de');
  assert.equal(detect([DE.toUpperCase()]), 'de');
  assert.equal(detect(['Tee für Gäste']), 'de');
  assert.equal(detect(['Tee für Gäste'.normalize('NFD')]), 'de');
});

test('undecided without common words, without any word, and in a tie', () => {
  for (const texts of [[], ['', '12 % – !'], ['Milch, Brot, Butter'], ['the der']]) assert.equal(detect(texts), null, texts.join());
});

test('a mixed note has the language with more common words', () => {
  assert.equal(detect([EN, DE, 'Das ist der Rest, und er ist auf Deutsch.']), 'de');
  assert.equal(detect([DE, EN, 'This is the rest, and it is in English.']), 'en');
});

test('the common words must be 10% of all words', () => {
  const others = (n) => Array.from({ length: n }, () => 'Milch').join(' ');
  assert.equal(detect([`the of and ${others(27)}`]), 'en');
  assert.equal(detect([`the of and ${others(28)}`]), null);
});

test('one short sentence is enough', () => {
  for (const text of ['Could Peter join us if Mary cannot?', 'Clear all call registers upon each function return, if possible.', 'You should call Anna during lunch.']) assert.equal(detect([text]), 'en', text);
  for (const text of ['Keine Dateien gefunden.', 'Während Annas Urlaub übernimmt Peter mehrere Aufgaben.', 'Jeder Raum bekommt neue Fenster.']) assert.equal(detect([text]), 'de', text);
});

test('a common word of a neighbour language, or a word with a foreign letter, takes one common word away', () => {
  assert.equal(detect(['the of Milch Brot']), 'en');
  assert.equal(detect(['the of niet Brot']), 'en');
  assert.equal(detect(['the of niet été']), null);
  assert.equal(detect(['the of smør été']), null);
});

test('the mark for a link is no word', () => {
  assert.equal(detect([`the ${'<seg/> '.repeat(20)}`]), 'en');
});

// The six other languages of the measurement in the design, and two whose short sentences often got a language. The texts are written for this test.
const OTHERS = {
  French: 'La ville se trouve au bord de la mer. Les habitants vivent de la pêche et du commerce depuis des siècles. En été, les touristes arrivent pour les plages et pour le vieux port. Le musée raconte son histoire, et une grande fête a lieu en août.',
  Spanish: 'La ciudad está junto al mar. Sus habitantes viven de la pesca y del comercio desde hace siglos. En verano llegan los turistas por las playas y por el puerto antiguo. El museo cuenta su historia, y en agosto se celebra una gran fiesta.',
  Dutch: 'De stad ligt aan zee. De inwoners leven al eeuwen van de visserij en de handel. In de zomer komen toeristen voor het strand en de oude haven. Het museum vertelt de geschiedenis van de stad, en elk jaar wordt er een groot feest gevierd.',
  Italian: 'La città si trova sul mare. Gli abitanti vivono da secoli di pesca e di commercio. In estate arrivano i turisti per le spiagge e per il vecchio porto. Il museo racconta la sua storia, e in agosto si tiene una grande festa.',
  Portuguese: 'A cidade fica junto ao mar. Os habitantes vivem da pesca e do comércio há séculos. No verão chegam os turistas para ver as praias e o porto antigo. O museu conta a sua história, e em agosto há uma grande festa.',
  Swedish: 'Staden ligger vid havet. Invånarna har levt av fiske och handel i flera hundra år. På sommaren kommer turister till stränderna och den gamla hamnen. Museet berättar om stadens historia, och varje år hålls en stor fest på torget.',
  Danish: 'Vi har en lille have for enden af vejen, og her er altid noget at se til. Man kan ikke komme ind med bil.',
  Finnish: 'Kaupunki on meren rannalla, ja sen asukkaat ovat eläneet kalastuksesta. Museo on auki, kun satama on auki, ja se on ilmainen.',
};
for (const [name, text] of Object.entries(OTHERS)) test(`${name} is undecided`, () => assert.equal(detect(text.split(/(?<=\.) /)), null));

test('the words in an address or a path do not count', () => {
  assert.equal(detect(['https://example.com/the/of/and/that/with der Rest und']), 'de');
  assert.equal(detect(['src/the.js the/of/and.txt']), null);
});
