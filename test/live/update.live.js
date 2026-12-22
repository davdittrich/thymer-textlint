// The update notice: off at first and without a request, then on with the keyboard. The runner answers, so nothing goes to GitHub.
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { build } from '../../dev.js';
import { addLines, cleanUp, expose, findRecord, reload, settings, show, until } from './panel.live.js';
import { loadPlugin } from './plugin.js';
import { keyboard } from './settings.live.js';

const LABEL = 'Look for a newer version at each start';
/** Code after the bundle. Thymer can start a plugin more than once while it saves the code and the styles, so the page counts the starts. */
const COUNT = `
plugins = { Plugin: class Plugin extends plugins.Plugin { onLoad() { window.proseStarts = (window.proseStarts ?? 0) + 1; super.onLoad(); } } };`;

export default async function (session) {
  await findRecord(session);
  const stored = await settings(session);
  const note = await session.createNote();
  await addLines(session, note, [['We do this in order to win.']]);
  const { focused, go, enter } = keyboard(session);
  /** The messages of the update notice on the page. */
  const messages = () => session.evaluate(() => {
    const found = document.body.innerText.match(/Version \S+ of Prose exists\. You have \S+?\. "Plugins → Check for updates" in Thymer installs it\./g);
    return found ?? [];
  });
  const finds = () => until(() => session.evaluate((id) => window.proseTest.states.get(id)?.kind === 'done' && window.proseTest.findings.get(id).map((f) => f.matchedText).join() === 'in order to', note), 'the check finds "in order to"');
  const starts = () => session.evaluate(() => window.proseStarts ?? 0);
  /** Starts this version of Prose. */
  const start = async (installed) => {
    const { code, css, conf } = await build(installed);
    await session.evaluate(() => { delete window.proseTest; });
    await loadPlugin(session, { code: code + expose([]) + COUNT, css, conf: JSON.parse(conf) });
    await until(() => session.evaluate(() => Boolean(window.proseTest)), 'the plugin starts');
    await show(session, note);
    await finds();
  };

  try {
    await show(session, note);
    await session.evaluate((keys) => keys.forEach((key) => localStorage.removeItem(key)), stored.map(([key]) => key));
    session.publish('1.10.0');

    await start('1.9.0');
    await sleep(3000);
    assert.deepEqual([session.asked().length, await messages()], [0, []]);
    console.log('  off at first: no request');

    await session.evaluate(() => window.proseTest.open());
    await enter();
    await go(LABEL);
    assert.equal((await focused()).value, 'off');
    await session.key('ArrowDown');
    await until(async () => (await focused()).value === 'on', 'the setting is on');
    await sleep(1000);
    assert.equal(session.asked().length, 0, 'the setting counts from the next start');

    await reload(session);
    await until(async () => (await messages()).length === 1, 'the message shows');
    console.log(`  after a reload, 1.10.0 is public: ${(await messages())[0]}`);
    await show(session, note);
    await finds();
    const [{ url, method, headers, hasPostData = false }, ...more] = session.asked();
    assert.equal(await starts(), 1);
    assert.deepEqual([url, method, hasPostData, more.length], ['https://raw.githubusercontent.com/davdittrich/thymer-textlint/main/thymer-plugin.json', 'GET', false, 0]);
    assert.ok(!Object.keys(headers).some((name) => /^(?:referer|cookie|authorization)$/i.test(name)));
    // The values can be private.
    console.log(`  one request, with the headers: ${Object.keys(headers).join(', ')}`);
    await until(async () => (await messages()).length === 0, 'the message goes');

    for (const [installed, newest, what] of [['1.10.0', '1.10.0', 'equal'], ['1.11.0', '1.10.0', 'older'], ['1.8.0', null, 'no network']]) {
      session.publish(newest);
      const before = session.asked().length - await starts();
      await start(installed);
      await sleep(2000);
      assert.deepEqual([session.asked().length - await starts(), await messages()], [before, []], what);
      console.log(`  ${what}: one request for each start, no message, and the check works (${await starts()} starts since the reload)`);
    }
  } finally {
    await cleanUp(session, stored);
    await session.evaluate(() => { delete window.proseStarts; });
  }
}
