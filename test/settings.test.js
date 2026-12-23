// The settings, the update notice and the rules beside LanguageTool, in the whole plugin.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build } from '../dev.js';
import { all, fakeStorage, settle } from './fakes.js';
import { start, NOTE, STATES, FINDING, edit, startOnPage, startWriting, quietNote, ids, fieldOf, enter, press, storedAs } from './thymer.js';

test('the settings show all groups, and the panel stays there while a check goes on', async () => {
  const thymer = await quietNote();
  await press(thymer, 'Settings');
  const shown = thymer.shows();
  assert.match(shown, /^Findings \| Search the rules \| Wordy phrases \(\d+\) \| off \| recommended \| all \| Show rules \| Weak and vague words \(\d+\)/);
  for (const title of ['Clichés and jargon', 'Passive voice', 'Unmatched brackets and quotes']) assert.ok(shown.includes(`${title} (`), title);
  thymer.fire('lineitem.updated', edit('n1'));
  await thymer.check(1000);
  assert.equal(thymer.shows(), shown);
  await press(thymer, 'Findings');
  assert.match(thymer.shows(), /^My note \| English: 3 findings/);
  assert.deepEqual(thymer.seen, []);
});

test('a rule without a finding can be found by its words and turned on, also after a reload', async () => {
  const thymer = start({ n1: { title: 'My note', lines: [['l1', 'It remarkably works.']] } });
  await thymer.plugin.open();
  await thymer.check();
  await press(thymer, 'Settings');
  await enter(thymer, 'Search the rules', 'remarkably');
  assert.match(thymer.shows(), /Search the rules \| Weak and vague words: "remarkably" \| Turn on \| Limits/);
  await press(thymer, 'Turn on');
  // The worker says that it is on now.
  assert.match(thymer.shows(), /"remarkably" \| Turn off \| Limits/);
  assert.deepEqual([storedAs(thymer, 'rules'), ids(thymer)], ['{"state":{"en.remarkably":true}}', ['l1']]);
  await press(thymer, 'Turn off');
  assert.deepEqual([storedAs(thymer, 'rules'), ids(thymer)], ['{"state":{"en.remarkably":false}}', []]);
  await enter(thymer, 'Search the rules', '');
  // "Weak and vague words" is the second group.
  all(thymer.sdk.panels.at(-1).element.children[0].shadowRoot).filter((e) => e.textContent === 'all')[1].click();
  await thymer.check();
  assert.equal(storedAs(thymer, 'rules'), '{"state":{"en.remarkably":false,"weak":true}}');
});

test('considerate language and mild words are off at first, and each group brings only its own words', async () => {
  const lines = ['He walks home.', 'He or she walks home.', 'She/he walks home.', 'Able-bodied people met the Chairman.', 'We walk past the cemetery.', 'He has ADD, and we add salt.'];
  const thymer = start({ n1: { title: 'My note', lines: lines.map((text, i) => [`l${i}`, text]) } });
  await thymer.plugin.open();
  const words = async (group, state) => {
    thymer.plugin.setGroup(group, state);
    await thymer.check();
    return thymer.found();
  };
  await thymer.check();
  assert.deepEqual(thymer.found(), []);
  assert.deepEqual(await words('considerate', 'all'), ['He', 'Able-bodied', 'Chairman', 'He', 'ADD']);
  // Joblint has "he" and "she" too, also in a pair, and its message is another one.
  assert.match(thymer.shows(), /Considerate language \(9\).*Consider "chair", "head" or "chairperson" instead of "Chairman"\./);
  await words('considerate', 'recommended');
  assert.deepEqual(await words('mild-words', 'all'), ['cemetery']);
  assert.deepEqual(thymer.seen, []);
});

const COMMAS = { n1: { title: 'My note', lines: [['l1', 'We saw a cat, a dog, a fish and a bird.']] } };

test('a changed limit changes the findings, and stays after a reload', async () => {
  const thymer = start(COMMAS, { storage: fakeStorage([['thymer-prose:ws1:rules', '{"state":{"length":true}}']]) });
  await thymer.plugin.open();
  await thymer.check();
  assert.deepEqual(ids(thymer), []);
  await press(thymer, 'Settings');
  assert.equal(fieldOf(thymer, 'Commas in an English sentence').value, '4');
  await enter(thymer, 'Commas in an English sentence', '1');
  assert.deepEqual([ids(thymer), storedAs(thymer, 'rules')], [['l1'], '{"state":{"length":true},"limits":{"commasEn":1}}']);
  await enter(thymer, 'Commas in a German sentence', '9');
  thymer.restart();
  await thymer.check();
  assert.deepEqual([ids(thymer), storedAs(thymer, 'rules')], [['l1'], '{"state":{"length":true},"limits":{"commasEn":1,"commasDe":9}}']);
  await press(thymer, 'Settings');
  assert.deepEqual(['Commas in an English sentence', 'Commas in a German sentence'].map((label) => fieldOf(thymer, label).value), ['1', '9']);
  await enter(thymer, 'Commas in an English sentence', '2');
  assert.deepEqual(ids(thymer), []);
});

