// @ts-check
// The settings, in the storage of this browser. Each entry has its own key, so a damaged one never harms the others.
import { isLimit, LIMITS } from './limits.js';

/**
 * undecided: the language of a note that has too few common words. languages: what the user chose, by note ID.
 * state: what the user chose for a rule or a group, by its ID. An absent one is as delivered. limits: those that the user changed. allowed: a finding on exactly this text is hidden.
 * own: the patterns of the user.
 * dismissed: the keys of hidden findings, from `dismissalKey` in checker.js.
 * @typedef {{
 *   general: { checking: boolean, undecided: 'ask' | 'en' | 'de' },
 *   languages: Record<string, 'en' | 'de'>,
 *   rules: { state: Record<string, boolean>, limits?: Partial<import('./limits.js').Limits> },
 *   own: import('./own.js').Own[],
 *   allowed: string[],
 *   dismissed: string[],
 * }} Entries
 */

/** @type {Entries} */
const FIRST = { general: { checking: true, undecided: 'ask' }, languages: {}, rules: { state: {} }, own: [], allowed: [], dismissed: [] };
/** So many dismissals stay. The oldest goes first. */
const DISMISSALS = 5000;
/** @param {any} value */
const texts = (value) => value.every((/** @type {unknown} */ text) => typeof text === 'string');
const isMap = (/** @type {unknown} */ value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
/** Whether an item of `own` has its form and an ID that no item before it has. @param {any} item @param {number} i @param {any[]} list */
const isOwn = (item, i, list) => isMap(item) && /^own\.\w{8}$/.test(item.id) && ['text', 'fix', 'message'].every((name) => typeof item[name] === 'string')
  && ['regex', 'off'].every((name) => typeof item[name] === 'boolean') && ['en', 'de', 'any'].includes(item.language)
  && !list.slice(0, i).some((other) => other?.id === item.id);
/** Whether a stored list, or a stored object together with the first values, has the form of its entry. @type {{ [K in keyof Entries]: (value: any) => boolean }} */
const VALID = {
  general: ({ checking, undecided }) => typeof checking === 'boolean' && ['ask', 'en', 'de'].includes(undecided),
  languages: (value) => Object.values(value).every((language) => language === 'en' || language === 'de'),
  rules: ({ state, limits = {} }) => isMap(state) && Object.values(state).every((on) => typeof on === 'boolean')
    // A later version can have more limits, also other than numbers.
    && isMap(limits) && Object.entries(limits).every(([name, value]) => !Object.hasOwn(LIMITS, name) || isLimit(value)),
  own: (value) => value.every(isOwn),
  allowed: texts,
  dismissed: texts,
};

/**
 * @param {Pick<Storage, 'getItem' | 'setItem'>} storage @param {string} workspaceId
 * @param {(name: keyof Entries) => void} onReset a damaged entry has its first value again. `own` lost only its damaged items
 */
export function createStore(storage, workspaceId, onReset) {
  /** The values that the browser did not save. They hold until the reload. @type {Partial<Entries>} */
  const unsaved = {};
  const key = (/** @type {string} */ name) => `thymer-prose:${workspaceId}:${name}`;

  /** Whether the browser saved it. @template {keyof Entries} K @param {K} name @param {Entries[K]} value */
  const save = (name, value) => {
    try {
      storage.setItem(key(name), JSON.stringify(value));
      delete unsaved[name];
      return true;
    } catch {
      unsaved[name] = value;
      return false;
    }
  };

  /** @template {keyof Entries} K @param {K} name @returns {Entries[K]} */
  const get = (name) => {
    const kept = unsaved[name];
    if (kept) return kept;
    let first = FIRST[name];
    try {
      const text = storage.getItem(key(name));
      if (text === null) return first;
      const stored = JSON.parse(text);
      const list = Array.isArray(FIRST[name]);
      // An older version did not store each value.
      const value = list ? stored : { ...FIRST[name], ...stored };
      if (stored && typeof stored === 'object' && Array.isArray(stored) === list && VALID[name](value)) return value;
      if (name === 'own' && Array.isArray(stored)) first = /** @type {typeof first} */ (stored.filter(isOwn));
    } catch {
      // Not JSON, so damaged.
    }
    save(name, first);
    onReset(name);
    return first;
  };

  return {
    get,
    /**
     * Reads the entry again before the change, so a second tab loses nothing. Returns false if the browser does not save it.
     * @template {keyof Entries} K @param {K} name @param {(old: Entries[K]) => Entries[K]} change
     */
    set(name, change) {
      const value = change(get(name));
      return save(name, name === 'dismissed' ? /** @type {typeof value} */ (/** @type {string[]} */ (value).slice(-DISMISSALS)) : value);
    },
  };
}
