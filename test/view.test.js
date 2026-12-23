import test from 'node:test';
import assert from 'node:assert/strict';
import { renderCard, renderPanel, renderSettings } from '../src/view.js';
import { all, fakeDocument, text } from './fakes.js';

const finding = (message, more) => ({ id: message, message, matchedText: 'in fact', replacements: [], fixable: true, ...more });
const state = (kind, detail) => ({ kind, language: 'en', detail: { skipped: [], failedRules: [], noteRulesOff: false, ...detail } });
const none = { onJump() {}, onCheckNow() {}, onGeneral() {}, onLanguage() {}, onFix() {}, onRevert() {}, onIgnore() {}, onAllowWord() {}, onRule() {}, onGroup() {}, onFixAll() {}, onTab() {}, onLimit() {}, onDisallowWord() {}, onShowIgnored() {}, onOwn() {}, onRemoveOwn() {}, onExport() {}, onImport() {}, onList() {} };
const draw = (model, actions = none, root = fakeDocument().createElement('div')) => {
  renderPanel(root, { title: 'My note', state: state('done'), languageChoice: 'auto', notices: [], notice: '', waiting: false, undoTitle: null, off: [], ltOff: false, ...model, groups: (model.groups ?? []).map((g) => ({ state: 'recommended', ...g })) }, actions);
  return root;
};
const LANGUAGE = 'Language | Automatic | English | German';
const BUTTONS = `${LANGUAGE} | Check this note | Turn checking off | Revert last change | Settings`;
/** The buttons of a group for its three states. */
const STATES = 'off | recommended | all';
const press = (root, label) => all(root).find((e) => e.tagName === 'BUTTON' && e.textContent === label).click();

test('shows the note, its language, the number of findings, and each group with its findings', () => {
  const root = draw({ groups: [
    { id: 'wordy', title: 'Wordy phrases', findings: [finding('First.'), finding('Second.')] },
    { id: 'weak', title: 'Weak and vague words', findings: [finding('Third.')] },
  ] });
  assert.equal(text(root), `My note | English: 3 findings | ${BUTTONS} | Wordy phrases (2) | ${STATES} | First. | Go to line | … | Second. | Go to line | … | Weak and vague words (1) | ${STATES} | Third. | Go to line | …`);
});

test('a finding shows the words around it, with its own text in bold', () => {
  const root = draw({ groups: [{ id: 'a', title: 'A', findings: [finding('F.', { around: ['We met ', ' <b>finish</b>…'] }), finding('G.', { around: ['', ''] })] }] });
  assert.ok(text(root).endsWith('| F. | We met  | in fact |  <b>finish</b>… | Go to line | … | G. | Go to line | …'), text(root));
  assert.deepEqual(all(root).filter((e) => e.tagName === 'B').map((e) => e.textContent), ['in fact']);
});

test('shows each state', () => {
  assert.equal(text(draw({ title: '', state: undefined })), 'Open a note to check it. | Settings');
  assert.equal(text(draw({ state: state('checking') })), `My note | English: checking | ${BUTTONS}`);
  assert.equal(text(draw({ state: state('error', { error: 'No answer.' }) })), `No answer. | My note | ${BUTTONS}`);
  assert.equal(text(draw({ state: state('off') })), `My note | Off | ${LANGUAGE} | Check this note | Turn checking on | Revert last change | Settings`);
  for (const kind of ['off', 'done']) assert.equal(all(draw({ state: state(kind) })).find((e) => e.textContent === 'Check this note').disabled, kind === 'off');
  assert.equal(text(draw({ groups: [{ id: 'a', title: 'A', findings: [finding('F.')] }] })), `My note | English: 1 finding | ${BUTTONS} | A (1) | ${STATES} | F. | Go to line | …`);
  assert.equal(text(draw({})), `My note | English: 0 findings | ${BUTTONS}`);
});

test('asks for the language of an undecided note', () => {
  const ask = 'Which language does this note have? Until you choose one, only the rules for all languages check it.';
  const undecided = (kind) => ({ state: { ...state(kind), language: null } });
  assert.equal(text(draw(undecided('checking'))), `My note | Checking | ${BUTTONS}`);
  assert.equal(text(draw(undecided('done'))), `My note | Undecided language: 0 findings | ${ask} | ${BUTTONS}`);
  assert.equal(text(draw(undecided('off'))), `My note | Off | ${LANGUAGE} | Check this note | Turn checking on | Revert last change | Settings`);
});

test('asks for no language while the note has no text', () => {
  assert.equal(text(draw({ state: { ...state('done', { empty: true }), language: null } })), `My note | Undecided language: 0 findings | ${BUTTONS}`);
});

test('the language of the note is a list with the choice of the user, and a redraw keeps its focus', () => {
  const chosen = [];
  const actions = { ...none, onLanguage: (language) => chosen.push(language) };
  const root = draw({ languageChoice: 'de' }, actions);
  const select = () => all(root).find((e) => e.tagName === 'SELECT');
  assert.deepEqual([select().value, select().parent.tagName, select().parent.textContent, select().children.map((o) => o.value)], ['de', 'LABEL', 'Language', ['auto', 'en', 'de']]);
  select().focus();
  for (const value of ['en', 'auto']) {
    select().value = value;
    select().listeners.change();
  }
  assert.deepEqual(chosen, ['en', 'auto']);
  const before = select();
  draw({}, actions, root);
  assert.notEqual(select(), before);
  assert.equal(root.getRootNode().activeElement, select());
});

test('shows the notices about the settings, also without a note', () => {
  const notices = ['First notice.', 'Second notice.'];
  assert.equal(text(draw({ notices })), `First notice. | Second notice. | My note | English: 0 findings | ${BUTTONS}`);
  assert.equal(text(draw({ notices, state: undefined })), 'First notice. | Second notice. | Open a note to check it. | Settings');
});

test('names the lines that are not checked and the rules that failed', () => {
  const jumps = [];
  const root = draw({ state: state('done', { skipped: ['title', 'l7'], failedRules: ['en.a', 'en.b'] }) }, { ...none, onJump: ({ lineId }) => jumps.push(lineId) });
  assert.equal(text(root), `My note | English: 0 findings | ${BUTTONS} | Not checked, because the line has more than 5,000 characters or got no answer: | Go to unchecked line 1 | Go to unchecked line 2`
    + ' | These rules failed. They stay off until "Check this note": en.a, en.b');
  press(root, 'Go to unchecked line 1');
  press(root, 'Go to unchecked line 2');
  assert.deepEqual(jumps, [null, 'l7']);
});

test('says that the rules for the whole note are off', () => {
  assert.equal(text(draw({ state: state('done', { noteRulesOff: true }) })), `My note | English: 0 findings | ${BUTTONS}`
    + ' | The rules for the whole note got no answer. They stay off until "Check this note".');
});

