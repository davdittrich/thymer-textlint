import test from 'node:test';
import assert from 'node:assert/strict';
import { renderCard, renderPanel } from '../src/view.js';
import { all, fakeDocument, text } from './fakes.js';

const finding = (message, more) => ({ id: message, message, matchedText: 'in fact', replacements: [], fixable: true, ...more });
const state = (kind, detail) => ({ kind, language: 'en', detail: { skipped: [], failedRules: [], noteRulesOff: false, ...detail } });
const none = { onJump() {}, onCheckNow() {}, onGeneral() {}, onLanguage() {}, onFix() {}, onRevert() {}, onIgnore() {}, onAllowWord() {}, onRule() {}, onGroup() {}, onFixAll() {} };
const draw = (model, actions = none, root = fakeDocument().createElement('div')) => {
  renderPanel(root, { title: 'My note', state: state('done'), languageChoice: 'auto', notices: [], notice: '', waiting: false, undoTitle: null, off: [], ...model, groups: (model.groups ?? []).map((g) => ({ state: 'recommended', ...g })) }, actions);
  return root;
};
const LANGUAGE = 'Automatic | English | German';
const BUTTONS = `${LANGUAGE} | Check this note | Turn checking off | Revert last change`;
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

test('shows each state', () => {
  assert.equal(text(draw({ title: '', state: undefined })), 'Open a note to check it.');
  assert.equal(text(draw({ state: state('checking') })), `My note | English: checking | ${BUTTONS}`);
  assert.equal(text(draw({ state: state('error', { error: 'No answer.' }) })), `My note | No answer. | ${BUTTONS}`);
  assert.equal(text(draw({ state: state('off') })), `My note | Off | ${LANGUAGE} | Check this note | Turn checking on | Revert last change`);
  assert.equal(text(draw({ groups: [{ id: 'a', title: 'A', findings: [finding('F.')] }] })), `My note | English: 1 finding | ${BUTTONS} | A (1) | ${STATES} | F. | Go to line | …`);
  assert.equal(text(draw({})), `My note | English: 0 findings | ${BUTTONS}`);
});

test('asks for the language of an undecided note', () => {
  const ask = 'Which language does this note have? Until you choose one, only the rules for all languages check it.';
  const undecided = (kind) => ({ state: { ...state(kind), language: null } });
  assert.equal(text(draw(undecided('checking'))), `My note | Undecided language: checking | ${BUTTONS}`);
  assert.equal(text(draw(undecided('done'))), `My note | Undecided language: 0 findings | ${ask} | ${BUTTONS}`);
  assert.equal(text(draw(undecided('off'))), `My note | Off | ${LANGUAGE} | Check this note | Turn checking on | Revert last change`);
});

test('the language of the note is a list with the choice of the user, and a redraw keeps its focus', () => {
  const chosen = [];
  const actions = { ...none, onLanguage: (language) => chosen.push(language) };
  const root = draw({ languageChoice: 'de' }, actions);
  const select = () => all(root).find((e) => e.tagName === 'SELECT');
  assert.deepEqual([select().value, select().ariaLabel, select().children.map((o) => o.value)], ['de', 'Language of this note', ['auto', 'en', 'de']]);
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
  assert.equal(text(draw({ notices, state: undefined })), 'First notice. | Second notice. | Open a note to check it.');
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
  assert.notEqual(focus(root), before);
  assert.equal(focus(root), all(root).filter((e) => e.textContent === 'Go to line')[1]);
  draw(group(first), none, root);
  assert.equal(focus(root), null);
  all(root).find((e) => e.textContent === 'Turn checking off').focus();
  draw({ state: state('off') }, none, root);
  assert.equal(focus(root).textContent, 'Turn checking on');
});

test('puts texts of notes and sources into the page as text, never as HTML', () => {
  const html = '<img src=x onerror=alert(1)>';
  // The fake document throws if code uses a member that reads HTML.
  const root = draw({ title: html, groups: [{ id: 'g', title: html, findings: [finding(html)] }] });
  assert.equal(text(root), `${html} | English: 1 finding | ${BUTTONS} | ${html} (1) | ${STATES} | ${html} | Go to line | …`);
  assert.deepEqual(new Set(all(root).map((e) => e.tagName)), new Set(['DIV', 'H2', 'P', 'SELECT', 'OPTION', 'BUTTON', 'SECTION', 'H3', 'UL', 'LI']));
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
  assert.equal(text(draw({ notice: '1 fix applied.' })), `My note | English: 0 findings | 1 fix applied. | ${BUTTONS}`);
  assert.equal(text(draw({ notice: '1 fix applied.', waiting: true })), `My note | English: 0 findings | Waiting for a pause in typing. | ${BUTTONS}`);
  assert.equal(text(draw({ notice: '1 fix applied.', state: undefined })), '1 fix applied. | Open a note to check it.');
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

/** Findings of a rule, each on this text with this one replacement. */
const same = (count, ruleId, matchedText, value, more) => Array.from({ length: count }, (_, i) => finding(`${ruleId} ${i}`, { recordId: 'n1', ruleId, matchedText, replacements: [value], ...more }));
const labels = (root, pattern) => all(root).filter((e) => e.tagName === 'BUTTON' && pattern.test(e.textContent)).map((e) => e.textContent);
const BULK = /^(Fix all|Replace \d|Delete \d)/;

test('CUJ 2: one button fixes all findings of a rule, at its first finding, and one those of the group', () => {
  const calls = [];
  const advice = finding('Advice.', { ruleId: 'en.utilize' });
  const choice = finding('Choice.', { ruleId: 'en.choice', replacements: ['a', 'b'] });
  const [utilize, very] = [same(12, 'en.utilize', 'utilize', 'use'), same(2, 'en.very', 'very', '')];
  const findings = [utilize[0], very[0], ...utilize.slice(1), very[1], choice, advice];
  const root = draw({ groups: [{ id: 'a', title: 'A', findings }] }, { ...none, onFixAll: (picks) => calls.push(picks) });
  assert.deepEqual(labels(root, BULK), ['Fix all 14', 'Replace 12 x "utilize" with "use"', 'Delete 2 x "very"']);
  const items = all(root).filter((e) => e.tagName === 'LI');
  assert.deepEqual([labels(items[0], BULK), labels(items[1], BULK), labels(items[2], BULK)], [['Replace 12 x "utilize" with "use"'], ['Delete 2 x "very"'], []]);
  for (const label of labels(root, BULK)) press(root, label);
  const picks = (list) => list.map((f) => ({ finding: f, replacement: f.replacements.length === 1 ? f.replacements[0] : null }));
  // The writer counts the findings without exactly one replacement as skipped.
  assert.deepEqual(calls, [picks(findings), picks([...utilize, advice]), picks(very)]);
  all(root).find((e) => e.textContent === 'Fix all 14').click(2);
  assert.equal(calls.length, 3, 'the second click of a double-click');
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
  press(root, 'Show 50 more');
  assert.deepEqual([items(), more()], [250, []]);
  // The button is gone, so the focus goes to the first new finding.
  assert.ok(root.getRootNode().activeElement === all(root).filter((e) => e.tagName === 'LI')[200].children.find((e) => e.tagName === 'BUTTON'));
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
  // Each change of the group, and other actions, draw it again.
  let last = first;
  for (const [change, actions] of [[model({ title: 'New' })], [model({ title: 'New', state: 'all' })], [model({}, a.slice(1))], [model({}, [...a.slice(1), finding('Other.', { recordId: 'n1' })])], [model(), { ...none }]]) {
    draw(change, actions, root);
    assert.notEqual(sections()[0], last);
    [last] = sections();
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
