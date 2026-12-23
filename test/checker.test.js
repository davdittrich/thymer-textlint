import test from 'node:test';
import assert from 'node:assert/strict';
import { createChecker, dismissalKey } from '../src/checker.js';
import { fakeClock, settle } from './fakes.js';

const line = (id, text, more) => ({ id, parentId: null, type: 'text', blockStyle: null, level: 0, depth: 0, segments: [{ type: 'text', text }], ...more });
/** A match on each "utilize". */
const answer = ({ lines }) => ({ n: 1, failed: [], matches: Object.fromEntries(lines.map(({ id, text }) => [id, [...text.matchAll(/utilize/g)].map((m) => ({
  offset: m.index, length: 7, message: 'm', replacements: [], rule: { id: 'en.utilize', category: { id: 'wordy', name: 'Wordy phrases' } },
}))])) });

/** An answer for the whole note: a finding on the first letter of each heading. */
const wholeAnswer = ({ note }) => ({ n: 1, failed: [], matches: Object.fromEntries(note.filter((l) => l.type === 'heading' && l.text).map((l) => [l.id, [{
  offset: 0, length: 1, message: 'h', shortMessage: 'whole', replacements: [], rule: { id: 'any.heading', category: { id: 'sections', name: 'Empty sections' } },
}]])) });