test('each button calls its action', () => {
  const calls = [];
  const actions = Object.fromEntries(Object.keys(none).map((name) => [name, (value) => calls.push([name, value])]));
  const f = finding('F.');
  const root = draw({ groups: [{ id: 'a', title: 'A', findings: [f] }] }, actions);
  press(root, 'Go to line');
  press(root, 'Check this note');
  press(root, 'Turn checking off');
  press(draw({ state: state('off') }, actions), 'Turn checking on');
  assert.deepEqual(calls, [['onJump', f], ['onCheckNow', undefined], ['onGeneral', { checking: false }], ['onGeneral', { checking: true }]]);
});

test('a redraw keeps the focus on the same button, also if it moved or has another text', () => {
  const [first, second] = [finding('First.'), finding('Second.')];
  const group = (...findings) => ({ groups: [{ id: 'a', title: 'A', findings }] });
  const focus = (root) => root.getRootNode().activeElement;
  const root = draw(group(second));
  const before = all(root).find((e) => e.textContent === 'Go to line');
  before.focus();
  draw(group(first, second), none, root);
  assert.equal(focus(root), before);
  assert.equal(focus(root), all(root).filter((e) => e.textContent === 'Go to line')[1]);
  draw(group(first), none, root);
  assert.equal(focus(root).textContent, '…', 'the control beside it');
  all(root).find((e) => e.textContent === 'Turn checking off').focus();
  draw({ state: state('off') }, none, root);
  assert.equal(focus(root).textContent, 'Turn checking on');
});

test('a press after another key counts, also on the same button and at once', () => {
  let checks = 0;
  const check = all(draw({}, { ...none, onCheckNow: () => checks++ })).find((e) => e.textContent === 'Check this note');
  check.click(0, 1000);
  check.click(0, 1100);
  assert.equal(checks, 1);
  for (const key of ['Enter', ' ']) check.listeners.keydown({ key });
  check.click(0, 1200);
  assert.equal(checks, 1, 'the key that presses the button is no other key');
  check.listeners.keydown({ key: 'Tab' });
  check.click(0, 1300);
  assert.equal(checks, 2);
});

test('two presses of Enter on "Replace" make one fix, and the focus never goes to another button that changes a text', () => {
  const calls = [];
  const actions = { ...none, onFix: (f) => calls.push(['fix', f]), onJump: (f) => calls.push(['jump', f]) };
  // After a fix, the next finding can stand at the same place, and so have the same ID.
  const [first, next] = ['First.', 'Next.'].map((message) => finding(message, { id: 'same', ruleId: 'en.a', recordId: 'n1', replacements: ['x'], shortMessage: 'first' }));
  const model = (...findings) => ({ groups: [{ id: 'a', title: 'A', findings }] });
  const focus = (root) => root.getRootNode().activeElement;
  const start = () => {
    const root = draw(model(first, next), actions);
    all(root).find((e) => e.textContent === 'Replace with "x"').focus();
    return root;
  };
  const root = start();
  focus(root).click(0, 1000);
  // A key that stays down repeats the click before the redraw too.
  focus(root).click(0, 1100);
  draw(model(next), actions, root);
  assert.equal(focus(root).textContent, 'Go to line');
  focus(root).click(0, 1500);
  assert.deepEqual(calls, [['fix', first]]);
  focus(root).click(0, 2100);
  assert.deepEqual(calls, [['fix', first], ['jump', next]]);
  // The buttons for several findings: those that stay are other findings.
  const all3 = start();
  all(all3).find((e) => e.textContent === 'Fix all 2').focus();
  draw(model(next, finding('Third.', { ruleId: 'en.a', recordId: 'n1', replacements: ['x'] })), actions, all3);
  assert.ok(!/^(Fix|Replace|Delete|Revert)/.test(focus(all3).textContent), focus(all3).textContent);
});

test('puts texts of notes and sources into the page as text, never as HTML', () => {
  const html = '<img src=x onerror=alert(1)>';
  // The fake document throws if code uses a member that reads HTML.
  const root = draw({ title: html, groups: [{ id: 'g', title: html, findings: [finding(html)] }] });
  assert.equal(text(root), `${html} | English: 1 finding | ${BUTTONS} | ${html} (1) | ${STATES} | ${html} | Go to line | …`);
  assert.deepEqual(new Set(all(root).map((e) => e.tagName)), new Set(['DIV', 'H2', 'P', 'LABEL', 'SELECT', 'OPTION', 'BUTTON', 'SECTION', 'H3', 'UL', 'LI']));
});

test('a second call replaces what the first one drew', () => {
  const root = draw({ groups: [{ id: 'a', title: 'A', findings: [finding('F.')] }] });
  draw({ title: 'Other' }, none, root);
  assert.equal(text(root), `Other | English: 0 findings | ${BUTTONS}`);
});

const QUIET = 'Ignore here | Always allow this word | Turn off this rule';
const FIX = { replacements: ['<i>so</i>', ''] };
const drawCard = (f, onFix = () => {}, actions = none) => {
  const root = fakeDocument().createElement('div');
  renderCard(root, f, { ...actions, onFix });
  return root;
};

test('the card shows the message as text and a button for each replacement', () => {
  assert.equal(text(drawCard(finding('A <b>message</b>.'))), `A <b>message</b>. | ${QUIET}`);
  const fixes = [];
  const f = finding('A <b>message</b>.', FIX);
  const root = drawCard(f, (...args) => fixes.push(args));
  assert.equal(text(root), 'A <b>message</b>. | Replace with "<i>so</i>" | Delete "in fact" | ' + QUIET);
  press(root, 'Replace with "<i>so</i>"');
  press(root, 'Delete "in fact"');
  assert.deepEqual(fixes, [[f, '<i>so</i>'], [f, '']]);
});

test('the panel shows the same buttons at a finding, but none for a title or a match across segments', () => {
  const fixes = [];
  const [f, title] = [finding('First.', FIX), finding('Second.', { ...FIX, fixable: false })];
  const root = draw({ groups: [{ id: 'a', title: 'A', findings: [f, title] }] }, { ...none, onFix: (...args) => fixes.push(args) });
  assert.equal(text(root), `My note | English: 2 findings | ${BUTTONS} | A (2) | ${STATES} | First. | Replace with "<i>so</i>" | Delete "in fact" | Go to line | … | Second. | Go to line | …`);
  press(root, 'Delete "in fact"');
  assert.deepEqual(fixes, [[f, '']]);
  assert.equal(text(drawCard(title)), `Second. | ${QUIET}`);
});

test('the second click of a double-click does nothing, because another button can stand there now', () => {
  const fixes = [];
  const f = finding('First.', FIX);
  for (const root of [draw({ groups: [{ id: 'a', title: 'A', findings: [f] }] }, { ...none, onFix: (...args) => fixes.push(args) }), drawCard(f, (...args) => fixes.push(args))]) {
    all(root).find((e) => e.textContent === 'Delete "in fact"').click(2);
  }
  // Without the guard, a double-click on "off" would turn off the next group too.
  all(draw({ groups: [{ id: 'a', title: 'A', findings: [f] }] }, { ...none, onGroup: (...args) => fixes.push(args) })).find((e) => e.textContent === 'off').click(2);
  assert.deepEqual(fixes, []);
});

