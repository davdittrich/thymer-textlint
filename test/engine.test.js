import test from 'node:test';
import assert from 'node:assert/strict';
import { createEngine } from '../src/engine.js';

const groups = { wordy: 'Wordy phrases' };
/** The marked texts that one rule finds in one line. */
const find = (rule, text) => createEngine({ rules: [{ id: 'en.x', group: 'wordy', ...rule }], groups, language: 'en' })
  .lines([text])[0].map((m) => text.slice(m.offset, m.offset + m.length));

test('a word pattern gives a match in the form of a LanguageTool server', () => {
  const engine = createEngine({ rules: [{ id: 'en.in-order-to', group: 'wordy', pattern: ['in', 'order', 'to'] }], groups, language: 'en' });
  assert.deepEqual(engine.lines(['Plain text.', 'We go in order to win.', '']), [[], [{
    offset: 6, length: 11, message: 'Wordy phrases: consider another word for "in order to".', replacements: [],
    rule: { id: 'en.in-order-to', category: { id: 'wordy', name: 'Wordy phrases' } },
  }], []]);
});

test('a pattern fits in any case, with any spaces, more than once, and only whole words', () => {
  const rule = { pattern: ['in', 'order', 'to'] };
  assert.deepEqual(find(rule, 'IN  Order to go. In order to stay, in order tomorrow, reorder to.'), ['IN  Order to', 'In order to']);
  assert.deepEqual(find({ pattern: ['Trojan', 'horse'] }, 'A trojan horse.'), ['trojan horse']);
});

test('a match stays inside one sentence, and no pattern fits the mark of a link', () => {
  assert.deepEqual(find({ pattern: ['all', '.', 'of'] }, 'We saw all. Of course.'), []);
  assert.deepEqual(find({ pattern: ['a', 'seg'] }, 'a <seg/>'), []);
});

test('a position can list several words', () => {
  assert.deepEqual(find({ pattern: ['there', { word: ['is', 'are'] }] }, 'There are two, there is one, there was.'), ['There are', 'there is']);
});

test('a contraction fits with both apostrophes', () => {
  assert.deepEqual(find({ pattern: ['is', "n't"] }, "It isn't, it isn’t."), ["isn't", 'isn’t']);
});

test('the start of a sentence is a position, and a match does not mark it', () => {
  assert.deepEqual(find({ pattern: [{ word: [{ at: 'start' }] }, 'so'] }, 'So we go, so what. So be it.'), ['So', 'So']);
});

test('an exception that shares a word with the match gives no finding', () => {
  const rule = { pattern: ['many'], not: [['too', 'many']] };
  assert.deepEqual(find(rule, 'Too many, many, too many and many more.'), ['many', 'many']);
});

test('rules that need the same word all run', () => {
  const rules = [['order'], ['in', 'order', 'to'], ['order', 'to']].map((pattern, i) => ({ id: `en.${i}`, group: 'wordy', pattern }));
  assert.deepEqual(createEngine({ rules, groups, language: 'en' }).lines(['in order to'])[0].map((m) => m.rule.id).sort(), ['en.0', 'en.1', 'en.2']);
});

test('a rule that throws is reported once and not used again, and the other rules still run', () => {
  const failed = [];
  const works = { id: 'en.in-order-to', group: 'wordy', pattern: ['in', 'order', 'to'] };
  const engine = createEngine({ rules: [
    { id: 'en.unreadable', group: 'wordy', pattern: null },
    { id: 'en.throws', get group() { throw new Error('broken'); }, pattern: ['order'] },
    works,
  ], groups, language: 'en', onFail: (id) => failed.push(id) });
  assert.deepEqual(engine.lines(['In order to win.', 'In order to go.']).map((l) => l.map((m) => m.rule.id)), [['en.in-order-to'], ['en.in-order-to']]);
  assert.deepEqual(failed, ['en.unreadable', 'en.throws']);
});
