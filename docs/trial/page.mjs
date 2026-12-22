// PROTOTYPE, throwaway. A sample note with both plugins: LT's released underline and card code, twice.
import { buildChunks, mapMatches } from 'LT/src/text.js';
import { createMarks } from 'LT/src/marks.js';
import { createCard } from 'LT/src/card.js';
import { createWorkerClient } from './worker-client.mjs';
import { checkLines } from './check-lines.mjs';
const $ = (id) => document.getElementById(id);
const RULES = [
  { id: 'en.in-order-to', pattern: ['in', 'order', 'to'], fix: ['to'], message: '"to" is shorter.' },
  { id: 'en.utilize', pattern: ['utilize'], fix: ['use'], message: '"use" is simpler.' },
  { id: 'en.irregardless', pattern: ['irregardless'], fix: ['regardless'], message: '"irregardless" is not standard.' },
  { id: 'en.very', pattern: ['very'], fix: [], message: 'Consider a stronger word.' },
  { id: 'demo.slow', line: '(b+)+$', fix: [], message: 'A rule that hangs on one line of this demo.' },
];
const SLOW = 'b'.repeat(40) + '!', HANG = 'a'.repeat(40) + '!';
const lines = new Map(); // line ID -> text
const first = ['We utilize the tool in order to save time.', 'Irregardless of the weather, we go.', 'This is very good.'];
for (let i = 0; i < 40; i++) lines.set(`l${i}`, i < 3 ? first[i] : i === 20 ? 'In the middle we utilize a second tool.' : i === 39 ? 'At the end we utilize a third tool.' : `Plain line ${i + 1}.`);
const note = $('note');
const draw = (id) => { let el = note.querySelector(`[data-guid="${id}"]`); if (!el) { el = document.createElement('div'); el.className = 'listitem'; el.dataset.guid = id; el.innerHTML = '<div class="line-div"><span class="lineitem-text"></span></div>'; note.append(el); } el.querySelector('span').textContent = lines.get(id); };
for (const id of lines.keys()) draw(id);

const log = []; const say = (t) => { log.unshift(t); log.length = Math.min(log.length, 12); state(); };
let own = [], findings = new Map(), kept = 0, made = 0, status = 'checking', redraws = 0, broken = false; const skipped = new Set();
const checked = new Map(); let sentLines = 0; // line ID -> text of its last answer. Real notes compare the segments.
// Findings with a fix first: LT's `at` keeps the first of several with equal length.
const all = () => [...findings.values()].flat().sort((a, b) => Boolean(b.replacements.length) - Boolean(a.replacements.length));
// In a shadow root, so that a new status is no page change for the two plugins.
// On a <div> of its own, because Thymer keeps the element of a panel when a note opens in it, and a shadow root hides the content of its element.
const panelRoot = () => { const el = $('state'), host = el.querySelector(':scope > .prose-host') ?? el.appendChild(Object.assign(document.createElement('div'), { className: 'prose-host' })); return host.shadowRoot ?? host.attachShadow({ mode: 'open' }); }; // a second `attachShadow` throws
const panel = panelRoot(), style = document.createElement('style'); style.textContent = PROSE_PANEL_CSS;
const root = Object.assign(document.createElement('div'), { className: 'prose-panel' }); panel.replaceChildren(style, root); // a redraw replaces only the children of `root`
const state = () => {
  // Inside a shadow root, `document.activeElement` is only the host.
  const old = root.getRootNode().activeElement, keep = old && [old.name, old.value, old.selectionStart, old.selectionEnd];
  const input = document.createElement('input'), pre = document.createElement('pre'); input.name = 'search'; root.replaceChildren(input, pre);
  if (keep?.[0] === 'search') { input.value = keep[1]; input.focus(); input.setSelectionRange(keep[2], keep[3]); }
  pre.textContent = JSON.stringify({ status, skippedLines: skipped.size, linesSentAtLastCheck: sentLines, findings: all().map((f) => `${f.lineId}: ${f.ruleId}`), findingsKeptAtLastCheck: kept, findingsNewAtLastCheck: made, ownPatterns: own.map((o) => `${o.text}${o.off ? '  (turned off: it hung)' : ''}`), ourCard: Boolean(document.querySelector('.prose-card')), ltCard: Boolean(document.querySelector('.lt-card')), redraws, log }, null, 2); };

