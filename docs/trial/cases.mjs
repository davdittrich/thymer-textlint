// PROTOTYPE, throwaway. The cases of review rounds 2 to 5 that need no browser. Run: node docs/trial/cases.mjs <folder of thymer-languagetool>
import path from 'node:path'; import { pathToFileURL } from 'node:url'; import { isDeepStrictEqual as eq } from 'node:util';
const lt = path.resolve(process.argv[2] ?? path.join(import.meta.dirname, '../../../thymer-languagetool'));
const { buildChunks, mapMatches } = await import(pathToFileURL(path.join(lt, 'src/text.js')));
const { createEngine, sentences, resolve } = await import('./engine.mjs'); const { createWorkerClient } = await import('./worker-client.mjs');
const { checkLines } = await import('./check-lines.mjs').catch(() => ({})); const { write } = await import('./write.mjs').catch(() => ({})); const { detect } = await import('./language.mjs').catch(() => ({}));
let bad = 0; const is = async (name, get, want) => { let got; try { got = await get(); } catch (e) { got = `${e}`; } const ok = eq(got, want); if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : `\n       got  ${JSON.stringify(got)}\n       want ${JSON.stringify(want)}`); };

// Fixes: a word that is deleted, and the form of the letters
const rules = [['actually', ''], ['basically', ''], ['very', ''], ['utilize', 'use'], ['mac', 'macOS'], ['a', 'an'], ['webpack', 'webpack']].map(([w, f]) => ({ id: w, pattern: [w], fix: [f], message: 'm' }));
const engine = createEngine({ rules, language: 'en' });
const T = (text, type = 'text') => ({ type, text });
const fix = (...segs) => { segs = segs.map((s) => typeof s === 'string' ? T(s) : s); const c = buildChunks([{ id: 'l', segments: segs }], Infinity).chunks[0]; const [i] = mapMatches(c, engine.lines([c.plainText])[0], 'n', false); if (!i?.replacements.length) return i ? 'advice' : 'none'; return write(i, i.replacements[0], segs)?.map((s) => s.text ?? s.type).join('|') ?? 'skipped'; };
await is('delete at the start', () => fix('Actually this works.'), 'This works.');
await is('delete in the middle', () => fix('This actually works.'), 'This works.');
await is('delete at the end', () => fix('It is very'), 'It is');
await is('delete before a comma is advice', () => fix('Basically, we go.'), 'advice');
await is('delete a bold word', () => fix('is ', T('very', 'bold'), ' good'), 'is|| good');
await is('delete at the start of a bold part', () => fix('is ', T('very good', 'bold')), 'is |good');
await is('delete, then a bold word gets the capital', () => fix('Actually ', T('this', 'bold')), '|This');
await is('delete after a sentence', () => fix('Yes. Actually it is.'), 'Yes. It is.');
await is('capital inside a sentence', () => fix('How to Utilize Tools'), 'How to Use Tools');
await is('all capitals', () => fix('UTILIZE it'), 'USE it');
await is('one letter is not all capitals', () => fix('A apple'), 'An apple');
await is('own capitals stay', () => fix('Mac users'), 'macOS users');

await is('capital at the start, although a later word has one', () => createEngine({ rules: [{ id: 'r', pattern: ['letztes', 'endes'], fix: ['letzten Endes'], message: 'm' }], language: 'de' }).lines(['Letztes Endes geht es.'])[0][0].replacements[0].value, 'Letzten Endes');
await is('German: a noun becomes an adjective', () => createEngine({ rules: [{ id: 'r', pattern: ['laktose', 'intolerant'], fix: ['laktoseintolerant'], message: 'm' }], language: 'de' }).lines(['Ich bin Laktose intolerant.'])[0][0].replacements[0].value, 'laktoseintolerant');