test('"Revert last change" names its note, and is off without one', () => {
  const calls = [];
  const actions = { ...none, onRevert: () => calls.push('revert') };
  const button = (model) => all(draw(model, actions)).find((e) => e.textContent.startsWith('Revert last change'));
  assert.equal(button({}).disabled, true);
  const on = button({ undoTitle: 'Other note' });
  assert.deepEqual([on.textContent, on.disabled], ['Revert last change in "Other note"', false]);
  on.click();
  assert.deepEqual(calls, ['revert']);
});

test('shows the counts of the last action, and meanwhile that it waits', () => {
  assert.equal(text(draw({ notice: '1 fix applied.' })), `1 fix applied. | My note | English: 0 findings | ${BUTTONS}`);
  assert.equal(text(draw({ notice: '1 fix applied.', waiting: true })), `Waiting for a pause in typing. | My note | English: 0 findings | ${BUTTONS}`);
  assert.equal(text(draw({ notice: '1 fix applied.', state: undefined })), '1 fix applied. | Open a note to check it. | Settings');
});

test('one element at the top holds the message of an action and an error, and stays in both tabs, so a screen reader says each change', () => {
  const root = draw({});
  const [first] = root.children;
  assert.deepEqual([first.role, first.textContent], ['status', '']);
  const says = () => {
    assert.deepEqual([root.children[0] === first, all(root).filter((e) => e.role === 'status').length], [true, 1]);
    return first.textContent;
  };
  draw({ notice: '1 fix applied.', notices: ['A notice.'] }, none, root);
  assert.equal(says(), '1 fix applied.');
  draw({ notice: '1 fix applied.', state: state('error', { error: 'No answer.' }) }, none, root);
  assert.equal(says(), 'No answer. 1 fix applied.');
  drawSettings({ notice: '1 fix applied.' }, none, root);
  assert.equal(says(), '1 fix applied.');
  drawSettings({ waiting: true }, none, root);
  assert.equal(says(), 'Waiting for a pause in typing.');
  // The same text again is no news.
  Object.defineProperty(first, 'textContent', { get: () => 'Same.', set: () => assert.fail('written again') });
  draw({ notice: 'Same.', state: undefined }, none, root);
  assert.equal(says(), 'Same.');
});

test('"…" shows and hides the actions that quiet a finding, and a redraw keeps them open and the focus in them', () => {
  const calls = [];
  const actions = { ...none, onIgnore: (f) => calls.push(['ignore', f]), onAllowWord: (f) => calls.push(['allow', f]), onRule: (...args) => calls.push(['rule', ...args]) };
  const [first, second] = [finding('First.', { ruleId: 'en.a' }), finding('Second.', { ruleId: 'en.b' })];
  const model = { groups: [{ id: 'a', title: 'A', findings: [first, second] }] };
  const root = draw(model, actions);
  const more = () => all(root).filter((e) => e.textContent === '…')[1];
  assert.deepEqual([more().ariaExpanded, more().ariaLabel], ['false', 'More actions for "in fact"']);
  more().focus();
  more().click();
  const list = `A (2) | ${STATES} | First. | Go to line | … | Second. | Go to line | … | ${QUIET}`;
  assert.ok(text(root).endsWith(list));
  assert.deepEqual([more().ariaExpanded, root.getRootNode().activeElement === more()], ['true', true]);
  all(root).find((e) => e.textContent === 'Always allow this word').focus();
  draw(model, actions, root);
  assert.ok(text(root).endsWith(list));
  assert.equal(root.getRootNode().activeElement.textContent, 'Always allow this word');
  for (const label of QUIET.split(' | ')) press(root, label);
  assert.deepEqual(calls, [['ignore', second], ['allow', second], ['rule', 'en.b', false]]);
  more().click();
  assert.ok(text(root).endsWith('Second. | Go to line | …'));
});

test('the card has the same actions, and a finding on a whole sentence, section or note offers no "Always allow this word"', () => {
  const calls = [];
  const actions = { ...none, onIgnore: (f) => calls.push(['ignore', f]), onAllowWord: (f) => calls.push(['allow', f]), onRule: (...args) => calls.push(['rule', ...args]) };
  const f = finding('F.', { ruleId: 'en.a' });
  const root = drawCard(f, undefined, actions);
  for (const label of QUIET.split(' | ')) press(root, label);
  assert.deepEqual(calls, [['ignore', f], ['allow', f], ['rule', 'en.a', false]]);
  const whole = finding('This section is empty.', { shortMessage: 'whole' });
  assert.equal(text(drawCard(whole)), 'This section is empty. | Ignore here | Turn off this rule');
  const panel = draw({ groups: [{ id: 'a', title: 'A', findings: [whole] }] });
  press(panel, '…');
  assert.ok(text(panel).endsWith('This section is empty. | Go to line | … | Ignore here | Turn off this rule'));
});

test('a group has a button for each of its three states, and the present one is pressed', () => {
  const calls = [];
  const root = draw({ groups: [{ id: 'a', title: 'A', state: 'all', findings: [finding('F.')] }] }, { ...none, onGroup: (...args) => calls.push(args) });
  const box = all(root).find((e) => e.ariaLabel === 'Rules of the group A');
  assert.deepEqual([box.role, box.children.map((e) => [e.textContent, e.ariaPressed])], ['group', [['off', 'false'], ['recommended', 'false'], ['all', 'true']]]);
  for (const label of STATES.split(' | ')) press(root, label);
  assert.deepEqual(calls, [['a', 'off'], ['a', 'recommended'], ['a', 'all']]);
});

test('"Turned off" is a closed list with each group and rule, which stays open in a redraw', () => {
  const calls = [];
  const actions = { ...none, onRule: (...args) => calls.push(args), onGroup: (...args) => calls.push(args) };
  const off = [{ id: 'cliche', title: 'Clichés and jargon', group: true }, { id: 'en.very', title: 'Weak and vague words: "very"', group: false }, { id: 'en.x', title: 'Clichés and jargon: "x"', group: false, groupOff: true }];
  const root = draw({ off }, actions);
  assert.equal(text(root), `My note | English: 0 findings | ${BUTTONS} | Turned off (3)`);
  press(root, 'Turned off (3)');
  const list = `Turned off (3) | Clichés and jargon | ${STATES} | Weak and vague words: "very" | Turn on | Clichés and jargon: "x" | Group is off`;
  assert.ok(text(root).endsWith(list));
  assert.equal(all(root).find((e) => e.textContent === 'off').ariaPressed, 'true');
  press(root, 'Group is off');
  press(root, 'Turn on');
  press(root, 'recommended');
  assert.deepEqual(calls, [['en.very', true], ['cliche', 'recommended']]);
  all(root).find((e) => e.textContent === 'Turn on').focus();
  draw({ off }, actions, root);
  assert.ok(text(root).endsWith(list));
  assert.equal(root.getRootNode().activeElement.textContent, 'Turn on');
  draw({ off: [] }, actions, root);
  assert.equal(text(root), `My note | English: 0 findings | ${BUTTONS}`);
});

