// The settings tab with the keyboard alone: a rule without a finding, a limit, and both after a reload. A redraw keeps the text and the caret of a field,
// and Thymer runs no shortcut while the user types there.
import assert from 'node:assert/strict';
import { build } from '../../dev.js';
import { addLines, cleanUp, expose, findRecord, readTexts, reload, settings, show, until } from './panel.live.js';
import { loadPlugin } from './plugin.js';
import { middle } from './two-plugins.live.js';

const LIMIT = 'Commas in an English sentence';

/** The panel with the keyboard alone. `enter` opens the settings. */
export function keyboard(session) {
  /** What has the focus in the panel: the text of a button, or the label of a field with its text and the caret. */
  const focused = () => session.evaluate(() => {
    const e = document.activeElement?.className === 'prose-host' && document.activeElement.shadowRoot.activeElement;
    return e && { name: e.tagName === 'BUTTON' ? e.textContent : e.parentElement.firstChild.data, value: e.value, caret: e.type === 'search' ? e.selectionStart : null };
  });
  /** Goes to a control with the tab key. */
  const go = async (name) => {
    for (let i = 0; (await focused()).name !== name; i++) {
      assert.ok(i < 120, `the tab key reaches "${name}"`);
      await session.key('Tab');
    }
  };
  const type = async (text) => { for (const letter of text) await session.key(letter); };
  const enter = async () => {
    await until(() => session.evaluate(() => Boolean(document.querySelector('.prose-host')?.shadowRoot.querySelector('button'))), 'the panel has buttons');
    await session.evaluate(() => window.proseTest.enter());
    await until(focused, 'the focus is in the panel');
    await go('Settings');
    await session.key(' ');
    await until(async () => (await focused()).name === 'Findings', 'the settings open, and the focus is on "Findings"');
    await until(() => session.evaluate(() => window.proseTest.listed && Boolean(window.proseTest.rules)), 'the worker gives the rules');
  };
  return { focused, go, type, enter };
}

