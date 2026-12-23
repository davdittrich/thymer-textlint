// The start, the checks, the panel and the underlines, in the whole plugin.
import test from 'node:test';
import assert from 'node:assert/strict';
import { all, fakeStorage, settle, text } from './fakes.js';
import { start, NOTE, LANGUAGE, BUTTONS, STATES, FINDING, edit, startOnPage } from './thymer.js';

test('an open note with a wordy phrase shows its finding in the panel, without a network and without LT', async () => {
  const thymer = start(NOTE);
  await thymer.plugin.open();
  assert.equal(thymer.shows(), `My note | Checking | ${BUTTONS}`);
  await thymer.check();
  assert.equal(thymer.shows(), FINDING);
  assert.deepEqual(thymer.places(), ['We do this in order to win.']);
  assert.deepEqual(thymer.seen, []);
});

test('the same note without the phrase shows no finding', async () => {
  const thymer = start({ n1: { title: 'My note', lines: [['l1', 'We do this to win.'], ['l2', 'A plain line.']] } });
  await thymer.plugin.open();
  await thymer.check();
  assert.equal(thymer.shows(), `My note | English: 0 findings | ${BUTTONS}`);
});

test('opening, checking and closing a note writes nothing', async () => {
  const thymer = start(NOTE);
  await thymer.plugin.open();
  await thymer.check();
  thymer.fire('reload');
  await thymer.check();
  assert.equal(thymer.shows(), FINDING);
  thymer.sdk.panels.shift();
  thymer.fire('panel.closed');
  thymer.plugin.onUnload();
  // The fake SDK records each call that is not a read.
  assert.deepEqual(thymer.seen, []);
});

test('checks no line of another note that stands in the open note', async () => {
  const thymer = start({ n1: { title: 'My note', lines: [...NOTE.n1.lines, ['x1', 'They go in order to lose.', {}, 'n2']] } });
  await thymer.plugin.open();
  await thymer.check();
  assert.equal(thymer.shows(), FINDING);
});

test('follows the note that has the focus, and forgets a closed note', async () => {
  const thymer = start({ ...NOTE, n2: { title: 'Other', lines: [['k1', 'This is plain.']] } }, { shown: ['n1', 'n2'] });
  await thymer.plugin.open();
  await thymer.check();
  assert.equal(thymer.shows(), FINDING);
  const [first, second] = thymer.sdk.panels;
  thymer.fire('panel.focused', { panel: second });
  assert.equal(thymer.shows(), `Other | English: 0 findings | ${BUTTONS}`);
  thymer.fire('panel.focused', { panel: first });
  first.record = 'n2';
  thymer.fire('panel.navigated', { panel: first });
  assert.equal(thymer.shows(), `Other | English: 0 findings | ${BUTTONS}`);
  thymer.sdk.panels.splice(0, 2);
  thymer.fire('panel.closed');
  assert.equal(thymer.shows(), 'Open a note to check it. | Settings');
});

test('shows a note that opens while the panel itself has the focus', async () => {
  const thymer = start({ ...NOTE, n2: { title: 'Other', lines: [['k1', 'This is plain.']] } });
  await thymer.plugin.open();
  thymer.sdk.panels.reverse();
  const note = thymer.sdk.panels[1];
  note.record = 'n2';
  thymer.fire('panel.navigated', { panel: note });
  await thymer.check();
  assert.equal(thymer.shows(), `Other | English: 0 findings | ${BUTTONS}`);
});

test('draws in the shadow root of its own element, keeps the styles, and draws nothing over a note in the same place', async () => {
  const thymer = start(NOTE);
  await thymer.plugin.open();
  await thymer.check();
  const panel = thymer.sdk.panels.at(-1);
  const [host] = panel.element.children;
  assert.deepEqual([panel.element.children.length, panel.element.shadowRoot, host.className], [1, null, 'prose-host']);
  assert.equal(all(host.shadowRoot).filter((e) => e.tagName === 'STYLE').length, 1);
  panel.type = null;
  thymer.fire('panel.focused', { panel: thymer.sdk.panels[0] });
  assert.equal(panel.element.children.length, 1);
  const before = host.shadowRoot.children[1].children;
  thymer.fire('reload');
  assert.equal(host.shadowRoot.children[1].children, before);
});

test('unload removes what the plugin added, and a late answer has no effect', async () => {
  const thymer = start(NOTE);
  await thymer.plugin.open();
  await thymer.check();
  thymer.plugin.checker.refresh();
  thymer.plugin.onUnload();
  // The time limit of a reading that runs ends with its answer.
  await settle();
  assert.deepEqual([thymer.workers.map((w) => w.ended), thymer.handlers.size, thymer.urls.size, thymer.clock.timers.size, thymer.commands()], [[true], 0, 0, 0, []]);
  await thymer.check();
  assert.deepEqual([thymer.workers.length, thymer.shows(), thymer.toasts], [1, '', []]);
});