/** Findings of a rule, each on this text with this one replacement, which a bulk action may take. */
const same = (count, ruleId, matchedText, value, more) => Array.from({ length: count }, (_, i) => finding(`${ruleId} ${i}`, { recordId: 'n1', ruleId, matchedText, replacements: [value], shortMessage: 'first', ...more }));
const labels = (root, pattern) => all(root).filter((e) => e.tagName === 'BUTTON' && pattern.test(e.textContent)).map((e) => e.textContent);
const BULK = /^(Fix all|Replace \d|Delete \d)/;

test('CUJ 2: one button fixes all findings of a rule, at its first finding, and one those of the group', () => {
  const calls = [];
  const advice = finding('Advice.', { ruleId: 'en.utilize' });
  const choice = finding('Choice.', { ruleId: 'en.choice', replacements: ['a', 'b'] });
  const left = finding('Left.', { ruleId: 'en.choice', replacements: ['stopping'] });
  const [utilize, very] = [same(12, 'en.utilize', 'utilize', 'use'), same(2, 'en.very', 'very', '')];
  const findings = [utilize[0], very[0], ...utilize.slice(1), very[1], choice, left, advice];
  const root = draw({ groups: [{ id: 'a', title: 'A', findings }] }, { ...none, onFixAll: (picks) => calls.push(picks) });
  assert.deepEqual(labels(root, BULK), ['Fix all 14', 'Replace 12 x "utilize" with "use"', 'Delete 2 x "very"']);
  const items = all(root).filter((e) => e.tagName === 'LI');
  assert.deepEqual([labels(items[0], BULK), labels(items[1], BULK), labels(items[2], BULK)], [['Replace 12 x "utilize" with "use"'], ['Delete 2 x "very"'], []]);
  for (const label of labels(root, BULK)) press(root, label);
  const picks = (list) => list.map((f) => ({ finding: f, replacement: f.shortMessage === 'first' ? f.replacements[0] : null }));
  // The writer counts the others as skipped, also the one whose rule had a second text that did not fit.
  assert.deepEqual(calls, [picks(findings), picks([...utilize, advice]), picks(very)]);
  all(root).find((e) => e.textContent === 'Fix all 14').click(2);
  assert.equal(calls.length, 3, 'the second click of a double-click');
});

test('a bulk action takes the first of several replacements if the others only follow from it', () => {
  const calls = [];
  const findings = same(2, 'en.a', 'in regards to', 'in regard to', { replacements: ['in regard to', 'about'], shortMessage: 'first' });
  const root = draw({ groups: [{ id: 'a', title: 'A', findings }] }, { ...none, onFixAll: (picks) => calls.push(picks) });
  assert.deepEqual(labels(root, BULK), ['Fix all 2', 'Replace 2 x "in regards to" with "in regard to"']);
  press(root, 'Fix all 2');
  assert.deepEqual(calls, [findings.map((f) => ({ finding: f, replacement: 'in regard to' }))]);
  assert.equal(labels(root, /^Replace with "about"$/).length, 2);
});

test('a button for a rule names each text that it changes, but not its other forms with a capital', () => {
  const able = [...same(1, 'en.able', 'is able to', 'can'), ...same(1, 'en.able', 'Is able to', 'Can'), ...same(1, 'en.able', 'are able to', 'can')];
  const root = draw({ groups: [{ id: 'a', title: 'A', findings: able }] });
  assert.deepEqual(labels(root, BULK), ['Fix all 3', 'Replace 3 x "is able to" or "are able to" with "can"']);
});

test('no button for all without two findings that have exactly one safe replacement', () => {
  const findings = [...same(1, 'en.a', 'x', 'y'), ...same(2, 'en.a', 'x', 'y', { fixable: false }), finding('F.', { ruleId: 'en.a', replacements: ['y', 'z'] })];
  assert.deepEqual(labels(draw({ groups: [{ id: 'a', title: 'A', findings }] }), BULK), []);
});

test('a group shows 100 findings and a button for 100 more, and "Fix all" includes all of them', () => {
  const calls = [];
  const actions = { ...none, onFixAll: (picks) => calls.push(picks.length) };
  const model = (count, recordId = 'n1') => ({ groups: [{ id: 'a', title: 'A', findings: same(count, 'en.a', 'x', 'y', { recordId }) }] });
  const root = draw(model(100), actions);
  const items = () => all(root).filter((e) => e.tagName === 'LI').length;
  const more = () => labels(root, /^Show/);
  assert.deepEqual([items(), more()], [100, []]);
  draw(model(101), actions, root);
  assert.deepEqual([items(), more()], [100, ['Show 1 more']]);
  assert.ok(text(root).includes('A (101)'));
  press(root, 'Fix all 101');
  press(root, 'Replace 101 x "x" with "y"');
  assert.deepEqual(calls, [101, 101]);
  draw(model(250), actions, root);
  all(root).find((e) => e.textContent === 'Show 100 more').focus();
  press(root, 'Show 100 more');
  assert.deepEqual([items(), more()], [200, ['Show 50 more']]);
  assert.equal(root.getRootNode().activeElement.textContent, 'Show 50 more');
  // A redraw keeps it, but another note starts with 100.
  draw(model(250), actions, root);
  assert.deepEqual([items(), more()], [200, ['Show 50 more']]);
  assert.equal(root.getRootNode().activeElement.textContent, 'Show 50 more');
  draw(model(250, 'n2'), actions, root);
  assert.equal(items(), 100);
  draw(model(250), actions, root);
  const last = all(root).find((e) => e.textContent === 'Show 50 more');
  last.focus();
  last.click(0, 1000);
  assert.deepEqual([items(), more()], [250, []]);
  // The button is gone, so the focus goes to the first new finding, but not to a button that changes the text, because the key can still be down.
  assert.ok(root.getRootNode().activeElement === all(root).filter((e) => e.tagName === 'LI')[200].children.find((e) => e.textContent === 'Go to line'));
});

test('a redraw keeps the elements of a group that did not change, and does not move them', () => {
  const [a, b] = [same(3, 'en.a', 'x', 'y'), same(2, 'en.b', 'x', 'y')];
  const model = (more, first = a) => ({ groups: [{ id: 'a', title: 'A', findings: [...first], ...more }, { id: 'b', title: 'B', findings: [...b] }] });
  const root = draw(model());
  const sections = () => all(root).filter((e) => e.tagName === 'SECTION').slice(0, 2);
  const [first, second] = sections();
  const moved = [];
  const { insertBefore } = root;
  root.insertBefore = (node, next) => { moved.push(node); insertBefore(node, next); };
  // Another state of the note, and more or fewer elements above the groups.
  for (const more of [{ state: state('checking') }, { notice: '1 fix applied.' }, {}]) {
    draw({ ...model(), ...more }, none, root);
    assert.ok(sections()[0] === first && sections()[1] === second && !moved.includes(first) && !moved.includes(second));
  }
  assert.ok(text(root).startsWith(`My note | English: 5 findings | ${LANGUAGE}`));
  // Each change of the group draws its heading again, and other actions draw all of it.
  let last = first.children[0];
  for (const [change, actions] of [[model({ title: 'New' })], [model({ title: 'New', state: 'all' })], [model({}, a.slice(1))], [model({}, [...a.slice(1), finding('Other.', { recordId: 'n1' })])], [model(), { ...none }]]) {
    draw(change, actions, root);
    assert.notEqual(sections()[0].children[0], last);
    last = sections()[0].children[0];
  }
  // The other group was drawn again only for the other actions.
  assert.notEqual(sections()[1], second);
  draw(model({ title: 'Renamed' }), none, root);
  const [, other] = sections();
  draw(model({ state: 'all' }), none, root);
  assert.equal(sections()[1], other);
  // A group that goes away and one that changes its place.
  draw({ groups: [{ id: 'b', title: 'B', findings: b }, { id: 'c', title: 'C', findings: a }] }, none, root);
  assert.deepEqual([sections()[0] === other, sections().map((e) => e.children[0].textContent)], [true, ['B (2)', 'C (3)']]);
});

