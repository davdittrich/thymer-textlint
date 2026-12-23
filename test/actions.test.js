// Fixes, reverts and the actions that quiet a finding, in the whole plugin.
import test from 'node:test';
import assert from 'node:assert/strict';
import { all, fakeStorage } from './fakes.js';
import { start, NOTE, BUTTONS, STATES, FINDING, edit, startOnPage, TIP, DONE, WHY, WAITING, startWriting, QUIET, quietNote, ids } from './thymer.js';

test('CUJ 1: a click on the replacement in the panel writes only that text, and "Revert last change" restores it', async () => {
  const thymer = await startWriting();
  assert.equal(thymer.button('Revert').disabled, true);
  thymer.button('Replace').click();
  assert.equal(thymer.notice(), WAITING);
  await thymer.check(0);
  assert.deepEqual(thymer.writes, [['l1', 'We do this to win.']]);
  assert.equal(thymer.notice(), WAITING);
  await thymer.check(500);
  assert.equal(thymer.shows(), `${DONE} | My note | English: 0 findings | ${BUTTONS.replace('change', 'change in "My note"')}`);
  assert.equal(thymer.line('l2'), 'A plain line.');
  await thymer.act('Revert');
  assert.deepEqual(thymer.writes.slice(1), [['l1', 'We do this in order to win.']]);
  assert.equal(thymer.shows(), `1 fix reverted, 0 skipped. | ${FINDING}`);
  assert.deepEqual(thymer.seen, []);
});

test('an edit that a fix or a revert replaced is named, also in a message, and "Revert last change" brings it back', async () => {
  const [typed, again] = ['We do this in order to win, I think.', 'We do that.'].map((text) => [{ type: 'text', text }]);
  const LOST = '1 edit came at the same moment and was replaced. "Revert last change" brings it back. ';
  const thymer = await startWriting();
  thymer.writes.replaced = [typed];
  await thymer.act('Replace');
  assert.equal(thymer.notice(), `${LOST}${DONE}`);
  assert.deepEqual(thymer.toasts, [thymer.notice()]);
  thymer.writes.replaced = [again];
  await thymer.act('Revert');
  assert.deepEqual([thymer.line('l1'), thymer.notice()], [typed[0].text, `${LOST}1 fix reverted, 0 skipped.`]);
  await thymer.check(500);
  await thymer.act('Revert');
  assert.deepEqual([thymer.line('l1'), thymer.notice()], [again[0].text, '1 fix reverted, 0 skipped.']);
  assert.equal(thymer.button('Revert').disabled, true);
});

test('a click on the replacement in the card writes it, and a message says so without a panel', async () => {
  const writes = [];
  const thymer = startOnPage(structuredClone(NOTE), { writes });
  await thymer.check();
  thymer.point('l1');
  await thymer.wait(350);
  all(thymer.card()).find((e) => e.textContent === 'Replace with "to"').listeners.click({ detail: 1 });
  await thymer.check(0);
  await thymer.check(500);
  assert.deepEqual([writes, thymer.toasts], [[['l1', 'We do this to win.']], [DONE]]);
});

test('a key press, or an edit of the line on any device, delays the write by 1,500 ms', async () => {
  for (const [name, happens] of [
    ...['keydown', 'beforeinput', 'input', 'cut', 'paste', 'drop'].map((type) => [type, (thymer) => thymer.window.fire(type)]),
    ['edit', (thymer) => thymer.fire('lineitem.updated', { ...edit('n1', false), lineItemGuid: 'l1' })],
  ]) {
    const thymer = await startWriting();
    happens(thymer);
    await thymer.check(1000);
    happens(thymer);
    thymer.button('Replace').click();
    await thymer.check(1499);
    assert.deepEqual([thymer.writes, thymer.notice()], [[], WAITING], name);
    await thymer.check(1);
    assert.equal(thymer.writes.length, 1, name);
  }
});

