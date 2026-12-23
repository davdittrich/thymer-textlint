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
    const starts = (text) => (rule.scope === 'note' ? note([{ id: 'a', type: 'heading', level: 1, depth: 0, text, bold: [] }]).map(({ match }) => match.offset) : lines([text])[0].map((match) => match.offset));
    // The mark of a whole sentence is its first word, and that is also where the source reports it.
    return [...bad.filter(({ text, start }) => !starts(text).includes(start)), ...good.filter((text) => starts(text).length).map((text) => ({ good: text }))].map((item) => ({ id, ...item }));
  });
  assert.deepEqual(wrong, []);
});
