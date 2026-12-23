// @ts-check
// The background thread around the engine: one configuration, then requests.
import { createEngine } from './engine.js';

/** @type {import('./worker-client.js').Config} */
let config;
/** @typedef {import('./engine.js').Rule & { on: boolean, lt?: true }} Rule */
/** @param {string} name @returns {Rule[]} */
const read = (name) => JSON.parse(config.rules[name]);
/** @param {Rule} rule */
const ltOff = ({ lt }) => Boolean(lt && config.ltOff);
/** A group that is off always wins, and so does LT. @param {Rule} rule */
const isOn = (rule) => !ltOff(rule) && config.state[rule.group] !== false && (config.state[rule.id] ?? (config.state[rule.group] || rule.on));
/** The most characters of a pattern in the list of rules. A longer one shows its message. */
const LONG = 60;
/** The words of the pattern or of the expression. If nobody can read them, the message. @param {Rule} rule */
function titleOf(rule) {
  if ('code' in rule) return rule.message;
  const words = 'line' in rule ? rule.line.replace(/\\b/g, '').replace(/\\w\{2,\}/g, '*')
    : rule.pattern.map((p) => (typeof p === 'string' ? p : (p.word ?? ['*']).flatMap((t) => (typeof t === 'string' ? t : 'is' in t ? t.is : 're' in t ? '*' : [])).join('/'))).filter(Boolean).join(' ');
  const unreadable = /[\\^]/.test(words) || !/[\p{L}\p{N}]/u.test(words) || words.length > LONG;
  return rule.message && unreadable ? [rule.message].flat().map((part) => (typeof part === 'string' ? part.replace('{text}', '…') : '…')).join('') : `"${words}"`;
}
/** One engine per language. A language is read at its first request. @type {Map<string | null, ReturnType<typeof createEngine>>} */
const engines = new Map();

/** The rules that threw an error since the start. Each answer names them, so no note misses it. @type {Set<string>} */
const failed = new Set();

/** @param {import('./words.js').Language} language */
function engineFor(language) {
  let engine = engines.get(language);
  if (!engine) {
    const rules = [...(language ? read(language) : []), ...read('any')];
    engine = createEngine({ rules: rules.filter(isOn), groups: config.groups, language, limits: config.limits,
      // A group that is off stops them, and "all" turns on none that is off.
      own: config.state.own === false ? [] : config.own, onRun: (id) => postMessage({ running: id }), onFail: (id) => failed.add(id) });
    engines.set(language, engine);
  }
  return engine;
}

onmessage = ({ data }) => {
  if (data.rules) {
    config = data;
    return;
  }
  if (data.list) {
    postMessage({ n: data.n, rules: Object.keys(config.rules).flatMap(read).map((rule) => ({ id: rule.id, group: rule.group, title: titleOf(rule), message: 'code' in rule ? rule.message : undefined, on: isOn(rule), ltOff: ltOff(rule) })) });
    return;
  }
  const engine = engineFor(data.language);
  /** @type {[string, import('./engine.js').Match[]][]} */
  const matches = data.note ? engine.note(data.note).map((l) => [l.id, l.matches])
    : engine.lines(data.lines.map((/** @type {{ text: string }} */ l) => l.text)).map((found, i) => [data.lines[i].id, found]);
  postMessage({ n: data.n, matches: Object.fromEntries(matches), failed: [...failed] });
};
