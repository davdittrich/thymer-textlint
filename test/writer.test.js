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
const counts = ({ result: { applied, skipped, unknown, undo, closed, lost } }) => ({ applied, skipped, unknown, undo: undo.length, closed: closed.length, lost: lost.length });
const APPLIED = { applied: 1, skipped: 0, unknown: 0, undo: 1, closed: 0, lost: 0 };
const SKIPPED = { applied: 0, skipped: 1, unknown: 0, undo: 0, closed: 0, lost: 0 };

test('writes an idle line once, and reads it again 500 ms later', async () => {
  const it = setup({ l1: 'in order to win' });
  const call = it.apply(change('l1', 'in order to win', 'to win'));
  await it.wait();
  assert.deepEqual([it.log, it.lines.l1], [['read l1', 'write l1: to win'], 'to win']);
  await it.wait(499);
  assert.equal(call.result, undefined);
  await it.wait(1);
  assert.deepEqual(call.result, { applied: 1, skipped: 0, unknown: 0, undo: [change('l1', 'to win', 'in order to win')], closed: [], lost: [] });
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

test('a refused write and an error count as skipped, and are not on the revert list', async () => {
  for (const write of [async () => false, async () => { throw new Error('no'); }]) {
    const it = setup({ l1: 'a', l2: 'a' }, { write });
    const call = it.apply(change('l1', 'a', 'b'));
    await it.wait();
    assert.deepEqual(counts(call), SKIPPED);
  }
});

test('a line that Thymer does not give is skipped, and the next change still runs', async () => {
  const it = setup({ l1: 'a', l2: 'a' });
  it.onRead = (id) => { if (id === 'l1') throw new Error('no answer'); };
  const call = it.apply(change('l1', 'a', 'b'), change('gone', 'a', 'b'), change('l2', 'a', 'b'));
  await it.wait();
  await it.wait(500);
  assert.deepEqual([it.writes(), counts(call)], [['write l2: b'], { ...APPLIED, skipped: 2 }]);
});

test('a write without an answer is unknown and on the revert list, also if the text is there', async () => {
  const it = setup({ l1: 'a' }, { write: async ([{ text }]) => { it.lines.l1 = text; return 'timeout'; } });
  const call = it.apply(change('l1', 'a', 'b'));
  await it.wait();
  await it.wait(500);
  assert.deepEqual(counts(call), { applied: 0, skipped: 0, unknown: 1, undo: 1, closed: 0, lost: 0 });
});

test('a line that has another text at the second reading, or is gone, is unknown and on the revert list', async () => {
  for (const later of ['a typed', undefined]) {
    const it = setup({ l1: 'a' });
    const call = it.apply(change('l1', 'a', 'b'));
    await it.wait();
    if (later) it.lines.l1 = later; else delete it.lines.l1;
    await it.wait(500);
    assert.deepEqual(counts(call), { applied: 0, skipped: 0, unknown: 1, undo: 1, closed: 0, lost: 0 });
  }
});

test('names an edit that the write replaced, and the revert brings that edit back', async () => {
  const it = setup({ l1: 'a' });
  it.onWrite = (id, text) => { it.event(id, 'a typed'); it.event(id, 'a typed more'); it.event(id, text); };
  const call = it.apply(change('l1', 'a', 'b'));
  await it.wait();
  await it.wait(500);
  const back = change('l1', 'b', 'a typed more');
  assert.deepEqual(call.result, { applied: 1, skipped: 0, unknown: 0, undo: [back], closed: [], lost: [back] });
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
    assert.deepEqual([it.writes(), call.result], [[], { applied: 0, skipped: 1, unknown: 0, undo: [], closed: [change1], lost: [] }], close);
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
