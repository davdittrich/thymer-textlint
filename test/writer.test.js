import test from 'node:test';
import assert from 'node:assert/strict';
import { createWriter } from '../src/writer.js';
import { fakeClock, settle } from './fakes.js';

const seg = (text) => [{ type: 'text', text }];
const change = (lineId, from, to, more) => ({ noteId: 'n1', lineId, base: seg(from), next: seg(to), fixes: 1, ...more });

/** Notes whose lines are texts. The last key press was long ago. `log` names each read and each write. */
function setup(lines, { write } = {}) {
  const clock = fakeClock();
  const it = { clock, lines, open: new Set(['n1']), log: [], edited: {}, key: -10000, onRead() {}, onWrite: (id, text) => it.event(id, text) };
  /** Thymer reports a text of a line. It reports a write of this client too, after the edits that the write replaced. */
  it.event = (id, text) => writer.edited(id, seg(text));
  it.type = () => { it.key = clock.now(); };
  const writer = createWriter({
    async line({ lineId }) {
      it.log.push(`read ${lineId}`);
      const found = lineId in lines ? { segments: seg(lines[lineId]), write: write ?? (async ([{ text }]) => { it.log.push(`write ${lineId}: ${text}`); lines[lineId] = text; it.onWrite(lineId, text); return true; }) } : null;
      await it.onRead(lineId);
      return found;
    },
    isOpen: (id) => it.open.has(id),
    idleFor: (id) => clock.now() - Math.max(it.key, it.edited[id] ?? -10000),
    clock,
  });
  it.wait = async (ms = 0) => { clock.tick(ms); for (let i = 0; i < 5; i++) await settle(); };
  /** The answer, or undefined while the writer waits. */
  it.apply = (...changes) => { const call = {}; writer.apply(changes).then((result) => { call.result = result; }); return call; };
  it.writes = () => it.log.filter((l) => l.startsWith('write'));
  it.stop = writer.stop;
  return it;
}
const counts = ({ result: { applied, skipped, unknown, undo, kept, lost } }) => ({ applied, skipped, unknown, undo: undo.length, kept: kept.length, lost: lost.length });
const APPLIED = { applied: 1, skipped: 0, unknown: 0, undo: 1, kept: 0, lost: 0 };
const SKIPPED = { applied: 0, skipped: 1, unknown: 0, undo: 0, kept: 0, lost: 0 };

test('writes an idle line once, and reads it again 500 ms later', async () => {
  const it = setup({ l1: 'in order to win' });
  const call = it.apply(change('l1', 'in order to win', 'to win'));
  await it.wait();
  assert.deepEqual([it.log, it.lines.l1], [['read l1', 'write l1: to win'], 'to win']);
  await it.wait(499);
  assert.equal(call.result, undefined);
  await it.wait(1);
  assert.deepEqual(call.result, { applied: 1, skipped: 0, unknown: 0, undo: [change('l1', 'to win', 'in order to win')], kept: [], lost: [] });
  assert.deepEqual(it.log, ['read l1', 'write l1: to win', 'read l1']);
});

test('waits until 1,500 ms after the last key press, and starts again with each new one', async () => {
  const it = setup({ l1: 'a' });
  it.type();
  it.apply(change('l1', 'a', 'b'));
  await it.wait(1499);
  it.type();
  await it.wait(1499);
  assert.deepEqual(it.log, []);
  await it.wait(1);
  assert.deepEqual(it.writes(), ['write l1: b']);
});

test('waits until 1,500 ms after the last edit of the line, but not for an edit of another line', async () => {
  const it = setup({ l1: 'a' });
  it.edited = { l1: 0, l2: 1000 };
  it.apply(change('l1', 'a', 'b'));
  await it.wait(1499);
  assert.deepEqual(it.log, []);
  await it.wait(1);
  assert.deepEqual(it.writes(), ['write l1: b']);
});

test('a key press while Thymer gives the line starts the wait again', async () => {
  const it = setup({ l1: 'a' });
  it.onRead = () => { it.onRead = () => {}; it.type(); };
  const call = it.apply(change('l1', 'a', 'b'));
  await it.wait();
  assert.deepEqual(it.log, ['read l1']);
  it.lines.l1 = 'a and more';
  await it.wait(1500);
  assert.deepEqual([it.writes(), counts(call)], [[], SKIPPED]);
});