// --- LT's side: findings on the same words, from the same released code
const chunkOf = (id) => buildChunks([{ id, segments: [{ type: 'text', text: lines.get(id) }] }], Infinity).chunks[0];
const ltMarks = createMarks({ doc: document, highlights: CSS.highlights, onRedraw: () => ltCard?.refresh() });
const button = (root, text, fn) => { const b = document.createElement('button'); b.textContent = text; b.onclick = fn; root.append(b); return b; };
const drawCard = (title, long) => (root, issue) => { const p = document.createElement('p'); p.textContent = `${title}: ${issue.message}${long ? ' More text that LT could show here.'.repeat(4) : ''}`; root.append(p); for (const r of issue.replacements) button(root, r, () => { lines.set(issue.lineId, lines.get(issue.lineId).replace(issue.matchedText, r)); draw(issue.lineId); say(`${title} fixed "${issue.matchedText}"`); check(); }); button(root, 'Ignore', () => say(`${title}: ignore clicked`)); };
var ltCard = createCard({ doc: document, at: ltMarks.at, draw: drawCard('LT', true), clock: window });
const ltKnown = new Map(); // like LT, a line with the same text keeps its findings
const ltFind = (id, t) => { const key = `${id}:${t}`; if (!ltKnown.has(key)) ltKnown.set(key, [...t.matchAll(/utilize|irregardless|order/gi)].flatMap((m) => mapMatches(chunkOf(id), [{ offset: m.index, length: m[0].length, message: 'Possible problem.', replacements: [{ value: 'use' }], rule: { id: 'LT_RULE' } }], 'note'))); return ltKnown.get(key); };
const ltShow = () => ltMarks.set(new Map([[note, $('lt').checked ? [...lines].flatMap(([id, t]) => ltFind(id, t)) : []]]));

// --- our side: the three small adapters of the design
const ROOM = 120, LATER = 50;
const marks = createMarks({ doc: document, highlights: { set: (_, h) => CSS.highlights.set('prose-issue', h), delete: () => CSS.highlights.delete('prose-issue') }, onRedraw: () => { redraws++; follow('move'); } });
// Our card takes the side that LT's card leaves free, and keeps it. FAR makes LT's `place` choose that side; the word can still move.
const FAR = 1e6; let why = 'point', side = null, next = null;
const at = (target, x, y) => {
  if (why === 'close') return null;
  const hit = marks.at(target, x, y); if (!hit) return null;
  if (why === 'point') {
    const lt = document.querySelector('.lt-card'); next = !lt ? null : lt.getBoundingClientRect().top >= hit.rect.bottom - 1 ? 'above' : 'below';
    if (next && (next === 'above' ? hit.rect.top : document.documentElement.clientHeight - hit.rect.bottom) - 8 < ROOM) return null;
  }
  const { left, right, top, bottom } = hit.rect, on = why === 'point' ? next : side;
  return { ...hit, rect: { left, right, top: on === 'below' ? top - FAR : top, bottom: on === 'above' ? bottom + FAR : bottom } };
};
var card = createCard({ doc: document, at, draw: (root, issue) => { side = next; root.className = 'prose-card'; drawCard('Prose', false)(root, issue); }, clock: { setTimeout: (fn, ms) => setTimeout(fn, ms + LATER), clearTimeout: (t) => clearTimeout(t) } });
function follow(reason) { why = reason; card?.refresh(); why = 'point'; }
// LT's card opens while ours is open: ours closes. It opens on the other side at the next movement of the pointer.
new MutationObserver((records) => { if (records.some((r) => [...r.addedNodes].some((n) => n.classList?.contains('lt-card')))) follow('close'); state(); }).observe(document.body, { childList: true });

const url = URL.createObjectURL(new Blob([PROSE_WORKER], { type: 'text/javascript' }));
const deaf = () => ({ postMessage() {}, terminate() {} });
const client = createWorkerClient({ start: () => (broken ? deaf() : new Worker(url)), limit: 1000,
  onOff: (id) => { own.find((o) => o.id === id).off = true; say(`Own pattern ${id} hung. It is off, and a new worker runs.`); } });
