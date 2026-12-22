// @ts-check
// The settings, in the storage of this browser. Each entry has its own key, so a damaged one never harms the others.

/**
 * undecided: the language of a note that has too few common words. languages: what the user chose, by note ID.
 * @typedef {{
 *   general: { checking: boolean, undecided: 'ask' | 'en' | 'de' },
 *   languages: Record<string, 'en' | 'de'>,
 * }} Entries
 */

/** @type {Entries} */
const FIRST = { general: { checking: true, undecided: 'ask' }, languages: {} };
/** Whether a stored object, together with the first values, has the form of its entry. @type {{ [K in keyof Entries]: (value: any) => boolean }} */
const VALID = {
  general: ({ checking, undecided }) => typeof checking === 'boolean' && ['ask', 'en', 'de'].includes(undecided),
  languages: (value) => Object.values(value).every((language) => language === 'en' || language === 'de'),
};

/**
 * @param {Pick<Storage, 'getItem' | 'setItem'>} storage @param {string} workspaceId
 * @param {(name: keyof Entries) => void} onReset a damaged entry has its first value again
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
    try {
      const stored = JSON.parse(storage.getItem(key(name)) ?? '{}');
      // An older version did not store each value.
      const value = { ...FIRST[name], ...stored };
      if (stored && typeof stored === 'object' && !Array.isArray(stored) && VALID[name](value)) return value;
    } catch {
      // Not JSON, so damaged.
    }
    save(name, FIRST[name]);
    onReset(name);
    return FIRST[name];
  };

  return {
    get,
    /**
     * Reads the entry again before the change, so a second tab loses nothing. Returns false if the browser does not save it.
     * @template {keyof Entries} K @param {K} name @param {(old: Entries[K]) => Entries[K]} change
     */
    set: (name, change) => save(name, change(get(name))),
  };
}
