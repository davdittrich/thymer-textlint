// PROTOTYPE, throwaway. Converts the rules to the format of the design, then runs LanguageTool's own examples and a speed test.
// Run through run.sh. Argument: the folder with the output of convert.py and with de.txt and en.txt.
import fs from 'node:fs'; import path from 'node:path'; import { createEngine } from './engine.mjs'; import { toDesign } from './format.mjs';
const dir = process.argv[2]; const rd = (f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); const pc = (a, b) => `${(100 * a / b).toFixed(1)}%`;
const good = { de: [], en: [] }; let bytes = 0;
for (const f of ['de-grammar', 'de-style', 'en-grammar', 'en-style']) {
  const why = {}, rules = [], origin = new Map(); const all = rd(`${f}.rules.json`);
  all.forEach((r, i) => { try { const d = toDesign(r); d.id = `${r.id}.${i}`; createEngine({ rules: [d], language: f.slice(0, 2) }); rules.push(d); origin.set(i, d.id); } catch (e) { const k = e instanceof SyntaxError ? 'expression not readable' : e.message; why[k] = (why[k] ?? 0) + 1; } });
  const engine = createEngine({ rules, language: f.slice(0, 2) }), failed = new Set(); const s = { wrong: 0, found: 0, fixed: 0, right: 0, falseHits: 0 };
  for (const [i, wrong, text, want, marked] of rd(`${f}.ex.json`)) {
    if (!origin.has(i)) continue;
    const mine = engine.lines([text])[0].filter((x) => x.rule.id === origin.get(i));
    if (!wrong) { s.right++; if (mine.length) { s.falseHits++; failed.add(origin.get(i)); } continue; }
    const fixed = mine.length && (!want || mine.some((x) => text.slice(x.offset, x.offset + x.length) === marked && want.split('|').some((w) => x.replacements.some((r) => r.value === w))));
    s.wrong++; if (mine.length) s.found++; if (fixed) s.fixed++; else failed.add(origin.get(i));
  }
  const keep = rules.filter((r) => !failed.has(r.id)); good[f.slice(0, 2)].push(...keep); bytes += JSON.stringify(keep).length;
  console.log(f, JSON.stringify({ converted: all.length, inFormat: rules.length, reasons: why, found: pc(s.found, s.wrong), samePlaceAndFix: pc(s.fixed, s.wrong), falseHits: pc(s.falseHits, s.right), passAllExamples: keep.length, ofTheseOnByDefault: keep.filter((r) => r.on).length }));
}
console.log('bytes of the passing rules', bytes);
for (const lang of ['de', 'en']) {
  const lines = []; for (const l of fs.readFileSync(path.join(dir, `${lang}.txt`), 'utf8').split('\n').filter((x) => x.length > 60)) { const s = l.split(/(?<=[.!?]) (?=\p{Lu})/u); for (let i = 0; i < s.length; i += 2) lines.push(s.slice(i, i + 2).join(' ')); }
  const text = lines.slice(0, 500), t0 = performance.now(), engine = createEngine({ rules: good[lang], language: lang }), start = performance.now() - t0;
  const run = () => { const each = text.map((l) => { const t = performance.now(); engine.lines([l]); return performance.now() - t; }).sort((a, b) => a - b); return { all: each.reduce((a, b) => a + b).toFixed(0), median: each[250].toFixed(2), longest: each[499].toFixed(1) }; };
  console.log(lang, JSON.stringify({ rules: good[lang].length, start: start.toFixed(0), first: run(), second: run() }), 'ms');
}