test('a redraw between the press and the release of the mouse keeps each button outside the groups, so the click is not lost', () => {
  const model = { state: state('done', { skipped: ['l7'] }), undoTitle: '', off: [{ id: 'en.very', title: 'Weak and vague words: "very"', group: false }] };
  const root = draw(model);
  press(root, 'Turned off (1)');
  const controls = () => all(root).filter((e) => ['BUTTON', 'SELECT'].includes(e.tagName));
  const before = controls();
  draw({ ...structuredClone(model), state: state('checking', { skipped: ['l7'] }), notice: '1 fix applied.' }, none, root);
  assert.deepEqual(before.map((e) => e.textContent).slice(1), ['Check this note', 'Turn checking off', 'Revert last change in ""', 'Settings', 'Go to unchecked line 1', 'Turned off (1)', 'Turn on']);
  assert.deepEqual(controls().map((e, i) => e === before[i]), before.map(() => true));
});

test('a redraw of a group whose findings changed keeps the buttons of the others in their places, and makes each button with another action again', () => {
  const calls = [];
  const actions = { ...none, onFixAll: (picks) => calls.push(picks.map((p) => p.finding)) };
  const [a, b, c] = same(3, 'en.a', 'x', 'y');
  const model = (...findings) => ({ groups: [{ id: 'a', title: 'A', findings }] });
  const root = draw(model(a, b), actions);
  const find = (tag) => all(root).filter((e) => e.tagName === tag);
  const [section, list, [first, second]] = [find('SECTION')[0], find('UL')[0], find('LI')];
  find('BUTTON').find((e) => e.textContent === '…').click();
  const buttons = () => all(second).filter((e) => e.tagName === 'BUTTON');
  const kept = buttons();
  const stay = [root, section, list];
  const moved = [];
  for (const parent of [...stay, first, second]) {
    const { insertBefore } = parent;
    parent.insertBefore = (node, next) => { moved.push(node); insertBefore(node, next); };
  }
  draw(model(a, b, c), actions, root);
  assert.ok(find('SECTION')[0] === section && find('UL')[0] === list && find('LI')[0] === first && find('LI')[1] === second);
  assert.deepEqual(buttons().map((e, i) => e === kept[i]), kept.map(() => true));
  assert.ok(![section, list, first, second, ...kept].some((e) => moved.includes(e)));
  press(root, 'Fix all 3');
  press(root, 'Replace 3 x "x" with "y"');
  assert.deepEqual(calls, [[a, b, c], [a, b, c]]);
  // The button for the rule goes to the finding that is now the first one of its rule.
  draw(model(b, c), actions, root);
  assert.ok(find('LI')[0] === second && buttons()[0] === kept[0]);
  press(root, 'Replace 2 x "x" with "y"');
  assert.deepEqual(calls.at(-1), [b, c]);
});

test('a list that loses findings changes in one step, because each single removal costs time for each underline, but not under a press or the focus', () => {
  const [old, others] = [same(100, 'en.a', 'x', 'y'), same(60, 'en.b', 'x', 'y')];
  const model = (findings) => ({ groups: [{ id: 'a', title: 'A', findings }] });
  const change = (hold) => {
    const root = draw(model(old));
    const cards = () => all(root).filter((e) => e.tagName === 'LI');
    const [first] = cards();
    const button = first.children.find((e) => e.textContent === 'Go to line');
    hold(button);
    const list = all(root).find((e) => e.tagName === 'UL');
    const [removed, emptied] = [[], []];
    for (const card of cards()) {
      const { remove } = card;
      card.remove = () => { if (list.children.includes(card)) removed.push(card); remove(); };
    }
    const { replaceChildren } = list;
    // With arguments, a browser would take each card that stays out alone.
    list.replaceChildren = (...nodes) => { emptied.push(nodes.length); replaceChildren(...nodes); };
    // The first one stays, and the new ones push the last ones out of the list.
    draw(model([old[0], ...others, ...old.slice(1)]), none, root);
    assert.ok(cards()[0] === first && cards().length === 100 && !removed.includes(first));
    return [removed.length, emptied];
  };
  assert.deepEqual(change(() => {}), [0, [0]]);
  assert.deepEqual(change((button) => { button.pressed = true; }), [60, []]);
  assert.deepEqual(change((button) => button.focus()), [60, []]);
});

const rules = (count, id = 'en.a') => Array.from({ length: count }, (_, i) => ({ id: `${id}${i}`, title: `"${id} ${i}"`, on: true }));
const RULES = [
  { id: 'wordy', title: 'Wordy phrases', state: 'recommended', rules: [{ id: 'en.utilize', title: '"utilize/utilise"', on: true }, { id: 'en.in-order-to', title: '"in order to"', on: false }] },
  { id: 'sections', title: 'Empty sections', state: 'off', rules: [{ id: 'any.empty', title: 'This section is empty.', on: false }] },
];
const LIMITS = [{ name: 'commasEn', label: 'Commas in an English sentence', value: 4 }, { name: 'commasDe', label: 'Commas in a German sentence', value: 6 }];
const GENERAL = { undecided: 'ask', updateNotice: false, languageTool: 'auto', underline: '#1a73e8' };
const drawSettings = (model, actions = none, root = fakeDocument().createElement('div')) => {
  renderSettings(root, { notices: [], groups: RULES, limits: LIMITS, general: GENERAL, own: [], ownState: 'recommended', allowed: [], dismissed: [], imported: '', notice: '', waiting: false, failed: false, ...model }, actions);
  return root;
};
const focusOf = (root) => root.getRootNode().activeElement;
/** The field with this label. */
const field = (root, label) => all(root).find((e) => e.tagName === 'LABEL' && e.textContent === label).children[0];
const search = (root, words) => {
  field(root, 'Search the rules').value = words;
  field(root, 'Search the rules').listeners.input();
};
/** The names of the rules that the tab shows. */
const shownRules = (root) => all(root).filter((e) => e.tagName === 'LI').map((e) => e.children[0].textContent);

