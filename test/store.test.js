import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../src/store.js';
import { fakeStorage } from './fakes.js';

const KEY = 'thymer-prose:ws1:general';
const FIRST = { checking: true, undecided: 'ask' };
/** For a store without a damaged entry. */
const never = (name) => assert.fail(`reset ${name}`);
const off = (general) => ({ ...general, checking: false });

test('checking is on until the user turns it off, and each workspace has its own setting', () => {
  const storage = fakeStorage();
  const store = createStore(storage, 'ws1', never);
  assert.deepEqual(store.get('general'), FIRST);
  assert.equal(store.set('general', off), true);
  assert.deepEqual(store.get('general'), { ...FIRST, checking: false });
  assert.deepEqual([...storage.items], [[KEY, '{"checking":false,"undecided":"ask"}']]);
  assert.deepEqual(createStore(storage, 'ws1', never).get('general'), { ...FIRST, checking: false });
  assert.deepEqual(createStore(storage, 'ws2', never).get('general'), FIRST);
});

test('the languages of the notes stand in their own entry', () => {
  const storage = fakeStorage();
  const store = createStore(storage, 'ws1', never);
  assert.deepEqual(store.get('languages'), {});
  store.set('languages', (languages) => ({ ...languages, n1: 'de' }));
  assert.deepEqual([...storage.items], [['thymer-prose:ws1:languages', '{"n1":"de"}']]);
  assert.deepEqual(createStore(storage, 'ws1', never).get('languages'), { n1: 'de' });
});

test('a general setting that is not stored yet has its first value, and the others stay', () => {
  const store = createStore(fakeStorage([[KEY, '{"checking":false,"later":1}']]), 'ws1', never);
  assert.deepEqual(store.get('general'), { ...FIRST, checking: false, later: 1 });
});

test('a damaged entry is reset once, alone, and with a report', () => {
  const damaged = { general: ['{', 'null', '[]', '7', '{"checking":"no"}', '{"undecided":"fr"}'], languages: ['{', 'null', '[]', '"de"', '{"n1":"fr"}', '{"n1":"de","n2":null}'] };
  for (const [name, texts] of Object.entries(damaged)) {
    for (const damage of texts) {
      const good = { general: '{"checking":false,"undecided":"de"}', languages: '{"n1":"de"}' };
      const storage = fakeStorage(Object.entries({ ...good, [name]: damage }).map(([entry, text]) => [`thymer-prose:ws1:${entry}`, text]));
      const resets = [];
      const store = createStore(storage, 'ws1', (entry) => resets.push(entry));
      const other = name === 'general' ? 'languages' : 'general';
      for (let i = 0; i < 2; i++) {
        assert.deepEqual(store.get(name), name === 'general' ? FIRST : {}, damage);
        assert.deepEqual(store.get(other), JSON.parse(good[other]));
      }
      assert.deepEqual(resets, [name], damage);
      createStore(storage, 'ws1', never).get(name);
    }
  }
});

test('a damaged entry that the browser cannot reset is reported once', () => {
  const storage = fakeStorage([[KEY, '{']]);
  storage.setItem = () => { throw new Error('QuotaExceededError'); };
  const resets = [];
  const store = createStore(storage, 'ws1', (entry) => resets.push(entry));
  assert.deepEqual([store.get('general'), store.get('general'), resets], [FIRST, FIRST, ['general']]);
});

test('set() reads the stored entry first, so a second tab loses nothing', () => {
  const storage = fakeStorage();
  const [one, two] = [createStore(storage, 'ws1', never), createStore(storage, 'ws1', never)];
  one.set('general', off);
  two.set('general', (general) => ({ ...general, checking: !general.checking }));
  assert.deepEqual(one.get('general'), FIRST);
  one.set('languages', (languages) => ({ ...languages, n1: 'de' }));
  two.set('languages', (languages) => ({ ...languages, n2: 'en' }));
  assert.deepEqual(one.get('languages'), { n1: 'de', n2: 'en' });
});

test('a value that the browser does not save holds until the reload', () => {
  const storage = fakeStorage();
  const store = createStore(storage, 'ws1', never);
  const { setItem } = storage;
  storage.setItem = () => { throw new Error('QuotaExceededError'); };
  assert.equal(store.set('general', off), false);
  assert.deepEqual(store.get('general'), { ...FIRST, checking: false });
  assert.deepEqual(createStore(storage, 'ws1', never).get('general'), FIRST);
  storage.setItem = setItem;
  assert.equal(store.set('general', (general) => general), true);
  assert.deepEqual(createStore(storage, 'ws1', never).get('general'), { ...FIRST, checking: false });
});
