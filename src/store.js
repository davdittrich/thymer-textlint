// @ts-check
// The settings, in the storage of this browser. ttl-zjn.7 adds the other entries and the message about a damaged one.

/** @typedef {{ general: { checking: boolean } }} Entries */

/** @type {Entries} */
const FIRST = { general: { checking: true } };
/** Whether a stored value has the form of its entry. @type {{ [K in keyof Entries]: (value: any) => boolean }} */
const VALID = { general: (value) => typeof value?.checking === 'boolean' };

/** @param {Pick<Storage, 'getItem' | 'setItem'>} storage @param {string} workspaceId */
export function createStore(storage, workspaceId) {
  /** The values that the browser did not save. They hold until the reload. @type {Partial<Entries>} */
  const unsaved = {};
  const key = (/** @type {string} */ name) => `thymer-prose:${workspaceId}:${name}`;

  /** @template {keyof Entries} K @param {K} name @returns {Entries[K]} */
  const get = (name) => {
    const kept = unsaved[name];
    if (kept) return kept;
    try {
      const value = JSON.parse(storage.getItem(key(name)) ?? 'null');
      if (VALID[name](value)) return value;
    } catch {
      // Not JSON, so damaged.
    }
    return FIRST[name];
  };

  return {
    get,
    /**
     * Reads the entry again before the change, so a second tab loses nothing. Returns false if the browser does not save it.
     * @template {keyof Entries} K @param {K} name @param {(old: Entries[K]) => Entries[K]} change
     */
    set(name, change) {
      const value = change(get(name));
      try {
        storage.setItem(key(name), JSON.stringify(value));
        delete unsaved[name];
        return true;
      } catch {
        unsaved[name] = value;
        return false;
      }
    },
  };
}
