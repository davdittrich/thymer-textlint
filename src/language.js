// @ts-check
// The language of a text, from the common short words of English and German.
import { prose } from './words.js';

const list = (/** @type {string} */ words) => new Set(words.trim().split(/\s+/));
/** No word stands in both lists. "in", "so" and "was" are common in both languages, so they decide nothing. */
const WORDS = {
  de: list(`der die das den dem des ein eine einen einem einer und oder aber auch noch nur nicht ist sind sein ihre haben hatte
wird wurde werden mit von zu zum zur auf für aus bei nach über unter vor durch gegen ohne um im beim vom als dass weil
wenn dann sich ich er sie es wir uns ihr mir mich kann können muss sehr wie wo hier dort diese dieser dieses jede alle
alles heute immer wieder zwischen bis dabei damit dazu doch schon seit sowie
kein keine keinen keinem keiner während wegen außer seine seinen seiner seinem ihren ihrem ihrer unser unsere mein meine
meinen jeder jedes jeden jedem welche welcher welches ob obwohl bevor nachdem falls jedoch wurden würde würden soll sollte
sollen müssen darf dürfen könnte könnten möchte mehr nichts etwas ins mehrere diesem diesen deren dessen eines anderen andere`),
  en: list(`the of and to a is it that for on are as with be at this have from or by not but what all were we when there can which
how out about many then them some would like into has more see people than been who find down did come made over only
very after our just think where much before too any same well must because here why my you your his her him she its
they i if could should does cannot being while during without within these those each every between both other their
until through again against since such off whether although nothing something`),
};
/** The most common words of the neighbours: Dutch, Danish, Norwegian, Swedish, French, Spanish, Italian, Portuguese, Finnish, Polish. None is an English or a German word. */
const OTHERS = list(`het een niet voor zijn naar wordt deze geen bij aan och att inte som av ett og ikke til af et le la les une est pas du
el los las que para con del il di che della uma em tai että ole kun voi jos tämä se sen jest się`);
/** A letter that English and German words do not have. */
const FOREIGN = /[^a-zäöüß]/;
/** Texts in other languages also hold some of the words above. In a measurement with twelve of them, this share kept them out. */
const PERCENT = 10;

/** The language with more common words than the other, if they are enough of all words. Each word of another language takes one away. Null: undecided. @param {string[]} texts @returns {import('./words.js').Language} */
export function detect(texts) {
  const words = texts.flatMap(prose).flatMap((text) => text.normalize().toLowerCase().match(/\p{L}+/gu) ?? []);
  const [de, en] = [WORDS.de, WORDS.en].map((common) => words.filter((word) => common.has(word)).length);
  const others = words.filter((word) => OTHERS.has(word) || FOREIGN.test(word)).length;
  if (de === en || (Math.max(de, en) - others) * 100 < PERCENT * words.length) return null;
  return de > en ? 'de' : 'en';
}