// Messages with parts
const lines = (rule, text) => createEngine({ rules: [{ id: 'r', fix: [], message: 'm', ...rule }], language: 'en' }).lines([text])[0];
await is('message with parts', () => lines({ pattern: ['you', { word: [{ re: '.*' }] }], message: ['Did you mean "', { n: 1 }, ' should ', { n: 2 }, '"?'] }, 'you shoot')[0].message, 'Did you mean "you should shoot"?');
await is('find replaces every hit', () => lines({ pattern: [{ word: [{ re: 'x-x-x' }] }], fix: [[{ n: 1, find: '-', put: '' }]] }, 'x-x-x')[0].replacements[0].value, 'xxx');
await is('firstupper', () => lines({ pattern: ['ab'], fix: [[{ n: 1, letters: 'firstupper' }, '!']] }, 'aB')[0].replacements[0].value, 'Ab!');

// Overlaps: take the best finding first, then each one that touches none taken before
const m = (id, offset, length, fixes = 0) => ({ offset, length, replacements: Array(fixes).fill({ value: 'x' }), rule: { id } });
await is('chain A-B-C keeps A and C', () => resolve([m('A', 0, 5), m('B', 4, 4), m('C', 7, 5)]).map((x) => x.rule.id), ['A', 'C']);
await is('a fix beats longer advice', () => resolve([m('long', 0, 20), m('fix', 3, 4, 1)]).map((x) => x.rule.id), ['fix']);

// Own expression that JavaScript cannot read
await is('unreadable own expression goes off, the others work', () => { const failed = []; const e = createEngine({ rules: [], language: 'en', own: [{ id: 'own.1', text: '(abc', message: 'm' }, { id: 'own.2', text: 'abc', message: 'm' }], onFail: (id) => failed.push(id) }); return [failed, e.lines(['abc'])[0].length]; }, [['own.1'], 1]);
await is('sentence end after a quote, none after an abbreviation', () => sentences('He said "no." Then he left, e.g. Tuesday. Dr. Who came.', 'en').map(([, s]) => s.trim()), ['He said "no."', 'Then he left, e.g. Tuesday.', 'Dr. Who came.']);

// Failures: `bad` lines hang. A broken worker never answers.
const run = async (texts, badText, broken = false) => { let starts = 0; const start = () => { starts++; let dead; const w = { terminate() { dead = true; }, postMessage(q) { if (!q.lines || broken || q.lines.some((l) => l.text === badText)) return; queueMicrotask(() => { if (!dead) w.onmessage({ data: { n: q.n, matches: Object.fromEntries(q.lines.map((l) => [l.id, ['x']])) } }); }); } }; return w; };
  const client = createWorkerClient({ start, limit: 10, onOff() {} }); client.configure({ rules: [], own: [] }); const skipped = new Set(), found = new Map();
  const go = () => checkLines({ lines: texts.map((text, i) => ({ id: `${i}`, text })), sizes: [2, 3], check: client.check, skipped, onAnswer: (a) => { for (const k in a.matches) found.set(k, a.matches[k]); } });
  const first = await go(), after = starts, second = await go(); return { first, second, found: found.size, skipped: skipped.size, starts: after, more: starts - after }; };
await is('one line that hangs is skipped, the rest is checked', () => run(['a', 'b', 'c', 'BAD', 'd', 'e', 'f'], 'BAD'), { first: 'done', second: 'done', found: 6, skipped: 1, starts: 3, more: 0 });
await is('two equal lines that hang cost one search', () => run(['a', 'b', 'BAD', 'BAD', 'c'], 'BAD'), { first: 'done', second: 'done', found: 3, skipped: 1, starts: 3, more: 0 });
await is('a broken worker stops checking', () => run(['a', 'b', 'c'], null, true).then((r) => r.first), 'broken');

// Language
for (const [want, text] of [['en', 'Call Anna about the invoice. Book flights to Rome.'], [null, 'Milk, eggs, bread, coffee.'], ['de', 'Wir müssen den Entwurf fertig machen.'], [null, 'Bonjour, je suis en vacances.'], [null, '']]) await is(`language: ${text || '(empty)'}`, () => detect([text]), want);

