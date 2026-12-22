// PROTOTYPE, throwaway. The engine on the rule format of the design. No DOM, no globals.
import { NO_END, LINK, latin } from './language.mjs';
const TOKEN = /<seg\/>|[\p{L}\p{N}\p{M}_]+(?:[-‑][\p{L}\p{N}\p{M}_]+)*|\s+|[^\s]/gu;
const START = { text: '', low: '', at: 0, space: false };
/** English contractions split as in LanguageTool: do + n't, it + 's. `key` holds the plain apostrophe. */
export function tokens(s, language) {
  let out = []; let space = false;
  for (const m of s.matchAll(TOKEN)) { if (/^\s/.test(m[0])) { space = true; continue; } out.push({ text: m[0], low: m[0].toLowerCase(), at: m.index, space }); space = false; }
  for (const t of out) if (t.text === '’') t.key = t.low = "'";
  if (language === 'en') {
    const o = [];
    for (let i = 0; i < out.length; i++) {
      const [a, b, c] = [out[i], out[i + 1], out[i + 2]];
      if (b && c && /^['’]$/.test(b.text) && !b.space && !c.space && /\p{L}$/u.test(a.text)) {
        const nt = /^t$/i.test(c.text) && /n$/i.test(a.text) && a.text.length > 1;
        if (nt || /^(s|m|re|ll|ve|d)$/i.test(c.text)) {
          const head = nt ? a.text.slice(0, -1) : a.text, tail = (nt ? a.text.slice(-1) : '') + b.text + c.text, key = tail.replace('’', "'");
          o.push({ ...a, text: head, low: head.toLowerCase() }, { text: tail, key, low: key.toLowerCase(), at: a.at + head.length, space: false }); i += 2; continue;
        }
      }
      o.push(a);
    }
    out = o;
  }
  return out;
}
export function sentences(line, language) {
  const out = []; let from = 0; const no = NO_END[language];
  for (const m of line.matchAll(/[.!?…]+["“”»')\]]*\s+(?=[\p{Lu}"„“«(\d])/gu)) { const e = m.index + m[0].length; if (no?.test(line.slice(Math.max(from, m.index - 8), m.index + 1))) continue; out.push([from, line.slice(from, e)]); from = e; }
  if (from < line.length) out.push([from, line.slice(from)]);
  return out;
}
const regex = (src, flags) => new RegExp(latin(src), `${flags}u`);
const LETTER = '[\\p{L}\\p{N}\\p{M}]';
/** The words of an own phrase as positions. `*` stands for any letters inside a word. */
const phrase = (text, language) => text.trim().split(/\s+/).flatMap((w) => (w.includes('*') ? [{ word: [{ re: w.split('*').map((s) => s.replace(/[\\^$.*+?()[\]{}|/-]/g, '\\$&')).join(`${LETTER}*`) }] }] : tokens(w, language).map((t) => t.key ?? t.text)));
/** A list of tests as one set of any-case words, one of exact words, and expressions. */
const matcher = (list) => {
  if (!list) return null;
  const m = { low: new Set(), exact: new Set(), re: [], start: false, end: false };
  for (const t of list) {
    if (typeof t === 'string') m.low.add(t.toLowerCase());
    else if (t.at) m[t.at] = true;
    else if (t.is) for (const w of t.is) m.exact.add(w);
    else m.re.push(regex(`^(?:${t.re})$`, t.case ? '' : 'i'));
  }
  return m;
};
const hits = (m, t) => (m.start && t === START) || (m.end && t.last) || m.low.has(t.low) || m.exact.has(t.key ?? t.text) || m.re.some((r) => r.test(t.key ?? t.text));
const compile = (p) => {
  if (typeof p === 'string') p = { word: [p] };
  const min = p.min ?? 1;
  return { word: matcher(p.word), but: matcher(p.but), before: matcher(p.before), after: matcher(p.after), min, max: p.max === -1 ? 99 : p.max ?? Math.max(1, min), gap: p.gap ?? 0, space: p.space };
};
function fits(p, ts, i) {
  const t = ts[i];
  if (i === 0) return Boolean(p.word?.start);
  if (t.text === LINK) return false;
  if (p.space !== undefined && p.space !== t.space) return false;
  if (p.word && !hits(p.word, t)) return false;
  if (p.but && hits(p.but, t)) return false;
  return !(p.before && hits(p.before, ts[i - 1]));
}
/** The end of a match that starts at `i`, or -1. `failed` keeps failures for patterns with a gap without a limit: whether the rest fits does not depend on the start. */
function match(ps, ts, k, i, pos, failed) {
  if (k === ps.length) return i;
  if (failed?.has(k * ts.length + i)) return -1;
  const p = ps[k];
  let n = 0; while (n < p.max && i + n < ts.length && fits(p, ts, i + n)) n++;
  for (let c = n; c >= p.min; c--) {
    pos[k] = c ? [i, i + c - 1] : null;
    const e = i + c, gap = c ? (p.gap === -1 ? ts.length : p.gap) : 0;
    for (let g = 0; g <= gap && e + g <= ts.length; g++) {
      if (c && p.after && ts[e + g] && hits(p.after, ts[e + g])) break; // like LanguageTool: also the word that fits next
      const r = match(ps, ts, k + 1, e + g, pos, failed);
      if (r >= 0) return r;
      if (k + 1 === ps.length) break;
    }
  }
  failed?.add(k * ts.length + i);
  return -1;
}
const memo = (ps) => (ps.some((p) => p.gap === -1) ? new Set() : undefined);
/** `t` in the form of `old`: "Utilize" gives "Use", "UTILIZE" gives "USE". A first word with own capitals stays, and so does a rule about capitals. */
const like = (old, t) => {
  const w = t.split(/\s/)[0];
  if (w !== w.toLowerCase() || t === old.toLowerCase() || !/^\p{Lu}/u.test(old)) return t;
  return /\p{L}.*\p{L}/u.test(old) && old === old.toUpperCase() ? t.toUpperCase() : LETTERS.startupper(t);
};
/** Findings that report the same words count as one: the user's own first, then a fix, the longer, the earlier, the first rule. */
export function resolve(found) {
  const better = (a, b) => (b.own ?? 0) - (a.own ?? 0) || Boolean(b.replacements.length) - Boolean(a.replacements.length) || b.length - a.length || a.offset - b.offset || (a.at ?? 0) - (b.at ?? 0);
  const out = []; for (const f of [...found].sort(better)) if (!out.some((o) => f.offset < o.offset + o.length && o.offset < f.offset + f.length)) out.push(f);
  return out.sort((a, b) => a.offset - b.offset);
}
/** A word can go only if a word follows it, or if one stands before it and no comma, semicolon or colon follows. */
const wordBefore = new RegExp(`(?:${LETTER}|${LINK})\\s*$`, 'u'), wordAfter = new RegExp(`^\\s*(?:${LETTER}|${LINK})`, 'u');
const deletable = (before, after) => wordAfter.test(after) || (wordBefore.test(before) && !/^\s*[,;:]/.test(after));
/** Does the text start with a vowel sound? A short list of exceptions, no dictionary. */
const vowel = (s) => /^(?:hour|honest|honou?r|heir|(?!eu|uni(?![nm])|us[aeiu]|ut[ei]|ur[aeio]|ubi|one(?![a-z])|once)[aeiou])/i.test(s);
/** After "a" or "an", a replacement or the next word must start with the same kind of sound. */
const safe = (text, from, to, value, language) => {
  const before = text.slice(Math.max(0, from - 20), from), after = text.slice(to);
  if (value === '' && !deletable(before, after)) return false;
  return language !== 'en' || !/(?:^|[^\p{L}\p{N}])an?\s+$/iu.test(before) || vowel(text.slice(from)) === vowel((value + after).trimStart());
};
const LETTERS = { startupper: (t) => t.charAt(0).toUpperCase() + t.slice(1), startlower: (t) => t.charAt(0).toLowerCase() + t.slice(1), alllower: (t) => t.toLowerCase(), allupper: (t) => t.toUpperCase(), firstupper: (t) => t.charAt(0).toUpperCase() + t.slice(1).toLowerCase(), preserve: (t, old) => like(old, t) };

/** `$1` to `$9` come from the match in the line, because the matched text alone can fail the expression again. */
const ownFix = (fix, m) => { const value = (fix ?? '').replace(/\$([1-9])/g, (s, n) => (n < m.length ? m[n] ?? '' : s)); return value && value !== m[0] ? [{ value }] : []; };

export function createEngine({ rules, language, own: patterns = [], onRun = () => {}, onFail = () => {}, capital = true }) {
  const byWord = new Map(), byRe = [], always = [], line = [], vocab = new Map(), dead = new Set();
  const own = [], phrases = patterns.filter((o) => o.regex === false).map((o) => ({ id: o.id, pattern: phrase(o.text, language), fix: o.fix ? [o.fix] : [], message: o.message, group: 'own', own: 1 }));
  for (const o of patterns) if (o.regex !== false) try { own.push({ ...o, re: regex(o.text, 'gi') }); } catch { onFail(o.id); }
  const parts = (f) => (typeof f === 'string' ? [f] : f).map((x) => (x.find ? { ...x, find: regex(x.find, x.case ? 'g' : 'gi') } : x));
  const index = (w, r) => { const k = w.toLowerCase(); const a = byWord.get(k); if (a) a.push(r); else byWord.set(k, [r]); };
  for (const [at, rule] of [...rules, ...phrases].entries()) {
    const fix = rule.fix.map(parts), message = parts(rule.message);
    if (rule.line !== undefined) { const flags = rule.case ? 'g' : 'gi'; line.push({ at, rule, fix, message, re: regex(rule.line, flags), not: (rule.not ?? []).map((x) => regex(x, flags)) }); continue; }
    const r = { at, rule, fix, message, ps: rule.pattern.map(compile), not: (rule.not ?? []).map((a) => a.map(compile)) };
    let best = null, re = null;
    for (const p of r.ps) {
      if (p.min < 1 || !p.word || p.word.start || p.word.end) continue;
      if (p.word.re.length) { if (!p.word.re.some((x) => /^\^\(\?:\.[*+]\)\$$/.test(x.source))) re ??= p.word; continue; }
      const list = [...p.word.low, ...p.word.exact];
      const cost = list.length + (list.some((w) => w.length < 4) ? 50 : 0);
      if (!best || cost < best.cost) best = { cost, list };
    }
    if (best) for (const w of best.list) index(w, r); else if (re) byRe.push([re, r]); else always.push(r);
  }
  const candidates = (t) => {
    let c = vocab.get(t.key ?? t.text);
    if (!c) { c = [...(byWord.get(t.low) ?? [])]; for (const [m, r] of byRe) if (hits(m, t)) c.push(r); vocab.set(t.key ?? t.text, c); }
    return c;
  };
  /** For each word, the furthest end of a `not` pattern that starts there or before. One pass per rule and sentence. */
  const reach = (r, ts) => {
    const to = new Array(ts.length).fill(-1);
    for (const p of r.not) { const failed = memo(p); for (let i = 0; i < ts.length; i++) { const e = match(p, ts, 0, i, [], failed); if (e > i) to[i] = Math.max(to[i], e); } }
    for (let i = 1; i < to.length; i++) to[i] = Math.max(to[i], to[i - 1]);
    return to;
  };
  /** The words of a position. */
  const words = (ts, pos) => (n) => { const q = pos[n - 1]; let t = ''; if (q) for (let i = q[0]; i <= q[1]; i++) t += (i > q[0] && ts[i].space ? ' ' : '') + ts[i].text; return t; };
  const render = (parts, get) => parts.map((x) => {
    if (typeof x === 'string') return x;
    const old = get(x.n); let t = old;
    if (x.find) t = (x.case ? t : t.toLowerCase()).replace(x.find, x.put); // the finding then copies the letters of the match
    return x.letters ? LETTERS[x.letters](t, old) : t;
  }).join('');
  const finding = (rule, message, text, from, to, fixes, first) => {
    const old = text.slice(from, to);
    // In German a capital inside a sentence marks a noun, so a fix in lower case is meant: "Laktose intolerant", "laktoseintolerant".
    const copy = capital && (first || language !== 'de' || old === old.toUpperCase());
    const changed = [...new Set(fixes.map((f) => (copy ? like(old, f) : f)))].filter((f) => f !== old);
    if (fixes.some(Boolean) && !changed.length && capital && !rule.own) return null;
    const values = changed.filter((f) => safe(text, from, to, f, language));
    return { ...(rule.own && { own: 1 }), offset: from, length: to - from, message, replacements: values.map((value) => ({ value })), rule: { id: rule.id, category: { id: rule.group ?? '', name: rule.group ?? '' } } };
  };
  /** The hits of expressions, for a quick test whether a match touches one. */
  const spans = (text, list) => list.flatMap((re) => [...text.matchAll(re)].map((m) => [m.index, m.index + m[0].length]));
  const touches = (list, m) => list.some(([a, b]) => m.index < b && a < m.index + m[0].length);
  function bundled(text, links) {
    const out = [];
    for (const [base, s] of sentences(text, language)) {
      const ts = [START, ...tokens(s, language)];
      if (ts.length === 1) continue;
      ts.at(-1).last = true;
      const set = new Set(always); for (let i = 1; i < ts.length; i++) for (const r of candidates(ts[i])) set.add(r);
      for (const r of set) {
        if (dead.has(r.rule.id)) continue;
        try {
          const failed = memo(r.ps); let not = null;
          for (let i = 0; i < ts.length; i++) {
            const pos = []; const e = match(r.ps, ts, 0, i, pos, failed);
            if (e < 0 || e === i) continue;
            let a = i, b = e - 1;
            if (r.rule.mark) { const used = pos.slice(r.rule.mark[0] - 1, r.rule.mark[1]).filter(Boolean); if (!used.length) continue; a = used[0][0]; b = used.at(-1)[1]; }
            while (b > a && !ts[b]) b--;
            if (r.not.length && (not ??= reach(r, ts))[Math.min(e, ts.length) - 1] > i) continue;
            const A = ts[a || Math.min(1, ts.length - 1)], B = ts[b];
            const f = finding(r.rule, render(r.message, words(ts, pos)), text, base + A.at, base + B.at + B.text.length, r.fix.map((x) => render(x, words(ts, pos))), !/[\p{L}\p{N}]/u.test(s.slice(0, A.at)));
            if (f) out.push({ ...f, at: r.at });
            i = e - 1;
          }
        } catch (err) { dead.add(r.rule.id); onFail(r.rule.id); }
      }
    }
    for (const r of line) { let not = null; for (const m of text.matchAll(r.re)) {
      if (!m[0] || touches(links, m) || touches(not ??= spans(text, r.not), m)) continue;
      const f = finding(r.rule, render(r.message, (n) => m[n] ?? ''), text, m.index, m.index + m[0].length, r.fix.map((x) => render(x, (n) => m[n] ?? '')), !/[\p{L}\p{N}]/u.test(text.slice(sentences(text, language).findLast(([at]) => at <= m.index)[0], m.index)));
      if (f) out.push({ ...f, at: r.at });
    } }
    return out;
  }
  return {
    /** A batch of lines. Each expression of the user runs once over the batch, between two signals. */
    lines(texts) {
      const out = texts.map(() => []), links = texts.map((t) => (t.includes(LINK) ? spans(t, [/<seg\/>/g]) : []));
      for (const o of own) {
        onRun(o.id);
        texts.forEach((t, k) => { for (const m of t.matchAll(o.re)) if (m[0] && !touches(links[k], m)) out[k].push({ offset: m.index, length: m[0].length, message: o.message, replacements: ownFix(o.fix, m).filter((f) => safe(t, m.index, m.index + m[0].length, f.value, language)), own: 1, rule: { id: o.id, category: { id: 'own', name: 'My patterns' } } }); });
        onRun(null);
      }
      texts.forEach((t, k) => out[k].push(...bundled(t, links[k])));
      return out;
    },
    stats: { byWord: rules.length - byRe.length - always.length - line.length, byRe: byRe.length, always: always.length, line: line.length },
  };
}