test('never writes on a line whose text or format changed during the wait', async () => {
  for (const base of [seg('a'), [{ type: 'bold', text: 'a typed' }], [{ type: 'text', text: 'a ' }, { type: 'text', text: 'typed' }]]) {
    const it = setup({ l1: 'a' });
    it.type();
    const call = it.apply(change('l1', '', 'b', { base, fixes: 3 }));
    await it.wait(700);
    it.lines.l1 = 'a typed';
    await it.wait(800);
    assert.deepEqual([it.writes(), it.lines.l1, counts(call)], [[], 'a typed', { ...SKIPPED, skipped: 3 }]);
  }
});

test('a refused write counts as skipped, and can be tried again', async () => {
  const it = setup({ l1: 'a', l2: 'a' }, { write: async () => false });
  const call = it.apply(change('l1', 'a', 'b'));
  await it.wait();
  assert.deepEqual(counts(call), { ...SKIPPED, kept: 1 });
});

test('a write that ends with an error can have changed the line, so it is unknown and on the revert list, and the list goes on', async () => {
  const error = () => { throw new Error('no'); };
  for (const [name, fail] of [['throws', error], ['rejects', async () => error()]]) {
    for (const wrote of [true, false]) {
      let it;
      let line = 0;
      const write = ([{ text }]) => {
        const id = `l${++line}`;
        if (id !== 'l2' || wrote) it.lines[id] = text;
        if (id === 'l2') return fail();
        it.event(id, text);
        return Promise.resolve(true);
      };
      it = setup({ l1: 'a', l2: 'a', l3: 'a' }, { write });
      const call = it.apply(...['l1', 'l2', 'l3'].map((id) => change(id, 'a', 'b')));
      await it.wait();
      await it.wait(500);
      // Without the new text in the line, the change can also be tried again.
      assert.deepEqual(counts(call), { applied: 2, skipped: 0, unknown: 1, undo: 3, kept: wrote ? 0 : 1, lost: 0 }, `${name}, ${wrote}`);
      assert.deepEqual(call.result.undo[1], change('l2', 'b', 'a'));
    }
  }
});

test('an error before the write of a line leaves the other lines of the list, and the line can be tried again', async () => {
  const it = setup({ l1: 'a', l2: 'a', l3: 'a' });
  let asked = 0;
  const { has } = it.open;
  // The first question about the second line.
  it.open.has = (id) => { if (++asked === 3) throw new Error('no panels'); return has.call(it.open, id); };
  const call = it.apply(...['l1', 'l2', 'l3'].map((id) => change(id, 'a', 'b')));
  await it.wait();
  await it.wait(500);
  assert.deepEqual([it.writes(), counts(call)], [['write l1: b', 'write l3: b'], { ...APPLIED, applied: 2, skipped: 1, undo: 2, kept: 1 }]);
});

test('a line without segments counts as not read, before the write and after it', async () => {
  for (const when of ['before', 'after']) {
    const clock = fakeClock();
    let reads = 0;
    const writer = createWriter({
      line: async ({ lineId }) => ({ segments: (when === 'before') === (++reads === 1) ? null : seg('a'), write: async (next) => { writer.edited(lineId, next); return true; } }),
      isOpen: () => true, idleFor: () => 10000, clock,
    });
    let result;
    writer.apply([change('l1', 'a', 'b')]).then((r) => { result = r; });
    for (let i = 0; i < 9; i++) await settle();
    clock.tick(500);
    for (let i = 0; i < 9; i++) await settle();
    assert.ok(result, `${when}: the call has a result`);
    assert.deepEqual(counts({ result }), when === 'before' ? { ...SKIPPED, kept: 1 } : { ...APPLIED, applied: 0, unknown: 1, kept: 1 }, when);
  }
});

