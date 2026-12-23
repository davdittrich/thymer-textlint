import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorkerClient } from '../src/worker-client.js';
import { fakeClock, fakeWorker, settle } from './fakes.js';

function setup({ start, onOff = () => assert.fail('no expression') } = {}) {
  const workers = [];
  const clock = fakeClock();
  const client = createWorkerClient({ start: start ?? (() => { workers.push(fakeWorker()); return workers.at(-1); }), clock, onOff });
  client.configure({ rules: 'r', own: [] });
  return { client, clock, workers };
}
const REQUEST = { language: 'en', lines: [{ id: 'l1', text: 'a' }] };

test('starts one worker with the first request, and gives it the configuration once', async () => {
  const { client, workers } = setup();
  assert.equal(workers.length, 0);
  const first = client.check(REQUEST);
  await settle();
  assert.deepEqual(workers[0].sent, [{ rules: 'r', own: [] }, { ...REQUEST, n: 1 }]);
  workers[0].onmessage({ data: { n: 1, matches: { l1: [] }, failed: [] } });
  assert.deepEqual(await first, { n: 1, matches: { l1: [] }, failed: [] });
  client.check(REQUEST);
  await settle();
  assert.equal(workers.length, 1);
  assert.deepEqual(workers[0].sent[2], { ...REQUEST, n: 2 });
});

test('sends one request at a time', async () => {
  const { client, workers } = setup();
  client.check(REQUEST);
  client.check(REQUEST);
  await settle();
  assert.equal(workers[0].sent.length, 2);
  workers[0].onmessage({ data: { n: 1, matches: {}, failed: [] } });
  await settle();
  assert.equal(workers[0].sent.length, 3);
});

test('gives null when the worker crashes, hangs or does not start', async () => {
  const crash = setup();
  const crashed = crash.client.check(REQUEST);
  await settle();
  crash.workers[0].onerror();
  assert.equal(await crashed, null);
  assert.equal(crash.workers[0].ended, true);
  assert.equal(crash.clock.timers.size, 0);

  const hang = setup();
  let answer = 'open';
  hang.client.check(REQUEST).then((value) => { answer = value; });
  await settle();
  hang.clock.tick(4999);
  await settle();
  assert.equal(answer, 'open');
  hang.clock.tick(1);
  await settle();
  assert.equal(answer, null);
  assert.equal(hang.workers[0].ended, true);

  assert.equal(await setup({ start: () => { throw new Error('no worker'); } }).client.check(REQUEST), null);
});

test('a worker that crashes at the start starts once per request, and never without one', async () => {
  let starts = 0;
  const { client, clock } = setup({ start: () => {
    starts++;
    const worker = fakeWorker();
    queueMicrotask(() => worker.onerror());
    return worker;
  } });
  for (const expected of [1, 2]) {
    assert.equal(await client.check(REQUEST), null);
    clock.tick(60000);
    await settle();
    assert.equal(starts, expected);
  }
});

test('configure() ends the worker and the open request, and the next request starts a worker with the new configuration', async () => {
  const { client, workers } = setup();
  const open = client.check(REQUEST);
  await settle();
  client.configure({ rules: 's', own: [] });
  assert.equal(await open, null);
  assert.deepEqual([workers.length, workers[0].ended], [1, true]);
  const next = client.check(REQUEST);
  await settle();
  assert.deepEqual(workers[1].sent, [{ rules: 's', own: [] }, { ...REQUEST, n: 2 }]);
  // An error that the ended worker still had in its queue is no answer of the new one.
  workers[0].onerror();
  workers[1].onmessage({ data: { n: 2, matches: {}, failed: [] } });
  assert.deepEqual(await next, { n: 2, matches: {}, failed: [] });
});

test('a worker without work ends after five minutes, and the next request starts one with the same configuration', async () => {
  const { client, workers, clock } = setup();
  const ask = async (failed = []) => {
    client.check(REQUEST);
    await settle();
    const worker = workers.at(-1);
    worker.onmessage({ data: { n: worker.sent.at(-1).n, matches: {}, failed } });
    await settle();
  };
  await ask();
  clock.tick(299999);
  await ask();
  clock.tick(299999);
  assert.deepEqual(workers.map((w) => w.ended), [false], 'a request starts the time again');
  clock.tick(1);
  assert.deepEqual([workers[0].ended, clock.timers.size], [true, 0]);
  // The first edit wakes it, so also on a slow computer it is ready when the pause in typing ends.
  client.wake();
  client.wake();
  await settle();
  assert.deepEqual([workers.length, workers[1].sent], [2, [{ rules: 'r', own: [] }, { language: 'en', lines: [], n: 3 }]]);
  workers[1].onmessage({ data: { n: 3, matches: {}, failed: [] } });
  await settle();
  // The panel says that a rule that failed stays off, and only the worker knows it.
  await ask(['en.a']);
  assert.deepEqual([workers.length, clock.timers.size], [2, 0]);
  client.configure({ rules: 's', own: [] });
  await ask();
  assert.equal(clock.timers.size, 1);
  client.wake();
  await settle();
  assert.equal(workers[2].sent.length, 2, 'a worker that runs needs no call');
  client.stop();
  assert.equal(clock.timers.size, 0);
});