// Review round 3
const { decide } = await import('./language.mjs'); const { createUndo } = await import('./undo.mjs').catch(() => ({}));
const ids = (rules, text, more) => createEngine({ rules: rules.map((r) => ({ fix: [], message: 'm', ...r })), language: 'en', ...more }).lines([text]).map(resolve)[0].map((x) => [x.rule.id, text.slice(x.offset, x.offset + x.length)]);
await is('not in a line rule', () => ids([{ id: 'r', line: 'foo\\w+', not: ['foobar'] }], 'foobar and food'), [['r', 'food']]);
await is('a line rule finds nothing in the mark of a link', () => ids([{ id: 'r', line: 'see <|seg|go' }], 'see <seg/> and go'), [['r', 'go']]);
await is('an own expression finds nothing in the mark of a link', () => ids([], 'see <seg/> and seg', { own: [{ id: 'o', text: 'seg', message: 'm' }] }), [['o', 'seg']]);
await is('own expression: \\b beside an umlaut', () => ids([], 'geh über die Brücke', { own: [{ id: 'o', text: '\\büber\\b', message: 'm' }] }), [['o', 'über']]);
await is('own expression: \\w fits an umlaut', () => ids([], 'die Schönheit', { own: [{ id: 'o', text: '\\w+heit', message: 'm' }] }), [['o', 'Schönheit']]);
await is('own expression: a space stays one space', () => ids([], 'a  b', { own: [{ id: 'o', text: 'a b', message: 'm' }] }), []);
await is('own expression without a fix is advice', () => createEngine({ rules: [], language: 'en', own: [{ id: 'o', text: 'x', fix: '', message: 'm' }] }).lines(['x'])[0][0].replacements, []);
await is('equal findings: the first rule wins', () => ids([{ id: 'first', pattern: [{ word: [{ re: 'a+' }] }, 'zebra'] }, { id: 'second', pattern: ['aa', { word: [{ re: 'z.*' }] }] }], 'aa zebra'), [['first', 'aa zebra']]);
await is('a rule can only lower a capital', () => fix('Use Webpack here.'), 'Use webpack here.');

await is('the mark of a link is no word for the language', () => detect(['die <seg/> <seg/> <seg/> <seg/> <seg/> <seg/> <seg/>']), 'de');
const de = 'Wir müssen den Entwurf fertig machen, weil der Kunde ihn schon morgen in der Sitzung sehen will.';
await is('a short heading does not fix the language', () => { const a = decide({ texts: ['Update for Team'] }), b = decide({ kept: a.keep, texts: ['Update for Team', de] }); return [a.language, a.keep, b.language, b.keep]; }, ['en', null, 'de', 'de']);
await is('a kept language stays', () => decide({ kept: 'de', texts: ['This is the text that we have now.'] }).language, 'de');
await is('the choice of the user wins', () => decide({ choice: 'en', kept: 'de', texts: [de] }).language, 'en');
await is('the setting for undecided notes is not kept', () => decide({ texts: ['Milch, Eier, Brot, Kaffee, Butter, Mehl, Zucker, Salz, Pfeffer, Nudeln, Reis, Tomaten, Gurken'], undecided: 'de' }), { language: 'de', keep: null });