test('a line that Thymer does not give is skipped, and the next change still runs', async () => {
  const it = setup({ l1: 'a', l2: 'a' });
  it.onRead = (id) => { if (id === 'l1') throw new Error('no answer'); };
  const call = it.apply(change('l1', 'a', 'b'), change('gone', 'a', 'b'), change('l2', 'a', 'b'));
  await it.wait();
  await it.wait(500);
  assert.deepEqual([it.writes(), counts(call)], [['write l2: b'], { ...APPLIED, skipped: 2, kept: 1 }]);
});

test('a write without an answer is unknown and on the revert list, also if the text is there', async () => {
  const it = setup({ l1: 'a' }, { write: async ([{ text }]) => { it.lines.l1 = text; return 'timeout'; } });
  const call = it.apply(change('l1', 'a', 'b'));
  await it.wait();
  await it.wait(500);
  assert.deepEqual(counts(call), { applied: 0, skipped: 0, unknown: 1, undo: 1, kept: 0, lost: 0 });
});

test('a line that has another text at the second reading, or is gone, is unknown and on the revert list', async () => {
  for (const later of ['a typed', undefined]) {
    const it = setup({ l1: 'a' });
    const call = it.apply(change('l1', 'a', 'b'));
    await it.wait();
    if (later) it.lines.l1 = later; else delete it.lines.l1;
    await it.wait(500);
    assert.deepEqual(counts(call), { applied: 0, skipped: 0, unknown: 1, undo: 1, kept: 0, lost: 0 });
  }
});

test('names an edit that the write replaced, and the revert brings that edit back', async () => {
  const it = setup({ l1: 'a' });
  it.onWrite = (id, text) => { it.event(id, 'a typed'); it.event(id, 'a typed more'); it.event(id, text); };
  const call = it.apply(change('l1', 'a', 'b'));
  await it.wait();
  await it.wait(500);
  const back = change('l1', 'b', 'a typed more');
  assert.deepEqual(call.result, { applied: 1, skipped: 0, unknown: 0, undo: [back], kept: [], lost: [back] });
});

test('waits up to 15 seconds until Thymer reports the write, because a replaced edit arrives before it', async () => {
  const it = setup({ l1: 'a' });
  it.onWrite = () => {};
  const call = it.apply(change('l1', 'a', 'b'));
  await it.wait();
  for (let i = 0; i < 4; i++) await it.wait(500);
  it.event('l1', 'a typed');
  await it.wait(500);
  assert.equal(call.result, undefined);
  it.event('l1', 'b');
  await it.wait(500);
  assert.deepEqual(counts(call), { ...APPLIED, lost: 1 });
});

test('a write that Thymer does not report within 15 seconds is unknown', async () => {
  const it = setup({ l1: 'a' });
  it.onWrite = () => {};
  const call = it.apply(change('l1', 'a', 'b'));
  await it.wait();
  for (let i = 0; i < 29; i++) await it.wait(500);
  assert.equal(call.result, undefined);
  await it.wait(500);
  assert.deepEqual(counts(call), { ...APPLIED, applied: 0, unknown: 1 });
});

test('no edit is lost if Thymer reports the old text again, or an edit after the write', async () => {
  for (const events of [['a'], ['a typed', 'a'], ['b', 'b typed', 'b']]) {
    const it = setup({ l1: 'a' });
    it.onWrite = (id, text) => { for (const value of [...events, text]) it.event(id, value); };
    const call = it.apply(change('l1', 'a', 'b'));
    await it.wait();
    await it.wait(500);
    assert.deepEqual(counts(call), APPLIED, events.join());
  }
});

test('two calls at once run one after the other, so the second one meets the new text', async () => {
  const it = setup({ l1: 'a' });
  const [first, second] = [it.apply(change('l1', 'a', 'b')), it.apply(change('l1', 'a', 'c'))];
  await it.wait();
  assert.deepEqual(it.log, ['read l1', 'write l1: b']);
  await it.wait(500);
  assert.deepEqual([it.writes(), counts(first), counts(second)], [['write l1: b'], APPLIED, SKIPPED]);
});

test('the undo list restores the old text, but not over a line that changed since', async () => {
  const it = setup({ l1: 'a', l2: 'a' });
  const call = it.apply(change('l1', 'a', 'b'), change('l2', 'a', 'b'));
  await it.wait();
  await it.wait(500);
  it.lines.l2 = 'b typed';
  const revert = it.apply(...call.result.undo);
  await it.wait();
  await it.wait(500);
  assert.deepEqual([it.lines, counts(revert)], [{ l1: 'a', l2: 'b typed' }, { ...APPLIED, skipped: 1 }]);
});

