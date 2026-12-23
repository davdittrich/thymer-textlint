import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../src/store.js';
import { fakeStorage } from './fakes.js';

const KEY = 'thymer-prose:ws1:general';
const FIRST = { checking: true, undecided: 'ask', updateNotice: false, languageTool: 'auto', underline: '#1a73e8' };
/** For a store without a damaged entry. */
const never = (name) => assert.fail(`reset ${name}`);
const off = (general) => ({ ...general, checking: false });

test('checking is on until the user turns it off, and each workspace has its own setting', () => {
  const storage = fakeStorage();
  const store = createStore(storage, 'ws1', never);
  assert.deepEqual(store.get('general'), FIRST);
  assert.equal(store.set('general', off), true);
  assert.deepEqual(store.get('general'), { ...FIRST, checking: false });
  assert.deepEqual([...storage.items], [[KEY, '{"checking":false,"undecided":"ask","updateNotice":false,"languageTool":"auto","underline":"#1a73e8"}']]);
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
  const damaged = { general: ['{', 'null', '[]', '7', '{"checking":"no"}', '{"undecided":"fr"}', '{"updateNotice":1}', '{"languageTool":true}', '{"underline":"red"}'], languages: ['{', 'null', '[]', '"de"', '{"n1":"fr"}', '{"n1":"de","n2":null}'] };
  for (const [name, texts] of Object.entries(damaged)) {
    for (const damage of texts) {
      const good = { general: '{"checking":false,"undecided":"de","updateNotice":true,"languageTool":"on","underline":"#D93025"}', languages: '{"n1":"de"}' };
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

test('the state of rules and groups, the allowed words and the dismissals stand in their own entries', () => {
  const storage = fakeStorage();
  const store = createStore(storage, 'ws1', never);
  assert.deepEqual(['rules', 'allowed', 'dismissed'].map(store.get), [{ state: {} }, [], []]);
  store.set('rules', ({ state }) => ({ state: { ...state, 'en.very': false, weak: true } }));
  store.set('allowed', (words) => [...words, 'very']);
  store.set('dismissed', (keys) => [...keys, 'n1:l1:en.very:very']);
  assert.deepEqual([...storage.items], [
    ['thymer-prose:ws1:rules', '{"state":{"en.very":false,"weak":true}}'], ['thymer-prose:ws1:allowed', '["very"]'], ['thymer-prose:ws1:dismissed', '["n1:l1:en.very:very"]'],
  ]);
  const again = createStore(storage, 'ws1', never);
  assert.deepEqual(['rules', 'allowed', 'dismissed'].map(again.get), [{ state: { 'en.very': false, weak: true } }, ['very'], ['n1:l1:en.very:very']]);
});

test('two tabs that change different rules, words and dismissals keep both changes', () => {
  const storage = fakeStorage();
  const [one, two] = [createStore(storage, 'ws1', never), createStore(storage, 'ws1', never)];
  for (const tab of [one, two]) for (const name of ['rules', 'allowed', 'dismissed']) tab.get(name);
  [one, two].forEach((tab, i) => {
    tab.set('rules', ({ state }) => ({ state: { ...state, [`r${i}`]: false } }));
    for (const name of ['allowed', 'dismissed']) tab.set(name, (old) => [...old, `t${i}`]);
  });
  for (const tab of [one, two]) {
    assert.deepEqual(['rules', 'allowed', 'dismissed'].map(tab.get), [{ state: { r0: false, r1: false } }, ['t0', 't1'], ['t0', 't1']]);
  }
});

test('keeps the last 5,000 dismissals, and deletes the oldest', () => {
  const storage = fakeStorage([['thymer-prose:ws1:dismissed', JSON.stringify(Array.from({ length: 5000 }, (_, i) => `k${i}`))]]);
  const store = createStore(storage, 'ws1', never);
  store.set('dismissed', (keys) => [...keys, 'new']);
  const kept = store.get('dismissed');
  assert.deepEqual([kept.length, kept[0], kept.at(-1)], [5000, 'k1', 'new']);
});

test('a damaged entry for rules, words or dismissals is reset, and a setting of a later version stays', () => {
  for (const [name, first, texts] of [
    ['rules', { state: {} }, ['{', 'null', '[]', '7', '{"state":null}', '{"state":[]}', '{"state":{"en.very":"off"}}', '{"limits":null}', '{"limits":[]}', ...['"4"', '-1', '2.5', 'null'].map((value) => `{"limits":{"commasEn":${value}}}`)]],
    ['allowed', [], ['{', 'null', '{}', '"very"', '[1]', '["very",null]']],
    ['dismissed', [], ['{', 'null', '{}', '7', '[{}]']],
  ]) {
    for (const damage of texts) {
      const resets = [];
      const store = createStore(fakeStorage([[`thymer-prose:ws1:${name}`, damage]]), 'ws1', (entry) => resets.push(entry));
      assert.deepEqual([store.get(name), store.get(name), resets], [first, first, [name]], damage);
    }
  }
  assert.deepEqual(createStore(fakeStorage([['thymer-prose:ws1:rules', '{"limits":{"commasEn":4,"later":["x"]}}']]), 'ws1', never).get('rules'), { state: {}, limits: { commasEn: 4, later: ['x'] } });
});

test('a share is a number from 0 to 1, and any other limit a whole number', () => {
  const kept = (name, value) => createStore(fakeStorage([['thymer-prose:ws1:rules', JSON.stringify({ limits: { [name]: value } })]]), 'ws1', () => {}).get('rules').limits?.[name] === value;
  assert.deepEqual([0, 0.025, 1, 1.5, 6, -0.1, '0.1'].map((value) => kept('hedges', value)), [true, true, true, false, false, false, false]);
  assert.deepEqual([0, 6, 0.5].map((value) => kept('commasDe', value)), [true, true, false]);
  const damagedList = (value) => { let resets = 0; createStore(fakeStorage([['thymer-prose:ws1:rules', JSON.stringify({ limits: { requiredTerms: value } })]]), 'ws1', () => resets++).get('rules'); return resets > 0; };
  assert.deepEqual([[], ['tea', 'red tea'], 'tea', 1, [1]].map(damagedList), [false, false, true, true, true], 'a list of texts');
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

const OWN = { id: 'own.a1b2c3d4', text: 'touch base', regex: false, fix: 'talk', message: '', language: 'any', off: false };

test('the own patterns stand in their own entry, and two tabs keep both of theirs', () => {
  const storage = fakeStorage();
  const [one, two] = [createStore(storage, 'ws1', never), createStore(storage, 'ws1', never)];
  assert.deepEqual([one.get('own'), two.get('own')], [[], []]);
  const other = { ...OWN, id: 'own.zzzzzzzz' };
  one.set('own', (old) => [...old, OWN]);
  two.set('own', (old) => [...old, other]);
  assert.deepEqual([one.get('own'), [...storage.items.keys()]], [[OWN, other], ['thymer-prose:ws1:own']]);
});

test('a damaged own pattern goes alone, once and with a report', () => {
  const second = { ...OWN, id: 'own.zzzzzzzz', regex: true, language: 'de', off: true, later: 1 };
  const { off, ...short } = OWN;
  for (const damage of [null, 7, 'x', [], {}, short, { ...OWN, id: 'en.very' }, { ...OWN, text: 7 }, { ...OWN, regex: 'yes' }, { ...OWN, fix: null }, { ...OWN, message: 1 }, { ...OWN, language: 'fr' }, { ...OWN, off: 'no' }, second]) {
    // The last one has the ID of the pattern before it.
    const resets = [];
    const storage = fakeStorage([['thymer-prose:ws1:own', JSON.stringify([second, damage, { ...OWN, id: 'own.11111111' }])]]);
    const store = createStore(storage, 'ws1', (name) => resets.push(name));
    for (let i = 0; i < 2; i++) assert.deepEqual(store.get('own').map((o) => o.id), ['own.zzzzzzzz', 'own.11111111'], JSON.stringify(damage));
    assert.deepEqual([store.get('own')[0], resets], [second, ['own']]);
    assert.equal(createStore(storage, 'ws1', never).get('own').length, 2);
  }
  for (const damage of ['{', 'null', '{}', '7']) {
    const resets = [];
    assert.deepEqual([createStore(fakeStorage([['thymer-prose:ws1:own', damage]]), 'ws1', (name) => resets.push(name)).get('own'), resets], [[], ['own']]);
  }
});

/** What the user can have in each entry. */
const ALL = {
  general: { checking: false, undecided: 'de', updateNotice: true, languageTool: 'off', underline: '#008000' }, languages: { n1: 'de' }, rules: { state: { 'en.very': false, weak: true }, limits: { commasEn: 2 } },
  own: [OWN, { ...OWN, id: 'own.zzzzzzzz', text: '(a+)+b', regex: true, off: true }], allowed: ['<b>very</b>'], dismissed: ['n1:l1:en.very:very'],
};
const fill = (store) => { for (const [name, value] of Object.entries(ALL)) store.set(name, () => value); return store; };
const everything = (store) => Object.fromEntries(Object.keys(ALL).map((name) => [name, store.get(name)]));

test('an export from one workspace gives another one the same settings', () => {
  const text = fill(createStore(fakeStorage(), 'ws1', never)).exportAll();
  assert.deepEqual(JSON.parse(text), ALL);
  const storage = fakeStorage();
  const other = createStore(storage, 'ws2', never);
  other.set('allowed', () => ['gone']);
  assert.deepEqual(other.importAll(text), { ok: true });
  assert.deepEqual(everything(createStore(storage, 'ws2', never)), ALL);
  assert.deepEqual([...storage.items.keys()].sort(), Object.keys(ALL).map((name) => `thymer-prose:ws2:${name}`).sort());
  // Also without any setting of the user.
  assert.deepEqual(other.importAll(createStore(fakeStorage(), 'ws3', never).exportAll()), { ok: true });
  assert.deepEqual(other.get('general'), FIRST);
});

test('a file with one damaged item changes nothing, and the answer names the item', () => {
  const [good] = ALL.own;
  for (const [name, value, item] of [
    ['general', { checking: 'no' }, '"checking"'], ['general', { undecided: 'fr' }, '"undecided"'], ['general', { updateNotice: 'on' }, '"updateNotice"'], ['general', { languageTool: 'no' }, '"languageTool"'],
    ...['red', '#fff', '#1a73e8;', '#1a73e8\n', 'url(https://example.org)', ['#1a73e8'], null, 7].map((underline) => ['general', { underline }, '"underline"']), ['general', [], ''], ['general', null, ''],
    ['languages', { n1: 'de', n2: 'fr' }, '"n2"'], ['rules', { state: { a: true, 'en.very': 'off' } }, '"en.very"'], ['rules', { limits: { commasEn: 2, commasDe: -1 } }, '"commasDe"'],
    ['rules', { state: [] }, '"state"'], ['rules', { limits: null }, '"limits"'],
    ['own', [good, { ...good, id: 'own.1' }], 'number 2'], ['own', [good, good], 'number 2'], ['own', {}, ''], ['own', [{ ...good, fix: 'two\nlines' }], 'number 1'],
    ['allowed', ['a', 'b', 7], 'number 3'], ['dismissed', [null], 'number 1'],
  ]) {
    const storage = fakeStorage();
    const store = fill(createStore(storage, 'ws1', never));
    const before = [...storage.items];
    // The damaged entry comes after good ones that differ from the stored ones.
    const file = { general: FIRST, languages: {}, rules: { state: {} }, own: [], allowed: [], dismissed: [], [name]: value };
    const result = store.importAll(JSON.stringify(file));
    assert.equal(result.error?.name, name, JSON.stringify(value));
    assert.ok(result.error.text.startsWith(item) && result.error.text.includes('damaged'), result.error.text);
    assert.deepEqual([...storage.items], before);
  }
});

test('a pattern in the file that the engine cannot use is refused, with its reason', () => {
  const store = createStore(fakeStorage(), 'ws1', never);
  for (const [own, reason] of [[{ text: '(abc', regex: true, off: true }, /JavaScript cannot read/], [{ text: '[^\\W]', regex: true }, /\\W inside brackets/], [{ text: 'touch *' }, /cannot stand alone/]]) {
    const { error } = store.importAll(JSON.stringify({ ...ALL, own: [OWN, { ...OWN, id: 'own.11111111', ...own }] }));
    assert.equal(error.name, 'own');
    assert.ok(error.text.startsWith('number 2') && error.text.includes(own.text) && reason.test(error.text), error.text);
    assert.deepEqual(store.get('own'), []);
  }
});

test('a file that is no export of Prose changes nothing', () => {
  const store = fill(createStore(fakeStorage(), 'ws1', never));
  for (const text of ['', '{', 'null', '[]', '7', '"x"']) assert.deepEqual([store.importAll(text).error.name, everything(store)], [undefined, ALL], text);
  const { own, ...short } = ALL;
  assert.deepEqual([store.importAll(JSON.stringify(short)).error.name, store.importAll(JSON.stringify({ ...ALL, general: FIRST, later: [] })).error.name], ['own', undefined]);
  assert.deepEqual(everything(store), ALL);
});

test('settings of an older version survive an update and an import, and each new setting has its first value', () => {
  const old = { general: { checking: false }, languages: {}, rules: { state: { 'en.very': false } }, own: [], allowed: [], dismissed: [] };
  const updated = createStore(fakeStorage(Object.entries(old).map(([name, value]) => [`thymer-prose:ws1:${name}`, JSON.stringify(value)])), 'ws1', never);
  const imported = createStore(fakeStorage(), 'ws1', never);
  assert.deepEqual(imported.importAll(JSON.stringify(old)), { ok: true });
  for (const store of [updated, imported]) assert.deepEqual(everything(store), { ...old, general: { ...FIRST, checking: false } });
});

test('an import that the browser saves only in part takes back what it saved', () => {
  const storage = fakeStorage();
  const store = createStore(storage, 'ws1', never);
  store.set('general', off);
  store.set('dismissed', () => ['old']);
  const { setItem } = storage;
  for (const last of ['languages', 'dismissed']) {
    const before = [...storage.items];
    storage.setItem = (key, value) => { if (key.endsWith(last)) throw new Error('QuotaExceededError'); setItem(key, value); };
    assert.match(store.importAll(JSON.stringify(ALL)).error.text, /did not save/);
    assert.deepEqual([...storage.items], before, last);
  }
  // A value that holds only until the reload gives way to the import.
  assert.equal(store.set('dismissed', () => ['unsaved']), false);
  storage.setItem = setItem;
  assert.deepEqual([store.importAll(JSON.stringify(ALL)), everything(store)], [{ ok: true }, ALL]);
});

test('an import keeps the last 5,000 dismissals', () => {
  const store = createStore(fakeStorage(), 'ws1', never);
  store.importAll(JSON.stringify({ ...ALL, dismissed: Array.from({ length: 5001 }, (_, i) => `k${i}`) }));
  assert.deepEqual([store.get('dismissed').length, store.get('dismissed')[0]], [5000, 'k1']);
});

test('a failed import also puts back the stored value of an entry whose last change the browser did not save', () => {
  const storage = fakeStorage();
  const store = createStore(storage, 'ws1', never);
  store.set('allowed', () => ['old']);
  const before = [...storage.items];
  const { setItem } = storage;
  storage.setItem = (key, value) => { if (value.includes('big')) throw new Error('QuotaExceededError'); setItem(key, value); };
  assert.equal(store.set('allowed', () => ['big']), false);
  assert.ok(store.importAll(JSON.stringify({ ...ALL, dismissed: ['big'] })).error);
  assert.deepEqual([[...storage.items], store.get('allowed')], [before, ['big']]);
});

test('a value that a failed import cannot put back does not stop the others', () => {
  const storage = fakeStorage();
  const store = createStore(storage, 'ws1', never);
  store.set('languages', () => ({ n1: 'en' }));
  store.set('allowed', () => ['old']);
  const { setItem } = storage;
  let full = false;
  storage.setItem = (key, value) => { full ||= key.endsWith('dismissed'); if (full && !key.endsWith('languages')) throw new Error('QuotaExceededError'); setItem(key, value); };
  assert.deepEqual([store.importAll(JSON.stringify(ALL)).error.left, store.get('languages')], [['allowed'], { n1: 'en' }]);
});
