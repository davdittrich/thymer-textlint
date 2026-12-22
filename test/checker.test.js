import test from 'node:test';
import assert from 'node:assert/strict';
import { createChecker } from '../src/checker.js';
import { fakeClock, settle } from './fakes.js';

const line = (id, text, more) => ({ id, parentId: null, type: 'text', blockStyle: null, segments: [{ type: 'text', text }], ...more });
/** A match on each "utilize". */
const answer = ({ lines }) => ({ n: 1, failed: [], matches: Object.fromEntries(lines.map(({ id, text }) => [id, [...text.matchAll(/utilize/g)].map((m) => ({
  offset: m.index, length: 7, message: 'm', replacements: [], rule: { id: 'en.utilize', category: { id: 'wordy', name: 'Wordy phrases' } },
}))])) });

/** A note without a decision counts as English here, because most tests are not about the language. */
function setup({ note = {}, read, settings = {}, check = async (request) => answer(request) } = {}) {
  const clock = fakeClock();
  const log = { requests: [], findings: [], states: [] };
  const checker = createChecker({
    read: read ?? (async (id) => ({ recordId: id, title: 'Title', titleEditable: false, lines: [], ...note })),
    check: (request) => { log.requests.push(request); return check(request); },
    settings: () => ({ languages: {}, undecided: 'en', ...settings }),
    clock,
    onFindings: (id, findings) => log.findings.push([id, findings]),
    onState: (id, state) => log.states.push([id, state]),
  });
  return { checker, clock, log };
}

test('checks an opened note once, after 300 ms', async () => {
  const { checker, clock, log } = setup({ note: { lines: [line('l1', 'We utilize it.')] } });
  checker.touch('n1');
  clock.tick(299);
  await settle();
  assert.deepEqual(log.requests, []);
  clock.tick(1);
  await settle();
  assert.deepEqual(log.requests, [{ language: 'en', lines: [{ id: 'title', text: 'Title' }, { id: 'l1', text: 'We utilize it.' }] }]);
  const [[id, [finding]]] = log.findings;
  assert.deepEqual([id, finding.recordId, finding.lineId, finding.matchedText, finding.ruleId, finding.categoryId], ['n1', 'n1', 'l1', 'utilize', 'en.utilize', 'wordy']);
  assert.deepEqual(log.states, ['checking', 'done'].map((kind) => ['n1', { kind, language: 'en', detail: { skipped: [], failedRules: [] } }]));
});

test('passes the findings with a fix first, each part in the order of the note', async () => {
  const link = { type: 'ref', text: 'x' };
  const lines = [line('l1', 'advice fix'), line('l2', 'fix advice'), { ...line('l3', ''), segments: [{ type: 'text', text: 'f' }, { type: 'bold', text: 'ix' }, link] }];
  const check = async (request) => ({ n: 1, failed: [], matches: Object.fromEntries(request.lines.map(({ id, text }) => [id, [...text.matchAll(/advice|fix/g)].map((m) => ({
    offset: m.index, length: m[0].length, message: 'm', replacements: m[0] === 'fix' ? [{ value: '' }] : [], rule: { id: m[0], category: { id: 'wordy', name: 'Wordy phrases' } },
  }))])) });
  const { log } = await opened({ note: { title: 'A fix', lines }, check });
  // LT gives no fix for a title, nor for a match across two segments.
  assert.deepEqual(log.findings.at(-1)[1].map((f) => [f.lineId, f.matchedText]), [['l1', 'fix'], ['l2', 'fix'], [null, 'fix'], ['l1', 'advice'], ['l2', 'advice'], ['l3', 'fix']]);
});

const texts = (request) => request.lines.map((l) => l.text);
/** Opens the note and runs its first check. */
async function opened(options) {
  const it = setup(options);
  it.checker.touch('n1');
  it.clock.tick(300);
  await settle();
  return it;
}

test('sends only the changed line, 1,000 ms after the first edit, and keeps the findings of the others', async () => {
  const note = { title: '', lines: [line('l1', 'We utilize it.'), line('l2', 'Plain.'), line('l3', 'They utilize it.')] };
  const { checker, clock, log } = await opened({ note });
  const [[, [first, third]]] = log.findings;
  note.lines[1] = line('l2', 'You utilize it.');
  checker.touch('n1');
  clock.tick(900);
  checker.touch('n1');
  clock.tick(99);
  await settle();
  assert.equal(log.requests.length, 1);
  clock.tick(1);
  await settle();
  assert.deepEqual(texts(log.requests[1]), ['You utilize it.']);
  const now = log.findings.at(-1)[1];
  assert.deepEqual(now.map((f) => f.lineId), ['l1', 'l2', 'l3']);
  assert.ok(now[0] === first && now[2] === third, 'the same objects');
});