test('a note that is not open, or closes during the wait or the reading, gets no write, and its changes come back', async () => {
  const change1 = change('l1', 'a', 'b');
  for (const close of ['before', 'wait', 'read']) {
    const it = setup({ l1: 'a' });
    if (close === 'before') it.open.clear(); else it.type();
    const call = it.apply(change1);
    if (close === 'wait') it.open.clear();
    if (close === 'read') it.onRead = () => it.open.clear();
    await it.wait(1500);
    assert.deepEqual([it.writes(), call.result], [[], { applied: 0, skipped: 1, unknown: 0, undo: [], kept: [change1], lost: [] }], close);
  }
});

test('stop() ends the wait, and nothing is written after it', async () => {
  const it = setup({ l1: 'a', l2: 'a' });
  it.onRead = () => it.stop();
  it.apply(change('l1', 'a', 'b'));
  await it.wait();
  assert.deepEqual([it.log, it.clock.timers.size], [['read l1'], 0]);
  const waiting = setup({ l1: 'a' });
  waiting.type();
  waiting.apply(change('l1', 'a', 'b'));
  await waiting.wait();
  waiting.stop();
  assert.equal(waiting.clock.timers.size, 0);
  await waiting.wait(5000);
  assert.deepEqual(waiting.log, []);
  // The write ends after the stop. No timer stays for the second reading.
  const late = setup({ l1: 'a' }, { write: async () => { late.stop(); return true; } });
  late.apply(change('l1', 'a', 'b'));
  await late.wait();
  assert.equal(late.clock.timers.size, 0);
});

test('a list of 100 lines: each line is written once, a key press stops the rest until the next pause, and the counts are findings', async () => {
  const ids = Array.from({ length: 100 }, (_, i) => `l${i}`);
  const it = setup(Object.fromEntries(ids.map((id) => [id, 'a'])));
  const { onWrite } = it;
  it.onWrite = (id, text) => {
    onWrite(id, text);
    // The user types in a line that waits, and in one that was written.
    if (id !== 'l49' || text !== 'b') return;
    it.type();
    it.lines.l60 = 'a typed';
    it.lines.l10 = 'b typed';
  };
  const call = it.apply(...ids.map((id) => change(id, 'a', 'b', { fixes: 3 })));
  const flush = async () => { for (let i = 0; i < 100; i++) await settle(); };
  await flush();
  assert.equal(it.writes().length, 50);
  await it.wait(1499);
  assert.equal(it.writes().length, 50);
  await it.wait(1);
  await flush();
  assert.deepEqual(it.writes(), ids.filter((id) => id !== 'l60').map((id) => `write ${id}: b`));
  await it.wait(500);
  await flush();
  assert.deepEqual(counts(call), { applied: 294, skipped: 3, unknown: 3, undo: 99, kept: 0, lost: 0 });
  // The text in the note equals the counts.
  assert.deepEqual([Object.values(it.lines).filter((t) => t === 'b').length, it.lines.l60, it.lines.l10], [98, 'a typed', 'b typed']);
  const revert = it.apply(...call.result.undo);
  await flush();
  await it.wait(500);
  await flush();
  assert.deepEqual([counts(revert).applied, counts(revert).skipped, it.lines.l60, it.lines.l10], [294, 3, 'a typed', 'b typed']);
  assert.equal(Object.values(it.lines).filter((t) => t === 'a').length, 98);
});

test('names each edit that a list of writes replaced, and the revert brings back these edits and the other old texts', async () => {
  const it = setup({ l1: 'a', l2: 'a', l3: 'a' });
  const { onWrite } = it;
  it.onWrite = (id, text) => { if (id !== 'l2') it.event(id, `a typed ${id}`); onWrite(id, text); };
  const call = it.apply(...['l1', 'l2', 'l3'].map((id) => change(id, 'a', 'b')));
  await it.wait();
  await it.wait(500);
  assert.deepEqual([counts(call), call.result.lost.map((c) => c.lineId)], [{ ...APPLIED, applied: 3, undo: 3, lost: 2 }, ['l1', 'l3']]);
  it.onWrite = onWrite;
  it.apply(...call.result.undo);
  await it.wait();
  assert.deepEqual(it.lines, { l1: 'a typed l1', l2: 'a', l3: 'a typed l3' });
});

