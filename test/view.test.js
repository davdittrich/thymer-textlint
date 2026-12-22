import test from 'node:test';
import assert from 'node:assert/strict';
import { renderCard, renderPanel } from '../src/view.js';
import { all, fakeDocument, text } from './fakes.js';

const finding = (message) => ({ message });
const state = (kind, detail) => ({ kind, language: 'en', detail: { skipped: [], failedRules: [], noteRulesOff: false, ...detail } });
const none = { onJump() {}, onCheckNow() {}, onGeneral() {}, onLanguage() {} };
const draw = (model, actions = none, root = fakeDocument().createElement('div')) => {
  renderPanel(root, { title: 'My note', state: state('done'), languageChoice: 'auto', notices: [], groups: [], ...model }, actions);
  return root;
};
const LANGUAGE = 'Automatic | English | German';
const BUTTONS = `${LANGUAGE} | Check this note | Turn checking off`;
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
  assert.equal(text(draw({ state: state('off') })), `My note | Off | ${LANGUAGE} | Check this note | Turn checking on`);
  assert.equal(text(draw({ groups: [{ id: 'a', title: 'A', findings: [finding('F.')] }] })), `My note | English: 1 finding | ${BUTTONS} | A (1) | F. | Go to line`);
  assert.equal(text(draw({})), `My note | English: 0 findings | ${BUTTONS}`);
});

test('asks for the language of an undecided note', () => {
  const ask = 'Which language does this note have? Until you choose one, only the rules for all languages check it.';
  const undecided = (kind) => ({ state: { ...state(kind), language: null } });
  assert.equal(text(draw(undecided('checking'))), `My note | Undecided language: checking | ${BUTTONS}`);
  assert.equal(text(draw(undecided('done'))), `My note | Undecided language: 0 findings | ${ask} | ${BUTTONS}`);
  assert.equal(text(draw(undecided('off'))), `My note | Off | ${LANGUAGE} | Check this note | Turn checking on`);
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

test('the card shows the message and each replacement as text', () => {
  const card = (more) => {
    const root = fakeDocument().createElement('div');
    renderCard(root, { ...finding('A <b>message</b>.'), matchedText: 'in fact', replacements: [], ...more });
    return text(root);
  };
  assert.equal(card(), 'A <b>message</b>.');
  assert.equal(card({ replacements: ['<i>so</i>', ''] }), 'A <b>message</b>. | Replace with "<i>so</i>" | Delete "in fact"');
});
