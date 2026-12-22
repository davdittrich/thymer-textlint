import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../src/store.js';
import { fakeStorage } from './fakes.js';

const KEY = 'thymer-prose:ws1:general';
const off = (general) => ({ ...general, checking: false });

test('checking is on until the user turns it off, and each workspace has its own setting', () => {
  const storage = fakeStorage();
  const store = createStore(storage, 'ws1');
  assert.deepEqual(store.get('general'), { checking: true });
  assert.equal(store.set('general', off), true);
  assert.deepEqual(store.get('general'), { checking: false });
  assert.deepEqual([...storage.items], [[KEY, '{"checking":false}']]);
  assert.deepEqual(createStore(storage, 'ws1').get('general'), { checking: false });
  assert.deepEqual(createStore(storage, 'ws2').get('general'), { checking: true });
});

test('a damaged entry counts as its first value', () => {
  for (const text of ['{', 'null', '[]', '7', '{}', '{"checking":"no"}']) {
    assert.deepEqual(createStore(fakeStorage([[KEY, text]]), 'ws1').get('general'), { checking: true }, text);
  }
});

test('set() reads the stored entry first, so a second tab loses nothing', () => {
  const storage = fakeStorage();
  const [one, two] = [createStore(storage, 'ws1'), createStore(storage, 'ws1')];
  one.set('general', off);
  two.set('general', (general) => ({ checking: !general.checking }));
  assert.deepEqual(one.get('general'), { checking: true });
});

test('a value that the browser does not save holds until the reload', () => {
  const storage = fakeStorage();
  const store = createStore(storage, 'ws1');
  const { setItem } = storage;
  storage.setItem = () => { throw new Error('QuotaExceededError'); };
  assert.equal(store.set('general', off), false);
  assert.deepEqual(store.get('general'), { checking: false });
  assert.deepEqual(createStore(storage, 'ws1').get('general'), { checking: true });
  storage.setItem = setItem;
  assert.equal(store.set('general', (general) => general), true);
  assert.deepEqual(createStore(storage, 'ws1').get('general'), { checking: false });
});