test('both limits of the reading score can be changed', async () => {
  const [words, score] = ['Words that an English sentence may have before it counts as hard to read', 'Reading score that an English sentence may have'];
  const text = `${Array(15).fill('Tables').join(' ')}.`; // 15 words, score 14.9
  const thymer = start({ n1: { title: 'My note', lines: [['l1', text]] } }, { storage: fakeStorage([['thymer-prose:ws1:rules', '{"state":{"any.repeated-word":false,"en.readability":true}}'], ['thymer-prose:ws1:languages', '{"n1":"en"}']]) });
  await thymer.plugin.open();
  await thymer.check();
  assert.deepEqual(ids(thymer), ['l1']);
  await press(thymer, 'Settings');
  assert.deepEqual([words, score].map((label) => fieldOf(thymer, label).value), ['14', '12']);
  for (const [label, strict, loose] of [[words, '14', '15'], [score, '14', '15']]) {
    await enter(thymer, label, loose);
    assert.deepEqual(ids(thymer), [], label);
    await enter(thymer, label, strict);
    assert.deepEqual(ids(thymer), ['l1'], label);
  }
});

test('both shares of a German note can be changed, and a value above 1 comes back', async () => {
  const text = `${'Wartung und '.repeat(3)}${'könnte und '.repeat(3)}${'und '.repeat(38)}`; // 3 of each in 50 words
  const labels = ['Share of nouns such as "Durchführung" that is too high in a German note', 'Share of words such as "könnte" that is too high in a German note'];
  const thymer = start({ n1: { title: 'My note', lines: [['l1', text]] } }, { storage: fakeStorage([['thymer-prose:ws1:rules', '{"state":{"any.repeated-word":false,"de.noun-style":true,"de.hedges":true}}'], ['thymer-prose:ws1:languages', '{"n1":"de"}']]) });
  await thymer.plugin.open();
  await thymer.check();
  assert.equal(ids(thymer).length, 6);
  await press(thymer, 'Settings');
  assert.deepEqual(labels.map((label) => [fieldOf(thymer, label).value, fieldOf(thymer, label).step]), [['0.06', '0.005'], ['0.025', '0.005']]);
  for (const [i, label] of labels.entries()) {
    await enter(thymer, label, '0.065');
    assert.equal(ids(thymer).length, 3 - 3 * i, label);
  }
  await enter(thymer, labels[0], '6');
  assert.equal(fieldOf(thymer, labels[0]).value, '0.065');
});

test('two tabs that change different limits both keep their change', async () => {
  const storage = fakeStorage();
  const [one, two] = [start(COMMAS, { storage }), start(COMMAS, { storage })];
  one.plugin.setLimit('commasEn', 1);
  two.plugin.setLimit('commasDe', 1);
  assert.equal(storedAs(two, 'rules'), '{"state":{},"limits":{"commasEn":1,"commasDe":1}}');
});

test('the language for undecided notes changes the note, without a message about checking', async () => {
  const thymer = start({ n1: { title: 'My note', lines: [['l1', 'Milch, Brot']] } });
  await thymer.plugin.open();
  await thymer.check();
  assert.match(thymer.shows(), /^My note \| Undecided language/);
  await press(thymer, 'Settings');
  await enter(thymer, 'Language for undecided notes', 'de');
  assert.equal(storedAs(thymer, 'general'), '{"checking":true,"undecided":"de","updateNotice":false,"languageTool":"auto","underline":"#1a73e8"}');
  await press(thymer, 'Findings');
  assert.match(thymer.shows(), /^My note \| German: 0 findings/);
  assert.deepEqual([thymer.toasts, thymer.workers.length], [[], 1]);
});

test('an allowed word can go, and one ignored finding or all of them can come back', async () => {
  const thymer = await quietNote();
  thymer.press('…');
  thymer.press('Ignore here');
  thymer.press('…');
  thymer.press('Always allow this word');
  assert.deepEqual(ids(thymer), ['l3']);
  await press(thymer, 'Settings');
  assert.ok(thymer.shows().includes('| Allowed words (1) | in order to | Remove | Ignored findings (1) | Show all ignored findings again | in order to | Show again |'));
  await press(thymer, 'Remove');
  assert.deepEqual([ids(thymer), storedAs(thymer, 'allowed')], [['l2', 'l3'], '[]']);
  await press(thymer, 'Show again');
  assert.deepEqual([ids(thymer), storedAs(thymer, 'dismissed')], [['l1', 'l2', 'l3'], '[]']);
  await press(thymer, 'Findings');
  for (let i = 0; i < 2; i++) {
    thymer.press('…');
    thymer.press('Ignore here');
  }
  await press(thymer, 'Settings');
  await press(thymer, 'Show all ignored findings again');
  assert.deepEqual([ids(thymer), storedAs(thymer, 'dismissed')], [['l1', 'l2', 'l3'], '[]']);
  assert.ok(thymer.shows().includes('| Allowed words (0) | Ignored findings (0) | Show all ignored findings again |'));
  assert.equal(thymer.workers.length, 1);
});

