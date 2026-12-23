// @ts-check
// The settings, in the storage of this browser. Each entry has its own key, so a damaged one never harms the others.
import { isLimit, LIMITS } from './limits.js';
import { refusal } from './own.js';

/** The choices for the rules that LanguageTool also reports, with their labels. */
export const LT_CHOICES = { auto: 'Automatic', on: 'Always on', off: 'Always off' };

/**
 * languageTool: the rules that LanguageTool also reports are off while it runs, always on, or always off.
 * undecided: the language of a note that has too few common words. updateNotice: look for a newer version at each start. underline: the colour of the underlines, as #rrggbb. languages: what the user chose, by note ID.
 * state: what the user chose for a rule or a group, by its ID. An absent one is as delivered. limits: those that the user changed. allowed: a finding on exactly this text is hidden, but not one on a whole sentence, section or note.
 * own: the patterns of the user.
 * dismissed: the keys of hidden findings, from `dismissalKey` in checker.js.
 * @typedef {{
 *   general: { checking: boolean, undecided: 'ask' | 'en' | 'de', updateNotice: boolean, languageTool: keyof typeof LT_CHOICES, underline: string },
 *   languages: Record<string, 'en' | 'de'>,
 *   rules: { state: Record<string, boolean>, limits?: Partial<import('./limits.js').Limits> },
 *   own: import('./own.js').Own[],
 *   allowed: string[],
 *   dismissed: string[],
 * }} Entries
 */