// Own expressions that hang: own.1 and own.3 hang on every line
await is('two own expressions hang: both go off, no line is blamed', async () => { const off = []; let starts = 0;
  const start = () => { starts++; let own, dead; const w = { terminate() { dead = true; }, postMessage(q) { const tell = (data) => queueMicrotask(() => { if (!dead) w.onmessage({ data }); }); if (!q.lines) { own = q.own; return; } if (q.lines.length) for (const o of own) { tell({ running: o.id }); if (o.hangs) return; tell({ running: null }); } tell({ n: q.n, failed: ['own.4'], matches: Object.fromEntries(q.lines.map((l) => [l.id, []])) }); } }; return w; };
  const client = createWorkerClient({ start, limit: 10, onOff: (id) => off.push(id) }); client.configure({ rules: [], own: [{ id: 'own.1', hangs: true }, { id: 'own.2' }, { id: 'own.3', hangs: true }, { id: 'own.4' }] });
  const skipped = new Set(); const r = await checkLines({ lines: ['a', 'b', 'c'].map((t) => ({ id: t, text: t })), sizes: [2], check: client.check, skipped, onAnswer() {} }); return { r, off, skipped: skipped.size, starts }; }, { r: 'done', off: ['own.1', 'own.3', 'own.4'], skipped: 0, starts: 3 });

// Revert lists
const undoOf = () => { const open = new Set(['A', 'B']), calls = []; let close = null, time = 0; const timers = [];
  const apply = async (changes) => { calls.push(changes.map((c) => c.lineId).join()); await null; if (close) { open.delete(close); const closed = changes.slice(1); close = null; return { closed }; } return { closed: [] }; };
  const u = createUndo({ apply, isOpen: (n) => open.has(n), clock: { setTimeout: (fn, ms) => timers.push([time + ms, fn]) } });
  return { u, open, calls, closing: (n) => { close = n; }, later: (ms) => { time += ms; for (const [t, fn] of timers.splice(0)) if (t <= time) fn(); else timers.push([t, fn]); } }; };
const ch = (noteId, ...ls) => ls.map((lineId) => ({ noteId, lineId }));
await is('revert: a note that closes in between keeps its other lines', async () => { const t = undoOf(); t.u.add(ch('A', 'l1', 'l2', 'l3')); t.closing('A'); await t.u.revert(); t.later(500); const closed = t.u.next(); t.open.add('A'); const again = t.u.next(); await t.u.revert(); return [closed, again, t.calls]; }, [null, 'A', ['l1,l2,l3', 'l2,l3']]);
await is('revert: a closed note does not block an older list', async () => { const t = undoOf(); t.u.add(ch('A', 'l1')); t.u.add(ch('B', 'l9')); t.open.delete('B'); await t.u.revert(); return t.calls; }, ['l1']);
await is('revert: a double-click reverts one list', async () => { const t = undoOf(); t.u.add(ch('A', 'l1')); t.u.add(ch('A', 'l2')); const p = t.u.revert(); await t.u.revert(); await p; await t.u.revert(); const early = [...t.calls]; t.later(500); await t.u.revert(); return [early, t.calls]; }, [['l2'], ['l2', 'l1']]);
await is('revert: at most 20 lists, none empty', async () => { const t = undoOf(); for (let i = 0; i < 25; i++) t.u.add(ch('A', `l${i}`)); t.u.add([]); let n = 0; while (t.u.next()) { await t.u.revert(); t.later(500); n++; } return [n, t.calls[0]]; }, [20, 'l24']);

// Review round 4
const { createWriter } = await import('./write.mjs'); const { fromTemplate } = await import('./template.mjs').catch(() => ({}));
await is('revert: a deleted line does not block an older list', async () => { const lines = { l1: 'x' }, seen = [];
  const w = createWriter({ isOpen: () => true, line: (c) => { seen.push(c.lineId); return c.lineId in lines ? { segments: lines[c.lineId], write: async (s) => { lines[c.lineId] = s; return true; } } : null; } });
  const u = createUndo({ apply: w.apply, isOpen: () => true, clock: { setTimeout: (fn) => fn() } }); const c = (lineId, base, next) => ({ noteId: 'A', lineId, base, next, fixes: 1 });
  u.add([c('l1', 'x', 'old')]); u.add([c('gone', 'x', 'old')]); const a = await u.revert(), b = await u.revert(); return [a.skipped, a.closed.length, b.applied, lines.l1, seen]; }, [1, 0, 1, 'old', ['gone', 'l1', 'l1']]);