test('sends a line whose text stays but turns bold, and keeps its finding object only if the finding is equal', async () => {
  const note = { title: '', lines: [line('l1', 'We utilize it.'), line('l2', 'So we utilize it.')] };
  const { checker, clock, log } = await opened({ note });
  const [[, [first, second]]] = log.findings;
  note.lines[0] = line('l1', '', { segments: [{ type: 'bold', text: 'We utilize it.' }] });
  note.lines[1] = line('l2', 'Yes, we utilize it.');
  checker.touch('n1');
  clock.tick(1000);
  await settle();
  assert.deepEqual(texts(log.requests[1]), ['We utilize it.', 'Yes, we utilize it.']);
  const now = log.findings.at(-1)[1];
  assert.ok(now[0] === first);
  assert.ok(now[1] !== second);
});

test('sends nothing if no line changed, and forgets the findings of a deleted line', async () => {
  const note = { title: '', lines: [line('l1', 'We utilize it.'), line('l2', 'They utilize it.')] };
  const { checker, clock, log } = await opened({ note });
  note.lines.shift();
  checker.touch('n1');
  clock.tick(1000);
  await settle();
  assert.equal(log.requests.length, 1);
  assert.deepEqual(log.findings.at(-1)[1].map((f) => f.lineId), ['l2']);
  assert.equal(log.states.at(-1)[1].kind, 'done');
});

test('sends 20 lines, then 200 at a time, and shows the findings after each answer', async () => {
  const note = { title: '', lines: Array.from({ length: 450 }, (_, i) => line(`l${i}`, 'We utilize it.')) };
  const { log } = await opened({ note });
  assert.deepEqual(log.requests.map((r) => r.lines.length), [20, 200, 200, 30]);
  assert.deepEqual([log.requests[0].lines[0].id, log.requests[1].lines[0].id], ['l0', 'l20']);
  assert.deepEqual(log.findings.map(([, f]) => f.length), [20, 220, 420, 450]);
});

test('starts the note again if it changed during a check, without the lines that have an answer', async () => {
  const note = { title: '', lines: Array.from({ length: 30 }, (_, i) => line(`l${i}`, `Line ${i}.`)) };
  let checker;
  const it = setup({ note, check: async (request) => {
    if (it.log.requests.length === 1) {
      note.lines[0] = line('l0', 'We utilize it.');
      note.lines[25] = line('l25', 'They utilize it.');
      checker.touch('n1');
    }
    return answer(request);
  } });
  ({ checker } = it);
  checker.touch('n1');
  it.clock.tick(300);
  await settle();
  assert.deepEqual(texts(it.log.requests[1]), ['We utilize it.', ...Array.from({ length: 10 }, (_, i) => (i === 5 ? 'They utilize it.' : `Line ${i + 20}.`))]);
  assert.deepEqual([it.log.requests.length, it.clock.timers.size, it.log.states.at(-1)[1].kind], [2, 0, 'done']);
  assert.deepEqual(it.log.findings.at(-1)[1].map((f) => f.lineId), ['l0', 'l25']);
});

/** No answer for a request with a line that hangs. */
const hangs = async (request) => (texts(request).some((t) => t.startsWith('HANG')) ? null : answer(request));

test('skips only the line that hangs, and the next check does not send its text again', async () => {
  const note = { title: '', lines: Array.from({ length: 25 }, (_, i) => line(`l${i}`, 'We utilize it.')) };
  note.lines[22] = line('l22', 'HANG');
  const { checker, clock, log } = await opened({ note, check: hangs });
  assert.deepEqual(log.requests.map((r) => r.lines.length), [20, 5, 0, 1, 1, 1, 1, 1]);
  assert.equal(log.findings.at(-1)[1].length, 24);
  assert.deepEqual(log.states.at(-1)[1], { kind: 'done', language: 'en', detail: { skipped: ['l22'], failedRules: [] } });

  // Also not from another line.
  note.lines[3] = line('l3', 'HANG');
  note.lines[4] = line('l4', 'Plain.');
  checker.touch('n1');
  clock.tick(1000);
  await settle();
  assert.deepEqual(log.requests.slice(8).map(texts), [['Plain.']]);
  assert.deepEqual(log.states.at(-1)[1].detail.skipped, ['l3', 'l22']);
  assert.equal(log.findings.at(-1)[1].length, 22);
});