test('the settings work without an open note, and say when the browser does not save them', async () => {
  const thymer = await quietNote();
  thymer.sdk.panels.shift();
  thymer.fire('panel.closed');
  await press(thymer, 'Settings');
  await enter(thymer, 'Search the rules', 'utilize');
  // Two changes in a row: the first one ends the request for the list, and the second one the next request.
  thymer.press('Turn off');
  thymer.plugin.setRule('en.very', false);
  await thymer.check();
  assert.match(thymer.shows(), /"utilize" \| Turn on/);
  thymer.storage.setItem = () => { throw new Error('QuotaExceededError'); };
  await enter(thymer, 'Commas in an English sentence', '1');
  assert.match(thymer.shows(), /^Findings \| This browser did not save the rules, groups and limits that you changed\./);
});

test('a worker that does not start leaves the settings usable, is asked again only after a click, and then its list comes', async () => {
  const FAILED = /Prose could not load the list of rules\. \| Try again/;
  const thymer = await quietNote();
  const { check } = thymer.plugin.client;
  let asked = 0;
  thymer.plugin.client.check = async () => { asked++; return null; };
  await press(thymer, 'Settings');
  assert.match(thymer.shows(), FAILED);
  for (let i = 0; i < 3; i++) thymer.plugin.render();
  await press(thymer, 'Findings');
  await press(thymer, 'Settings');
  assert.equal(asked, 1);
  await press(thymer, 'Try again');
  assert.equal(asked, 2);
  assert.match(thymer.shows(), FAILED);
  await enter(thymer, 'Commas in an English sentence', '1');
  assert.equal(storedAs(thymer, 'rules'), '{"state":{},"limits":{"commasEn":1}}');
  thymer.plugin.client.check = check;
  await press(thymer, 'Try again');
  assert.doesNotMatch(thymer.shows(), /could not load|not here yet/);
  assert.match(thymer.shows(), /Wordy phrases \(\d+\)/);
  // The list of before still shows, but it is not the one of the new settings.
  thymer.plugin.client.check = async () => null;
  thymer.plugin.checkNow();
  for (let i = 0; i < 10; i++) await settle();
  assert.match(thymer.shows(), FAILED);
  assert.match(thymer.shows(), /Wordy phrases \(\d+\)/);
});

test('Thymer gets no key from a field of the panel, but still those from a button', async () => {
  const thymer = await quietNote();
  const root = thymer.sdk.panels.at(-1).element.children[0].shadowRoot.children[1];
  const passes = (type, tagName) => {
    let passed = true;
    root.listeners[type]({ target: { tagName }, stopPropagation() { passed = false; } });
    return passed;
  };
  for (const type of ['keydown', 'keypress', 'keyup']) assert.deepEqual(['INPUT', 'SELECT', 'BUTTON'].map((tag) => passes(type, tag)), [false, false, true], type);
});

test('undo and redo do nothing in a field, because the browser would go on in the note', async () => {
  const thymer = await quietNote();
  const root = thymer.sdk.panels.at(-1).element.children[0].shadowRoot.children[1];
  const cancels = (tagName, key, more) => {
    let cancelled = false;
    root.listeners.keydown({ target: { tagName }, key, ...more, stopPropagation() {}, preventDefault() { cancelled = true; } });
    return cancelled;
  };
  assert.deepEqual([['z', { ctrlKey: true }], ['Z', { metaKey: true }], ['y', { ctrlKey: true }]].map(([key, more]) => cancels('INPUT', key, more)), [true, true, true]);
  assert.deepEqual([cancels('INPUT', 'z', {}), cancels('INPUT', 'a', { ctrlKey: true }), cancels('BUTTON', 'z', { ctrlKey: true })], [false, false, false]);
});

/** Adds an own pattern with the form of the settings, which must be open. */
const addOwn = async (thymer, typed, { kind = 'phrase', fix = '', language = 'any' } = {}) => {
  for (const [label, value] of [['Kind of pattern', kind], ['Phrase or expression', typed], ['Replacement', fix], ['Language of the pattern', language]]) fieldOf(thymer, label).value = value;
  await press(thymer, 'Add');
};
const ownOf = (thymer) => JSON.parse(storedAs(thymer, 'own') ?? '[]');

