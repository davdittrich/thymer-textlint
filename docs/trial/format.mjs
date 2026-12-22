// PROTOTYPE, throwaway. Turns the trial conversion into the rule format of the design.
//
// test:      "word" (any case) | { is: ["May"] } (exact) | { re: "...", case?: true } (whole word) | { at: "start" | "end" } (of the sentence)
// position:  "word" | { word?: [test], but?: [test], before?: [test], after?: [test], min?, max?, gap?, space? }
// fix:       list of alternatives, each a text or a list of parts: text | { n, find?, put?, case?, letters? }
// rule:      { id, pattern | line, case?, not?, mark?, fix, message, on }     positions count from 1
/** A space in an expression for a line fits any number of spaces. */
const spaced = (s) => { let out = '', set = false; for (let i = 0; i < s.length; i++) { const c = s[i]; if (c === '\\') { out += c + s[++i]; continue; } if (c === '[') set = true; if (c === ']') set = false; out += c === ' ' && !set ? '(?:\\s+)' : c; } return out; };
export const jsRegex = (s) => s.replace(/\(\?-i\)|\(\?i\)|\(\?iu\)|\(\?u\)/g, '').replace(/([*+?}])\+/g, '$1').replace(/\\([’'`"„“”‘´‚«»…–,:;<>=!%&@#~ _-])/g, '$1');
class No extends Error {}
const tests = (m) => {
  if (m.s) return [{ at: m.s === 1 ? 'start' : 'end' }];
  if (m.l) return m.c ? [{ is: m.l }] : m.l;
  if (m.r === undefined) throw new No('empty test');
  return [{ re: jsRegex(m.r), ...(m.c && { case: true }) }];
};
const position = (m) => {
  const p = {};
  const add = (k, list) => { (p[k] ??= []).push(...list); };
  if (m.or) for (const o of m.or) { if (o.n) throw new No('not inside or'); add('word', tests(o)); }
  else if (m.n) add('but', tests(m));
  else if (m.s || m.l || m.r !== undefined) add('word', tests(m));
  for (const e of m.x ?? []) { if (e.n) throw new No('exception with not'); add({ 1: 'after', 2: 'before' }[e.o] ?? 'but', tests(e)); }
  if (m.m !== undefined) p.min = m.m;
  if (m.M !== undefined) p.max = m.M;
  if (m.k) p.gap = m.k;
  if (m.b !== undefined) p.space = m.b === 1;
  return Object.keys(p).length === 1 && p.word?.length === 1 && typeof p.word[0] === 'string' ? p.word[0] : p;
};
const part = (x) => typeof x === 'string' ? x : { n: x[0], ...(x[1] && { find: jsRegex(x[1]), put: x[2], case: true }), ...(x[3] && x[3] !== 'none' && { letters: x[3] }) };
export function toDesign(r) {
  const out = { id: r.id };
  if (r.rx !== undefined) { if (r.mk) throw new No('mark in a line expression'); if (r.a) throw new No('word exception of a line expression'); out.line = spaced(jsRegex(r.rx)); if (r.cs) out.case = true; }
  else { out.pattern = r.p.map(position); if (r.mk) out.mark = [r.mk[0] + 1, r.mk[1]]; }
  if (r.a) out.not = r.a.map((a) => a.map(position));
  const text = (ps) => { const q = ps.map(part); return q.every((x) => typeof x === 'string') ? q.join('') : q; };
  out.fix = r.s.map(text); out.message = text(r.t); out.on = !r.off;
  return out;
}
export { No };