test('a second start reuses the shadow root and shows the findings again, also if the panel itself has the focus', async () => {
  const thymer = start(NOTE);
  await thymer.plugin.open();
  await thymer.check();
  thymer.sdk.panels.reverse();
  const { element } = thymer.sdk.panels[0];
  const [host] = element.children;
  const { shadowRoot } = host;
  thymer.restart();
  await thymer.check();
  assert.deepEqual([element.children.length, element.children[0] === host, host.shadowRoot === shadowRoot, shadowRoot.children.length], [1, true, true, 2]);
  assert.equal(thymer.shows(), FINDING);
  assert.equal(thymer.commands().length, 3);
  await thymer.command('Prose: Open panel');
  assert.equal(thymer.sdk.panels.length, 2);
  // Another plugin can have a panel of the same type, for example a test copy.
  thymer.sdk.panels[0].owner = 'plugin2';
  thymer.restart();
  await thymer.command('Prose: Open panel');
  assert.equal(thymer.sdk.panels.length, 3);
});

test('an edit of an open note, also from another device, starts a check after a second', async () => {
  for (const name of ['lineitem.created', 'lineitem.updated', 'lineitem.deleted', 'lineitem.undeleted', 'lineitem.moved', 'record.updated', 'record.moved']) {
    const note = { title: 'My note', lines: [['l1', 'A plain line.']] };
    const thymer = start({ n1: note });
    await thymer.plugin.open();
    await thymer.check();
    note.lines = NOTE.n1.lines;
    // An event about a move names the new place, which can be another note.
    thymer.fire(name, { ...edit(name.endsWith('.moved') ? 'n2' : 'n1', false), trashed: null });
    await thymer.check(999);
    assert.equal(thymer.shows(), `My note | English: 0 findings | ${BUTTONS}`, name);
    await thymer.check(1);
    assert.equal(thymer.shows(), FINDING, name);
  }
});

test('an edit of a closed note starts no check, one without a note checks the open notes, and a deleted note is forgotten', async () => {
  const thymer = start(NOTE);
  await thymer.plugin.open();
  await thymer.check();
  // One timer is always there: it ends the worker when it has rested.
  assert.equal(thymer.clock.timers.size, 1);
  thymer.fire('lineitem.updated', edit('n2', false));
  assert.equal(thymer.clock.timers.size, 1);
  thymer.fire('lineitem.deleted', edit(null));
  assert.equal(thymer.clock.timers.size, 2);
  thymer.fire('record.updated', { ...edit('n1'), trashed: true });
  assert.deepEqual([thymer.clock.timers.size, thymer.shows()], [1, 'Open a note to check it. | Settings']);
});

test('reads no note that its panel left without an event', async () => {
  const thymer = start(NOTE);
  thymer.sdk.panels[0].record = null;
  await thymer.check();
  assert.equal(thymer.workers.length, 0);
});

test('the panel lists the findings of a group with a replacement first', async () => {
  const thymer = start({ n1: { title: 'My note', lines: [['l1', 'Put simply, they went to the market.'], ['l2', 'We utilize it.']] } });
  await thymer.plugin.open();
  await thymer.check();
  assert.equal(thymer.shows(), `My note | English: 2 findings | ${BUTTONS} | Wordy phrases (2) | ${STATES} | Use "use" instead of "utilize". | Replace with "use" | Go to line | …`
    + ' | Consider the sentence without "Put simply". | Go to line | …');
});

test('shows the first findings while the check goes on', async () => {
  const thymer = start({ n1: { title: 'My note', lines: Array.from({ length: 30 }, (_, i) => [`l${i}`, 'We do this in order to win.']) } });
  await thymer.plugin.open();
  thymer.clock.tick(300);
  const seen = new Set();
  for (let i = 0; i < 20; i++) {
    await settle();
    seen.add(thymer.shows().replace(/(\(\d+\)).*/, '$1'));
  }
  assert.ok(seen.has(`My note | English: checking | ${BUTTONS} | Wordy phrases (19)`), [...seen].join('\n'));
  assert.ok(seen.has(`My note | English: 30 findings | ${BUTTONS} | Wordy phrases (30)`));
});

test('a note that Thymer does not give for a moment is checked a second later', async () => {
  const notes = {};
  const thymer = start(notes, { shown: ['n1'] });
  await thymer.plugin.open();
  await thymer.check();
  assert.match(thymer.shows(), /Thymer did not give the note\. Try again\./);
  notes.n1 = NOTE.n1;
  await thymer.check(1000);
  assert.equal(thymer.shows(), FINDING);
});

