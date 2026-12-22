// @ts-check
// The background thread around the engine: one configuration, then requests.
import { createEngine } from './engine.js';

/** @type {{ rules: Record<string, string>, groups: Record<string, string> }} */
let config;
/** One engine per language. A language is read at its first request. @type {Map<string | null, ReturnType<typeof createEngine>>} */
const engines = new Map();

/** The rules that threw an error since the start. Each answer names them, so no note misses it. @type {Set<string>} */
const failed = new Set();

/** @param {import('./words.js').Language} language */
function engineFor(language) {
  let engine = engines.get(language);
  if (!engine) {
    const rules = [...(language ? JSON.parse(config.rules[language]) : []), ...JSON.parse(config.rules.any)];
    engine = createEngine({ rules: rules.filter((rule) => rule.on), groups: config.groups, language, onFail: (id) => failed.add(id) });
    engines.set(language, engine);
  }
  return engine;
}

onmessage = ({ data }) => {
  if (data.rules) {
    config = data;
    return;
  }
  const engine = engineFor(data.language);
  /** @type {[string, import('./engine.js').Match[]][]} */
  const matches = data.note ? engine.note(data.note).map((l) => [l.id, l.matches])
    : engine.lines(data.lines.map((/** @type {{ text: string }} */ l) => l.text)).map((found, i) => [data.lines[i].id, found]);
  postMessage({ n: data.n, matches: Object.fromEntries(matches), failed: [...failed] });
};