test('stops after three lines that hang, and the next check goes on with the lines after them', async () => {
  const note = { title: '', lines: [...[1, 2, 3, 4].map((i) => line(`h${i}`, `HANG ${i}`)), line('l1', 'We utilize it.')] };
  const { checker, clock, log } = await opened({ note, check: hangs });
  assert.deepEqual(log.requests.map(texts), [note.lines.map((l) => l.segments[0].text), [], ['HANG 1'], ['HANG 2'], ['HANG 3']]);
  const [, state] = log.states.at(-1);
  assert.deepEqual([state.kind, state.detail.skipped], ['error', ['h1', 'h2', 'h3']]);
  assert.match(state.detail.error, /three lines/);
  assert.equal(clock.timers.size, 0);
  checker.touch('n1');
  clock.tick(1000);
  await settle();
  assert.deepEqual(log.requests.slice(5).map(texts), [['HANG 4', 'We utilize it.'], [], ['HANG 4'], ['We utilize it.']]);
  assert.deepEqual([log.states.at(-1)[1].kind, log.findings.at(-1)[1].length], ['done', 1]);
});

test('a broken worker stops the check without a new try, and the next edit tries again', async () => {
  let broken = true;
  const note = { title: '', lines: [line('l1', 'We utilize it.')] };
  const { checker, clock, log } = await opened({ note, check: async (request) => (broken ? null : answer(request)) });
  assert.deepEqual(log.requests.map((r) => r.lines.length), [1, 0]);
  assert.deepEqual([log.states.at(-1)[1].kind, log.states.at(-1)[1].detail.skipped, clock.timers.size], ['error', [], 0]);
  assert.match(log.states.at(-1)[1].detail.error, /did not answer/);
  broken = false;
  checker.touch('n1');
  clock.tick(1000);
  await settle();
  assert.deepEqual([log.requests.length, log.states.at(-1)[1].kind, log.findings.at(-1)[1].length], [3, 'done', 1]);
});

test('an edit while the worker breaks starts a check after the usual wait', async () => {
  const { checker, clock, log } = setup({ note: { lines: [line('l1', 'Plain.')] }, check: async () => { checker.touch('n1'); return null; } });
  checker.touch('n1');
  clock.tick(300);
  await settle();
  assert.equal(log.requests.length, 2);
  clock.tick(999);
  await settle();
  assert.equal(log.requests.length, 2);
  clock.tick(1);
  await settle();
  assert.equal(log.requests.length, 4);
});

test('refresh() checks all lines of the open notes at once, also the skipped ones, and keeps equal finding objects', async () => {
  const note = { title: '', lines: [line('l1', 'We utilize it.'), line('l2', 'HANG')] };
  let check = hangs;
  const { checker, log } = await opened({ note, check: (request) => check(request) });
  const [finding] = log.findings.at(-1)[1];
  const sent = log.requests.length;
  check = async (request) => answer(request);
  checker.refresh();
  await settle();
  assert.deepEqual(log.requests.slice(sent).map(texts), [['We utilize it.', 'HANG']]);
  assert.ok(log.findings.at(-1)[1][0] === finding);
  assert.deepEqual(log.states.at(-1)[1].detail.skipped, []);
});

test('a setting that changes during the empty request blames no line and does not count as a broken worker', async () => {
  const waiting = [];
  const note = { title: '', lines: [line('l1', 'We utilize it.')] };
  const { checker, log } = await opened({ note, check: () => new Promise((resolve) => { waiting.push(resolve); }) });
  waiting.shift()(null);
  await settle();
  assert.deepEqual(texts(log.requests[1]), []);
  waiting.shift()(null);
  checker.refresh();
  await settle();
  assert.deepEqual(log.requests.slice(2).map(texts), [['We utilize it.']]);
  waiting.shift()(answer(log.requests[2]));
  await settle();
  assert.equal(log.states.some(([, s]) => s.kind === 'error'), false);
  assert.deepEqual([log.states.at(-1)[1].kind, log.states.at(-1)[1].detail.skipped, log.findings.at(-1)[1].length], ['done', [], 1]);
});

