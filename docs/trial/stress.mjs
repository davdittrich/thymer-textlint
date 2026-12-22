// PROTOTYPE, throwaway. Two tests on 5,000 characters without a sentence end: each expression alone, and each whole rule through the engine.
// Controls must be slow. Arguments: the folder with the output of convert.py, and one file name such as de-grammar.
import fs from 'node:fs'; import { Worker, isMainThread, parentPort } from 'node:worker_threads';
const LIMIT = 100, SIZE = 5000;
if (!isMainThread) {
  const { createEngine } = await import('./engine.mjs');
  parentPort.on('message', ({ s, rule, language, texts }) => {
    const re = s === undefined ? null : new RegExp(s, 'giu'), engine = rule && createEngine({ rules: [rule], language }); let worst = 0;
    const once = (t) => { const a = performance.now(); if (engine) engine.lines([t]); else for (const m of t.matchAll(re)) if (!m[0]) break; return performance.now() - a; };
    for (const t of texts) { let ms = once(t); if (ms > LIMIT) ms = Math.min(ms, once(t)); worst = Math.max(worst, ms); }
    parentPort.postMessage(worst);
  });
} else {
  const { toDesign } = await import('./format.mjs'); const [dir, file] = process.argv.slice(2), language = file.slice(0, 2);
  const fill = (b, end = '') => b.repeat(Math.ceil(SIZE / b.length)).slice(0, SIZE - end.length) + end;
  const literals = (s) => [...new Set(s.replace(/\\[a-zA-Z](\{[^}]*\})?|\\u[0-9A-F]{4}/g, ' ').replace(/[\\()[\]{}|?*+^$]/g, ' ').match(/[\p{L}\p{N}]+|[^\s\p{L}\p{N}]/gu) ?? [])];
  const forExpression = (s) => { const lit = literals(s).slice(0, 12); const base = ['a', ' ', '1', 'a ', '1,', 'A', '-', ...lit, ...lit.map((x) => x + ' '), lit.join(' ') + ' ', lit.join('')]; return [...new Set(base)].map((b) => fill(b, '\u0001')); };
  // The words of a rule in a row, each word alone, and each word many times before the next one: the case for a gap without a limit.
  const words = (p) => p.map((x) => (typeof x === 'string' ? x : (() => { const w = x.word?.find((t) => typeof t === 'string'); if (w) return w; const t = x.word?.[0]; return t?.is ?? (t?.re && literals(t.re)[0]) ?? 'a'; })())).filter((w) => !/[.!?…]/.test(w));
  const forRule = (r) => { if (!r.pattern) return []; const out = new Set(); for (const p of [r.pattern, ...(r.not ?? [])]) { const w = words(p); if (!w.length) continue; out.add(w.join(' ') + ' '); for (const x of new Set(w)) out.add(x + ' '); for (let i = 1; i < w.length; i++) out.add([...Array(9).fill(w.slice(0, i).join(' ')), w[i]].join(' ') + ' '); } return [...out].slice(0, 24).map((b) => fill(b)); };
  const expressions = new Map(), rules = [];
  for (const r of JSON.parse(fs.readFileSync(`${dir}/${file}.rules.json`, 'utf8'))) {
    let d; try { d = toDesign(r); } catch { continue; }
    if (d.line !== undefined) expressions.set(d.line, r.id); else rules.push(d);
    for (const p of [...(d.pattern ?? []), ...(d.not ?? []).flat()]) for (const k of ['word', 'but', 'before', 'after']) for (const q of p[k] ?? []) if (q.re) expressions.set(`^(?:${q.re})$`, `${r.id} word`);
  }
  const slowRule = { id: 'CONTROL', fix: [], message: 'm', pattern: [{ word: [{ re: '(a+)+x' }] }] };
  const jobs = [['CONTROL', { s: '(a+)+$', texts: [fill('a', '!')] }], ['CONTROL rule', { rule: slowRule, language, texts: [fill('a')] }],
    ...[...expressions].map(([s, id]) => [id, { s, texts: forExpression(s) }]), ...rules.map((r) => [`${r.id} rule`, { rule: r, language, texts: forRule(r) }])];
  let w = null, slow = 0; const t0 = performance.now();
  for (const [id, job] of jobs) {
    if (job.s !== undefined) try { new RegExp(job.s, 'u'); } catch { continue; }
    if (job.rule && id !== 'CONTROL rule') try { (await import('./engine.mjs')).createEngine({ rules: [job.rule], language }); } catch { continue; }
    w ??= new Worker(new URL(import.meta.url));
    const ms = await new Promise((r) => { const t = setTimeout(async () => { await w.terminate(); w = null; r(Infinity); }, 2000); w.once('message', (m) => { clearTimeout(t); r(m); }); w.postMessage(job); });
    if (ms > LIMIT) { slow++; console.log(file, ms === Infinity ? 'hangs' : `${ms.toFixed(0)} ms`, id, (job.s ?? JSON.stringify(job.rule.pattern)).slice(0, 160)); }
  }
  console.log(file, expressions.size, 'expressions', rules.length, 'pattern rules', slow, 'slow with the controls', Math.round(performance.now() - t0), 'ms'); await w?.terminate();
}
