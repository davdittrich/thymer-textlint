import test from 'node:test';
import assert from 'node:assert/strict';
import { createChecker } from '../src/checker.js';
import { fakeClock, settle } from './fakes.js';

const line = (id, text, more) => ({ id, parentId: null, type: 'text', blockStyle: null, segments: [{ type: 'text', text }], ...more });
/** A match on each "utilize". */
const answer = ({ lines }) => ({ n: 1, matches: Object.fromEntries(lines.map(({ id, text }) => [id, [...text.matchAll(/utilize/g)].map((m) => ({
  offset: m.index, length: 7, message: 'm', replacements: [], rule: { id: 'en.utilize', category: { id: 'wordy', name: 'Wordy phrases' } },
}))])) });

function setup({ note = {}, read, check = async (request) => answer(request) } = {}) {
  const clock = fakeClock();
  const log = { requests: [], findings: [], states: [] };
  const checker = createChecker({
    read: read ?? (async (id) => ({ recordId: id, title: 'Title', titleEditable: false, lines: [], ...note })),
    check: (request) => { log.requests.push(request); return check(request); },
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
  assert.deepEqual(log.states, [['n1', { kind: 'checking', language: 'en' }], ['n1', { kind: 'done', language: 'en' }]]);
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

test('says so when the worker gives no answer or the note cannot be read', async () => {
  for (const options of [{ check: async () => null }, { read: async () => null }, { read: async () => { throw new Error('Thymer did not answer'); } }]) {
    const { checker, clock, log } = setup(options);
    checker.touch('n1');
    clock.tick(300);
    await settle();
    assert.equal(log.states.at(-1)[1].kind, 'error');
    assert.match(log.states.at(-1)[1].detail.error, /did not (answer|give)/);
  }
});

test('stop() ends each waiting check', async () => {
  const { checker, clock, log } = setup();
  checker.touch('n1');
  checker.stop();
  clock.tick(300);
  await settle();
  assert.deepEqual([clock.timers.size, log.states], [0, []]);
});