test('the panel says after 15 seconds that Thymer did not answer, and the note is checked again when it does', async () => {
  const thymer = start(NOTE);
  const { getRecord } = thymer.sdk.data;
  const silent = { ...thymer.sdk.data, getRecord: () => ({ getName: () => 'My note', getLineItems: () => new Promise(() => {}) }) };
  await thymer.plugin.open();
  thymer.plugin.data = silent;
  await thymer.check();
  await thymer.check(14999);
  assert.doesNotMatch(thymer.shows(), /did not/);
  await thymer.check(1);
  assert.match(thymer.shows(), /Thymer did not give the note\. Try again\./);
  thymer.plugin.jump('n1', null);
  await thymer.check(15000);
  assert.deepEqual(thymer.toasts, ['Cannot show the line.']);
  thymer.plugin.data = { ...silent, getRecord };
  await thymer.check(15000);
  await thymer.check(1000);
  assert.equal(thymer.shows(), FINDING);
});

test('the command "Prose: Open panel" opens one panel, also when it runs twice, and says when Thymer opens none', async () => {
  const thymer = start(NOTE);
  assert.deepEqual(thymer.commands(), ['Prose: Check this note', 'Prose: Open panel', 'Prose: Turn checking on or off']);
  await Promise.all([thymer.command('Prose: Open panel'), thymer.command('Prose: Open panel')]);
  await thymer.command('Prose: Open panel');
  assert.deepEqual([thymer.sdk.panels.length, thymer.toasts], [2, []]);

  for (const open of [async () => null, async () => { throw new Error('no panel'); }]) {
    const failing = start(NOTE);
    failing.sdk.openPanel = open;
    await failing.command('Prose: Open panel');
    assert.deepEqual([failing.sdk.panels.length, failing.toasts], [1, ['Cannot open the panel.']]);
  }
});

test('the command "Prose: Open panel" puts the focus on a button of the panel, also if it is open, and only a moment later than the command', async () => {
  const thymer = start(NOTE);
  const moves = [];
  thymer.doc.onFocus = (el) => moves.push(el.textContent || el.tagName);
  await thymer.command('Prose: Open panel');
  await thymer.check(0);
  assert.deepEqual(moves.splice(0), ['INPUT', 'Check this note'], 'the first check still waits');
  await thymer.check();
  moves.length = 0;
  await thymer.command('Prose: Open panel');
  assert.deepEqual(moves, []);
  await thymer.check(0);
  // Thymer lets the focus go only to a text field, so it goes there first.
  assert.deepEqual([moves, thymer.sdk.panels.at(-1).element.children.length], [['INPUT', 'Check this note'], 1]);
  await thymer.command('Prose: Open panel');
  thymer.plugin.onUnload();
  await thymer.check(0);
  assert.equal(moves.length, 2);
});

test('the command "Prose: Open panel" puts the focus on a button also when Thymer shows the panel only later, and only once', async () => {
  const thymer = start(NOTE);
  const moves = [];
  thymer.doc.onFocus = (el) => moves.push(el.textContent || el.tagName);
  const { createPanel } = thymer.sdk.ui;
  thymer.sdk.openPanel = async () => {
    thymer.sdk.openPanel = null;
    const panel = await createPanel();
    const { navigateToCustomType } = panel;
    panel.navigateToCustomType = (type) => { thymer.clock.setTimeout(() => navigateToCustomType.call(panel, type), 8); };
    return panel;
  };
  await thymer.command('Prose: Open panel');
  await thymer.check(7);
  assert.deepEqual(moves, []);
  await thymer.check(1);
  await thymer.check(0);
  assert.deepEqual(moves, ['INPUT', 'Check this note']);
  await thymer.check();
  // A redraw gives the focus back to the button that had it. Only the command goes through a text field.
  assert.equal(moves.filter((name) => name === 'INPUT').length, 1, 'a later redraw takes no focus');

  // A panel that did not open leaves no wish for the focus behind.
  const failing = start(NOTE);
  failing.doc.onFocus = (el) => moves.push(el.tagName);
  failing.sdk.openPanel = async () => null;
  await failing.command('Prose: Open panel');
  failing.sdk.openPanel = null;
  await failing.plugin.open();
  await failing.check();
  assert.equal(moves.filter((name) => name === 'INPUT').length, 1);
});