/** `log.requests` has the requests for lines, and `log.notes` those for the whole note. A note without a decision counts as English here, because most tests are not about the language. */
function setup({ note = {}, read, settings = {}, check = async (request) => answer(request), whole = async () => ({ n: 1, failed: [], matches: {} }), ...deps } = {}) {
  const clock = fakeClock();
  const log = { requests: [], notes: [], findings: [], states: [] };
  const checker = createChecker({
    ...deps,
    read: read ?? (async (id) => ({ recordId: id, title: 'Title', titleEditable: false, lines: [], ...note })),
    check: (request) => {
      (request.note ? log.notes : log.requests).push(request);
      return request.note ? whole(request) : check(request);
    },
    settings: () => ({ checking: true, languages: {}, undecided: 'en', allowed: [], dismissed: [], ...settings }),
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
  assert.deepEqual(log.states, [['checking', null], ['checking', 'en'], ['done', 'en']].map(([kind, language]) => ['n1', { kind, language, detail: { skipped: [], failedRules: [], noteRulesOff: false, empty: !language } }]));
});

test('a finding has the words around it, also with a format or a link beside it', async () => {
  const long = 'A first long part of the line stands here, and we utilize it only after many other words that nobody needs to see.';
  const segments = [{ type: 'text', text: 'Do util' }, { type: 'bold', text: 'ize it. We utilize ' }, { type: 'ref', text: 'x' }, { type: 'text', text: ' now.' }];
  const lines = [line('l1', long), { ...line('l2', ''), segments }, line('l3', 'utilize')];
  const it = await opened({ note: { title: 'We utilize it', lines } });
  const around = () => Object.fromEntries(it.log.findings.at(-1)[1].map((f) => [f.id.replace(/^n1:|:en.utilize/g, ''), f.around]));
  const before = around();
  assert.deepEqual(Object.values(before).toSorted(), [['', ''], ['Do ', ' it. We utilize … now.'], ['Do utilize it. We ', ' … now.'], ['We ', ' it'], ['…part of the line stands here, and we ', ' it only after many other words that…']]);
  // A change beside the finding in a link or a format alone is a change of these words.
  await edit(it, () => { lines[1] = { ...lines[1], segments: segments.toSpliced(2, 1, { type: 'italic', text: 'it' }) }; });
  assert.deepEqual(it.log.findings.at(-1)[1].filter((f) => f.lineId === 'l2').map((f) => f.around[1]).toSorted(), [' it now.', ' it. We utilize it now.']);
});

test('the check of an edit is silent, but not the one of all lines or one without an answer', async () => {
  const lines = [line('l1', 'We utilize it.'), line('l2', 'Plain.')];
  let silent = false;
  const it = await opened({ note: { title: '', lines }, check: async (request) => (silent && request.lines.length ? null : answer(request)) });
  const kinds = async (act) => {
    it.log.states.length = 0;
    await act();
    await settle();
    return it.log.states.map(([, s]) => s.kind);
  };
  assert.deepEqual(await kinds(() => edit(it, () => { lines[1] = line('l2', 'We utilize that.'); })), ['done']);
  assert.deepEqual(await kinds(() => it.checker.refresh()), ['checking', 'done']);
  assert.deepEqual(await kinds(() => edit(it, () => { for (let i = 3; i < 25; i++) lines.push(line(`l${i}`, 'Plain.')); })), ['checking', 'done']);
  silent = true;
  assert.equal((await kinds(() => edit(it, () => { lines[0] = line('l1', 'Hangs.'); })))[0], 'checking');
});

test('a slow computer gets smaller batches, so each answer comes within the time limit', async () => {
  for (const perMs of [10, 1000]) {
    let time = 0;
    const sizes = [];
    const lines = Array.from({ length: 150 }, (_, i) => line(`l${i}`, 'x'.repeat(1000)));
    const check = async (request) => {
      const size = request.lines.reduce((n, l) => n + l.text.length, 0);
      sizes.push(size);
      time += size / perMs;
      return size / perMs < 5000 ? answer(request) : null;
    };
    const { log } = await opened({ note: { title: '', lines }, check, now: () => time });
    assert.equal(log.states.at(-1)[1].kind, 'done');
    assert.deepEqual(sizes, perMs === 10 ? [20000, ...Array(6).fill(20000), 10000] : [20000, 100000, 30000]);
  }
});

test('an opened or edited note wakes the worker once, before the wait ends', async () => {
  let woken = 0;
  const { checker, clock } = setup({ note: { lines: [line('l1', 'We utilize it.')] }, wake: () => { woken++; } });
  checker.touch('n1');
  checker.touch('n1');
  assert.equal(woken, 1);
  clock.tick(300);
  await settle();
  checker.touch('n1');
  assert.equal(woken, 2);
});

test('says whether the note has text besides its title', async () => {
  for (const [lines, empty] of [[[], true], [[line('l1', ' ')], true], [[line('l1', '', { type: 'block' }), line('c1', 'x = 1', { parentId: 'l1' })], true], [[line('l1', 'Milk.')], false]]) {
    const { log } = await opened({ note: { title: 'Title', lines } });
    assert.deepEqual([log.states.at(-1)[1].kind, log.states.at(-1)[1].detail.empty], ['done', empty]);
  }
});

test('an opened note has a state from the first moment, and an edit gives it no new one', async () => {
  for (const [checking, kind] of [[true, 'checking'], [false, 'off']]) {
    const { checker, log } = setup({ settings: { checking } });
    checker.touch('n1');
    assert.deepEqual(log.states, [['n1', { kind, language: null, detail: { skipped: [], failedRules: [], noteRulesOff: false, empty: true } }]]);
    checker.touch('n1');
    assert.equal(log.states.length, 1);
  }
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

test('a batch also ends at 100,000 characters', async () => {
  const note = { title: '', lines: Array.from({ length: 70 }, (_, i) => line(`l${i}`, 'a'.repeat(5000))) };
  const { log } = await opened({ note });
  assert.deepEqual(log.requests.map((r) => r.lines.length), [20, 20, 20, 10]);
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
  assert.deepEqual(log.states.at(-1)[1], { kind: 'done', language: 'en', detail: { skipped: ['l22'], failedRules: [], noteRulesOff: false, empty: false } });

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
  const { log } = await opened({ check: async (request) => ({ ...answer(request), failed: ['en.x'] }), whole: async () => ({ n: 1, failed: ['en.x', 'any.y'], matches: {} }) });
  assert.deepEqual(log.states.at(-1)[1].detail.failedRules, ['en.x', 'any.y']);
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

test('any failure to read gives one plain sentence, and the console gets the kind of error but no text of the note', async (t) => {
  const logs = ['log', 'info', 'warn', 'error'].map((name) => t.mock.method(console, name, () => {}));
  const SECRET = 'my secret line';
  const lines = [line('l1', SECRET, { segments: null })];
  for (const [read, kind] of [
    [async () => { throw new TypeError(SECRET); }, 'TypeError'],
    [async () => { throw null; }, 'undefined'],
    // The reading ends, but nothing can use what it gave.
    [async (id) => ({ recordId: id, title: 'Title', titleEditable: false, lines }), 'TypeError'],
  ]) {
    const { clock, log } = await opened({ read });
    assert.deepEqual([log.states.at(-1)[1].kind, log.states.at(-1)[1].detail.error, clock.timers.size], ['error', 'Thymer did not give the note. Try again.', 1]);
    const said = logs.flatMap((m) => m.mock.calls).map((call) => call.arguments.join(' '));
    assert.deepEqual(said, [`Prose could not read a note: ${kind}`]);
    for (const m of logs) m.mock.resetCalls();
  }
});

test('tries a note that it could not read again after a second, until the note closes', async () => {
  let missing = true;
  let reads = 0;
  const { checker, clock, log } = await opened({ read: async (id) => {
    reads++;
    if (missing) throw new Error('Thymer did not give the note.');
    return { recordId: id, title: 'Title', titleEditable: false, lines: [] };
  } });
  assert.deepEqual([log.states.at(-1)[1].kind, log.states.at(-1)[1].detail.error, reads], ['error', 'Thymer did not give the note. Try again.', 1]);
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
  assert.deepEqual([clock.timers.size, log.states.length], [0, 1]);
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
    assert.deepEqual(log.states.map(([, s]) => [s.kind, s.language]), [['checking', null], ['checking', language], ['done', language]]);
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

test('an address does not count for the 80 characters', async () => {
  const lines = [line('l1', `Das ist der https://example.com/${'x'.repeat(80)}`)];
  const it = await opened({ note: { title: '', lines } });
  await edit(it, () => { lines[0] = line('l1', EN); });
  assert.deepEqual(languages(it.log), ['de', 'en']);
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

test('sends the whole note after the last batch, without the title, and with null for each line that is not checked', async () => {
  const lines = [
    line('h', 'Plan', { type: 'heading', level: 2 }), line('e', '', { type: 'empty' }), line('b', ' '),
    line('m', '', { depth: 1, parentId: 'h', segments: [{ type: 'text', text: 'a ' }, { type: 'bold', text: 'big' }, { type: 'link', text: { link: 'https://example.test' } }, { type: 'bold', text: 'one' }] }),
    line('r', '', { segments: [{ type: 'ref', text: { guid: 'x' } }] }), line('code', '', { type: 'block' }), line('c1', 'x', { parentId: 'code', depth: 1 }),
    line('x', '', { type: 'transclusion' }), line('long', 'a'.repeat(5001)), line('hang', 'HANG'),
  ];
  const { log } = await opened({ note: { lines }, check: hangs });
  const sent = { level: 0, depth: 0, bold: [] };
  assert.deepEqual(log.notes, [{ language: 'en', note: [
    { ...sent, id: 'h', type: 'heading', level: 2, text: 'Plan' }, { ...sent, id: 'e', type: 'empty', text: '' }, { ...sent, id: 'b', type: 'text', text: ' ' },
    { ...sent, id: 'm', type: 'text', depth: 1, text: 'a big<seg/>one', bold: [[2, 5], [11, 14]] },
    { ...sent, id: 'r', type: 'text', text: '<seg/>' }, { ...sent, id: 'code', type: 'block', text: null }, { ...sent, id: 'c1', type: 'text', depth: 1, text: null },
    { ...sent, id: 'x', type: 'transclusion', text: null }, { ...sent, id: 'long', type: 'text', text: null, skipped: true }, { ...sent, id: 'hang', type: 'text', text: null, skipped: true },
  ] }]);
});

test('checks the whole note at each check, shows its findings in the order of the note, and keeps the objects of equal ones', async () => {
  const lines = [line('l1', 'We utilize it.'), line('h1', 'One', { type: 'heading', level: 1 }), line('l2', 'They utilize it.')];
  const it = await opened({ note: { title: '', lines }, whole: async (request) => wholeAnswer(request) });
  const shown = () => it.log.findings.at(-1)[1];
  assert.deepEqual(shown().map((f) => [f.lineId, f.ruleId, f.shortMessage]), [['l1', 'en.utilize', ''], ['h1', 'any.heading', 'whole'], ['l2', 'en.utilize', '']]);
  const [, first] = shown();
  await edit(it, () => { lines.push(line('h2', 'Two', { type: 'heading', level: 1 })); });
  assert.deepEqual(shown().map((f) => f.lineId), ['l1', 'h1', 'l2', 'h2']);
  assert.ok(shown()[1] === first, 'the same object');
  // No line has a new text, but the note has another form.
  await edit(it, () => { lines[1] = { ...lines[1], type: 'text' }; });
  assert.deepEqual([it.log.requests.length, it.log.notes.length, shown().map((f) => f.lineId)], [2, 3, ['l1', 'l2', 'h2']]);
});

test('an edit during the check of the whole note starts the note again', async () => {
  const lines = [line('l1', 'Plain.')];
  const it = setup({ note: { title: '', lines }, whole: async (request) => {
    if (it.log.notes.length === 1) {
      lines.push(line('l2', 'We utilize it.'));
      it.checker.touch('n1');
    }
    return wholeAnswer(request);
  } });
  it.checker.touch('n1');
  it.clock.tick(300);
  await settle();
  assert.deepEqual([it.log.requests.map(texts), it.log.notes.map((r) => r.note.length)], [[['Plain.'], ['We utilize it.']], [1, 2]]);
  assert.deepEqual([it.log.states.at(-1)[1].kind, it.clock.timers.size], ['done', 0]);
});

test('no answer for the whole note: its rules stay off until refresh(), the state says so, and the findings of the lines stay', async () => {
  const lines = [line('h1', 'We utilize it', { type: 'heading', level: 1 })];
  let whole = async (request) => wholeAnswer(request);
  const it = await opened({ note: { title: '', lines }, whole: (request) => whole(request) });
  const shown = () => it.log.findings.at(-1)[1].map((f) => f.ruleId);
  assert.deepEqual(shown(), ['en.utilize', 'any.heading']);
  whole = async () => null;
  await edit(it, () => { lines.push(line('l2', 'Plain.')); });
  assert.deepEqual([it.log.requests.slice(1).map(texts), it.log.notes.length, shown()], [[['Plain.'], []], 2, ['en.utilize']]);
  assert.deepEqual(it.log.states.at(-1)[1], { kind: 'done', language: 'en', detail: { skipped: [], failedRules: [], noteRulesOff: true, empty: false } });
  await edit(it, () => { lines.push(line('l3', 'Also plain.')); });
  assert.deepEqual([it.log.notes.length, it.log.states.at(-1)[1].detail.noteRulesOff], [2, true]);
  // Also not after the note was closed and opened again.
  it.checker.drop('n1');
  it.checker.touch('n1');
  it.clock.tick(300);
  await settle();
  assert.equal(it.log.notes.length, 2);
  whole = async (request) => wholeAnswer(request);
  it.checker.refresh();
  await settle();
  assert.deepEqual([it.log.notes.length, it.log.states.at(-1)[1].detail.noteRulesOff, shown()], [3, false, ['en.utilize', 'any.heading']]);
});

test('no answer for the whole note and none for the empty request: the worker is broken, and the rules stay on', async () => {
  const it = await opened({ note: { title: '', lines: [line('l1', 'Plain.')] }, whole: async () => null, check: async (request) => (request.lines.length ? answer(request) : null) });
  const [, state] = it.log.states.at(-1);
  assert.deepEqual([state.kind, state.detail.noteRulesOff], ['error', false]);
  assert.match(state.detail.error, /did not answer/);
});

test('a setting that changes during the check of the whole note turns no rule off', async () => {
  const waiting = [];
  const it = await opened({ note: { title: '', lines: [line('l1', 'Plain.')] }, whole: () => new Promise((resolve) => { waiting.push(resolve); }) });
  waiting.shift()(null);
  it.checker.refresh();
  await settle();
  waiting.shift()({ n: 1, failed: [], matches: {} });
  await settle();
  assert.deepEqual([it.log.requests.map(texts), it.log.states.at(-1)[1].kind, it.log.states.at(-1)[1].detail.noteRulesOff], [[['Plain.'], ['Plain.']], 'done', false]);
});

/** Checks a note with one line, and plans the first replacement of its finding on `word`. Gives the new text with a bar between the segments, or null. */
async function planned(word, fix, ...parts) {
  const segments = parts.map((p) => (typeof p === 'string' ? { type: 'text', text: p } : p));
  const check = async (request) => ({ n: 1, failed: [], matches: Object.fromEntries(request.lines.map(({ id, text: t }) => [id, t.includes(word) ? [
    { offset: t.indexOf(word), length: word.length, message: 'm', replacements: [{ value: fix }], rule: { id: 'r', category: { id: 'wordy', name: 'Wordy phrases' } } }] : []])) });
  const { checker, log } = await opened({ note: { title: '', lines: [line('l1', '', { segments })] }, check });
  const [finding] = log.findings.at(-1)[1];
  const { changes, skipped } = checker.plan([{ finding, replacement: fix }]);
  if (!changes.length) return skipped === 1 ? null : 'not counted';
  const [change] = changes;
  assert.deepEqual([changes.length, skipped, change.noteId, change.lineId, change.fixes, change.base], [1, 0, 'n1', 'l1', 1, segments]);
  return change.next.map((s) => (s.type === 'bold' ? `*${s.text}*` : typeof s.text === 'string' ? s.text : `<${s.type}>`)).join('|');
}
const bold = (text) => ({ type: 'bold', text });
const LINK = { type: 'ref', text: { guid: 'x' } };

test('plans a replacement in its own segment, and changes no other text', async () => {
  assert.equal(await planned('in order to', 'to', 'We do this in order to win.'), 'We do this to win.');
  assert.equal(await planned('utilize', 'use', 'We  utilize it ', bold('here'), LINK, '.'), 'We  use it |*here*|<ref>|.');
});

test('a deleted word takes one space: before it, after it, from the segment before, from the segment after', async () => {
  assert.equal(await planned('very', '', 'It is very good.'), 'It is good.');
  assert.equal(await planned('very', '', LINK, 'very good.'), '<ref>|good.');
  assert.equal(await planned('very', '', 'It is ', bold('very big'), '.'), 'It is |*big*|.');
  assert.equal(await planned('very', '', 'It is ', bold('very'), ' good.'), 'It is good.');
  assert.equal(await planned('very', '', LINK, bold('very'), ' good.'), '<ref>|good.');
  assert.equal(await planned('very', '', bold('It is '), 'very', bold(' good.')), '*It is good.*');
  // Only a space beside the word goes, and only one.
  assert.equal(await planned('very', '', 'It is ', bold('(very)'), ' good.'), 'It is |*()*| good.');
  assert.equal(await planned('very', '', 'It is  very  good.'), 'It is   good.');
});

test('the new segments have the form that Thymer stores: no empty text, and no two neighbours of one type', async () => {
  assert.equal(await planned('very', '', 'It is ', bold('very'), ' good ', LINK, LINK), 'It is good |<ref>|<ref>');
});

test('at the start of a sentence, the next word gets the capital of a deleted word', async () => {
  assert.equal(await planned('Actually', '', 'Actually this works.'), 'This works.');
  assert.equal(await planned('Actually', '', 'It works. Actually this works.'), 'It works. This works.');
  assert.equal(await planned('Actually', '', '“Actually this works.”'), '“This works.”');
  assert.equal(await planned('Actually', '', bold('Actually'), ' this works.'), 'This works.');
  assert.equal(await planned('Actually', '', 'Actually ', bold('über all')), '*Über all*');
  // Not at the start, a deleted word without a capital, and a word with its own capitals.
  assert.equal(await planned('Very', '', 'The Very big one.'), 'The big one.');
  assert.equal(await planned('Very', '', 'Ask Dr. Very big.'), 'Ask Dr. big.');
  assert.equal(await planned('actually', '', 'actually this works.'), 'this works.');
  assert.equal(await planned('Actually', '', 'Actually iPhones work.'), 'iPhones work.');
  // An address or a path with a capital is another one.
  for (const place of ['src/a.js', 'example.com,', 'src/lib']) assert.equal(await planned('Actually', '', `Actually ${place} works.`), `${place} works.`);
});

test('no fix if the word that needs the capital is in a link', async () => {
  assert.equal(await planned('Actually', '', 'Actually ', LINK, ' works.'), null);
  assert.equal(await planned('actually', '', 'actually ', LINK, ' works.'), '<ref>| works.');
});

test('no fix in the title or across segments', async () => {
  assert.equal(await planned('in order to', 'to', 'We go in ', bold('order'), ' to win.'), null);
  const check = async (request) => ({ n: 1, failed: [], matches: { title: [{ offset: 0, length: 7, message: 'm', replacements: [{ value: 'use' }], rule: { id: 'r', category: { id: 'w', name: 'W' } } }] } });
  // The first line has the same text as the title.
  const { checker, log } = await opened({ note: { title: 'utilize', lines: [line('l1', 'utilize')] }, check });
  const [finding] = log.findings.at(-1)[1];
  assert.equal(finding.target, 'title');
  assert.deepEqual(checker.plan([{ finding, replacement: 'use' }]), { changes: [], skipped: 1 });
});

/**
 * Checks one line and plans these fixes together, each as [text, replacement]. A bar stands between the segments.
 * The findings come from the test, so they can also overlap.
 */
async function plannedAll(fixes, ...parts) {
  const segments = parts.map((p) => (typeof p === 'string' ? { type: 'text', text: p } : p));
  const check = async (request) => ({ n: 1, failed: [], matches: Object.fromEntries(request.lines.map(({ id, text: t }) => [id, fixes.flatMap(([word, fix], i) => (t.includes(word) ? [
    { offset: t.indexOf(word), length: word.length, message: 'm', replacements: [{ value: fix }], rule: { id: `r${i}`, category: { id: 'wordy', name: 'Wordy phrases' } } }] : []))])) });
  const { checker, log } = await opened({ note: { title: '', lines: [line('l1', '', { segments })] }, check });
  const { changes, skipped } = checker.plan(log.findings.at(-1)[1].map((finding) => ({ finding, replacement: finding.replacements[0] })));
  assert.equal(changes.length, 1);
  const [{ base, next, fixes: count }] = changes;
  assert.deepEqual([base, count + skipped], [segments, fixes.length]);
  return [next.map((s) => (s.type === 'bold' ? `*${s.text}*` : typeof s.text === 'string' ? s.text : `<${s.type}>`)).join('|'), count];
}

test('several fixes in one line are one change, in any order of the picks', async () => {
  const fixes = [['utilize', 'use'], ['in order to', 'to'], ['very', '']];
  for (const order of [fixes, fixes.toReversed()]) {
    assert.deepEqual(await plannedAll(order, 'We utilize it in order to win a very big cup.'), ['We use it to win a big cup.', 3]);
    // The deleted word empties the bold part, so its neighbours become one. The later fix still finds its place.
    assert.deepEqual(await plannedAll(order, 'It is ', bold('very'), ' good to utilize it ', LINK, ' in order to win.'), ['It is good to use it |<ref>| to win.', 3]);
  }
  assert.deepEqual(await plannedAll([['Actually', ''], ['utilize', 'use']], 'Actually we utilize it.'), ['We use it.', 2]);
});

test('of two overlapping fixes, only the later one is made', async () => {
  assert.deepEqual(await plannedAll([['in order to', 'to'], ['order to win', 'winning']], 'We do this in order to win.'), ['We do this in winning.', 1]);
  // The later fix leaves the text of the earlier finding in place.
  assert.deepEqual(await plannedAll([['in order', 'thus'], ['order', 'orderly']], 'We do this in order to win.'), ['We do this in orderly to win.', 1]);
  assert.deepEqual(await plannedAll([['utilize', 'use'], ['utilize', 'apply']], 'We utilize it.'), ['We use it.', 1]);
});

test('a deleted word and the fix beside it are not made together, because each was judged with the other word there', async () => {
  // Together: "an rough value", "It works ()." and "We go. ."
  assert.deepEqual(await plannedAll([['extremely', ''], ['approximate', 'rough']], 'It is an extremely approximate value.'), ['It is an extremely rough value.', 1]);
  assert.deepEqual(await plannedAll([['really', ''], ['very', '']], 'It works (really ', bold('very'), ').'), ['It works (really).', 1]);
  assert.deepEqual(await plannedAll([['extremely', ''], ['approximate', 'rough']], 'It is an extremely "approximate" value.'), ['It is an extremely "rough" value.', 1]);
  // Two replacements, or a word between them: both.
  assert.deepEqual(await plannedAll([['utilize', 'use'], ['numerous', 'many']], 'We utilize numerous cups.'), ['We use many cups.', 2]);
  assert.deepEqual(await plannedAll([['really', ''], ['very', '']], 'It is really good and very big.'), ['It is good and big.', 2]);
});

test('one change per line in the order of the picks, and each finding without exactly one safe replacement is counted as skipped', async () => {
  const lines = [line('l1', 'We utilize it, and utilize that.'), line('l2', 'Plain.'), line('l3', 'They utilize it.')];
  const { checker, log } = await opened({ note: { title: 'utilize', lines }, check: async (request) => {
    const result = answer(request);
    for (const m of Object.values(result.matches).flat()) m.replacements = [{ value: 'use' }];
    return result;
  } });
  const picks = log.findings.at(-1)[1].map((finding) => ({ finding, replacement: 'use' }));
  const { changes, skipped } = checker.plan(picks);
  // The title has no safe fix.
  assert.deepEqual([changes.map((c) => [c.lineId, c.next[0].text, c.fixes]), skipped], [[['l1', 'We use it, and use that.', 2], ['l3', 'They use it.', 1]], 1]);
  // null: the finding has no single replacement.
  assert.deepEqual(checker.plan(picks.map((p) => ({ ...p, replacement: null }))), { changes: [], skipped: 4 });
  assert.deepEqual(checker.plan([...picks, ...picks]).changes, changes);
});

test('plans nothing for a finding that is no longer current', async () => {
  const note = { title: '', lines: [line('l1', 'We utilize it.')] };
  let hold = async () => {};
  const { checker, clock, log } = await opened({ note, check: async (request) => {
    await hold();
    const result = answer(request);
    for (const m of Object.values(result.matches).flat()) m.replacements = [{ value: 'use' }];
    return result;
  } });
  const [finding] = log.findings.at(-1)[1];
  const pick = [{ finding, replacement: 'use' }];
  assert.equal(checker.plan(pick).changes.length, 1);
  note.lines = [line('l1', 'So utilize it, and utilize that.')];
  let release;
  hold = () => new Promise((done) => { release = done; });
  checker.touch('n1');
  clock.tick(1000);
  await settle();
  // The new text was read, and its check has no answer yet.
  assert.deepEqual(checker.plan(pick), { changes: [], skipped: 1 });
  release();
  await settle();
  assert.deepEqual(checker.plan(pick), { changes: [], skipped: 1 });
  checker.drop('n1');
  assert.deepEqual(checker.plan(pick), { changes: [], skipped: 1 });
});

test('touch with `now` checks an open note at once, also if an edit already waits', async () => {
  const note = { title: '', lines: [line('l1', 'We utilize it.')] };
  const { checker, clock, log } = await opened({ note });
  note.lines = [line('l1', 'We use it.')];
  checker.touch('n1');
  checker.touch('n1', { now: true });
  await settle();
  assert.deepEqual([log.requests.length, log.findings.at(-1)[1], clock.timers.size], [2, [], 0]);
});

test('a dismissal hides the same text of that rule in that line, and an allowed word hides its exact text everywhere, without a check', async () => {
  const settings = {};
  const lines = [line('l1', 'We utilize it.'), line('l2', 'They utilize it, and utilize that.')];
  const { checker, log } = await opened({ note: { title: 'They utilize', lines }, settings });
  const places = () => log.findings.at(-1)[1].map((f) => f.lineId);
  assert.deepEqual(places(), [null, 'l1', 'l2', 'l2']);
  const [requests, notes, states] = [log.requests.length, log.notes.length, log.states.length];
  const [, , second] = log.findings.at(-1)[1];
  settings.dismissed = [dismissalKey(second)];
  checker.filter();
  assert.deepEqual([dismissalKey(second), places()], ['n1:l2:en.utilize:utilize', [null, 'l1']]);
  settings.dismissed = ['n1:title:en.utilize:utilize', 'n1:l1:en.other:utilize', 'n2:l1:en.utilize:utilize', 'n1:l1:en.utilize:Utilize'];
  checker.filter();
  assert.deepEqual(places(), ['l1', 'l2', 'l2']);
  settings.dismissed = [];
  settings.allowed = ['Utilize', 'util'];
  checker.filter();
  assert.deepEqual(places(), [null, 'l1', 'l2', 'l2']);
  assert.ok(log.findings.at(-1)[1][2] === second, 'the same object');
  settings.allowed = ['utilize'];
  checker.filter();
  assert.deepEqual(places(), []);
  assert.deepEqual([log.requests.length, log.notes.length, log.states.length], [requests, notes, states]);
});

test('an allowed word stays allowed with divided letters and a non-breaking hyphen', async () => {
  const lines = [line('l1', 'cafe\u0301 e\u2011mail caf\u00e8')];
  const check = async (request) => ({ n: 1, failed: [], matches: Object.fromEntries(request.lines.map(({ id, text }) => [id, id === 'l1' ? [...text.matchAll(/\S+/g)].map((m) => ({
    offset: m.index, length: m[0].length, message: 'm', replacements: [], rule: { id: 'a', category: { id: 'wordy', name: 'Wordy phrases' } },
  })) : []])) });
  const { log } = await opened({ note: { title: '', lines }, settings: { allowed: ['caf\u00e9', 'e-mail'] }, check });
  assert.deepEqual(log.findings.at(-1)[1].map((f) => f.matchedText), ['caf\u00e8']);
});

test('an allowed word does not hide a finding that marks more than its text', async () => {
  const lines = [line('l1', 'A plan', { type: 'heading', level: 1 }), line('l2', 'We utilize it.')];
  const { log } = await opened({ note: { title: '', lines }, settings: { allowed: ['A', 'utilize'] }, whole: async (request) => wholeAnswer(request) });
  assert.deepEqual(log.findings.at(-1)[1].map((f) => [f.ruleId, f.matchedText]), [['any.heading', 'A']]);
});

test('a hidden finding stays hidden in the next check, also one for the whole note', async () => {
  const lines = [line('l1', 'Plan', { type: 'heading', level: 1 }), line('l2', 'We utilize it.')];
  const settings = {};
  const { checker, clock, log } = await opened({ note: { title: '', lines }, settings, whole: async (request) => wholeAnswer(request) });
  assert.equal(log.findings.at(-1)[1].length, 2);
  settings.dismissed = log.findings.at(-1)[1].map(dismissalKey);
  checker.refresh();
  await settle();
  assert.deepEqual(log.findings.at(-1)[1], []);
  checker.drop('n1');
  checker.touch('n1');
  clock.tick(300);
  await settle();
  assert.deepEqual(log.findings.at(-1)[1], []);
});
