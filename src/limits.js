// @ts-check
// The limits of the code rules. The rules and the settings tab both take them from here.

/** The name of a limit, with its label and its first value. */
const LIMITS = {
  commasEn: { label: 'Commas in an English sentence', first: 4 },
  commasDe: { label: 'Commas in a German sentence', first: 6 },
};

/** @typedef {Record<keyof typeof LIMITS, number>} Limits */

export const FIRST = /** @type {Limits} */ (Object.fromEntries(Object.entries(LIMITS).map(([name, { first }]) => [name, first])));
