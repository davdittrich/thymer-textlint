// @ts-check
// The limits of the code rules. The rules and the settings tab both take them from here.

/** The name of a limit, with its label and its first value. Each one is a whole number. */
export const LIMITS = {
  commasEn: { label: 'Commas in an English sentence', first: 4 },
  commasDe: { label: 'Commas in a German sentence', first: 6 },
  sentenceWords: { label: 'Words in an English sentence', first: 25 },
  paragraphWords: { label: 'Words in an English paragraph', first: 150 },
  readabilityWords: { label: 'Words that an English sentence may have before it counts as hard to read', first: 14 },
  readabilityScore: { label: 'Reading score that an English sentence may have', first: 12 },
};

/** @typedef {Record<keyof typeof LIMITS, number>} Limits */

export const FIRST = /** @type {Limits} */ (Object.fromEntries(Object.entries(LIMITS).map(([name, { first }]) => [name, first])));

/** Whether a limit can have this value. @param {unknown} value */
export const isLimit = (value) => Number.isSafeInteger(value) && Number(value) >= 0;