test('the command "Prose: Open panel" opens one panel while Thymer has not named it yet, and a new one if that panel closes first', async () => {
  const thymer = start(NOTE);
  const { createPanel } = thymer.sdk.ui;
  thymer.sdk.openPanel = async () => {
    const { openPanel } = thymer.sdk;
    thymer.sdk.openPanel = null;
    const panel = await createPanel();
    thymer.sdk.openPanel = openPanel;
    const { navigateToCustomType } = panel;
    panel.navigateToCustomType = (type) => { thymer.clock.setTimeout(() => navigateToCustomType.call(panel, type), 8); };
    return panel;
  };
  await thymer.command('Prose: Open panel');
  await thymer.command('Prose: Open panel');
  assert.equal(thymer.sdk.panels.length, 2);
  thymer.sdk.ui.closePanel(thymer.sdk.panels.at(-1));
  await thymer.command('Prose: Open panel');
  assert.equal(thymer.sdk.panels.length, 2);
});

test('"Check this note" checks all lines of the open notes again with a new worker', async () => {
  const thymer = start(NOTE);
  await thymer.plugin.open();
  await thymer.check();
  await thymer.command('Prose: Check this note');
  assert.deepEqual(thymer.workers.map((w) => w.ended), [true, false]);
  assert.equal(thymer.shows(), FINDING);
  thymer.press('Check this note');
  await thymer.check();
  assert.deepEqual(thymer.workers.map((w) => w.ended), [true, true, false]);
});

test('with a note in two panels, "Go to line" moves the one that had the focus last, if it still shows the note', async () => {
  const thymer = start({ ...NOTE, n2: { title: 'Other', lines: [['m1', 'Plain.']] } }, { shown: ['n1', 'n1'] });
  const [first, second] = thymer.sdk.panels;
  await thymer.plugin.open();
  await thymer.check();
  const moves = async () => {
    thymer.press('Go to line');
    for (let i = 0; i < 10; i++) await settle();
    return thymer.jumps.splice(0).map(([id]) => id);
  };
  assert.deepEqual(await moves(), [first.id]);
  thymer.fire('panel.focused', { panel: second });
  // A click in our panel gives it the focus.
  thymer.fire('panel.focused', { panel: thymer.sdk.panels.at(-1) });
  assert.deepEqual(await moves(), [second.id]);
  second.record = 'n2';
  assert.deepEqual(await moves(), [first.id]);
  second.record = 'n1';
  thymer.sdk.panels = thymer.sdk.panels.filter((p) => p !== second);
  assert.deepEqual(await moves(), [first.id]);
});

test('checking stays off after a reload, reads no note and starts no worker, until the user turns it on', async () => {
  const thymer = start(NOTE);
  await thymer.plugin.open();
  await thymer.check();
  await thymer.command('Prose: Turn checking on or off');
  const off = `My note | Off | ${LANGUAGE} | Check this note | Turn checking on | Revert last change | Settings`;
  assert.equal(thymer.shows(), off);
  thymer.restart();
  await thymer.check();
  thymer.fire('lineitem.updated', edit('n1'));
  await thymer.check(1000);
  assert.deepEqual([thymer.shows(), thymer.workers.map((w) => w.ended)], [off, [true]]);
  thymer.press('Turn checking on');
  await thymer.check();
  assert.equal(thymer.shows(), FINDING);
  assert.deepEqual(thymer.toasts, ['Checking is off in this browser.', 'Checking is on in this browser.']);
});

test('while checking is off, "Check this note" says so and starts no check, also if another tab turned it off', async () => {
  const thymer = start(NOTE);
  await thymer.plugin.open();
  await thymer.check();
  const workers = thymer.workers.length;
  thymer.storage.setItem('thymer-prose:ws1:general', '{"checking":false}');
  thymer.press('Check this note');
  await thymer.command('Prose: Check this note');
  assert.deepEqual([thymer.toasts, thymer.workers.length, thymer.workers.at(-1).ended], [Array(2).fill('Checking is off in this browser.'), workers, false]);
});

test('the command "Prose: Open panel" puts the focus on a button that works, also while checking is off', async () => {
  const thymer = start(NOTE, { storage: fakeStorage([['thymer-prose:ws1:general', '{"checking":false}']]) });
  const moves = [];
  thymer.doc.onFocus = (el) => moves.push(el.textContent || el.tagName);
  await thymer.command('Prose: Open panel');
  await thymer.check(0);
  assert.deepEqual(moves, ['INPUT', 'Turn checking on']);
});