test('an own phrase reports like a delivered rule, and can be fixed, reverted, changed and deleted', async () => {
  const writes = [];
  const thymer = start({ n1: { title: 'My note', lines: [['l1', 'We touch base with them soon.']] } }, { writes });
  await thymer.plugin.open();
  await thymer.check();
  await press(thymer, 'Settings');
  assert.match(thymer.shows(), /My patterns \(0\) \|.* Allowed words/);
  assert.ok(!/My patterns \(0\) \| off \| recommended \| all \| Show rules/.test(thymer.shows()), 'the own patterns are no group of rules');
  await addOwn(thymer, 'touch base', { fix: 'talk' });
  const [{ id, ...stored }] = ownOf(thymer);
  assert.match(id, /^own\.\w{8}$/);
  assert.deepEqual(stored, { text: 'touch base', regex: false, fix: 'talk', message: '', language: 'any', off: false });
  await press(thymer, 'Findings');
  assert.ok(thymer.shows().includes(`My patterns (1) | ${STATES} | Use "talk" instead of "touch base". | Replace with "talk"`), thymer.shows());
  await press(thymer, 'Replace with "talk"');
  await thymer.check(1500);
  await thymer.check(1000);
  assert.deepEqual([writes.at(-1), ids(thymer)], [['l1', 'We talk with them soon.'], []]);
  await press(thymer, 'Revert last change in "My note"');
  await thymer.check(1500);
  await thymer.check(1000);
  assert.deepEqual([writes.at(-1), ids(thymer)], [['l1', 'We touch base with them soon.'], ['l1']]);
  await press(thymer, 'Settings');
  await press(thymer, 'Edit');
  fieldOf(thymer, 'Phrase or expression').value = 'touch bases';
  await press(thymer, 'Save');
  assert.deepEqual([ownOf(thymer).map((o) => [o.id, o.text]), ids(thymer)], [[[id, 'touch bases']], []]);
  thymer.restart();
  await thymer.check();
  await press(thymer, 'Settings');
  assert.ok(thymer.shows().includes('"touch bases", replaced with "talk"'));
  await press(thymer, 'Delete');
  assert.deepEqual([ownOf(thymer), thymer.seen], [[], []]);
});

test('a new pattern does not take over what the user ignored for a deleted one', async () => {
  const thymer = start({ n1: { title: 'My note', lines: [['l1', 'We touch base with them soon.']] } });
  await thymer.plugin.open();
  await press(thymer, 'Settings');
  await addOwn(thymer, 'touch base');
  await press(thymer, 'Findings');
  await press(thymer, '…');
  await press(thymer, 'Ignore here');
  assert.deepEqual(ids(thymer), []);
  await press(thymer, 'Settings');
  const [{ id }] = ownOf(thymer);
  // Somebody deletes it in another window while the form changes it.
  await press(thymer, 'Edit');
  thymer.storage.setItem('thymer-prose:ws1:own', '[]');
  await press(thymer, 'Save');
  assert.notEqual(ownOf(thymer)[0].id, id);
  assert.deepEqual(ids(thymer), ['l1']);
});

test('"Turn off this rule" turns an own pattern off, "Turned off" names it, and no state of the group turns it on', async () => {
  const thymer = start({ n1: { title: 'My note', lines: [['l1', 'We touch base with them soon.']] } });
  await thymer.plugin.open();
  await press(thymer, 'Settings');
  await addOwn(thymer, 'touch base');
  await press(thymer, 'Findings');
  await press(thymer, '…');
  await press(thymer, 'Turn off this rule');
  assert.deepEqual([ids(thymer), ownOf(thymer)[0].off, storedAs(thymer, 'rules')], [[], true, null]);
  thymer.plugin.setGroup('own', 'all');
  await thymer.check();
  assert.deepEqual(ids(thymer), []);
  await press(thymer, 'Turned off (1)');
  assert.ok(thymer.shows().endsWith('Turned off (1) | My patterns: "touch base" | Turn on'));
  await press(thymer, 'Turn on');
  assert.deepEqual([ids(thymer), ownOf(thymer)[0].off], [['l1'], false]);
  thymer.plugin.setGroup('own', 'off');
  await thymer.check();
  assert.deepEqual(ids(thymer), []);
});

test('an expression that hangs goes off, also after a reload, and the panel names it', async () => {
  const items = ['(a+)+b', 'plain'].map((text, i) => ({ id: `own.0000000${i}`, text, regex: true, fix: '', message: '', language: 'any', off: false }));
  const thymer = start({ n1: { title: 'My note', lines: [['l1', 'This is a plain line.']] } }, { storage: fakeStorage([['thymer-prose:ws1:own', JSON.stringify(items)]]) });
  await thymer.plugin.open();
  // The first expression never ends: no message of this worker arrives after its start.
  const { push } = thymer.workers;
  thymer.workers.push = (worker) => {
    thymer.workers.push = push;
    setImmediate(() => {
      const { onmessage } = worker;
      worker.onmessage = ({ data }) => { if (data.running === items[0].id) { onmessage({ data }); worker.onmessage = () => {}; } };
    });
    return push.call(thymer.workers, worker);
  };
  await thymer.check();
  assert.equal(thymer.plugin.findings.get('n1'), undefined);
  await thymer.check(5000);
  const NOTICE = 'Your expression "(a+)+b" took too long, so Prose turned it off. Edit it in the settings, or turn it on again.';
  assert.deepEqual([ownOf(thymer).map((o) => o.off), ids(thymer), thymer.workers.length], [[true, false], ['l1'], 2]);
  assert.ok(thymer.shows().startsWith(NOTICE) && thymer.shows().endsWith('Turned off (1)'), thymer.shows());
  thymer.restart();
  await thymer.check();
  assert.deepEqual([ids(thymer), thymer.workers.length], [['l1'], 3]);
  await press(thymer, 'Turned off (1)');
  assert.ok(thymer.shows().endsWith('My patterns: "(a+)+b" | Turn on'));
});