test('an edit of the line during the wait leads to no write, and the message counts it as skipped', async () => {
  const thymer = await startWriting();
  thymer.window.fire('keydown');
  thymer.button('Replace').click();
  await thymer.check(700);
  thymer.notes.n1.lines[0][1] = 'We do this in order to win, I think.';
  thymer.fire('lineitem.updated', { ...edit('n1', false), lineItemGuid: 'l1' });
  await thymer.check(1500);
  await thymer.check(500);
  assert.deepEqual([thymer.writes, thymer.line('l1'), thymer.notice()], [[], 'We do this in order to win, I think.', `0 fixes applied, 1 skipped. ${WHY}`]);
  assert.equal(thymer.button('Revert').disabled, true);
});

test('finds a line that getLineItem does not give among the lines of the note, and never writes on a line of another note', async () => {
  const thymer = await startWriting();
  const { getLineItem } = thymer.sdk.data;
  Object.defineProperty(thymer.plugin, 'data', { value: { getRecord: thymer.sdk.data.getRecord, getLineItem: async () => null } });
  await thymer.act('Replace');
  assert.deepEqual(thymer.writes, [['l1', 'We do this to win.']]);
  // The line moved into another note, with the same text.
  thymer.plugin.data.getLineItem = getLineItem;
  const [moved] = thymer.notes.n1.lines.splice(0, 1);
  thymer.notes.n2 = { title: 'Other', lines: [moved] };
  await thymer.act('Revert');
  assert.deepEqual([thymer.writes.length, thymer.notice()], [1, `0 fixes reverted, 1 skipped. ${WHY}`]);
});

test('a write without an answer ends after 15 seconds, and a reading without one is skipped', async () => {
  const never = () => new Promise(() => {});
  for (const [getLineItem, notice, off] of [
    [async () => ({ record: { guid: 'n1' }, segments: [{ type: 'text', text: NOTE.n1.lines[0][1] }], setSegments: never }), `0 fixes applied, 0 skipped. 1 may not have applied. ${TIP}`, false],
    [never, `0 fixes applied, 1 skipped. ${WHY}`, true],
  ]) {
    const thymer = await startWriting();
    Object.defineProperty(thymer.plugin, 'data', { value: { getRecord: thymer.sdk.data.getRecord, getLineItem } });
    thymer.button('Replace').click();
    await thymer.check(0);
    await thymer.check(14999);
    assert.equal(thymer.notice(), WAITING);
    await thymer.check(1);
    assert.deepEqual([thymer.notice(), thymer.button('Revert').disabled], [notice, off]);
  }
});

test('after an error in the middle of "Fix all", "Revert last change" restores the lines before it', async () => {
  const lines = [['l1', 'We utilize it.'], ['l2', 'They utilize it.']];
  const thymer = await startWriting(lines);
  const { getRecord, getLineItem } = thymer.sdk.data;
  let broken = true;
  Object.defineProperty(thymer.plugin, 'data', { value: { getRecord, async getLineItem(id) {
    const item = await getLineItem(id);
    return id === 'l2' && broken ? { record: item.record, segments: item.segments, setSegments() { throw new Error('no'); } } : item;
  } } });
  await thymer.act('Fix all 2');
  assert.deepEqual([thymer.writes, thymer.plugin.acting], [[['l1', 'We use it.']], 0]);
  assert.equal(thymer.notice(), `1 fix applied, 0 skipped. 1 may not have applied. ${TIP}`);
  broken = false;
  await thymer.act('Revert');
  assert.deepEqual(lines.map(([id]) => thymer.line(id)), lines.map(([, text]) => text));
});

