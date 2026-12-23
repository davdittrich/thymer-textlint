import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SECRET = 'Zwurbelfink';

/** Runs the command on a folder with these files. */
function run(t, files) {
  const folder = mkdtempSync(join(tmpdir(), 'prose-report-'));
  t.after(() => rmSync(folder, { recursive: true }));
  for (const [name, text] of Object.entries(files)) text === null ? mkdirSync(join(folder, name)) : writeFileSync(join(folder, name), text);
  const { stdout, stderr, status } = spawnSync(process.execPath, [fileURLToPath(new URL('../rules/report.js', import.meta.url)), folder], { encoding: 'utf8' });
  return { status, out: stdout + stderr };
}

test('prints no text and no file name of a note, also not the text of a finding', (t) => {
  const { status, out } = run(t, {
    [`${SECRET}.txt`]: `The ${SECRET} ${SECRET} was seen (${SECRET} and we utilize it in order to win.\n\nThere is a plan.`,
    'de.txt': `Das ist ein ${SECRET} ${SECRET} und wir sind nicht da.`,
    [`${SECRET} folder.txt`]: null,
  });
  assert.equal(status, 0, out);
  // The findings hold the secret word, so the rules below prove that they were made.
  for (const id of ['any.repeated-word', 'any.unmatched-pair', 'en.utilize', 'en.in-order-to', 'en.there-is']) assert.match(out, new RegExp(`^${id.replaceAll('.', '\\.')} `, 'm'));
  assert.doesNotMatch(out, new RegExp(SECRET, 'i'));
});

const RULES = {
  any: [{ id: 'any.repeated-word', group: 'repeat', code: 'repeatedWord', scope: 'line', message: 'Twice.', from: ['a:illusion:x'], on: true }],
  en: [
    { id: 'en.utilize', group: 'wordy', pattern: ['utilize'], fix: ['use', 'apply', 'take', 'run'], from: ['a:list:utilize', 'b:list:utilize'], on: true },
    { id: 'en.really', group: 'weak', pattern: ['really'], fix: [''], from: ['b:list:really'], on: true },
    { id: 'en.eg', group: 'wordy', pattern: ['e', '.', 'g', '.'], fix: ['such as'], from: ['b:list:e.g.'], on: true },
    { id: 'en.very', group: 'weak', pattern: ['very'], from: ['b:list:very'], on: false },
  ],
  de: [],
};
const report = async (more) => (await import('../rules/report.js')).report({
  rules: RULES, coverage: { 'a:illusion:x': {}, 'a:list:utilize': {}, 'b:list:utilize': {}, 'b:list:really': {}, 'b:list:very': {}, 'b:list:e.g.': {}, 'c:list:y': {} },
  examples: {}, groups: { repeat: 'Repeated', wordy: 'Wordy', weak: 'Weak' }, notes: ['The'], correct: { en: [], de: [] }, ...more,
});

test('counts the findings per 100 lines with text, and those of a language only against its own lines', async () => {
  const out = await report({ notes: [
    'We utilize the the tool.\n\n  \nWe utilize it and it is very good.\nThis is it.\nAnd this is not it.',
    `Das ist nicht gut.\nDas ist auch auch nicht gut.\nUnd das ist es.\nWir sind hier.\n${'x'.repeat(5001)}`,
  ] });
  const lines = out.split('\n');
  assert.ok(lines.includes('== Notes: 2 notes, 8 lines with text: 4 English, 4 German. Not checked because of their length: 1'), out);
  const start = lines.slice(lines.findIndex((l) => l.startsWith('== Start')), lines.findIndex((l) => l.startsWith('== All')));
  assert.deepEqual(start.filter(Boolean), [
    '== Start settings: 4, 50.0 per 100 lines',
    'en.utilize 2, 50.0 per 100 lines',
    'any.repeated-word 2, 25.0 per 100 lines',
  ]);
  assert.ok(lines.includes('weak 1, 12.5 per 100 lines'), out);
});

test('lists the hits of the rules that are on in the correct sentences of LanguageTool, by rule', async () => {
  const lines = (await report({ correct: { en: ['We utilize it.', 'They utilize the the tool.', 'It is very good.'], de: ['Das ist auch auch gut.'] } })).split('\n');
  const at = lines.indexOf('== Correct sentences of LanguageTool: 4, with 4 findings in 3 of them');
  assert.deepEqual(lines.slice(at + 1, at + 4), ['en.utilize 2', 'any.repeated-word 2', '']);
});

test('lists for each source its rules, those that are on, and those that only it has', async () => {
  const lines = (await report()).split('\n');
  assert.deepEqual(lines.slice(1, 4), ['a 2 rules, 2 on, 1 only here', 'b 4 rules, 3 on, 3 only here', 'c 0 rules, 0 on, 0 only here']);
});

test('shows up to three texts before and after, from the examples or from one sentence', async () => {
  const shown = async (examples) => (await report({ examples })).split('\n').filter((l) => l.includes('"'));
  assert.deepEqual(await shown({}), [
    'en.utilize "We know that utilize is here." -> "We know that use is here."',
    'en.utilize "We know that utilize is here." -> "We know that apply is here."',
    'en.utilize "We know that utilize is here." -> "We know that take is here."',
    'en.really "We know that really is here." -> "We know that is here."',
    'en.eg "We know that e.g. is here." -> "We know that such as is here."',
  ]);
  assert.deepEqual((await shown({ 'en.utilize': { bad: ['They utilize it.', 'Utilize it.', 'We utilize.', 'I utilize.'].map((text) => ({ text })) }, 'en.really': { bad: [{ text: 'Really, no.' }] } })), [
    'en.utilize "They utilize it." -> "They use it."',
    'en.utilize "Utilize it." -> "Use it."',
    'en.utilize "We utilize." -> "We use."',
    'en.really "Really, no." gets no replacement',
    'en.eg "We know that e.g. is here." -> "We know that such as is here."',
  ]);
});