test('stop() ends the worker and each request, and starts no new worker', async () => {
  const { client, workers, clock } = setup();
  const open = client.check(REQUEST);
  const waiting = client.check(REQUEST);
  await settle();
  client.stop();
  assert.deepEqual([await open, await waiting], [null, null]);
  assert.equal(workers.length, 1);
  assert.equal(workers[0].ended, true);
  assert.equal(clock.timers.size, 0);
});

/** A client whose configuration has these expressions of the user. `offs` collects the reports. */
function withOwn(...ids) {
  const offs = [];
  const { client, ...more } = setup({ onOff: (...args) => offs.push(args) });
  client.configure({ rules: 'r', own: ids.map((id) => ({ id })) });
  return { client, offs, ...more };
}
const names = (worker) => worker.sent[0].own.map((o) => o.id);

test('an expression that hangs is left out and reported, and the same request goes to a new worker', async () => {
  const { client, workers, clock, offs } = withOwn('own.1', 'own.2', 'own.3');
  const answer = client.check(REQUEST);
  await settle();
  // Two expressions hang in one request. Each one costs a time limit.
  for (const [i, id] of [[0, 'own.1'], [1, 'own.3']]) {
    workers[i].onmessage({ data: { running: id } });
    clock.tick(4999);
    assert.equal(workers.length, i + 1);
    clock.tick(1);
    assert.deepEqual([workers[i].ended, offs.at(-1)], [true, [id, 'hung']]);
  }
  assert.deepEqual([workers.length, names(workers[1]), names(workers[2])], [3, ['own.2', 'own.3'], ['own.2']]);
  assert.deepEqual(workers[2].sent[1], { ...REQUEST, n: 3 });
  workers[2].onmessage({ data: { n: 3, matches: { l1: [] }, failed: [] } });
  // The timer that is left ends the worker when it has rested.
  assert.deepEqual([await answer, offs.length, clock.timers.size], [{ n: 3, matches: { l1: [] }, failed: [] }, 2, 1]);
});

test('a worker that crashes during an expression goes on without it', async () => {
  const { client, workers, offs } = withOwn('own.1');
  client.check(REQUEST);
  await settle();
  workers[0].onmessage({ data: { running: 'own.1' } });
  workers[0].onerror();
  assert.deepEqual([offs, workers.length, names(workers[1])], [[['own.1', 'hung']], 2, []]);
});

test('no expression is blamed after its end, or after a new configuration', async () => {
  const { client, workers, clock, offs } = withOwn('own.1');
  const answer = client.check(REQUEST);
  await settle();
  workers[0].onmessage({ data: { running: 'own.1' } });
  workers[0].onmessage({ data: { running: null } });
  clock.tick(5000);
  assert.equal(await answer, null);

  const open = client.check(REQUEST);
  await settle();
  workers[1].onmessage({ data: { running: 'own.1' } });
  client.configure({ rules: 'r', own: [{ id: 'own.1' }] });
  assert.equal(await open, null);
  const next = client.check(REQUEST);
  await settle();
  // A message of the ended worker is too late.
  workers[1].onmessage({ data: { running: 'own.1' } });
  clock.tick(5000);
  assert.deepEqual([await next, offs, workers.length], [null, [], 3]);
});

test('an expression that the engine cannot use is reported once until the next configuration, and is no failed rule', async () => {
  const { client, workers, offs } = withOwn('own.1');
  const ask = async (worker) => {
    const answer = client.check(REQUEST);
    await settle();
    worker().onmessage({ data: { n: worker().sent.at(-1).n, matches: {}, failed: ['en.x', 'own.1'] } });
    return (await answer).failed;
  };
  assert.deepEqual([await ask(() => workers[0]), await ask(() => workers[0]), offs], [['en.x'], ['en.x'], [['own.1', 'unreadable']]]);
  client.configure({ rules: 'r', own: [{ id: 'own.1' }] });
  await ask(() => workers[1]);
  assert.equal(offs.length, 2);
});