test('an action that ends with an error leaves no message about an older one, and "Revert last change" can be used again', async () => {
  const thymer = await startWriting([['l1', 'We utilize it.'], ['l2', 'They utilize it.']]);
  await thymer.act('Replace');
  const { apply } = thymer.plugin.writer;
  thymer.plugin.writer.apply = async () => { throw new Error('no'); };
  await assert.rejects(thymer.plugin.fix([]));
  assert.deepEqual([thymer.plugin.acting, thymer.button('Revert').disabled, thymer.plugin.notice], [0, false, '']);
  thymer.plugin.writer.apply = apply;
  await thymer.act('Revert');
  assert.equal(thymer.line('l1'), 'We utilize it.');
});

test('the settings also show the message of an action that ends while they are open', async () => {
  const thymer = await startWriting();
  thymer.button('Replace').click();
  thymer.button('Settings').click();
  assert.equal(thymer.notice(), WAITING);
  await thymer.check(0);
  await thymer.check(500);
  assert.equal(thymer.notice(), DONE);
});

test('a revert without an answer keeps its list, and a second click takes the change back', async () => {
  const thymer = await startWriting();
  await thymer.act('Replace');
  const { getRecord, getLineItem } = thymer.sdk.data;
  Object.defineProperty(thymer.plugin, 'data', { value: { getRecord, getLineItem: () => new Promise(() => {}) } });
  await thymer.act('Revert');
  await thymer.check(15000);
  await thymer.check(500);
  assert.equal(thymer.button('Revert').disabled, false);
  thymer.plugin.data.getLineItem = getLineItem;
  await thymer.act('Revert');
  assert.equal(thymer.line('l1'), 'We do this in order to win.');
});

test('keeps the last 20 lists, and reverts them from the newest to the oldest', async () => {
  const lines = Array.from({ length: 21 }, (_, i) => [`l${i}`, `We utilize line ${i}.`]);
  const thymer = await startWriting(lines);
  for (let i = 0; i < 21; i++) await thymer.act('Replace');
  assert.deepEqual(thymer.writes.map(([id]) => id), lines.map(([id]) => id));
  thymer.writes.length = 0;
  for (let i = 0; i < 20; i++) {
    await thymer.act('Revert');
    await thymer.check(500);
  }
  assert.deepEqual(thymer.writes.map(([id]) => id), lines.slice(1).map(([id]) => id).reverse());
  assert.equal(thymer.button('Revert').disabled, true);
});

test('a second click on "Revert last change" does nothing while the first one runs, and for 500 ms after it', async () => {
  const thymer = await startWriting([['l1', 'We utilize it.'], ['l2', 'They utilize it.']]);
  await thymer.act('Replace');
  await thymer.act('Replace');
  thymer.writes.length = 0;
  await thymer.check(1500);
  const revert = thymer.button('Revert');
  revert.click();
  revert.click();
  assert.equal(thymer.button('Revert').disabled, true);
  await thymer.check(0);
  await thymer.check(500);
  revert.click();
  assert.equal(thymer.button('Revert').disabled, true);
  await thymer.check(499);
  assert.deepEqual([thymer.writes, thymer.button('Revert').disabled], [[['l2', 'They utilize it.']], true]);
  await thymer.check(1);
  assert.equal(thymer.button('Revert').disabled, false);
});

test('while a fix waits, a revert cannot take an older action', async () => {
  const thymer = await startWriting([['l1', 'We utilize it.'], ['l2', 'They utilize it.']]);
  await thymer.act('Replace');
  thymer.window.fire('keydown');
  const revert = thymer.button('Revert');
  thymer.button('Replace').click();
  assert.equal(thymer.button('Revert').disabled, true);
  revert.click();
  await thymer.check(1500);
  await thymer.check(500);
  assert.deepEqual(thymer.writes, [['l1', 'We use it.'], ['l2', 'They use it.']]);
});