export default async function (session) {
  await findRecord(session);
  const stored = await settings(session);
  const note = await session.createNote();
  await addLines(session, note, [['We saw a cat, a dog and a bird, and it clearly works.']]);
  const lines = () => readTexts(session, note);
  const found = () => session.evaluate((id) => [window.proseTest.states.get(id)?.kind, ...(window.proseTest.findings.get(id) ?? []).map((f) => f.ruleId).sort()], note);
  const finds = async (...rules) => {
    await until(async () => JSON.stringify(await found()) === JSON.stringify(['done', ...rules]), `the findings are: ${rules.join(', ') || '(none)'}`);
    console.log(`  findings: ${rules.join(', ') || '(none)'}`);
  };
  const { focused, go, type, enter } = keyboard(session);

  try {
    await show(session, note);
    await session.evaluate((keys) => keys.forEach((key) => localStorage.removeItem(key)), stored.map(([key]) => key));
    const { code, css, conf } = await build();
    await loadPlugin(session, { code: code + expose([]), css, conf: JSON.parse(conf) });
    await until(() => session.evaluate(() => Boolean(window.proseTest)), 'the plugin starts');
    await session.evaluate(() => window.proseTest.open());
    await finds();

    console.log('an edit in the note, so that the browser has something to undo there');
    const place = await session.evaluate(() => {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        if (!walker.currentNode.data.includes('clearly')) continue;
        const range = document.createRange();
        range.selectNodeContents(walker.currentNode);
        const { left, right, top, bottom } = range.getBoundingClientRect();
        return { left, right, top, bottom };
      }
      return null;
    });
    await session.click(...middle(place));
    await session.key('Q');
    await until(async () => (await lines())[0].includes('Q'), 'the note has the new letter');
    const edited = await lines();

    await enter();
    await go('Search the rules');
    await type('comma');
    for (let i = 0; i < 3; i++) await session.key('z', { ctrl: true });
    await session.key('b', { ctrl: true });
    await session.key('k', { ctrl: true });
    // Without the stop at the panel, Ctrl+K takes the focus. Without the cancel, the second Ctrl+Z does.
    await new Promise((done) => { setTimeout(done, 1000); });
    assert.deepEqual(await lines(), edited, 'a shortcut in the search field changed the note');
    assert.equal((await focused()).name, 'Search the rules');
    const { value } = await focused();
    assert.equal(value, 'comma');
    console.log(`  Ctrl+Z, Ctrl+B and Ctrl+K in the search field "${value}": the note and the focus stay`);
    for (let i = value.length; i; i--) await session.key('Backspace');

    console.log('a redraw in the middle of a word');
    await type('cm');
    await session.key('ArrowLeft');
    await session.evaluate(() => window.proseTest.setLimit('commasDe', 7));
    await until(() => session.evaluate(() => window.proseTest.listed && !window.proseTest.asking), 'the panel shows the new limit');
    assert.deepEqual(await focused(), { name: 'Search the rules', value: 'cm', caret: 1 });
    await type('om');
    assert.deepEqual(await focused(), { name: 'Search the rules', value: 'comm', caret: 3 });
    console.log('  "c|m" and then "om" give "com|m"');

    console.log('a rule without a finding, and its limit');
    await session.key('End');
    await type('as.');
    const hits = await session.evaluate(() => [...document.querySelector('.prose-host').shadowRoot.querySelectorAll('li p')].map((e) => e.textContent));
    assert.deepEqual(hits, ['Length and readability: This sentence has many commas. Consider two sentences.']);
    await go('Turn on');
    await session.key(' ');
    await until(async () => (await focused()).name === 'Turn off', 'the rule is on');
    await finds();
    await go(LIMIT);
    await type('1');
    assert.equal((await focused()).value, '1');
    await session.key('Tab');
    await finds('any.comma-count');
    assert.equal((await focused()).name, 'Commas in a German sentence');

    console.log('the colour of the underlines');
    // A colour field opens a window of the system, so this sets the value as the browser does after it.
    await session.evaluate((label) => {
      const input = [...document.querySelector('.prose-host').shadowRoot.querySelectorAll('label')].find((l) => l.firstChild.data === label).querySelector('input');
      input.value = '#008000';
      input.dispatchEvent(new Event('change'));
    }, 'Colour of the underlines');
    const colour = () => session.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--prose-underline'));
    assert.equal(await colour(), '#008000');

    await reload(session);
    await until(async () => await colour() === '#008000', 'the page has the chosen colour after the reload');
    console.log('  the page has the chosen colour, also after a reload');
    await show(session, note);
    await session.evaluate(() => window.proseTest.open());
    await finds('any.comma-count');
    await enter();
    await go(LIMIT);
    assert.equal((await focused()).value, '1');
    console.log('  after a reload: the rule is on, and the limit is 1');
    await type('2');
    await session.key('Tab');
    await finds();

    console.log('the time of a redraw at a quarter of the processor speed');
    await session.slow(4);
    const times = await session.evaluate(async () => {
      const root = document.querySelector('.prose-host').shadowRoot;
      const input = root.querySelector('input');
      const out = [];
      const measure = (what, act) => {
        const start = performance.now();
        act();
        root.host.getBoundingClientRect();
        out.push(`${what}: ${Math.round(performance.now() - start)} ms`);
      };
      const search = (text) => { input.value = text; input.dispatchEvent(new Event('input')); };
      measure('search with 100 rules', () => search('a'));
      measure('the same search', () => search('a'));
      measure('no search', () => search(''));
      measure('open a group with 697 rules', () => [...root.querySelectorAll('button')].find((b) => b.ariaLabel === 'Show rules: Clichés and jargon').click());
      out.push(`rows: ${root.querySelectorAll('li').length}`);
      return out;
    });
    await session.slow(1);
    console.log(`  ${times.join(', ')}`);
  } finally {
    await cleanUp(session);
  }
}