test('"Settings" and "Findings" change the tab, and the focus goes to the other button', () => {
  const calls = [];
  const actions = { ...none, onTab: (tab) => calls.push(tab) };
  for (const model of [{}, { state: undefined }]) {
    const root = draw(model, actions);
    all(root).find((e) => e.textContent === 'Settings').focus();
    press(root, 'Settings');
    drawSettings({}, actions, root);
    assert.equal(focusOf(root).textContent, 'Findings');
    assert.ok(!text(root).includes('My note') && !text(root).includes('Open a note'));
    press(root, 'Findings');
    draw(model, actions, root);
    assert.equal(focusOf(root).textContent, 'Settings');
    assert.ok(!text(root).includes('Search the rules'));
  }
  assert.deepEqual(calls, ['settings', 'findings', 'settings', 'findings']);
});

test('the settings show each group closed, with its number of rules, and a click shows and hides its rules', () => {
  const calls = [];
  const root = drawSettings({}, { ...none, onRule: (...args) => calls.push(args), onGroup: (...args) => calls.push(args) });
  assert.ok(text(root).startsWith(`Findings | Search the rules | Wordy phrases (2) | ${STATES} | Show rules | Empty sections (1) | ${STATES} | Show rules`));
  assert.deepEqual(shownRules(root), []);
  const open = all(root).find((e) => e.textContent === 'Show rules');
  assert.deepEqual([open.ariaExpanded, open.ariaLabel], ['false', 'Show rules: Wordy phrases']);
  open.focus();
  press(root, 'Show rules');
  assert.equal(focusOf(root).textContent, 'Hide rules');
  assert.equal(focusOf(root).ariaExpanded, 'true');
  assert.ok(text(root).includes('Hide rules | "utilize/utilise" | Turn off | "in order to" | Turn on | Empty sections (1)'));
  press(root, 'Turn off');
  press(root, 'Turn on');
  press(root, 'all');
  assert.deepEqual(calls, [['en.utilize', false], ['en.in-order-to', true], ['wordy', 'all']]);
  // A redraw keeps the group open.
  drawSettings({}, none, root);
  assert.equal(shownRules(root).length, 2);
  press(root, 'Hide rules');
  assert.deepEqual(shownRules(root), []);
  press(root, 'Show rules');
  all(root).filter((e) => e.textContent === 'Show rules')[0].click();
  assert.ok(text(root).includes('This section is empty. | Group is off'));
  assert.equal(all(root).find((e) => e.textContent === 'Group is off').disabled, true);
});

test('the search finds a rule by its words, in any case and order, also in a closed group', () => {
  const calls = [];
  const root = drawSettings({}, { ...none, onRule: (...args) => calls.push(args) });
  search(root, ' ORDER in ');
  assert.deepEqual(shownRules(root), ['Wordy phrases: "in order to"']);
  assert.ok(!text(root).includes('Wordy phrases (2)'));
  press(root, 'Turn on');
  assert.deepEqual(calls, [['en.in-order-to', true]]);
  search(root, 'section');
  assert.deepEqual(shownRules(root), ['Empty sections: This section is empty.']);
  search(root, 'section utilise');
  assert.ok(text(root).includes('Search the rules | No rule has these words.'));
  search(root, '');
  assert.ok(text(root).includes(`Wordy phrases (2) | ${STATES} | Show rules`));
});

test('a list shows 100 rules, and a button shows 100 more and gives the focus to the first new one when nothing is left', () => {
  const groups = [{ id: 'a', title: 'A', state: 'all', rules: rules(150) }, { id: 'b', title: 'B', state: 'all', rules: rules(100, 'en.b') }];
  const root = drawSettings({ groups });
  press(root, 'Show rules');
  press(root, 'Show rules');
  assert.deepEqual([shownRules(root).length, labels(root, /^Show \d/)], [200, ['Show 50 more']]);
  all(root).find((e) => e.textContent === 'Show 50 more').focus();
  press(root, 'Show 50 more');
  assert.deepEqual([shownRules(root).length, labels(root, /^Show \d/)], [250, []]);
  assert.equal(focusOf(root), all(root).filter((e) => e.tagName === 'LI')[100].children[1]);
  // The search has one list for all groups.
  search(root, 'en');
  assert.deepEqual([shownRules(root).length, labels(root, /^Show \d/)], [100, ['Show 100 more']]);
  press(root, 'Show 100 more');
  assert.deepEqual([shownRules(root).length, labels(root, /^Show \d/)], [200, ['Show 50 more']]);
  // Other words start with 100 again.
  search(root, 'en.');
  assert.equal(shownRules(root).length, 100);
});

test('the settings say that the list of rules is missing, and show the other settings', () => {
  const root = drawSettings({ groups: null, notices: ['A notice.'] });
  assert.ok(text(root).startsWith('Findings | A notice. | Search the rules | The list of rules is not here yet. | Limits'));
});

test('a limit is saved when the user leaves the field, and a value that is no whole number from 0 is not', () => {
  const calls = [];
  const root = drawSettings({}, { ...none, onLimit: (...args) => calls.push(args) });
  const input = field(root, 'Commas in an English sentence');
  assert.deepEqual([input.type, input.min, input.value], ['number', '0', '4']);
  for (const value of ['', '-1', '2.5', 'x']) {
    input.value = value;
    input.listeners.change();
    assert.equal(input.value, '4', value);
  }
  assert.deepEqual(calls, []);
  input.value = '2';
  input.listeners.change();
  assert.deepEqual(calls, [['commasEn', 2]]);
});

test('a list of terms has one field with commas, and an empty one is an empty list', () => {
  const calls = [];
  const root = drawSettings({ limits: [{ name: 'requiredTerms', label: 'Terms', value: ['tea', 'red tea'] }] }, { ...none, onLimit: (...args) => calls.push(args) });
  const input = field(root, 'Terms');
  assert.equal(input.value, 'tea, red tea');
  for (const value of [' milk,, green tea ,', '']) {
    input.value = value;
    input.listeners.change();
  }
  assert.deepEqual(calls, [['requiredTerms', ['milk', 'green tea']], ['requiredTerms', []]]);
});

test('a redraw of the settings keeps the field itself, so its focus, unsaved input and caret stay', () => {
  const root = drawSettings();
  const labelsOf = () => all(root).filter((e) => e.tagName === 'LABEL');
  const before = labelsOf();
  assert.equal(before.length, 13);
  const [query, first, second] = before.map((e) => e.children[0]);
  const moved = [];
  const { insertBefore } = root;
  root.insertBefore = (node, next) => { moved.push(node); insertBefore(node, next); };
  first.focus();
  first.value = '12';
  query.value = 'order';
  // The value of the store changed in both, and the user typed only in the first one.
  drawSettings({ notices: ['New.'], groups: null, limits: LIMITS.map((l) => ({ ...l, value: 9 })), allowed: ['x'], general: { ...GENERAL, undecided: 'de' } }, none, root);
  assert.ok(labelsOf().every((e, i) => e === before[i]) && !moved.some((e) => before.includes(e)));
  assert.deepEqual([focusOf(root) === first, first.value, second.value, query.value], [true, '12', '9', 'order']);
  assert.equal(field(root, 'Language for undecided notes').value, 'de');
  // Both stay when the user looks at the findings.
  draw({}, none, root);
  drawSettings({}, none, root);
  assert.deepEqual([field(root, 'Commas in an English sentence').value, shownRules(root)], ['12', ['Wordy phrases: "in order to"']]);
});