test('a closed note keeps its list and blocks no older one, and a deleted line does not block either', async () => {
  const notes = { n2: { title: 'Other', lines: [['k1', 'They utilize it.'], ['k2', 'You utilize it.']] } };
  const thymer = await startWriting([['l1', 'We utilize it.']], { notes, shown: ['n1', 'n2'] });
  const [first, second] = thymer.sdk.panels;
  thymer.fire('panel.focused', { panel: second });
  await thymer.act('Replace');
  await thymer.act('Replace');
  thymer.fire('panel.focused', { panel: first });
  await thymer.act('Replace');
  thymer.writes.length = 0;
  thymer.close('n1');
  assert.equal(thymer.button('Revert').textContent, 'Revert last change in "Other"');
  thymer.notes.n2.lines.pop();
  await thymer.act('Revert');
  await thymer.check(500);
  assert.deepEqual(thymer.writes, []);
  await thymer.act('Revert');
  await thymer.check(500);
  assert.deepEqual([thymer.writes, thymer.button('Revert').disabled], [[['k1', 'They utilize it.']], true]);
  await thymer.reopen('n1');
  assert.equal(thymer.button('Revert').textContent, 'Revert last change in "My note"');
  await thymer.act('Revert');
  assert.deepEqual(thymer.writes[1], ['l1', 'We utilize it.']);
});

test('a note that closes during the revert keeps its list', async () => {
  const thymer = await startWriting();
  await thymer.act('Replace');
  thymer.window.fire('keydown');
  thymer.button('Revert').click();
  thymer.close('n1');
  await thymer.check(1500);
  await thymer.check(500);
  assert.equal(thymer.writes.length, 1);
  await thymer.reopen('n1');
  await thymer.act('Revert');
  assert.deepEqual(thymer.writes[1], ['l1', 'We do this in order to win.']);
});

test('after "Replace", "Fix all", "Revert", "Ignore here" and "Turn off this rule", a control beside the old one has the focus, and it changes no text', async () => {
  for (const label of ['Replace with', 'Fix all', 'Revert', 'Ignore here', 'Turn off this rule', 'off']) {
    const thymer = await startWriting([['l1', 'We utilize it.'], ['l2', 'They utilize it in order to win.'], ['l3', 'You utilize it.']]);
    if (label === 'Revert') await thymer.act('Replace with');
    thymer.button('…').click();
    await thymer.check(1500);
    thymer.button(label).focus();
    thymer.button(label).click(0);
    await thymer.check(0);
    await thymer.check(500);
    await thymer.check(500);
    const focused = thymer.sdk.panels.find((p) => p.type).element.children[0].shadowRoot.getRootNode().activeElement;
    assert.ok(focused && !/^(Replace|Fix all|Revert)/.test(focused.textContent), `${label}: ${focused?.textContent}`);
  }
});

test('CUJ 2: one click fixes each finding of a rule with one write per line, and one click reverts them', async () => {
  const lines = Array.from({ length: 12 }, (_, i) => [`l${i}`, `We utilize line ${i}.`]);
  const thymer = await startWriting([...lines, ['x', 'We do this in order to win.']]);
  await thymer.act('Replace 12 x "utilize" with "use"');
  assert.deepEqual(thymer.writes, lines.map(([id, text]) => [id, text.replace('utilize', 'use')]));
  assert.equal(thymer.notice(), `12 fixes applied, 0 skipped. ${TIP}`);
  // The user edits a line after the fix.
  thymer.notes.n1.lines[3][1] = 'We use line 3, I think.';
  thymer.writes.length = 0;
  await thymer.act('Revert');
  assert.deepEqual(thymer.writes, lines.filter((_, i) => i !== 3));
  assert.equal(thymer.notice(), `11 fixes reverted, 1 skipped. ${WHY}`);
  assert.deepEqual([thymer.line('l3'), thymer.line('x')], ['We use line 3, I think.', 'We do this in order to win.']);
});

