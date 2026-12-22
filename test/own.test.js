import test from 'node:test';
import assert from 'node:assert/strict';
import { refusal } from '../src/own.js';

const phrase = (text, language = 'any') => refusal({ text, regex: false, language });
const expression = (text) => refusal({ text, regex: true, language: 'any' });

test('a phrase, a phrase with * and an expression can be used', () => {
  for (const text of ['touch base', "don't", 'grün*', '*heit', 'well-*', ' and/or ', 'a, b', 'Größe']) assert.equal(phrase(text), '', text);
  for (const text of ['\\bfoo\\b', '(a+)+b', '[\\w-]+', '(?<=foo )bar', '\\W+']) assert.equal(expression(text), '', text);
});

test('a phrase that can never fit is refused, with the reason', () => {
  for (const text of ['', '  ']) assert.match(phrase(text), /^Type a phrase/);
  for (const text of ['*', 'touch *', '**', 'so, *.']) assert.match(phrase(text), /cannot stand alone/, text);
  for (const text of ['node.js', 'see src/a.js now', 'name@example.com', '*.example.com', '<seg/>']) assert.match(phrase(text), /addresses and paths/, text);
  assert.match(phrase('It works. Then go'), /end of a sentence/);
  // A dot after "bzw" ends an English sentence only, and an English pattern never runs in a German note.
  assert.deepEqual([phrase('bzw. Anna', 'de'), /end of a sentence/.test(phrase('bzw. Anna', 'en'))], ['', true]);
});

test('an expression that the engine cannot use is refused, with the reason', () => {
  for (const text of ['', '  ']) assert.match(expression(text), /^Type an expression/);
  for (const text of ['(abc', '*', '[z-a]', '\\-']) assert.match(expression(text), /^JavaScript cannot read this expression: \S/, text);
  assert.match(expression('[^\\W]'), /\\W inside brackets/);
});