test('a stored expression that this browser cannot read goes off, and the notice goes when the user deletes it', async () => {
  const thymer = start(NOTE, { storage: fakeStorage([['thymer-prose:ws1:own', JSON.stringify([{ id: 'own.00000000', text: '(abc', regex: true, fix: '', message: '', language: 'any', off: false }])]]) });
  await thymer.plugin.open();
  await thymer.check();
  assert.ok(thymer.shows().startsWith('Prose cannot use your pattern "(abc", so it turned it off.'), thymer.shows());
  assert.ok(!thymer.shows().includes('These rules failed'));
  assert.deepEqual([ownOf(thymer)[0].off, ids(thymer)], [true, ['l1']]);
  await press(thymer, 'Settings');
  await press(thymer, 'Delete');
  assert.ok(!thymer.shows().includes('Prose cannot use'));
});

test('the panel says that it removed a damaged own pattern, and keeps the others', async () => {
  const good = { id: 'own.00000000', text: 'win', regex: false, fix: '', message: '', language: 'any', off: false };
  const thymer = start(NOTE, { storage: fakeStorage([['thymer-prose:ws1:own', JSON.stringify([good, { id: 'own.1' }])]]) });
  await thymer.plugin.open();
  await thymer.check();
  assert.ok(thymer.shows().startsWith('Prose could not read all of your own patterns, so it removed the damaged ones.'));
  assert.deepEqual([ownOf(thymer), ids(thymer)], [[good], ['l1', 'l1']]);
});

/** Chooses a file with this text in the settings, which must be open. */
const importText = async (thymer, words) => {
  const input = fieldOf(thymer, 'Import settings from a file');
  input.files = [{ size: words.length, text: async () => words }];
  await input.listeners.change();
  for (let i = 0; i < 3; i++) await thymer.check();
};
/** The settings of the user, as in the file. */
const USED = {
  general: { checking: true, undecided: 'de', updateNotice: false, languageTool: 'off', underline: '#008000' }, languages: { n1: 'en' }, rules: { state: { 'en.in-order-to': false } },
  own: [{ id: 'own.00000000', text: 'plain', regex: false, fix: '', message: '<img src=x onerror=alert(1)>', language: 'any', off: false }], allowed: ['<b>very</b>'], dismissed: ['n1:l9:own.00000000:plain'],
};

test('the export downloads one file, and its import gives another browser the same settings and checks again', async () => {
  const links = [];
  const document = { createElement: (tag) => ({ click() { links.push([tag, this.download, thymer.urls.get(this.href)]); } }) };
  const thymer = start(NOTE, { page: { document }, storage: fakeStorage(Object.entries(USED).map(([name, value]) => [`thymer-prose:ws1:${name}`, JSON.stringify(value)])) });
  await thymer.plugin.open();
  await press(thymer, 'Settings');
  const before = thymer.urls.size;
  await press(thymer, 'Export settings');
  const [[tag, name, file]] = links;
  assert.deepEqual([links.length, tag, name, JSON.parse(file)], [1, 'a', 'prose-settings.json', USED]);
  await thymer.check(60000);
  assert.equal(thymer.urls.size, before);

  const other = start(NOTE);
  await other.plugin.open();
  await other.check();
  assert.deepEqual(ids(other), ['l1']);
  await press(other, 'Settings');
  await importText(other, file);
  assert.deepEqual(Object.keys(USED).map((entry) => JSON.parse(storedAs(other, entry))), Object.values(USED));
  assert.ok(other.shows().endsWith('| Prose imported all settings.'), other.shows());
  assert.ok(other.shows().includes('| <b>very</b> | Remove |'));
  await press(other, 'Findings');
  assert.deepEqual(ids(other), ['l2']);
  assert.ok(other.shows().includes('| <img src=x onerror=alert(1)> |'), other.shows());
  await press(other, 'Settings');
  assert.ok(!other.shows().includes('Prose imported'), 'the answer goes with the tab');
  assert.deepEqual([thymer.seen, other.seen], [[], []]);
});

test('forgets when a line was edited after the wait of the writer', async () => {
  const thymer = await startWriting();
  const fire = (lineItemGuid) => thymer.fire('lineitem.updated', { ...edit('n9', false), lineItemGuid });
  for (const id of ['a', 'b']) fire(id);
  await thymer.check(1000);
  fire('a');
  await thymer.check(500);
  fire('c');
  assert.deepEqual([...thymer.plugin.edits.keys()], ['a', 'c']);
});

test('the settings name what a failed import could not put back', async () => {
  const storage = fakeStorage([['thymer-prose:ws1:allowed', '["old"]']]);
  const thymer = start(NOTE, { storage });
  await thymer.plugin.open();
  await thymer.check();
  await press(thymer, 'Settings');
  const file = JSON.stringify({ ...JSON.parse(thymer.plugin.store.exportAll()), allowed: ['new'] });
  const { setItem } = storage;
  let full = false;
  storage.setItem = (key, value) => { full ||= key.endsWith('dismissed'); if (full) throw new Error('QuotaExceededError'); setItem(key, value); };
  await importText(thymer, file);
  assert.ok(thymer.shows().includes('Prose imported only a part. This browser did not put back the words that you allowed.'), thymer.shows());
});