const configure = () => { skipped.clear(); checked.clear(); client.configure({ rules: RULES, own: own.filter((o) => !o.off) }); };
// Advice on the same words, before each finding, as a code rule can give it.
const withAdvice = (list) => list.flatMap((m) => [{ ...m, message: 'Advice on the same words.', replacements: [], rule: { ...m.rule, id: `${m.rule.id}.advice` } }, m]);
const equal = (a, b) => a.ruleId === b.ruleId && a.id === b.id && a.lineText === b.lineText && a.message === b.message && a.replacements.join('\n') === b.replacements.join('\n');
let turn = 0, extra = false;
async function check() {
  const mine = ++turn; status = 'checking'; kept = made = sentLines = 0; state();
  const sent = new Map([...lines.keys()].filter((id) => lines.get(id)).map((id) => [id, chunkOf(id)]));
  const changed = [...sent].filter(([id, c]) => checked.get(id) !== c.plainText); sentLines = changed.length;
  const result = await checkLines({ lines: changed.map(([id, c]) => ({ id, text: c.plainText })), sizes: [20, 200], check: client.check, skipped, current: () => mine === turn, onAnswer: ({ matches }) => {
    for (const id in matches) {
      checked.set(id, sent.get(id).plainText);
      const old = findings.get(id) ?? [];
      findings.set(id, mapMatches(sent.get(id), extra ? withAdvice(matches[id]) : matches[id], 'note').map((f) => { const same = old.find((o) => equal(o, f)); same ? kept++ : made++; return same ?? f; }));
    }
    marks.set(new Map([[note, all()]]));
  } });
  if (result === 'old') return;
  if (result === 'broken') { status = 'stopped'; say('The worker does not answer. Checking stopped.'); return; }
  for (const [id, c] of sent) if (skipped.has(c.plainText)) findings.delete(id);
  marks.set(new Map([[note, all()]])); status = 'done'; ltShow(); state();
}
const actions = {
  editOther() { lines.set('l5', `Plain line 6, edited ${Date.now() % 1000}. We utilize it.`); draw('l5'); check(); },
  editThis() { lines.set('l20', 'In the middle we use a second tool.'); draw('l20'); check(); },
  hang() { lines.set('l10', HANG); draw('l10'); own.push({ id: `own.${own.length + 1}`, text: '(a+)+$', message: 'My pattern' }); configure(); check(); },
  goodOwn() { own.push({ id: `own.${own.length + 1}`, text: 'plain (line)', fix: 'simple $1', message: 'My pattern' }); configure(); check(); },
  slowLine() { lines.set('l12', SLOW); draw('l12'); lines.set('l13', SLOW); draw('l13'); check(); },
  breakWorker() { broken = true; configure(); check(); },
  repair() { broken = false; configure(); check(); },
  crash() { say('Worker crashed (simulated).'); client.crash(); },
  again() { configure(); check(); },
  sameWord() { extra = true; checked.clear(); check(); },
  scroll(id) { note.querySelector(`[data-guid="${id}"]`).scrollIntoView({ block: id === 'l0' ? 'start' : id === 'l39' ? 'end' : 'center' }); },
};
const WALKS = {
  'A. Open card during a check': [['Go to line 21', () => actions.scroll('l20')], 'Point at "utilize". Two cards open.', ['Edit another line', actions.editOther], 'Both cards stay open: "findingsKeptAtLastCheck" is above 0.', ['Edit line 21 itself', actions.editThis], 'The cards close, because the word is gone.'],
  'B. A pattern that hangs': [['Add a pattern that works', actions.goodOwn], ['Add the pattern (a+)+$ and a line that makes it hang', actions.hang], 'After 1 second here (5 in the plugin), the pattern is off. The other findings, also from the first pattern, are back.'],
  'C. The worker fails': [['Crash once', actions.crash], ['Check again', actions.again], ['A line on which a built-in rule hangs', actions.slowLine], '"skippedLines" is 1. All other lines have their findings.', ['A worker that never answers', actions.breakWorker], 'Checking stops and says so.', ['Check this note', actions.repair]],
  'D. Two cards on one word': [['Middle of the window', () => actions.scroll('l20')], ['Top', () => actions.scroll('l0')], ['Bottom', () => actions.scroll('l39')], 'Point at "utilize" each time. The cards must never cover each other or the word.', 'In line 1, point at "in" until our card opens, then move to "order". Ours closes and opens again on the other side.'],
};
const tabs = $('tabs'), steps = $('steps');
for (const [name, list] of Object.entries(WALKS)) button(tabs, name, () => { steps.replaceChildren(); list.forEach((s) => { const li = document.createElement('li'); if (typeof s === 'string') li.textContent = s; else button(li, s[0], s[1]); steps.append(li); }); });
tabs.querySelector('button').click();
$('lt').onchange = () => { ltShow(); state(); };
window.demo = { actions, lines, draw, check, all, own: () => own, status: () => status, skipped, client, state, panelRoot, sent: () => sentLines, configure };
configure(); check();