test('a redraw keeps a list that did not change, so a click that first saves a limit still hits its button', () => {
  const root = drawSettings({ allowed: ['x'], dismissed: ['n1:l1:en.a:y'] });
  press(root, 'Show rules');
  const buttons = () => all(root).filter((e) => e.tagName === 'BUTTON');
  const before = buttons();
  drawSettings({ allowed: ['x'], dismissed: ['n1:l1:en.a:y'], groups: structuredClone(RULES), limits: LIMITS.map((l) => ({ ...l, value: 9 })) }, none, root);
  assert.ok(before.length > 10 && buttons().every((e, i) => e === before[i]));
});

test('the language for undecided notes is a list with three choices', () => {
  const calls = [];
  const select = field(drawSettings({ general: { ...GENERAL, undecided: 'en' } }, { ...none, onGeneral: (change) => calls.push(change) }), 'Language for undecided notes');
  assert.deepEqual([select.value, select.children.map((o) => [o.value, o.textContent])], ['en', [['ask', 'Ask'], ['en', 'English'], ['de', 'German']]]);
  select.value = 'de';
  select.listeners.change();
  assert.deepEqual(calls, [{ undecided: 'de' }]);
});

test('the setting for the rules of LanguageTool has three choices in the settings, and the notice of the panel names the place', () => {
  const calls = [];
  const actions = { ...none, onGeneral: (change) => calls.push(change) };
  const LABEL = 'Rules that LanguageTool also reports';
  assert.doesNotMatch(text(draw({}, actions)), /LanguageTool/);
  const root = draw({ ltOff: true }, actions);
  assert.ok(text(root).includes(`${LABEL} are off, because LT is active. You can change this in the settings. | Settings`));
  assert.equal(all(root).filter((e) => e.tagName === 'SELECT').length, 1, 'only the language');
  const select = field(drawSettings({ general: { ...GENERAL, languageTool: 'off' } }, actions), LABEL);
  assert.equal(select.value, 'off');
  assert.deepEqual(select.children.map((o) => [o.value, o.textContent]), [['auto', 'Automatic'], ['on', 'Always on'], ['off', 'Always off']]);
  select.value = 'on';
  select.listeners.change();
  assert.deepEqual(calls, [{ languageTool: 'on' }]);
});

test('a rule that is off beside LanguageTool says so, and cannot be turned on alone', () => {
  const root = drawSettings({ groups: [{ ...RULES[0], rules: [{ id: 'en.a', title: '"a"', on: false, ltOff: true }] }] });
  search(root, 'a');
  const [button] = all(root).filter((e) => e.tagName === 'BUTTON' && e.textContent === 'Off beside LanguageTool');
  assert.equal(button.disabled, true);
});

test('the colour of the underlines is the colour field of the browser, and follows the store also in capital letters', () => {
  const calls = [];
  const root = drawSettings({ general: { ...GENERAL, underline: '#AA00AA' } }, { ...none, onGeneral: (change) => calls.push(change) });
  const input = field(root, 'Colour of the underlines');
  assert.deepEqual([input.type, input.value], ['color', '#aa00aa']);
  input.value = '#008000';
  input.listeners.change();
  assert.deepEqual(calls, [{ underline: '#008000' }]);
});

test('the update notice is off or on, and the text beside it says what the request holds', () => {
  const calls = [];
  const root = drawSettings({}, { ...none, onGeneral: (change) => calls.push(change) });
  const select = field(root, 'Look for a newer version at each start');
  assert.deepEqual([select.value, select.children.map((o) => [o.value, o.textContent])], ['off', [['off', 'Off'], ['on', 'On']]]);
  assert.ok(text(root).includes('asks GitHub') && text(root).includes('holds nothing from your notes or settings'));
  for (const value of ['on', 'off']) {
    select.value = value;
    select.listeners.change();
  }
  assert.deepEqual(calls, [{ updateNotice: true }, { updateNotice: false }]);
  assert.equal(field(drawSettings({ general: { ...GENERAL, updateNotice: true } }), 'Look for a newer version at each start').value, 'on');
});

test('each allowed word can go, the next one gets the focus, and the ignored findings can come back', () => {
  const calls = [];
  const actions = { ...none, onDisallowWord: (...args) => calls.push(args), onShowIgnored: (key) => calls.push(['ignored', key]) };
  const dismissed = ['n1:l1:en.a:in fact', 'n1:title:en.b:a: b'];
  const root = drawSettings({ allowed: ['in fact', '<b>very</b>'], dismissed }, actions);
  assert.ok(text(root).includes('Allowed words (2) | in fact | Remove | <b>very</b> | Remove | Ignored findings (2) | Show all ignored findings again | a: b | Show again | in fact | Show again | Export and import'), text(root));
  const remove = () => all(root).filter((e) => e.textContent === 'Remove');
  assert.equal(remove()[0].ariaLabel, 'Remove "in fact"');
  remove()[0].focus();
  remove()[0].click();
  drawSettings({ allowed: ['<b>very</b>'], dismissed }, actions, root);
  assert.equal(focusOf(root), remove()[0]);
  const one = all(root).find((e) => e.textContent === 'Show again');
  assert.equal(one.ariaLabel, 'Show "a: b" again');
  one.click();
  const again = () => all(root).find((e) => e.textContent === 'Show all ignored findings again');
  again().focus();
  again().click();
  assert.deepEqual(calls, [['in fact'], ['ignored', dismissed[1]], ['ignored', undefined]]);
  drawSettings({ allowed: ['<b>very</b>'], dismissed: Array.from({ length: 101 }, (_, i) => `n1:l1:en.a:text ${i}`) }, actions, root);
  assert.ok(text(root).includes('Ignored findings (101) | Show all ignored findings again | The newest 100: | text 100 | Show again | text 99 |') && !text(root).includes('| text 0 |'));
  drawSettings({ allowed: ['<b>very</b>'], dismissed: [] }, actions, root);
  assert.equal(again().disabled, true);
  // A button that is off cannot keep the focus, so the next one gets it.
  assert.equal(focusOf(root).textContent, 'Export settings');
});

const OWN = { id: 'own.a1b2c3d4', text: 'touch base', regex: false, fix: 'talk', message: '', language: 'any', off: false };
const HANGS = { id: 'own.zzzzzzzz', text: '(a+)+b', regex: true, fix: '', message: 'Bad.', language: 'de', off: true };
const FORM = ['Kind of pattern', 'Phrase or expression', 'Replacement', 'Message', 'Language of the pattern'];
const form = (root) => FORM.map((label) => field(root, label).value);
const fill = (root, values) => values.forEach((value, i) => { field(root, FORM[i]).value = value; });