test('an import with one damaged item changes nothing, and the settings name the item', async () => {
  const thymer = start(NOTE, { storage: fakeStorage([['thymer-prose:ws1:allowed', '["old"]']]) });
  await thymer.plugin.open();
  await press(thymer, 'Settings');
  const before = [...thymer.storage.items];
  for (const [file, answer] of [
    [{ ...USED, languages: { '<b>n2</b>': 'fr' } }, 'Prose imported nothing. In the languages that you chose for notes: "<b>n2</b>" is damaged.'],
    [{ ...USED, own: [{ ...USED.own[0], text: '(abc', regex: true }] }, 'Prose imported nothing. In your own patterns: number 1, "(abc": JavaScript cannot read this expression: Unterminated group'],
    [{}, 'Prose imported nothing. In the general settings: they are missing in the file.'],
    [[], 'Prose imported nothing: this is no export of Prose.'],
  ]) {
    await importText(thymer, JSON.stringify(file));
    assert.ok(thymer.shows().endsWith(`| ${answer}`), thymer.shows());
    assert.deepEqual([...thymer.storage.items], before);
  }
});

test('an import ends the notices about the old settings', async () => {
  const thymer = start(NOTE, { storage: fakeStorage([['thymer-prose:ws1:general', '{'], ['thymer-prose:ws1:own', JSON.stringify([{ ...USED.own[0], text: '(abc', regex: true }])]]) });
  await thymer.plugin.open();
  await thymer.check();
  thymer.storage.setItem = ((set) => function (key, value) { if (this.full) throw new Error('QuotaExceededError'); set.call(this, key, value); })(thymer.storage.setItem);
  thymer.storage.full = true;
  await press(thymer, 'Settings');
  await enter(thymer, 'Language for undecided notes', 'en');
  thymer.storage.full = false;
  assert.match(thymer.shows(), /could not read the general settings.*did not save the general settings.*cannot use your pattern/);
  await importText(thymer, JSON.stringify({ ...USED, own: [{ ...USED.own[0], off: true }] }));
  assert.ok(thymer.shows().startsWith('Findings | Search the rules'), thymer.shows());
});

test('a file that arrives after the plugin ended changes nothing', async () => {
  const thymer = start(NOTE);
  await thymer.plugin.open();
  await press(thymer, 'Settings');
  const input = fieldOf(thymer, 'Import settings from a file');
  thymer.plugin.onUnload();
  input.files = [{ size: 9, text: async () => JSON.stringify(USED) }];
  await input.listeners.change();
  assert.deepEqual([...thymer.storage.items], []);
});

test('the page has the stored colour of the underlines, follows the settings and an import, and loses it at the end', async () => {
  const COLOUR = 'Colour of the underlines';
  for (const popovers of [true, false]) {
    const thymer = startOnPage(NOTE, { popovers, storage: fakeStorage([['thymer-prose:ws1:general', '{"underline":"#aa00aa"}']]) });
    assert.equal(thymer.colour(), '#aa00aa');
    await thymer.plugin.open();
    await press(thymer, 'Settings');
    assert.equal(fieldOf(thymer, COLOUR).value, '#aa00aa');
    await enter(thymer, COLOUR, '#008000');
    assert.equal(thymer.colour(), '#008000');
    thymer.restart();
    assert.equal(thymer.colour(), '#008000');
    const file = (underline) => JSON.stringify({ ...USED, general: { ...USED.general, underline } });
    thymer.plugin.importAll(file('red'));
    assert.equal(thymer.colour(), '#008000');
    thymer.plugin.importAll(file('#112233'));
    assert.deepEqual([thymer.colour(), JSON.parse(thymer.plugin.store.exportAll()).general.underline], ['#112233', '#112233']);
    thymer.plugin.onUnload();
    assert.equal(thymer.colour(), undefined);
  }
});

test('after an import that the browser could not take back, the page has the colour that the store has', () => {
  const storage = fakeStorage();
  const { setItem } = storage;
  let full = false;
  const thymer = startOnPage(NOTE, { storage });
  storage.setItem = (key, value) => { full ||= key.endsWith('dismissed'); if (full) throw new Error('QuotaExceededError'); setItem(key, value); };
  storage.removeItem = storage.setItem;
  thymer.plugin.importAll(JSON.stringify(USED));
  assert.deepEqual([thymer.colour(), thymer.plugin.store.get('general').underline], ['#008000', '#008000']);
});

const ADDRESS = 'https://raw.githubusercontent.com/davdittrich/thymer-textlint/main/thymer-plugin.json';
const NOTICE_ON = '{"checking":true,"undecided":"ask","updateNotice":true,"languageTool":"auto","underline":"#1a73e8"}';
/** Starts Prose with this installed version while the public file has `published`. Gives the messages and the requests. */
async function startWith(published, { installed, general = NOTICE_ON, answer = async () => ({ ok: true, json: async () => ({ version: published }) }) } = {}) {
  const requests = [];
  const thymer = start(NOTE, {
    storage: fakeStorage(general ? [['thymer-prose:ws1:general', general]] : []),
    bundle: installed && (await build(installed)).code,
    fetch: (...args) => { requests.push(structuredClone(args)); return answer(); },
  });
  await thymer.check(60000);
  assert.deepEqual(thymer.seen, []);
  return { thymer, toasts: thymer.toasts, requests };
}