test('the panel says when the browser does not save a setting, until it saves it', async () => {
  const thymer = start(NOTE);
  await thymer.plugin.open();
  const { setItem } = thymer.storage;
  thymer.storage.setItem = () => { throw new Error('QuotaExceededError'); };
  await thymer.command('Prose: Turn checking on or off');
  assert.match(thymer.shows(), /^This browser did not save the general settings\. Your last change holds until the reload\. \| My note \| Off \| /);
  await thymer.choose('de');
  assert.match(thymer.shows(), /\| This browser did not save the languages that you chose for notes\. Your last change holds until the reload\. \| My note/);
  thymer.storage.setItem = setItem;
  await thymer.command('Prose: Turn checking on or off');
  await thymer.choose('en');
  assert.equal(thymer.shows(), FINDING);
});

/** Each rule is on, and one more is for every language. */
const allRules = ({ en, de }) => {
  const on = (text) => JSON.stringify(JSON.parse(text).map((rule) => ({ ...rule, on: true })));
  return { en: on(en), de: on(de), any: JSON.stringify([{ id: 'any.neutral', group: 'usage', pattern: ['neutral'], on: true }]) };
};

test('CUJ 6: a German note gets only German and neutral rules, an English one only English and neutral, an undecided one only neutral', async () => {
  const words = 'neutral, sehr, very';
  for (const [text, name, found] of [
    [`Das ist ein Satz auf Deutsch, und er hat Wörter: ${words}.`, 'German', ['neutral', 'sehr']],
    [`The walk to the market with these words: ${words}`, 'English', ['neutral', 'very']],
    ['Milch, Brot, Butter, Salz, Pfeffer, neutral, sehr, very', 'Undecided language', ['neutral']],
  ]) {
    const thymer = start({ n1: { title: 'Words', lines: [['l1', text]] } }, { rules: allRules });
    await thymer.plugin.open();
    await thymer.check();
    assert.deepEqual([thymer.shows().split(' | ')[1], thymer.found().sort()], [`${name}: ${found.length} finding${found.length === 1 ? '' : 's'}`, found]);
  }
});

test('CUJ 7: the language that the user chose changes the findings, also after a reload, until "Automatic"', async () => {
  const thymer = start({ n1: { title: 'Words', lines: [['l1', 'Sehr gut, the Voice of Germany, very British.']] } }, { rules: allRules });
  await thymer.plugin.open();
  await thymer.check();
  assert.deepEqual([thymer.shows().split(' | ')[1], thymer.found()], ['English: 1 finding', ['very']]);
  await thymer.choose('de');
  assert.deepEqual([thymer.shows().split(' | ')[1], thymer.found()], ['German: 1 finding', ['Sehr']]);
  thymer.restart();
  await thymer.check();
  assert.deepEqual([thymer.shows().split(' | ')[1], thymer.found()], ['German: 1 finding', ['Sehr']]);
  await thymer.choose('auto');
  assert.deepEqual([thymer.shows().split(' | ')[1], thymer.found()], ['English: 1 finding', ['very']]);
  assert.equal(thymer.storage.getItem('thymer-prose:ws1:languages'), '{}');
  assert.deepEqual(thymer.seen, []);
});

test('the stored language for undecided notes works', async () => {
  const storage = fakeStorage([['thymer-prose:ws1:general', '{"checking":true,"undecided":"de"}']]);
  const thymer = start({ n1: { title: 'My note', lines: [['l1', 'Milch, Brot']] } }, { storage });
  await thymer.plugin.open();
  await thymer.check();
  assert.equal(thymer.shows(), `My note | German: 0 findings | ${BUTTONS}`);
});

test('CUJ 5: a damaged entry is reset alone, and the panel says so until the reload', async () => {
  const [general, languages] = ['thymer-prose:ws1:general', 'thymer-prose:ws1:languages'];
  const DAMAGED = {
    [general]: 'the general settings', [languages]: 'the languages that you chose for notes', 'thymer-prose:ws1:rules': 'the rules, groups and limits that you changed',
    'thymer-prose:ws1:allowed': 'the words that you allowed', 'thymer-prose:ws1:dismissed': 'the findings that you ignored',
  };
  for (const [damaged, label] of Object.entries(DAMAGED)) {
    const storage = fakeStorage([[general, '{"checking":true,"undecided":"de"}'], [languages, '{"n1":"en"}'], [damaged, '{']]);
    const thymer = start(NOTE, { storage });
    await thymer.plugin.open();
    await thymer.check();
    assert.equal(thymer.shows(), `Prose could not read ${label}, so it reset them. | ${FINDING}`, label);
    assert.equal(storage.getItem(general), damaged === general ? '{"checking":true,"undecided":"ask","updateNotice":false,"languageTool":"auto","underline":"#1a73e8"}' : '{"checking":true,"undecided":"de"}');
    assert.equal(storage.getItem(languages), damaged === languages ? '{}' : '{"n1":"en"}');
    thymer.restart();
    await thymer.check();
    assert.equal(thymer.shows(), FINDING);
  }
});