test('the form adds a phrase or an expression, and is empty again', () => {
  const calls = [];
  const root = drawSettings({}, { ...none, onOwn: (...args) => calls.push(args) });
  assert.deepEqual(form(root), ['phrase', '', '', '', 'any']);
  assert.deepEqual([0, 4].map((i) => field(root, FORM[i]).children.map((o) => o.textContent)), [['Phrase', 'Regular expression'], ['All languages', 'English', 'German']]);
  fill(root, ['phrase', 'touch base', 'talk', '', 'any']);
  press(root, 'Add');
  assert.deepEqual([calls.pop(), form(root)], [[{ id: '', text: 'touch base', regex: false, fix: 'talk', message: '', language: 'any', off: false }], ['phrase', '', '', '', 'any']]);
  fill(root, ['regex', '(b)ar', '$1ee', 'No bars.', 'de']);
  press(root, 'Add');
  assert.deepEqual(calls.pop(), [{ id: '', text: '(b)ar', regex: true, fix: '$1ee', message: 'No bars.', language: 'de', off: false }]);
});

test('the form refuses a pattern that the engine cannot use, says why, and keeps the text', () => {
  const calls = [];
  const root = drawSettings({}, { ...none, onOwn: (own) => calls.push(own.text) });
  for (const [kind, words, reason] of [['regex', '(abc', 'JavaScript cannot read this expression'], ['regex', '[^\\W]', '\\W inside brackets'], ['phrase', 'touch *', 'cannot stand alone'], ['phrase', '', 'Type a phrase']]) {
    fill(root, [kind, words, 'x', '', 'any']);
    const add = all(root).find((e) => e.textContent === 'Add');
    add.focus();
    add.click();
    const alert = all(root).find((e) => e.role === 'alert');
    assert.ok(alert.textContent.includes(reason), reason);
    assert.deepEqual([form(root), focusOf(root).textContent], [[kind, words, 'x', '', 'any'], 'Add']);
  }
  assert.deepEqual(calls, []);
  fill(root, ['phrase', ' ok ', '', '', 'any']);
  press(root, 'Add');
  assert.deepEqual(calls, ['ok']);
  assert.ok(!all(root).some((e) => e.role === 'alert'));
});

test('each own pattern can be turned off and on, edited and deleted', () => {
  const calls = [];
  const actions = Object.fromEntries(['onOwn', 'onRemoveOwn', 'onRule', 'onGroup'].map((name) => [name, (...args) => calls.push([name, ...args])]));
  const root = drawSettings({ own: [OWN, HANGS] }, { ...none, ...actions });
  assert.ok(text(root).includes(`My patterns (2) | ${STATES} | "touch base", replaced with "talk" | Turn off | Edit | Delete | "(a+)+b" | Turn on | Edit | Delete | Add a pattern`));
  press(root, 'Turn off');
  press(root, 'Turn on');
  const [, second] = all(root).filter((e) => e.textContent === 'Delete');
  assert.equal(second.ariaLabel, 'Delete "(a+)+b"');
  second.click();
  assert.deepEqual(calls.splice(0), [['onRule', OWN.id, false], ['onRule', HANGS.id, true], ['onRemoveOwn', HANGS.id]]);
  const edit = all(root).filter((e) => e.textContent === 'Edit')[1];
  edit.focus();
  edit.click();
  assert.ok(root.getRootNode().activeElement === field(root, 'Phrase or expression'), 'the form can stand far below the button');
  assert.deepEqual(form(root), ['regex', '(a+)+b', '', 'Bad.', 'de']);
  assert.ok(text(root).includes('Change "(a+)+b"') && !text(root).includes('Add'));
  field(root, 'Phrase or expression').value = 'a+b';
  press(root, 'Save');
  // An edited pattern is on again.
  assert.deepEqual(calls.splice(0), [['onOwn', { ...HANGS, text: 'a+b', off: false }]]);
  assert.deepEqual([form(root), text(root).includes('Add a pattern')], [['phrase', '', '', '', 'any'], true]);
  press(root, 'Edit');
  press(root, 'Cancel');
  assert.deepEqual([form(root), text(root).includes('Add a pattern'), calls], [['phrase', '', '', '', 'any'], true, []]);
});

test('a pattern that is deleted while the form changes it becomes a new one', () => {
  const calls = [];
  const actions = { ...none, onOwn: (own) => calls.push(own.id) };
  const root = drawSettings({ own: [OWN] }, actions);
  press(root, 'Edit');
  drawSettings({ own: [] }, actions, root);
  assert.equal(field(root, 'Phrase or expression').value, 'touch base');
  press(root, 'Add');
  assert.deepEqual(calls, ['']);
});

test('an own pattern goes into the page as text, and is not among the rules', () => {
  const root = drawSettings({ own: [{ ...OWN, text: '<b>x</b>' }], ownState: 'off' });
  assert.ok(text(root).includes('"<b>x</b>", replaced with "talk" | Group is off'));
  search(root, 'x');
  assert.ok(text(root).includes('No rule has these words.'));
});

test('the settings say what an export contains and what an import replaces, and give the text of the chosen file', async () => {
  const calls = [];
  const root = drawSettings({}, { ...none, onExport: () => calls.push('export'), onImport: (words) => calls.push(words) });
  assert.match(text(root), /Export and import \| [^|]*contains words from your notes[^|]*replaces all your settings[^|]*\| Export settings \| Import settings from a file$/);
  press(root, 'Export settings');
  const input = field(root, 'Import settings from a file');
  assert.equal(input.type, 'file');
  const choose = async (...files) => {
    Object.assign(input, { files, value: 'C:\\fakepath\\x.json' });
    await input.listeners.change();
    return [calls.pop(), input.value];
  };
  // The empty value lets the user choose the same file again.
  assert.deepEqual([calls.pop(), await choose({ size: 2, text: async () => '{}' })], ['export', ['{}', '']]);
  // A file that is gone or cannot be an export: the import refuses the empty text.
  assert.deepEqual(await choose({ size: 2, text: async () => { throw new Error('NotFoundError'); } }), ['', '']);
  assert.deepEqual(await choose({ size: 1e9, text: () => assert.fail('read') }), ['', '']);
  assert.deepEqual(await choose(), [undefined, 'C:\\fakepath\\x.json']);
});

test('the answer to an import stands beside it as text, and a redraw keeps the focus there', () => {
  const root = drawSettings();
  field(root, 'Import settings from a file').focus();
  // As in a browser: only the empty text can go into this field.
  let value = 'C:\\fakepath\\x.json';
  Object.defineProperty(field(root, 'Import settings from a file'), 'value', { get: () => value, set(next) { assert.equal(next, ''); value = next; } });
  for (let i = 0; i < 2; i++) drawSettings({}, none, root);
  drawSettings({ imported: 'In <b>x</b>: damaged.' }, none, root);
  assert.equal(all(root).find((e) => e.role === 'alert').textContent, 'In <b>x</b>: damaged.');
  assert.equal(focusOf(root), field(root, 'Import settings from a file'));
  drawSettings({}, none, root);
  assert.ok(!all(root).some((e) => e.role === 'alert'));
});