test('"Fix all" of a group writes several fixes in a line at once and counts findings, and a second click does no harm', async () => {
  const [old, next] = [['We utilize it in order to win.', 'They utilize it.'], ['We use it to win.', 'They use it.']];
  const thymer = await startWriting(old.map((text, i) => [`l${i}`, text]));
  await thymer.check(1500);
  const button = thymer.button('Fix all 3');
  button.click();
  button.click();
  assert.equal(thymer.notice(), WAITING);
  await thymer.check(0);
  await thymer.check(500);
  await thymer.check(500);
  assert.deepEqual(thymer.writes, next.map((text, i) => [`l${i}`, text]));
  await thymer.act('Revert');
  await thymer.check(500);
  assert.deepEqual([old.map((_, i) => thymer.line(`l${i}`)), thymer.button('Revert').disabled], [old, true]);
});

test('unload during the wait writes nothing, and removes the listener and the timers', async () => {
  const thymer = await startWriting();
  thymer.window.fire('keydown');
  thymer.button('Replace').click();
  await thymer.check(0);
  thymer.plugin.onUnload();
  assert.deepEqual([thymer.window.listeners.length, thymer.clock.timers.size], [0, 0]);
  await thymer.check(5000);
  assert.deepEqual(thymer.writes, []);
  const again = await startWriting();
  await again.act('Replace');
  await again.act('Revert');
  again.plugin.onUnload();
  assert.equal(again.clock.timers.size, 0);
});


test('CUJ 3: "Ignore here", "Always allow this word" and "Turn off this rule" hide the finding, also after a reload', async () => {
  for (const [label, left, entry, stored, workers] of [
    ['Ignore here', ['l2', 'l3'], 'dismissed', '["n1:l1:en.in-order-to:in order to"]', 1],
    ['Always allow this word', ['l3'], 'allowed', '["in order to"]', 1],
    ['Turn off this rule', ['l3'], 'rules', '{"state":{"en.in-order-to":false}}', 2],
  ]) {
    const thymer = await quietNote();
    assert.deepEqual(ids(thymer), ['l1', 'l2', 'l3']);
    thymer.press('…');
    thymer.press(label);
    if (workers === 1) assert.deepEqual(ids(thymer), left, `${label}: at once`);
    await thymer.check();
    // Only a changed rule starts a worker.
    assert.deepEqual([ids(thymer), thymer.workers.length, thymer.storage.getItem(`thymer-prose:ws1:${entry}`)], [left, workers, stored], label);
    assert.match(thymer.shows(), new RegExp(`^My note \\| English: ${left.length} finding`));
    thymer.restart();
    await thymer.check();
    assert.deepEqual(ids(thymer), left, `${label}: after a reload`);
    assert.deepEqual(thymer.seen, []);
  }
});

test('the three actions work in the card too', async () => {
  for (const [label, left] of [['Ignore here', ['l2', 'l3']], ['Always allow this word', ['l3']], ['Turn off this rule', ['l3']]]) {
    const thymer = startOnPage(QUIET);
    await thymer.check();
    thymer.point('l1');
    await thymer.wait(350);
    all(thymer.card()).find((e) => e.textContent === label).listeners.click({ detail: 1 });
    await thymer.check();
    assert.deepEqual([ids(thymer), thymer.marked().length], [left, left.length], label);
  }
});

test('a turned-off rule and a turned-off group stand in "Turned off", also after a reload, and can be turned on again', async () => {
  const thymer = await quietNote();
  thymer.press('…');
  thymer.press('Turn off this rule');
  await thymer.check();
  const list = () => /Turned off .*/.exec(thymer.shows())?.[0];
  thymer.press('Turned off (1)');
  assert.equal(list(), 'Turned off (1) | Wordy phrases: "in order to" | Turn on');
  thymer.press('off');
  await thymer.check();
  assert.deepEqual(ids(thymer), []);
  const both = `Turned off (2) | Wordy phrases | ${STATES} | Wordy phrases: "in order to" | Group is off`;
  assert.equal(list(), both);
  thymer.restart();
  await thymer.check();
  thymer.press('Turned off (2)');
  assert.equal(list(), both);
  assert.deepEqual(ids(thymer), []);
  thymer.press('recommended');
  await thymer.check();
  assert.deepEqual(ids(thymer), ['l3']);
  assert.equal(thymer.storage.getItem('thymer-prose:ws1:rules'), '{"state":{"en.in-order-to":false}}');
  thymer.press('Turn on');
  await thymer.check();
  assert.deepEqual([ids(thymer), list()], [['l1', 'l2', 'l3'], undefined]);
  assert.deepEqual(thymer.seen, []);
});