await is('writer: a note that is not open gives closed, and the line is not read', async () => { let reads = 0; const w = createWriter({ isOpen: () => false, line: () => { reads++; return null; } }); const r = await w.apply([{ noteId: 'A', lineId: 'l', base: 'a', next: 'b', fixes: 2 }]); return [r.closed.length, r.skipped, r.applied, reads]; }, [1, 2, 0, 0]);
const ownFix = (text, fix, line) => createEngine({ rules: [], language: 'en', own: [{ id: 'o', text, fix, message: 'm' }] }).lines([line])[0].map((x) => x.replacements.map((r) => r.value));
await is('own expression: the fix keeps what the expression sees around the match', () => ownFix('(?<=foo )bar', 'baz', 'foo bar'), [['baz']]);
await is('own expression: $1 comes from the original match', () => ownFix('(?<=foo )(b)ar', '$1ee', 'foo bar'), [['bee']]);
await is('own expression: a group that took no part is empty', () => ownFix('(x)?bar', '$1car', 'bar'), [['car']]);
await is('own expression: a fix equal to the text is advice', () => ownFix('bar', 'bar', 'a bar'), [[]]);
await is('a new setting during the empty request is no broken worker', async () => { let now = true, n = 0; const check = async () => { if (++n === 2) now = false; return null; }; return checkLines({ lines: [{ id: '1', text: 'a' }], sizes: [1], check, skipped: new Set(), onAnswer() {}, current: () => now }); }, 'old');
const slots = { prep: ['in terms of', 'as part of', 'in view of'], noun: ['goals', 'plans'], w: ['a', 'the', 'one of the'] };
const temp = (t, text) => createEngine({ rules: fromTemplate(t, slots).map((pattern, i) => ({ id: `t${i}`, pattern, fix: [], message: 'm' })), language: 'en' }).lines([text]).map(resolve)[0].map((f) => text.slice(f.offset, f.offset + f.length));
await is('template: every listed value fits', () => ['in terms of goals', 'as part of plans', 'in view of plans'].map((t) => temp('{prep} {noun}', `We go ${t}.`)[0]), ['in terms of goals', 'as part of plans', 'in view of plans']);
await is('template: a mixture of two values does not fit', () => temp('{prep} {noun}', 'We go in part of plans.'), []);
await is('template: single words are one rule, other values are grouped', () => ['{noun}', '{w} {noun}', '{prep} {noun}', '{prep} {w} {noun}'].map((t) => fromTemplate(t, slots).length), [1, 2, 2, 4]);
// Review round 5
await is('delete before the end of a sentence, after a comma: advice', () => fix('It works, actually.'), 'advice');
await is('delete the only word in brackets: advice', () => fix('It works (basically).'), 'advice');
await is('delete the only word of a line: advice', () => fix('Actually'), 'advice');
await is('delete after a comma, before a word', () => fix('It works, actually we know.'), 'It works, we know.');
await is('delete one of two words before a comma: advice', () => fix('The very, small dog'), 'advice');
await is('delete beside a link', () => fix('See ', { type: 'linkobj', link: 'x' }, ' actually.'), 'See |linkobj|.');
const swap = (from, to, text) => createEngine({ rules: [{ id: 'r', pattern: from.split(' '), fix: [to], message: 'm' }], language: 'en' }).lines([text])[0].map((x) => x.replacements.map((r) => r.value))[0];
await is('a/an: a new first sound is advice', () => [swap('approximate', 'rough', 'an approximate value'), swap('component', 'element', 'a component of it'), swap('beneficial', 'useful', 'a beneficial tool'), swap('advantageous', 'useful', 'An advantageous tool')], [[], [], ['useful'], []]);
await is('a/an: the same first sound keeps the fix', () => swap('additional', 'extra', 'an additional tool'), ['extra']);
await is('a/an: a deleted word before another first sound is advice', () => [swap('extremely', '', 'an extremely good tool'), swap('very', '', 'a very good tool')], [[], ['']]);
const term = (text, more) => createEngine({ rules: [{ id: 'r', pattern: [{ word: [{ re: 'front-ends?' }] }], fix: [[{ n: 1, find: 'front-end(.*)', put: 'frontend$1', ...more }]], message: 'm' }], language: 'en' }).lines([text])[0].map((x) => x.replacements[0]?.value);
await is('find ignores the case, and the fix copies the letters', () => ['front-ends', 'Front-ends', 'FRONT-ENDS'].map((w) => term(w)[0]), ['frontends', 'Frontends', 'FRONTENDS']);
await is('find with `case` distinguishes the case', () => ['front-ends', 'Front-ends'].map((w) => term(w, { case: true })[0]), ['frontends', undefined]);
const own5 = (o, text, language = 'en') => createEngine({ rules: [], language, own: [{ id: 'own.1', message: 'm', ...o }] }).lines([text])[0].map((x) => [text.slice(x.offset, x.offset + x.length), x.replacements.map((r) => r.value), x.own]);
await is('own phrase: words in any case, the fix copies the letters', () => own5({ regex: false, text: 'touch base', fix: 'talk' }, 'Touch base soon'), [['Touch base', ['Talk'], 1]]);
await is('own phrase: * stands for letters, also umlauts', () => own5({ regex: false, text: 'grün*' }, 'die grünsten Bäume', 'de'), [['grünsten', [], 1]]);
await is('own phrase: signs mean themselves', () => own5({ regex: false, text: 'c.t' }, 'cat c.t'), [['c.t', [], 1]]);
await is('own expression: the fix stays as typed', () => own5({ regex: true, text: 'touch base', fix: 'talk' }, 'Touch base soon'), [['Touch base', ['talk'], 1]]);
const failing = async (mode) => { let starts = 0; const start = () => { starts++; if (mode === 'throws') throw new Error('no worker'); const w = { terminate() {}, postMessage() {} }; if (starts < 50) setTimeout(() => w.onerror?.(), 0); return w; };
  const c = createWorkerClient({ start, limit: 10, onOff() {} }); c.configure({ rules: [], own: [] }); await new Promise((r) => setTimeout(r, 30)); const idle = starts; const a = [await c.check({ lines: [] }), await c.check({ lines: [] })]; await new Promise((r) => setTimeout(r, 30)); return [idle, a, starts]; };