test('with the update notice on, a newer version gives a message after one request that names no page', async () => {
  const { toasts, requests } = await startWith('1.3.0', { installed: '1.2.3' });
  assert.deepEqual(toasts, ['Version 1.3.0 of Prose exists. You have 1.2.3. "Plugins → Check for updates" in Thymer installs it.']);
  assert.deepEqual(requests, [[ADDRESS, { referrerPolicy: 'no-referrer' }]]);
});

for (const [name, published, installed, expected] of [
  ['an equal version', '1.2.3', '1.2.3', 0],
  ['an older version', '1.2.3', '1.3.0', 0],
  ['an older version with larger numbers further right', '1.9.9', '2.0.0', 0],
  ['a newer version with two digits in one part', '1.10.0', '1.9.0', 1],
  ['an older version with one digit where the installed one has two', '1.9.0', '1.10.0', 0],
  ['a newer last number', '1.2.10', '1.2.9', 1],
]) test(`the update notice with ${name}: ${expected ? 'a message' : 'no message'}`, async () => {
  const { toasts, requests } = await startWith(published, { installed });
  assert.deepEqual([toasts.length, requests.length], [expected, 1]);
});

test('the update notice ignores a version that is not three numbers with dots', async () => {
  for (const version of ['9.9', '9.9.9.9', 'v9.9.9', '9.9.9-beta', ' 9.9.9', '9.9.9\n', '9..9', '<b>9.9.9</b>', '', 9, null, undefined, ['9.9.9'], { toString: '9.9.9' }]) {
    assert.deepEqual((await startWith(version)).toasts, [], JSON.stringify(version));
  }
});

test('the update notice compares with the version in package.json', async () => {
  const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal((await startWith(version)).toasts.length, 0);
  assert.match((await startWith('999.0.0')).toasts[0], new RegExp(`You have ${version.replaceAll('.', '\\.')}\\.`));
});

test('with the update notice off, also at first and after damaged settings, Prose makes no request', async () => {
  for (const general of [null, '{"checking":true,"undecided":"ask"}', NOTICE_ON.replace('"updateNotice":true', '"updateNotice":false'), NOTICE_ON.replace('"updateNotice":true', '"updateNotice":"yes"'), '{']) {
    const { toasts, requests, thymer } = await startWith('999.0.0', { general });
    thymer.restart();
    await thymer.check(60000);
    assert.deepEqual([toasts, requests], [[], []], String(general));
  }
});

test('if the request for the newest version fails, nothing happens and the checks go on', async () => {
  const failures = {
    'no network': async () => { throw new TypeError('Failed to fetch'); },
    'a blocked call': () => { throw new Error('blocked'); },
    'no such file': async () => ({ ok: false, status: 404, json: async () => { throw new SyntaxError('no JSON'); } }),
    'an error with a version': async () => ({ ok: false, status: 500, json: async () => ({ version: '999.0.0' }) }),
    'other JSON': async () => ({ ok: true, json: async () => null }),
    'no answer': () => new Promise(() => {}),
  };
  for (const [name, answer] of Object.entries(failures)) {
    const { thymer, toasts, requests } = await startWith('', { answer });
    assert.deepEqual([toasts, requests.length, ids(thymer)], [[], 1, ['l1']], name);
    await thymer.plugin.open();
    assert.equal(thymer.shows(), FINDING, name);
  }
});

test('each start makes one request, and an answer after the unload shows nothing', async () => {
  const answers = [];
  const { thymer, toasts, requests } = await startWith('', { answer: () => new Promise((resolve) => { answers.push(() => resolve({ ok: true, json: async () => ({ version: '999.0.0' }) })); }) });
  thymer.fire('reload');
  await thymer.command('Prose: Check this note');
  await thymer.check(600000);
  assert.equal(requests.length, 1);
  thymer.restart();
  answers[0]();
  await thymer.check();
  assert.deepEqual([requests.length, toasts], [2, []]);
  answers[1]();
  await thymer.check();
  assert.equal(toasts.length, 1);
});

test('the settings turn the update notice on for the next start, without a request, a check or a message now', async () => {
  const { thymer, toasts, requests } = await startWith('999.0.0', { general: null });
  await thymer.plugin.open();
  await press(thymer, 'Settings');
  const LABEL = 'Look for a newer version at each start';
  assert.equal(fieldOf(thymer, LABEL).value, 'off');
  const checks = thymer.workers.map((w) => w.ended);
  await enter(thymer, LABEL, 'on');
  assert.equal(storedAs(thymer, 'general'), NOTICE_ON);
  assert.deepEqual([requests, toasts, thymer.workers.map((w) => w.ended)], [[], [], checks]);
  thymer.restart();
  await thymer.check();
  assert.deepEqual([requests.length, toasts.length], [1, 1]);
  await press(thymer, 'Settings');
  await enter(thymer, LABEL, 'off');
  thymer.restart();
  await thymer.check();
  assert.deepEqual([requests.length, storedAs(thymer, 'general')], [1, NOTICE_ON.replace('"updateNotice":true', '"updateNotice":false')]);
});