test('"all" turns on each rule of a group, except those that the user turned off, and "off" wins over a rule that the user turned on', async () => {
  // "very" is on as delivered, and "clearly" is not.
  const thymer = start({ n1: { title: 'My note', lines: [['l1', 'This is very good.'], ['l2', 'It clearly works.']] } });
  const { plugin } = thymer;
  await plugin.open();
  await thymer.check();
  assert.deepEqual(ids(thymer), ['l1']);
  for (const [change, left] of [
    [() => plugin.setGroup('weak', 'all'), ['l1', 'l2']],
    [() => plugin.setRule('en.clearly', false), ['l1']],
    [() => plugin.setRule('en.clearly', true), ['l1', 'l2']],
    [() => plugin.setGroup('weak', 'off'), []],
    [() => plugin.setGroup('weak', 'recommended'), ['l1', 'l2']],
  ]) {
    change();
    await thymer.check();
    assert.deepEqual(ids(thymer).sort(), left);
  }
});

test('two tabs that turn off different rules both keep their change', async () => {
  const storage = fakeStorage();
  const [one, two] = [await quietNote({ storage }), await quietNote({ storage })];
  one.plugin.setRule('en.in-order-to', false);
  two.plugin.setRule('en.utilize', false);
  await two.check();
  assert.deepEqual(ids(two), []);
  one.restart();
  await one.check();
  assert.deepEqual(ids(one), []);
});

test('the worker lists each rule with its group, its title and whether it is on', async () => {
  const thymer = await quietNote();
  thymer.plugin.setRule('en.in-order-to', false);
  const { rules } = await thymer.plugin.client.check({ list: true });
  const rule = (id) => rules.find((r) => r.id === id);
  assert.deepEqual(rule('en.in-order-to'), { id: 'en.in-order-to', group: 'wordy', title: '"in order to"', message: undefined, on: false, ltOff: false });
  assert.deepEqual(rule('any.empty-section'), { id: 'any.empty-section', group: 'sections', title: 'This section is empty.', message: 'This section is empty.', on: true, ltOff: false });
  assert.deepEqual([rule('de.äußerst').title, rule('de.äußerst').on], ['"äußerst"', false]);
  assert.equal(new Set(rules.map((r) => r.id)).size, rules.length);
  const titles = rules.map((r) => r.title);
  for (const title of ['"ADD"', '"father of *"', '"ablebodied/able-bodied"', '"*wise"']) assert.ok(titles.includes(title), title);
  assert.deepEqual(titles.filter((title) => !/[\p{L}\p{N}]/u.test(title)), []);
  assert.deepEqual(titles.filter((title) => /[\\^]|\{text\}/.test(title)), [], 'a person reads the title, so an expression is none');
  assert.ok(titles.includes('"…" is hyperbolic.') && titles.includes('Apostrophes aren\'t needed for decades.'));
});

test('without a turned-off rule, no request for the list goes to the worker', async () => {
  const thymer = await quietNote();
  const { check } = thymer.plugin.client;
  const lists = [];
  thymer.plugin.client.check = (request) => { if (request.list) lists.push(request); return check(request); };
  thymer.plugin.setGroup('wordy', 'off');
  await thymer.check();
  assert.equal(lists.length, 0);
  thymer.plugin.setRule('en.utilize', false);
  await thymer.check();
  thymer.plugin.setRule('en.very', false);
  await thymer.check();
  assert.equal(lists.length, 1);
});
