import test from 'node:test';
import assert from 'node:assert/strict';
import { renderPanel } from '../src/view.js';
import { all, fakeDocument, text } from './fakes.js';

const finding = (message) => ({ message });
const draw = (model) => {
  const root = fakeDocument().createElement('div');
  renderPanel(root, { title: 'My note', state: { kind: 'done', language: 'en' }, groups: [], ...model });
  return root;
};

test('shows the note, its language, the number of findings, and each group with its findings', () => {
  const root = draw({ groups: [
    { id: 'wordy', title: 'Wordy phrases', findings: [finding('First.'), finding('Second.')] },
    { id: 'weak', title: 'Weak and vague words', findings: [finding('Third.')] },
  ] });
  assert.equal(text(root), 'My note | English: 3 findings | Wordy phrases (2) | First. | Second. | Weak and vague words (1) | Third.');
});

test('shows each state', () => {
  assert.equal(text(draw({ title: '', state: undefined })), 'Open a note to check it.');
  assert.equal(text(draw({ state: { kind: 'checking', language: 'en' } })), 'My note | English: checking');
  assert.equal(text(draw({ state: { kind: 'error', language: 'en', detail: { error: 'No answer.' } } })), 'My note | No answer.');
  assert.equal(text(draw({ groups: [{ id: 'a', title: 'A', findings: [finding('F.')] }] })), 'My note | English: 1 finding | A (1) | F.');
  assert.equal(text(draw({})), 'My note | English: 0 findings');
});

test('puts texts of notes and sources into the page as text, never as HTML', () => {
  const html = '<img src=x onerror=alert(1)>';
  // The fake document throws if code uses a member that reads HTML.
  const root = draw({ title: html, groups: [{ id: 'g', title: html, findings: [finding(html)] }] });
  assert.equal(text(root), `${html} | English: 1 finding | ${html} (1) | ${html}`);
  assert.deepEqual(new Set(all(root).map((e) => e.tagName)), new Set(['DIV', 'H2', 'P', 'SECTION', 'H3', 'UL', 'LI']));
});

test('a second call replaces what the first one drew', () => {
  const root = draw({ groups: [{ id: 'a', title: 'A', findings: [finding('F.')] }] });
  renderPanel(root, { title: 'Other', state: { kind: 'done', language: 'en' }, groups: [] });
  assert.equal(text(root), 'Other | English: 0 findings');
});