test('does not check a line above 5,000 characters, and names it', async () => {
  const note = { title: '', lines: [line('l1', 'a'.repeat(5000)), line('l2', 'We utilize it.')] };
  const { checker, clock, log } = await opened({ note });
  assert.deepEqual([log.requests[0].lines.length, log.states.at(-1)[1].detail.skipped, log.findings.at(-1)[1].length], [2, [], 1]);
  note.lines[1] = line('l2', `We utilize it.${' '.repeat(5000)}`);
  checker.touch('n1');
  clock.tick(1000);
  await settle();
  assert.deepEqual([log.requests.length, log.states.at(-1)[1].detail.skipped, log.findings.at(-1)[1]], [1, ['l2'], []]);
});

test('names the rules that failed', async () => {
  const { log } = await opened({ check: async (request) => ({ ...answer(request), failed: ['en.x'] }) });
  assert.deepEqual(log.states.at(-1)[1].detail.failedRules, ['en.x']);
});

test('says "off" and forgets the findings when the note may not be read', async () => {
  let off = false;
  const lines = [line('l1', 'We utilize it.')];
  const { checker, log } = await opened({ read: async (id) => (off ? null : { recordId: id, title: '', titleEditable: false, lines }) });
  off = true;
  checker.refresh();
  await settle();
  assert.deepEqual([log.requests.length, log.findings.at(-1)[1], log.states.at(-1)[1].kind], [1, [], 'off']);
  off = false;
  checker.refresh();
  await settle();
  assert.deepEqual([log.requests.length, log.findings.at(-1)[1].length], [2, 1]);
});

test('tries a note that it could not read again after a second, until the note closes', async () => {
  let missing = true;
  let reads = 0;
  const { checker, clock, log } = await opened({ read: async (id) => {
    reads++;
    if (missing) throw new Error('Thymer did not give the note.');
    return { recordId: id, title: 'Title', titleEditable: false, lines: [] };
  } });
  assert.deepEqual([log.states.at(-1)[1].kind, log.states.at(-1)[1].detail.error, reads], ['error', 'Thymer did not give the note.', 1]);
  missing = false;
  clock.tick(1000);
  await settle();
  assert.deepEqual([log.states.at(-1)[1].kind, reads, clock.timers.size], ['done', 2, 0]);
  missing = true;
  checker.refresh();
  await settle();
  checker.drop('n1');
  assert.equal(clock.timers.size, 0);
});

test('leaves out code blocks and what is under them, and sends a link as its mark', async () => {
  const { checker, clock, log } = setup({ note: { title: '', lines: [
    line('code', '', { type: 'block' }), line('c1', 'utilize', { parentId: 'code' }), line('empty', ' '),
    line('l1', '', { segments: [{ type: 'text', text: 'see ' }, { type: 'link', text: { link: 'https://example.test/utilize' } }] }),
  ] } });
  checker.touch('n1');
  clock.tick(300);
  await settle();
  assert.deepEqual(log.requests[0].lines, [{ id: 'l1', text: 'see <seg/>' }]);
});

test('a closed note is not checked, and a late answer for it has no effect', async () => {
  let reply;
  const { checker, clock, log } = setup({ note: { lines: [line('l1', 'We utilize it.')] }, check: (request) => new Promise((resolve) => { reply = () => resolve(answer(request)); }) });
  checker.touch('n1');
  checker.drop('n1');
  clock.tick(300);
  await settle();
  assert.equal(log.requests.length, 0);

  checker.touch('n1');
  clock.tick(300);
  await settle();
  checker.drop('n1');
  const before = log.states.length;
  reply();
  await settle();
  assert.deepEqual([log.findings, log.states.length], [[], before]);
});

test('stop() ends each waiting check', async () => {
  const { checker, clock, log } = setup();
  checker.touch('n1');
  checker.stop();
  clock.tick(300);
  await settle();
  assert.deepEqual([clock.timers.size, log.states], [0, []]);
});

const DE = 'Wir sind am Morgen zum Markt gegangen, weil zu Hause nichts mehr da war, und es war kalt.';
const EN = 'We went to the market in the morning because there was nothing left at home and it was cold.';
const languages = (log) => log.requests.map((r) => r.language);
/** Changes the note, and runs the check after the edit. */
async function edit({ checker, clock }, change) {
  change();
  checker.touch('n1');
  clock.tick(1000);
  await settle();
}

