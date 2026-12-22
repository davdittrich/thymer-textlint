// Own patterns with the keyboard alone: add a phrase with *, fix, revert and delete it. Then two expressions that hang in one request:
// both go off, no line is blamed, and they stay off after a reload.
import assert from 'node:assert/strict';
import { build } from '../../dev.js';
import { addLines, cleanUp, expose, findRecord, reload, settings, show, until } from './panel.live.js';
import { loadPlugin } from './plugin.js';
import { keyboard } from './settings.live.js';

const [PHRASE, FIXED] = ['We touch base with the team.', 'We talk with the team.'];
const LINES = [PHRASE, 'They read touch-base.js and this path.', `They have an ${'a'.repeat(40)}c here.`];
/** Each needs more steps for the last line than any computer can do. */
const HANG = ['(a+)+b', '(a|a)+b'];

export default async function (session) {
  await findRecord(session);
  const stored = await settings(session);
  const note = await session.createNote();
  await addLines(session, note, LINES.map((text) => [text]));
  const { focused, go, type, enter } = keyboard(session);
  const has = (first) => until(async () => JSON.stringify(await session.evaluate(async (id) => (await (await window.proseRecord(id)).getLineItems(false)).map((l) => l.segments.map((s) => s.text).join('')), note)) === JSON.stringify([first, ...LINES.slice(1)]), `the first line is: ${first}`);
  /** Waits for these marked words, and for the end of the check without a skipped line. */
  const finds = async (...words) => {
    const read = () => session.evaluate((id) => {
      const { kind, detail } = window.proseTest.states.get(id) ?? {};
      return [kind, detail?.skipped.length, ...(window.proseTest.findings.get(id) ?? []).map((f) => f.matchedText)];
    }, note);
    await until(async () => JSON.stringify(await read()) === JSON.stringify(['done', 0, ...words]), `the findings are: ${words.join(', ') || '(none)'}`)
      .catch(async (error) => { throw new Error(`${error.message}. They are: ${JSON.stringify(await read())}`); });
    console.log(`  findings: ${words.join(', ') || '(none)'}`);
  };
  const own = () => session.evaluate(() => JSON.parse(localStorage.getItem(`thymer-prose:${window.proseHelper.ws}:own`)) ?? []);
  /** The texts of the panel with this one in them. */
  const says = (part) => session.evaluate((t) => [...document.querySelector('.prose-host').shadowRoot.querySelectorAll('p, button')].map((e) => e.textContent).filter((e) => e.includes(t)), part);
  /** Goes to the first button, with the function of the command "Prose: Open panel". */
  const top = async () => {
    await session.evaluate(() => window.proseTest.enter());
    await until(() => session.evaluate(() => {
      const root = document.activeElement?.shadowRoot;
      return Boolean(root) && root.activeElement === root.querySelector('button');
    }), 'the focus is on the first button');
  };
  const press = async (label) => {
    await go(label);
    await session.key(' ');
  };

  try {
    await show(session, note);
    await session.evaluate((keys) => keys.forEach((key) => localStorage.removeItem(key)), stored.map(([key]) => key));
    const { code, css, conf } = await build();
    await loadPlugin(session, { code: code + expose([]), css, conf: JSON.parse(conf) });
    await until(() => session.evaluate(() => Boolean(window.proseTest)), 'the plugin starts');
    await session.evaluate(() => window.proseTest.open());
    await finds();

    console.log('an expression that JavaScript cannot read is refused');
    await enter();
    await go('Kind of pattern');
    await type('R');
    assert.equal((await focused()).value, 'regex');
    await go('Phrase or expression');
    await type('(abc');
    await press('Add');
    const [reason] = await says('cannot read');
    assert.match(reason, /^JavaScript cannot read this expression: \S/);
    assert.deepEqual(await own(), []);
    console.log(`  ${reason}`);

    console.log('a phrase with *, added in the same form');
    await top();
    await go('Kind of pattern');
    await type('P');
    assert.equal((await focused()).value, 'phrase');
    await go('Phrase or expression');
    for (let i = 0; i < 4; i++) await session.key('Backspace');
    await type('touch b*');
    await go('Replacement');
    await type('talk');
    await press('Add');
    await finds('touch base');
    const [{ id }] = await own();
    await top();
    await press('Findings');
    await press('Replace with "talk"');
    await has(FIXED);
    await finds();
    console.log(`  fixed: ${FIXED}`);
    await until(() => session.evaluate(() => Boolean(window.proseTest.newest())), 'the fix can be reverted');
    const title = await session.evaluate(async (guid) => (await window.proseRecord(guid)).getName(), note);
    await top();
    await press(`Revert last change in "${title}"`);
    await has(PHRASE);
    await finds('touch base');
    console.log(`  reverted: ${PHRASE}`);

    console.log('two expressions that hang in one request');
    const start = Date.now();
    await session.evaluate((texts) => texts.forEach((text) => window.proseTest.saveOwn({ id: '', text, regex: true, fix: '', message: '', language: 'any', off: false })), HANG);
    await until(async () => (await own()).filter((o) => o.off).length === 2, 'both are off');
    await finds('touch base');
    console.log(`  both off after ${((Date.now() - start) / 1000).toFixed(1)} s`);
    assert.deepEqual((await own()).map((o) => [o.text, o.off]), [['touch b*', false], ...HANG.map((text) => [text, true])]);
    const notices = await says('took too long');
    assert.equal(notices.length, 2);
    for (const text of notices) console.log(`  ${text}`);

    await reload(session);
    await show(session, note);
    await session.evaluate(() => window.proseTest.open());
    const again = Date.now();
    await finds('touch base');
    assert.ok(Date.now() - again < 5000, 'no expression hangs again');
    await until(async () => (await says('Turned off (2)')).length === 1, 'the panel lists both');
    await session.evaluate(() => [...document.querySelector('.prose-host').shadowRoot.querySelectorAll('button')].find((b) => b.textContent === 'Turned off (2)').click());
    assert.deepEqual(await says('My patterns: '), HANG.map((text) => `My patterns: "${text}"`));
    console.log('  after a reload: both are still off, and "Turned off" names them');

    console.log('the phrase is deleted');
    await enter();
    await press('Delete');
    await finds();
    assert.deepEqual((await own()).map((o) => o.text), HANG);
    assert.ok(!(await own()).some((o) => o.id === id));
    await has(PHRASE);
  } finally {
    await cleanUp(session, stored);
  }
}
