import test from 'node:test';
import assert from 'node:assert/strict';
import { renderCard, renderPanel } from '../src/view.js';
import { all, fakeDocument, text } from './fakes.js';

const finding = (message, more) => ({ id: message, message, matchedText: 'in fact', replacements: [], fixable: true, ...more });
const state = (kind, detail) => ({ kind, language: 'en', detail: { skipped: [], failedRules: [], noteRulesOff: false, ...detail } });
const none = { onJump() {}, onCheckNow() {}, onGeneral() {}, onLanguage() {}, onFix() {}, onRevert() {} };
const draw = (model, actions = none, root = fakeDocument().createElement('div')) => {
  renderPanel(root, { title: 'My note', state: state('done'), languageChoice: 'auto', notices: [], notice: '', waiting: false, undoTitle: null, groups: [], ...model }, actions);
  return root;
};
const LANGUAGE = 'Automatic | English | German';
const BUTTONS = `${LANGUAGE} | Check this note | Turn checking off | Revert last change`;
const press = (root, label) => all(root).find((e) => e.tagName === 'BUTTON' && e.textContent === label).click();

test('shows the note, its language, the number of findings, and each group with its findings', () => {
  const root = draw({ groups: [
    { id: 'wordy', title: 'Wordy phrases', findings: [finding('First.'), finding('Second.')] },
    { id: 'weak', title: 'Weak and vague words', findings: [finding('Third.')] },
  ] });
  assert.equal(text(root), `My note | English: 3 findings | ${BUTTONS} | Wordy phrases (2) | First. | Go to line | Second. | Go to line | Weak and vague words (1) | Third. | Go to line`);
});

test('shows each state', () => {
  assert.equal(text(draw({ title: '', state: undefined })), 'Open a note to check it.');
  assert.equal(text(draw({ state: state('checking') })), `My note | English: checking | ${BUTTONS}`);
  assert.equal(text(draw({ state: state('error', { error: 'No answer.' }) })), `My note | No answer. | ${BUTTONS}`);
  assert.equal(text(draw({ state: state('off') })), `My note | Off | ${LANGUAGE} | Check this note | Turn checking on | Revert last change`);
  assert.equal(text(draw({ groups: [{ id: 'a', title: 'A', findings: [finding('F.')] }] })), `My note | English: 1 finding | ${BUTTONS} | A (1) | F. | Go to line`);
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
  assert.equal(text(root), `${html} | English: 1 finding | ${BUTTONS} | ${html} (1) | ${html} | Go to line`);
  assert.deepEqual(new Set(all(root).map((e) => e.tagName)), new Set(['DIV', 'H2', 'P', 'SELECT', 'OPTION', 'BUTTON', 'SECTION', 'H3', 'UL', 'LI']));
});

test('a second call replaces what the first one drew', () => {
  const root = draw({ groups: [{ id: 'a', title: 'A', findings: [finding('F.')] }] });
  draw({ title: 'Other' }, none, root);
  assert.equal(text(root), `Other | English: 0 findings | ${BUTTONS}`);
});

const FIX = { replacements: ['<i>so</i>', ''] };
const drawCard = (f, onFix = () => {}) => {
  const root = fakeDocument().createElement('div');
  renderCard(root, f, { onFix });
  return root;
};

test('the card shows the message as text and a button for each replacement', () => {
  assert.equal(text(drawCard(finding('A <b>message</b>.'))), 'A <b>message</b>.');
  const fixes = [];
  const f = finding('A <b>message</b>.', FIX);
  const root = drawCard(f, (...args) => fixes.push(args));
  assert.equal(text(root), 'A <b>message</b>. | Replace with "<i>so</i>" | Delete "in fact"');
  press(root, 'Replace with "<i>so</i>"');
  press(root, 'Delete "in fact"');
  assert.deepEqual(fixes, [[f, '<i>so</i>'], [f, '']]);
});

test('the panel shows the same buttons at a finding, but none for a title or a match across segments', () => {
  const fixes = [];
  const [f, title] = [finding('First.', FIX), finding('Second.', { ...FIX, fixable: false })];
  const root = draw({ groups: [{ id: 'a', title: 'A', findings: [f, title] }] }, { ...none, onFix: (...args) => fixes.push(args) });
  assert.equal(text(root), `My note | English: 2 findings | ${BUTTONS} | A (2) | First. | Replace with "<i>so</i>" | Delete "in fact" | Go to line | Second. | Go to line`);
  press(root, 'Delete "in fact"');
  assert.deepEqual(fixes, [[f, '']]);
  assert.equal(text(drawCard(title)), 'Second.');
});

test('the second click of a double-click fixes nothing, because another button can stand there now', () => {
  const fixes = [];
  const f = finding('First.', FIX);
  for (const root of [draw({ groups: [{ id: 'a', title: 'A', findings: [f] }] }, { ...none, onFix: (...args) => fixes.push(args) }), drawCard(f, (...args) => fixes.push(args))]) {
    all(root).find((e) => e.textContent === 'Delete "in fact"').click(2);
  }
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
