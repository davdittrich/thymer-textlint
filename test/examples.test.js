import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createEngine } from '../src/engine.js';

const built = (name) => JSON.parse(readFileSync(new URL(`../rules/built/${name}.json`, import.meta.url), 'utf8'));

test('each rule finds the examples of its sources, and nothing in their correct text', { timeout: 60_000 }, () => {
  const examples = built('examples');
  const rules = Object.fromEntries(['any', 'en', 'de'].flatMap((language) => built(language).map((rule) => [rule.id, { rule, language }])));
  assert.ok(Object.keys(examples).length);
  const wrong = Object.entries(examples).flatMap(([id, { bad, good }]) => {
    const { rule, language } = rules[id];
    const { lines, note } = createEngine({ rules: [rule], groups: {}, language: language === 'any' ? null : language });
    const found = (text) => (rule.scope === 'note' ? note([{ id: 'a', type: 'heading', level: 1, depth: 0, text, bold: [] }]).map(({ match }) => match) : lines([text])[0]);
    // The mark of a whole sentence is its first word, and that is also where the source reports it. An example of LanguageTool also has the end and the replacements.
    const right = ({ text, start, end, fixes }) => found(text).some(({ offset, length, replacements }) => (offset === start || (start === undefined && id.startsWith('lt.')))
      && (!id.startsWith('lt.') || ((end === undefined || offset + length === end) && (!fixes || (replacements.length && replacements.every(({ value }) => fixes.includes(value)))))));
    return [...bad.filter((example) => !right(example)), ...good.filter((text) => found(text).length).map((text) => ({ good: text }))].map((item) => ({ id, ...item }));
  });
  assert.deepEqual(wrong, []);
});

test('no replacement leads to a finding that restores the old text', { timeout: 60_000 }, () => {
  const examples = built('examples');
  for (const language of ['en', 'de']) {
    const rules = [...built(language), ...built('any')].filter((rule) => rule.on);
    const engine = createEngine({ rules, groups: {}, language });
    const texts = [...new Set(rules.flatMap(({ id }) => examples[id]?.bad ?? []).map(({ text }) => text)), ...(language === 'en' ? ['Write a todo.', 'Write a to-do.', 'Write two todos.', 'Write two to-dos.'] : [])];
    const changes = (/** @type {string[]} */ lines) => engine.lines(lines).map((matches, i) => matches.flatMap((m) => m.replacements.map(({ value }) => ({ id: m.rule.id, text: lines[i].slice(0, m.offset) + value + lines[i].slice(m.offset + m.length) }))));
    const first = changes(texts).flatMap((list, i) => list.map((change) => ({ ...change, old: texts[i] })));
    assert.ok(first.length > 1000);
    const second = changes(first.map(({ text }) => text));
    assert.deepEqual(first.flatMap(({ id, old }, i) => second[i].filter(({ text }) => text === old).map((back) => `${id} and ${back.id}: ${old}`)), []);
  }
});

test('no rule finds a mistake in its own replacement', { timeout: 60_000 }, () => {
  let count = 0;
  const wrong = ['en', 'de'].flatMap((language) => built(language).filter((rule) => rule.on && rule.pattern && rule.fix).flatMap((rule) => {
    const words = rule.pattern.map((p) => [p, p.word].flat().map((w) => w?.is?.[0] ?? w).filter((w) => typeof w === 'string'));
    if (words.some((list) => !list.length)) return []; // a place without a list of words
    // Each word of each place, beside the first words of the others.
    const texts = [...new Set(words.flatMap((list, i) => list.map((word) => `Xyz ${words.map(([first]) => first).with(i, word).join(' ')} xyz.`)))];
    const engine = createEngine({ rules: [rule], groups: {}, language });
    const changed = engine.lines(texts).flatMap((matches, i) => matches.flatMap((m) => m.replacements.map(({ value }) => texts[i].slice(0, m.offset) + value + texts[i].slice(m.offset + m.length))));
    count += changed.length;
    const again = engine.lines(changed);
    return changed.filter((_, i) => again[i].some((m) => m.replacements.length)).slice(0, 1).map((text) => `${rule.id}: ${text}`);
  }));
  assert.ok(count > 10_000, `${count} replacements`);
  assert.deepEqual(wrong, []);
});

test('no replacement of a word or a comma changes the meaning', () => {
  const found = (/** @type {'en' | 'de'} */ language, /** @type {string[]} */ texts) => createEngine({ rules: built(language).filter((rule) => rule.on), groups: {}, language }).lines(texts).map((matches) => matches.map((m) => m.replacements.map(({ value }) => value)));
  // A comma may stand before a full clause with "noch" (paragraph 73 of the German spelling rules).
  assert.deepEqual(found('de', ['Es erweitert weder die Rechte, noch vermindert es die Gefahr.', 'Sie hat weder angerufen, noch hat sie geschrieben.', 'Sie mag weder Regen, noch Schnee.', 'Das ist weder gut, noch für sie wichtig.']), [[], [], [['Regen']], [['gut']]]);
  assert.deepEqual(found('en', ['Take it incase it rains.', 'We nevertheless met.', 'They procure tools.']), [[], [['even so', 'still']], [['buy', 'get']]]);
});
