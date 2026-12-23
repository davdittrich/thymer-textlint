// @ts-check
// The limits of the code rules. The rules and the settings tab both take them from here.

/** The name of a limit, with its label and its first value. Each one is a whole number, or a share of all words from 0 to 1. */
export const LIMITS = {
  commasEn: { label: 'Commas in an English sentence', first: 4 },
  commasDe: { label: 'Commas in a German sentence', first: 6 },
  sentenceWords: { label: 'Words in an English sentence', first: 25 },
  paragraphWords: { label: 'Words in an English paragraph', first: 150 },
  readabilityWords: { label: 'Words that an English sentence may have before it counts as hard to read', first: 14 },
  readabilityScore: { label: 'Reading score that an English sentence may have', first: 12 },
  nounStyle: { label: 'Share of nouns such as "Durchführung" that is too high in a German note', first: 0.06, share: true },
  hedges: { label: 'Share of words such as "könnte" that is too high in a German note', first: 0.025, share: true },
};

/** @typedef {Record<keyof typeof LIMITS, number>} Limits */

export const FIRST = /** @type {Limits} */ (Object.fromEntries(Object.entries(LIMITS).map(([name, { first }]) => [name, first])));

/** @param {string} name of a limit */
export const isShare = (name) => 'share' in LIMITS[/** @type {keyof typeof LIMITS} */ (name)];

/** Whether a limit can have this value. @param {string} name @param {unknown} value */
export const isLimit = (name, value) => (isShare(name) ? Number.isFinite(value) && Number(value) <= 1 : Number.isSafeInteger(value)) && Number(value) >= 0;