/** @type {Entries} */
const FIRST = { general: { checking: true, undecided: 'ask', updateNotice: false, languageTool: 'auto', underline: '#1a73e8' }, languages: {}, rules: { state: {} }, own: [], allowed: [], dismissed: [] };
const NAMES = /** @type {(keyof Entries)[]} */ (Object.keys(FIRST));
/** So many dismissals stay. The oldest goes first. */
const DISMISSALS = 5000;
const isMap = (/** @type {unknown} */ value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
/** Whether an item of `own` has its form and an ID that no item before it has. A line break cannot come from the form, and a fix would write it into a line. @param {any} item @param {number} i @param {any[]} list */
const isOwn = (item, i, list) => isMap(item) && /^own\.\w{8}$/.test(item.id) && ['text', 'fix', 'message'].every((name) => typeof item[name] === 'string' && !/[\r\n]/.test(item[name]))
  && ['regex', 'off'].every((name) => typeof item[name] === 'boolean') && ['en', 'de', 'any'].includes(item.language)
  && !list.slice(0, i).some((other) => other?.id === item.id);

/** A name from a file, for a message. @param {string} text */
const short = (text) => (text.length > 80 ? `${text.slice(0, 80)}…` : text);
/** The name of the first damaged item, or null. An item of a list has only its place. @param {any} value a list or an object @param {(item: any, i: any, list: any) => boolean} isGood */
function damaged(value, isGood) {
  if (!Array.isArray(value)) return named(Object.keys(value).find((key) => !isGood(value[key], key, value)));
  const i = value.findIndex((item, n) => !isGood(item, n, value));
  return i < 0 ? null : `number ${i + 1}`;
}
/** @param {string | undefined} key */
const named = (key) => (key === undefined ? null : `"${key}"`);
const isText = (/** @type {unknown} */ value) => typeof value === 'string';
/** The value goes into a style of the page, and an import can come from anybody. @param {unknown} value */
const isColour = (value) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
/** The general settings that are not on or off. @type {Record<string, unknown[]>} */
const CHOICES = { undecided: ['ask', 'en', 'de'], languageTool: Object.keys(LT_CHOICES) };
/** The name of the first damaged item of a stored list, or of a stored object together with the first values, or null. @type {{ [K in keyof Entries]: (value: any) => string | null }} */
const DAMAGE = {
  general: ({ checking, undecided, updateNotice, languageTool, underline }) => damaged({ checking, undecided, updateNotice, languageTool }, (value, key) => (CHOICES[key] ?? [true, false]).includes(value))
    ?? damaged({ underline }, isColour),
  languages: (value) => damaged(value, (language) => language === 'en' || language === 'de'),
  rules: ({ state, limits = {} }) => damaged({ state, limits }, isMap) ?? damaged(state, (on) => typeof on === 'boolean')
    // A later version can have more limits, also other than numbers.
    ?? damaged(limits, (value, name) => !Object.hasOwn(LIMITS, name) || isLimit(name, value)),
  own: (value) => damaged(value, isOwn),
  allowed: (value) => damaged(value, isText),
  dismissed: (value) => damaged(value, isText),
};

/** @template {keyof Entries} K @param {K} name @param {Entries[K]} value @returns {Entries[K]} */
const limited = (name, value) => (name === 'dismissed' ? /** @type {typeof value} */ (/** @type {string[]} */ (value).slice(-DISMISSALS)) : value);

/**
 * The value of an entry from its JSON, or its damaged item, which is '' for the entry itself.
 * @template {keyof Entries} K @param {K} name @param {any} stored @returns {{ value: Entries[K], item: null } | { item: string }}
 */
function check(name, stored) {
  const list = Array.isArray(FIRST[name]);
  if (!stored || typeof stored !== 'object' || Array.isArray(stored) !== list) return { item: '' };
  // An older version did not store each value.
  const value = list ? stored : { ...FIRST[name], ...stored };
  const item = DAMAGE[name](value);
  return item === null ? { value, item } : { item };
}

/**
 * @param {Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>} storage @param {string} workspaceId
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
      const result = check(name, stored);
      if (result.item === null) return result.value;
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
      return save(name, limited(name, change(get(name))));
    },
    /** All entries as JSON. */
    exportAll: () => JSON.stringify(Object.fromEntries(NAMES.map((name) => [name, get(name)]))),
    /**
     * Replaces all entries, or none. The file can come from anybody.
     * @param {string} text from `exportAll` @returns {{ ok: true } | { error: { name?: keyof Entries, left?: (keyof Entries)[], text: string } }} name: the entry with the error. left: the entries that keep the value of the file
     */
    importAll(text) {
      /** @type {any} */
      let file;
      try {
        file = JSON.parse(text);
      } catch {
        // Not JSON, so no export.
      }
      if (!isMap(file)) return { error: { text: 'this is no export of Prose.' } };
      /** @type {[keyof Entries, any][]} */
      const values = [];
      for (const name of NAMES) {
        if (!Object.hasOwn(file, name)) return { error: { name, text: 'they are missing in the file.' } };
        const result = check(name, file[name]);
        if (result.item !== null) return { error: { name, text: `${short(result.item || 'the whole entry')} is damaged.` } };
        values.push([name, result.value]);
      }
      // Without this, the import would leave out a part of the file and say nothing.
      const more = Object.keys(file).find((name) => !Object.hasOwn(FIRST, name));
      if (more !== undefined) return { error: { text: `this version of Prose does not know the part "${short(more)}" of the file.` } };
      for (const [i, own] of file.own.entries()) {
        const reason = refusal(own);
        if (reason) return { error: { name: 'own', text: `number ${i + 1}, "${short(own.text)}": ${reason}` } };
      }
      /** The entries that are replaced, the last one first. Each step back then needs no more room than there was. @type {[keyof Entries, string | null][]} */
      const done = [];
      try {
        for (const [name, value] of values) {
          const old = storage.getItem(key(name));
          storage.setItem(key(name), JSON.stringify(limited(name, value)));
          done.unshift([name, old]);
        }
      } catch {
        const left = done.flatMap(([name, old]) => {
          try {
            old === null ? storage.removeItem(key(name)) : storage.setItem(key(name), old);
            return [];
          } catch {
            return [name];
          }
        });
        return { error: { text: 'this browser did not save the new settings.', ...(left.length && { left }) } };
      }
      for (const name of NAMES) delete unsaved[name];
      return { ok: true };
    },
  };
}