test('checks a note in the language of its text, and says so', async () => {
  for (const [text, language] of [[DE, 'de'], [EN, 'en'], ['Milch, Brot', null]]) {
    const { log } = await opened({ note: { title: '', lines: [line('l1', text)] }, settings: { undecided: 'ask' } });
    assert.deepEqual(languages(log), [language]);
    assert.deepEqual(log.states.map(([, s]) => [s.kind, s.language]), [['checking', language], ['done', language]]);
  }
});

test('the title and the mark of a link do not count for the language', async () => {
  const link = { type: 'link', text: { link: 'https://example.test' } };
  const lines = [line('l1', '', { segments: [{ type: 'text', text: 'Zu ' }, ...Array.from({ length: 20 }, () => link)] })];
  const it = await opened({ note: { title: 'This is the title of the note', lines } });
  assert.deepEqual(languages(it.log), ['de']);
  // Also not for the 80 characters: the result was not kept.
  await edit(it, () => { lines[0] = line('l1', 'The end.'); });
  assert.deepEqual(languages(it.log), ['de', 'en']);
});

test('the choice of the user comes first, then the text, then the setting for undecided notes', async () => {
  const run = async (text, settings) => languages((await opened({ note: { title: '', lines: [line('l1', text)] }, settings })).log)[0];
  assert.equal(await run(DE, { languages: { n1: 'en' }, undecided: 'de' }), 'en');
  assert.equal(await run(DE, { languages: { n2: 'en' }, undecided: 'en' }), 'de');
  assert.equal(await run('Milch, Brot', { undecided: 'de' }), 'de');
  assert.equal(await run('Milch, Brot', { undecided: 'en' }), 'en');
});

test('an English heading before German text does not decide the language, and all lines are checked again', async () => {
  const lines = [line('l1', 'How we utilize the market', { type: 'heading' })];
  const it = await opened({ note: { title: '', lines } });
  assert.equal(it.log.findings.at(-1)[1].length, 1);
  await edit(it, () => lines.push(line('l2', DE)));
  assert.deepEqual(it.log.requests.map((r) => [r.language, r.lines.length]), [['en', 1], ['de', 2]]);
  // The findings of the other language are gone before the first answer in the new one.
  assert.deepEqual(it.log.findings.map(([, f]) => f.length), [1, 0, 1]);
});

test('keeps the language of a note with 80 characters until a refresh or until the note closes', async () => {
  const lines = [line('l1', DE)];
  const it = await opened({ note: { title: '', lines } });
  await edit(it, () => lines.push(line('l2', EN), line('l3', EN)));
  assert.deepEqual(it.log.requests.map((r) => [r.language, r.lines.length]), [['de', 1], ['de', 2]]);
  it.checker.refresh();
  await settle();
  assert.deepEqual(it.log.requests.slice(2).map((r) => [r.language, r.lines.length]), [['en', 3]]);
  lines.splice(1);
  it.checker.drop('n1');
  it.checker.touch('n1');
  it.clock.tick(300);
  await settle();
  assert.equal(languages(it.log).at(-1), 'de');
});

test('keeps a language only from 80 characters on, and never the one of the setting', async () => {
  const start = 'Das ist der Anfang ';
  for (const [length, second] of [[79, 'en'], [80, 'de']]) {
    const lines = [line('l1', start.padEnd(length, 'x'))];
    const it = await opened({ note: { title: '', lines } });
    await edit(it, () => { lines[0] = line('l1', EN); });
    assert.deepEqual(languages(it.log), ['de', second], `${length}`);
  }
  const lines = [line('l1', 'Milch '.repeat(20))];
  const it = await opened({ note: { title: '', lines }, settings: { undecided: 'en' } });
  await edit(it, () => { lines[0] = line('l1', DE); });
  assert.deepEqual(languages(it.log), ['en', 'de']);
});

test('a choice of the user works at the next refresh, and "Automatic" removes it', async () => {
  const settings = { languages: {} };
  const { checker, log } = await opened({ note: { title: '', lines: [line('l1', DE)] }, settings });
  for (const languagesNow of [{ n1: 'en' }, {}]) {
    settings.languages = languagesNow;
    checker.refresh();
    await settle();
  }
  assert.deepEqual(languages(log), ['de', 'en', 'de']);
});