/** LanguageTool also reports the first line, and only Prose the second one. */
const BESIDE = { n1: { title: 'My note', lines: [['l1', 'This is an adequate enough plan.'], ['l2', 'We do this in order to win.']] } };
const [SHARED, OURS] = ['en.adequate-enough', 'en.in-order-to'];
const LT_NOTICE = 'Rules that LanguageTool also reports are off, because LT is active.';
const LT_SETTING = 'Rules that LanguageTool also reports';
/** `runLt(on)` starts or stops LT, `rules` are those of the findings, and `later` passes the time until the next look at LT. */
async function startBeside(options) {
  const thymer = startOnPage(BESIDE, options);
  await thymer.check();
  return Object.assign(thymer, {
    runLt: (on) => (on ? thymer.dom.highlights.set('lt-issue', new Set()) : thymer.dom.highlights.delete('lt-issue')),
    rules: () => [...thymer.plugin.findings.get('n1')].map((f) => f.ruleId),
    later: async () => { await thymer.check(2000); await thymer.check(); },
  });
}

test('CUJ 8: a mistake that LanguageTool also reports is ours without LT, and goes within 2 seconds when LT starts, also after a stop and a reload of LT', async () => {
  const thymer = await startBeside();
  assert.deepEqual([thymer.rules(), thymer.marked()], [[SHARED, OURS], ['adequate enough', 'in order to']]);
  thymer.runLt(true);
  await thymer.check(1600);
  assert.deepEqual(thymer.rules(), [SHARED, OURS]);
  for (const on of [true, false, true]) {
    thymer.runLt(on);
    await thymer.later();
    assert.deepEqual([thymer.rules(), thymer.marked()], on ? [[OURS], ['in order to']] : [[SHARED, OURS], ['adequate enough', 'in order to']]);
  }
  const workers = thymer.workers.length;
  thymer.runLt(false);
  thymer.runLt(true);
  await thymer.later();
  assert.deepEqual([thymer.rules(), thymer.workers.length], [[OURS], workers], 'nothing changed, so no check starts');
  assert.deepEqual(thymer.seen, []);
});

test('with LT on, exactly the rules with the mark are off, also one that the user turned on', async () => {
  const thymer = await startBeside({ lt: true });
  assert.deepEqual(thymer.rules(), [OURS]);
  const list = async () => (await thymer.plugin.client.check({ list: true })).rules;
  thymer.plugin.setRule(SHARED, true);
  const beside = await list();
  thymer.runLt(false);
  await thymer.later();
  const alone = await list();
  const marked = new Set(['any', 'en', 'de'].flatMap((name) => JSON.parse(readFileSync(new URL(`../rules/built/${name}.json`, import.meta.url), 'utf8')).filter((r) => r.lt).map((r) => r.id)));
  assert.ok(marked.has(SHARED) && !marked.has(OURS) && alone.some((r) => marked.has(r.id) && r.on));
  assert.deepEqual(beside, alone.map((r) => (marked.has(r.id) ? { ...r, on: false, ltOff: true } : r)));
});

test('"Automatic" follows LT, "Always on" and "Always off" do not, also after a reload', async () => {
  for (const [value, beside, alone] of [['auto', [OURS], [SHARED, OURS]], ['on', [SHARED, OURS], [SHARED, OURS]], ['off', [OURS], [OURS]]]) {
    const thymer = await startBeside({ lt: true });
    thymer.plugin.general({ languageTool: value });
    await thymer.check();
    assert.deepEqual([thymer.rules(), thymer.toasts], [beside, []], value);
    thymer.restart();
    await thymer.check();
    assert.deepEqual(thymer.rules(), beside, value);
    const workers = thymer.workers.length;
    thymer.runLt(false);
    await thymer.later();
    assert.deepEqual([thymer.rules(), thymer.workers.length > workers], [alone, value === 'auto'], value);
  }
});

test('the panel says that the rules are off because LT is active, and never without LT', async () => {
  const thymer = startOnPage(BESIDE, { lt: true });
  await thymer.plugin.open();
  await thymer.check();
  assert.ok(thymer.shows().includes(`| ${LT_NOTICE} You can change this in the settings. | Settings |`));
  await press(thymer, 'Settings');
  await enter(thymer, LT_SETTING, 'on');
  await press(thymer, 'Findings');
  await thymer.check();
  assert.ok(thymer.shows().includes('English: 2 findings') && !thymer.shows().includes('LanguageTool'));
  await press(thymer, 'Settings');
  await enter(thymer, LT_SETTING, 'auto');
  thymer.dom.highlights.delete('lt-issue');
  await thymer.check(2000);
  await press(thymer, 'Findings');
  await thymer.check();
  assert.ok(thymer.shows().includes('English: 2 findings') && !/LanguageTool|LT/.test(thymer.shows()));
  assert.deepEqual(thymer.toasts, []);
});

test('without CSS.highlights, LT counts as not active', async () => {
  const thymer = await startBeside({ highlights: false });
  assert.deepEqual([thymer.rules(), thymer.plugin.ltOff()], [[SHARED, OURS], false]);
});