await is('a worker that fails at its start: one start per request', () => failing('error'), [0, [null, null], 2]);
await is('start() throws: no answer', () => failing('throws'), [0, [null, null], 2]);
await is('many lines hang: the search stops after three, and the next check goes on', async () => { const skipped = new Set(); let calls = 0; const check = async ({ lines }) => { calls++; return lines.some((l) => l.text.startsWith('BAD')) ? null : { matches: {} }; };
  const go = () => checkLines({ lines: ['BAD1', 'BAD2', 'BAD3', 'BAD4', 'a'].map((text) => ({ id: text, text })), sizes: [10], check, skipped, onAnswer() {} }); return [await go(), skipped.size, await go(), skipped.size]; }, ['broken', 3, 'done', 4]);
const wr = (after) => { const now = { l: 'a' }; const w = createWriter({ isOpen: () => true, line: () => ({ segments: now.l, write: async (s) => { now.l = s; return true; } }), pause: async () => { if (after !== undefined) now.l = after; } }); return w.apply([{ noteId: 'A', lineId: 'l', base: 'a', next: 'b', fixes: 2 }]).then((r) => [r.applied, r.unknown, r.skipped, r.undo.length]); };
await is('writer: a line that still has the new text is applied', () => wr(), [2, 0, 0, 1]);
await is('writer: a line that the editor overwrote is unknown', () => wr('a typed'), [0, 2, 0, 1]);
console.log(bad ? `${bad} failed` : 'all passed'); process.exitCode = bad ? 1 : 0;
