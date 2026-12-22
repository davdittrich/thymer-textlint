import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorkerClient } from '../src/worker-client.js';
import { fakeClock, fakeWorker, settle } from './fakes.js';

function setup({ start } = {}) {
  const workers = [];
  const clock = fakeClock();
  const client = createWorkerClient({ start: start ?? (() => { workers.push(fakeWorker()); return workers.at(-1); }), clock });
  client.configure({ rules: 'r' });
  return { client, clock, workers };
}
const REQUEST = { language: 'en', lines: [{ id: 'l1', text: 'a' }] };

test('starts one worker with the first request, and gives it the configuration once', async () => {
  const { client, workers } = setup();
  assert.equal(workers.length, 0);
  const first = client.check(REQUEST);
  await settle();
  assert.deepEqual(workers[0].sent, [{ rules: 'r' }, { ...REQUEST, n: 1 }]);
  workers[0].onmessage({ data: { n: 1, matches: { l1: [] } } });
  assert.deepEqual(await first, { n: 1, matches: { l1: [] } });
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
  workers[0].onmessage({ data: { n: 1, matches: {} } });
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
  client.configure({ rules: 's' });
  assert.equal(await open, null);
  assert.deepEqual([workers.length, workers[0].ended], [1, true]);
  const next = client.check(REQUEST);
  await settle();
  assert.deepEqual(workers[1].sent, [{ rules: 's' }, { ...REQUEST, n: 2 }]);
  // An error that the ended worker still had in its queue is no answer of the new one.
  workers[0].onerror();
  workers[1].onmessage({ data: { n: 2, matches: {} } });
  assert.deepEqual(await next, { n: 2, matches: {} });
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