test('"Go to line" shows the line in the panel of the note, and the first line for the title', async () => {
  const thymer = start({ n1: { title: 'Win in order to go', lines: [['x1', 'Of another note.', {}, 'n2'], ...NOTE.n1.lines] } });
  await thymer.plugin.open();
  await thymer.check();
  const jump = (id) => all(thymer.sdk.panels.find((p) => p.type).element.children[0].shadowRoot).filter((e) => e.textContent === 'Go to line')[id].click();
  jump(0);
  await settle();
  jump(1);
  await settle();
  const place = { type: 'edit_panel', rootId: 'n1', subId: null, workspaceGuid: 'ws1', itemGuid: 'l1', highlight: true };
  assert.deepEqual(JSON.parse(JSON.stringify(thymer.jumps)), [[thymer.sdk.panels[0].id, place], [thymer.sdk.panels[0].id, place]]);
  thymer.sdk.panels[0].navigateTo = async () => false;
  jump(0);
  await settle();
  thymer.sdk.panels.shift();
  jump(0);
  await settle();
  assert.deepEqual(thymer.toasts, ['Cannot show the line.', 'Open the note first.']);
});

test('the first code rules report in the panel, and an embedded note is the content of its section', async () => {
  const heading = (size) => ({ type: 'heading', getHeadingSize: () => size });
  const thymer = start({ n1: { title: 'My note', lines: [
    ['h1', 'Plan', heading(1)], ['h2', 'Later', heading(2)], ['h3', 'Result', heading(1)],
    ['l1', 'The cat was chased by the the dog (and we saw it.'], ['l2', 'We saw a cat, a dog, a fish, a bird, a cow, and a pig.'],
    ['h4', 'Embedded', heading(1)], ['x', '', { type: 'transclusion' }], ['y', 'They saw the the end.', { parent_guid: 'x' }, 'n2'],
  ] } }, { rules: ({ any, ...more }) => ({ ...more, any: any.replaceAll('"on":false', '"on":true') }) });
  thymer.plugin.setRule('en.passive', true);
  await thymer.plugin.open();
  await thymer.check();
  const [, count, ...rest] = thymer.shows().split(' | ');
  assert.equal(count, 'English: 5 findings');
  assert.deepEqual(rest.slice(BUTTONS.split(' | ').length).filter((t) => !['Go to line', '…', ...STATES.split(' | ')].includes(t)).sort(), [
    'Empty sections (1)', 'Length and readability (1)', 'Passive voice (1)', 'Repeated words (1)', 'This mark has no partner.', 'This may be passive voice. Consider an active verb.',
    'This section is empty.', 'This sentence has many commas. Consider two sentences.', 'This word stands twice in a row.', 'Unmatched brackets and quotes (1)',
  ]);
  assert.equal(thymer.plugin.findings.get('n1').find((f) => f.ruleId === 'any.empty-section').lineId, 'h2');
  assert.deepEqual(thymer.seen, []);
});

test('the lines for the whole note have their heading size and the number of their parents', async () => {
  const thymer = start({ n1: { title: 'My note', lines: [['h', 'Plan', { type: 'heading', getHeadingSize: () => 3, parent_guid: 'n1' }], ['a', 'x', { parent_guid: 'h' }], ['b', 'x', { type: 'ulist', parent_guid: 'a' }]] } });
  assert.deepEqual([...(await thymer.plugin.read('n1')).lines].map((l) => [l.level, l.depth]), [[3, 0], [0, 1], [0, 2]]);
});

test('puts the lines in the order of the note, although Thymer gives all lines of one depth first', async () => {
  const heading = (size, parent) => ({ type: 'heading', getHeadingSize: () => size, parent_guid: parent });
  const thymer = start({ n1: { title: 'My note', lines: [
    ['a', 'Plan', heading(1, 'n1')], ['c', 'Result', heading(1, 'n1')], ['b', 'Later', heading(2, 'a')], ['d', 'We utilize it.', { parent_guid: 'c' }], ['e', 'Under later.', { parent_guid: 'b' }],
  ] } });
  assert.deepEqual([...(await thymer.plugin.read('n1')).lines].map((l) => [l.id, l.depth]), [['a', 0], ['b', 1], ['e', 2], ['c', 0], ['d', 1]]);
});


