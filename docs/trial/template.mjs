// PROTOTYPE, throwaway. Turns a template with slots, such as "{prep} {noun}", into word patterns. It fits exactly the listed values.
import { tokens } from './engine.mjs';
const words = (s, language) => tokens(s, language).map((t) => t.text);
/** Values that differ in one word share a pattern. A mixture of two values, such as "in part of", never fits. */
const group = (values, language) => {
  const out = [];
  for (const v of values.map((s) => words(s, language))) {
    let done = false;
    for (const g of out) {
      if (g.length !== v.length) continue;
      const other = v.flatMap((w, i) => (g[i].includes(w) ? [] : [i])), wide = g.flatMap((ws, i) => (ws.length > 1 ? [i] : []));
      if (other.length > 1 || wide.some((i) => other.length && i !== other[0])) continue;
      if (other.length) g[other[0]].push(v[other[0]]);
      done = true; break;
    }
    if (!done) out.push(v.map((w) => [w]));
  }
  return out;
};
export function fromTemplate(template, slots, language = 'en') {
  let out = [[]];
  for (const part of template.split(/(\{[^}]+\})/)) {
    const values = /^\{/.test(part) ? slots[part.slice(1, -1)] : [part];
    const groups = group(values, language);
    out = out.flatMap((a) => groups.map((g) => [...a, ...g.map((word) => ({ word }))]));
  }
  return out;
}