test('goes on waiting while reports of a list still arrive, and gives up 15 seconds after the last one', async () => {
  const it = setup({ l1: 'a', l2: 'a', l3: 'a', l4: 'a' });
  // Thymer reports the writes later than it answers them, one after the other.
  it.onWrite = () => {};
  const call = it.apply(...['l1', 'l2', 'l3', 'l4'].map((id) => change(id, 'a', 'b')));
  await it.wait();
  assert.equal(it.writes().length, 4);
  const pass = async (tries) => { for (let i = 0; i < tries; i++) await it.wait(500); };
  for (const id of ['l1', 'l2', 'l3']) {
    await pass(29);
    it.event(id, 'b');
  }
  await pass(29);
  assert.equal(call.result, undefined);
  await pass(1);
  assert.deepEqual(counts(call), { applied: 3, skipped: 0, unknown: 1, undo: 4, kept: 0, lost: 0 });
});

test('a list ends at the first read or write without an answer, and the rest can be tried again', async () => {
  for (const silent of ['read', 'write']) {
    const clock = fakeClock();
    const late = new Promise((resolve) => { clock.setTimeout(() => resolve('timeout'), 15000); });
    let calls = 0;
    const writer = createWriter({ line: async () => { calls++; return silent === 'read' ? late : { segments: seg('a'), write: () => late }; }, isOpen: () => true, idleFor: () => 10000, clock });
    let result;
    const list = ['l1', 'l2', 'l3'].map((id) => change(id, 'a', 'b'));
    writer.apply(list).then((r) => { result = r; });
    for (let i = 0; i < 5; i++) await settle();
    clock.tick(15000);
    for (let i = 0; i < 9; i++) await settle();
    const { kept, skipped, unknown } = result;
    kept.sort((a, b) => a.lineId.localeCompare(b.lineId));
    assert.deepEqual([kept, skipped, unknown, calls], [list, ...(silent === 'read' ? [3, 0, 1] : [2, 1, 2])], silent);
  }
});

test('an edit that a write replaced stays recoverable if Thymer does not answer the second reading', async () => {
  for (const answer of ['timeout', 'error']) {
    const clock = fakeClock();
    let reads = 0;
    const writer = createWriter({
      line: async ({ lineId }) => {
        if (++reads > 2) { if (answer === 'error') throw new Error('no'); return answer; }
        return { segments: seg('b'), write: async (next) => { writer.edited(lineId, seg(`typed ${lineId}`)); writer.edited(lineId, next); return true; } };
      },
      isOpen: () => true, idleFor: () => 10000, clock,
    });
    let result;
    writer.apply(['l1', 'l2'].map((id) => change(id, 'b', 'a'))).then((r) => { result = r; });
    for (let i = 0; i < 9; i++) await settle();
    clock.tick(500);
    for (let i = 0; i < 9; i++) await settle();
    const edits = ['l1', 'l2'].map((id) => change(id, 'a', `typed ${id}`));
    assert.deepEqual([result.lost, result.kept, reads], [edits, ['l1', 'l2'].map((id) => change(id, 'b', 'a')), answer === 'timeout' ? 3 : 4], answer);
  }
});

test('a reading without an answer is not repeated because of an edit meanwhile', async () => {
  const clock = fakeClock();
  let [reads, last, result] = [0, -10000];
  const writer = createWriter({ line: () => { reads++; return new Promise((resolve) => { clock.setTimeout(() => resolve('timeout'), 15000); }); }, isOpen: () => true, idleFor: () => clock.now() - last, clock });
  writer.apply([change('l1', 'a', 'b')]).then((r) => { result = r; });
  await settle();
  last = 14000;
  clock.tick(15000);
  await settle();
  assert.deepEqual([reads, result.kept.length], [1, 1]);
});