test('underlines each finding of an open note on its words, until the words change, under a name of its own', async () => {
  const notes = structuredClone(NOTE);
  const thymer = startOnPage(notes);
  await thymer.check();
  assert.deepEqual([thymer.marked(), [...thymer.dom.highlights.keys()]], [['in order to'], ['prose-issue']]);
  notes.n1.lines[0][1] = 'We do this to win.';
  thymer.drawNote('n1');
  assert.deepEqual(thymer.marked(), []);
  thymer.fire('lineitem.updated', edit('n1'));
  notes.n1.lines[1][1] = 'They utilize it.';
  thymer.drawNote('n1');
  await thymer.check(1000);
  assert.deepEqual(thymer.marked(), ['utilize']);
  thymer.sdk.panels.shift();
  thymer.fire('panel.closed');
  assert.deepEqual(thymer.marked(), []);
  assert.deepEqual(thymer.seen, []);
});

test('underlines only the findings near the window, also after a scroll and a resize, because each underline costs time in each frame', async () => {
  const at = (top) => ({ left: 100, right: 200, top, bottom: top + 20 });
  // The window has 800 pixels, and the same room above and below it counts.
  const places = { l1: at(-821), l2: at(-819), l3: at(1599), l4: at(1601) };
  const words = ['one', 'two', 'three', 'four'];
  const thymer = startOnPage({ n1: { title: 'My note', lines: words.map((word, i) => [`l${i + 1}`, `We utilize ${word}.`]) } }, { places });
  const { doc, highlights } = thymer.dom;
  const lines = () => { thymer.marked(); return [...highlights.get('prose-issue')].map((range) => Object.keys(places).find((id) => places[id] === range.startContainer.rects[0])).sort(); };
  await thymer.check();
  assert.deepEqual(lines(), ['l2', 'l3']);
  for (const place of Object.values(places)) { place.top += 100; place.bottom += 100; }
  assert.deepEqual(lines(), ['l2', 'l3']);
  doc.fire('scroll');
  assert.deepEqual(lines(), ['l1', 'l2']);
  doc.documentElement.clientHeight = 900;
  doc.defaultView.fire('resize');
  assert.deepEqual(lines(), ['l1', 'l2', 'l3', 'l4']);
  doc.documentElement.clientHeight = 100;
  doc.fire('scroll');
  assert.deepEqual(lines(), []);
});

test('measures a line once for all its findings, because each measurement costs time at each key press', async () => {
  const thymer = startOnPage({ n1: { title: 'My note', lines: [['l1', 'We utilize one and utilize two and utilize three.'], ['l2', 'We utilize four.']] } });
  await thymer.check();
  thymer.marked();
  thymer.measured.length = 0;
  thymer.dom.doc.fire('scroll');
  assert.equal(thymer.marked().length, 4);
  assert.deepEqual(thymer.measured, ['l1', 'l2']);
});

test('without CSS.highlights the panel works alone, and without popovers there are underlines but no card', async () => {
  for (const [options, marked] of [[{ highlights: false }, []], [{ popovers: false }, ['in order to']]]) {
    const thymer = startOnPage(NOTE, options);
    await thymer.plugin.open();
    await thymer.check();
    assert.deepEqual([thymer.shows(), thymer.marked()], [FINDING, marked]);
    thymer.point('l1');
    await thymer.wait(1000);
    assert.equal(thymer.card(), null);
    thymer.plugin.onUnload();
  }
});

test('pointing at the underlined words opens a card with the message and the replacement', async () => {
  const thymer = startOnPage(NOTE);
  await thymer.check();
  thymer.point('l2');
  await thymer.wait(1000);
  assert.equal(thymer.card(), null);
  thymer.point('l1');
  await thymer.wait(349);
  assert.equal(thymer.card(), null);
  await thymer.wait(1);
  assert.equal(text(thymer.card()), 'Use "to" instead of "in order to". | Replace with "to" | Ignore here | Always allow this word | Turn off this rule');
  assert.deepEqual([thymer.side(thymer.card()), thymer.lt()], ['below', null]);
});

test('a tap with a finger on the underlined words opens our card alone, and a tap elsewhere closes it', async () => {
  const thymer = startOnPage(NOTE);
  await thymer.check();
  thymer.startLt();
  thymer.tap(thymer.words('l1'), { click: false });
  await thymer.wait(1000);
  assert.equal(thymer.card(), null, 'a scroll that starts on the words is no tap');
  thymer.tap(thymer.words('l2'));
  await thymer.wait(1000);
  assert.equal(thymer.card(), null, 'no finding is there');
  thymer.tap(thymer.words('l1'));
  await thymer.wait(1000);
  const card = thymer.card();
  assert.deepEqual([thymer.side(card), thymer.lt()], ['below', null]);
  thymer.tap(card);
  thymer.tap(card, { click: false });
  await thymer.wait(1000);
  assert.equal(thymer.card(), card, 'a finger on the card, also one that scrolls it, leaves it open');
  thymer.tap(thymer.words('l2'));
  assert.equal(thymer.card(), null);
});

