// @ts-check
// The code rules for English. Each one gives the places of one problem, and rules/manual/en.json has its message.
import { sentences } from '../words.js';

const TO_BE = new Set(['am', 'are', 'were', 'being', 'is', 'been', 'was', 'be']);
/** The irregular participles of passive-voice 0.1.0. The last four are from rousseau 2.0.4. */
const PARTICIPLES = new Set(`awoken been born beat become begun bent beset bet bid bidden bound bitten bled blown broken bred brought broadcast built burnt burst bought cast
caught chosen clung come cost crept cut dealt dug dived done drawn dreamt driven drunk eaten fallen fed felt fought found fit fled flung flown
forbidden forgotten foregone forgiven forsaken frozen gotten given gone ground grown hung heard hidden hit held hurt kept knelt knit known laid
led leapt learnt left lent let lain lighted lost made meant met misspelt mistaken mown overcome overdone overtaken overthrown paid pled proven
put quit read rid ridden rung risen run sawn said seen sought sold sent set sewn shaken shaven shorn shed shone shod shot shown shrunk shut sung
sunk sat slept slain slid slung slit smitten sown spoken sped spent spilt spun spit split spread sprung stood stolen stuck stung stunk stridden
struck strung striven sworn swept swollen swum swung taken taught torn told thought thrived thrown thrust trodden understood upheld upset woken
worn woven wed wept wound won withheld withstood wrung written beaten shaved undergone withdrawn`.split(/\s+/));
const participle = (/** @type {string | undefined} */ word) => Boolean(word && (PARTICIPLES.has(word) || (/^[\p{L}\p{N}_]+ed$/u.test(word) && word !== 'indeed')));

/** A form of "to be" and a participle, perhaps with one adverb between them. @param {string} text @param {unknown} _ @param {import('../words.js').Language} language @returns {import('./any.js').Found[]} */
export function passive(text, _, language) {
  return sentences(text, language).flatMap(({ words }) => words.flatMap(({ key, start }, i) => {
    if (!TO_BE.has(key.toLowerCase())) return [];
    const [next, after] = [words[i + 1], words[i + 2]];
    const last = [next, ...!next?.address && /ly$/i.test(next?.key) ? [after] : []].find((w) => participle(w?.key.toLowerCase()));
    return last ? [{ offset: start, length: last.end - start }] : [];
  }));
}