test('a tap opens no card if a card of LT leaves less than 120 pixels', async () => {
  for (const [top, ours] of [[128, 'above'], [127, null]]) {
    const thymer = startOnPage(NOTE, { at: { top, bottom: top + 20 } });
    await thymer.check();
    // As a card of LT that stays, below the words.
    const lt = Object.assign(thymer.dom.doc.createElement('div'), { className: 'lt-card' });
    lt.style.top = `${top + 20}px`;
    thymer.dom.body.append(lt);
    await settle();
    thymer.tap(thymer.words('l1'));
    await thymer.wait(1000);
    assert.equal(thymer.side(thymer.card()), ours, String(top));
  }
});

test('beside a card of LT, ours takes the other side of the word, and stays closed without 120 pixels there', async () => {
  for (const [name, at, height, lt, ours] of [
    ['middle', { top: 400, bottom: 420 }, 100, 'below', 'above'],
    ['bottom', { top: 640, bottom: 660 }, 200, 'above', 'below'],
    ['128 pixels above the word', { top: 128, bottom: 148 }, 100, 'below', 'above'],
    ['127 pixels above the word', { top: 127, bottom: 147 }, 100, 'below', null],
    ['128 pixels below the word', { top: 652, bottom: 672 }, 200, 'above', 'below'],
    ['127 pixels below the word', { top: 653, bottom: 673 }, 200, 'above', null],
  ]) {
    const thymer = startOnPage(NOTE, { at });
    await thymer.check();
    thymer.startLt({ height });
    thymer.point('l1');
    await thymer.wait(300);
    assert.deepEqual([thymer.side(thymer.lt()), thymer.side(thymer.card())], [lt, null], name);
    await thymer.wait(50);
    assert.deepEqual([thymer.side(thymer.lt()), thymer.side(thymer.card())], [lt, ours], name);
  }
});

test('a late card of LT closes ours, which opens on the other side at the next movement and keeps that side', async () => {
  const thymer = startOnPage(NOTE);
  await thymer.check();
  thymer.startLt({ left: 150 });
  // Only our finding is at the start of the words, and LT's stands inside it.
  thymer.point('l1');
  await thymer.wait(350);
  assert.deepEqual([thymer.lt(), thymer.side(thymer.card())], [null, 'below']);
  thymer.point('l1', 160);
  await thymer.wait(300);
  assert.deepEqual([thymer.side(thymer.lt()), thymer.card()], ['below', null]);
  thymer.point('l1', 161);
  await thymer.wait(350);
  assert.deepEqual([thymer.side(thymer.lt()), thymer.side(thymer.card())], ['below', 'above']);
  // LT's card goes, and the pointer moves on the word. The word moves a little, and ours follows it on its side.
  const card = thymer.card();
  thymer.lt().remove();
  thymer.point('l1', 162);
  Object.assign(thymer.place, { top: 405, bottom: 425 });
  thymer.dom.mutate();
  assert.deepEqual([thymer.card() === card, thymer.side(card), card.style.top], [true, 'above', '305px']);
});

test('the open card stays open while the user edits another line, and closes when its own words change', async () => {
  const notes = structuredClone(NOTE);
  const thymer = startOnPage(notes);
  await thymer.check();
  thymer.point('l1');
  await thymer.wait(350);
  const card = thymer.card();
  assert.ok(card);
  const change = async (line, content) => {
    notes.n1.lines[line][1] = content;
    // As Thymer does, draws only the line that changed.
    thymer.drawLine('n1', line);
    thymer.fire('lineitem.updated', edit('n1'));
    await thymer.check(1000);
  };
  await change(1, 'They utilize it.');
  assert.deepEqual([thymer.marked().sort(), thymer.card() === card], [['in order to', 'utilize'], true]);
  await change(0, 'We do this to win.');
  assert.deepEqual([thymer.marked(), thymer.card()], [['utilize'], null]);
});

test('unload removes the underlines, the open card and each listener of the page', async () => {
  const thymer = startOnPage(NOTE);
  await thymer.check();
  thymer.point('l1');
  await thymer.wait(350);
  assert.ok(thymer.card());
  thymer.plugin.onUnload();
  const { doc, highlights, observers } = thymer.dom;
  assert.deepEqual([thymer.card(), [...highlights.keys()], observers.filter((o) => o.target).length, thymer.clock.timers.size], [null, [], 0, 0]);
  assert.deepEqual([doc, doc.defaultView, doc.documentElement].map((t) => t.listeners.length), [0, 0, 0]);
});
