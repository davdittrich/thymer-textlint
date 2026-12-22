// Export and import with the keyboard: the file gives an empty browser the same settings, and a damaged file changes nothing.
// HTML in the file stays text. The test catches the download, because the save dialog could open on the screen of the user.
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from '../../dev.js';
import { addLines, cleanUp, expose, findRecord, reload, settings, show, until } from './panel.live.js';
import { loadPlugin } from './plugin.js';
import { keyboard } from './settings.live.js';

const HTML = '<img src=x onerror="window.proseHtml=1">';
const FILE = 'Import settings from a file';

export default async function (session) {
  await findRecord(session);
  const stored = await settings(session);
  const note = await session.createNote();
  await addLines(session, note, [['We touch base with the team in order to win.'], ['This is clearly a plan.']]);
  const folder = await mkdtemp(join(tmpdir(), 'prose-export-'));
  const { go, enter } = keyboard(session);
  const finds = async (...words) => {
    const read = () => session.evaluate((id) => [window.proseTest.states.get(id)?.kind, ...(window.proseTest.findings.get(id) ?? []).map((f) => f.matchedText)], note);
    await until(async () => JSON.stringify(await read()) === JSON.stringify(['done', ...words]), `the findings are: ${words.join(', ') || '(none)'}`)
      .catch(async (error) => { throw new Error(`${error.message}. They are: ${JSON.stringify(await read())}`); });
    console.log(`  findings: ${words.join(', ') || '(none)'}`);
  };
  /** The settings that the browser holds, by the name of the entry. */
  const held = async () => Object.fromEntries((await settings(session)).map(([key, value]) => [key.split(':').at(-1), JSON.parse(value)]));
  const clear = () => session.evaluate((keys) => keys.forEach((key) => localStorage.removeItem(key)), stored.map(([key]) => key));
  const start = async () => {
    await reload(session);
    await show(session, note);
    await session.evaluate(() => window.proseTest.open());
  };
  const answer = () => session.evaluate(() => document.querySelector('.prose-host').shadowRoot.querySelector('[role=alert]')?.textContent ?? '');
  /** Chooses a file with this content in the file dialog. */
  const choose = async (content, starts) => {
    const file = join(folder, 'settings.json');
    await writeFile(file, content);
    await go(FILE);
    await session.chooseFile(' ', file);
    await until(async () => (await answer()).startsWith(starts), `the panel says: ${starts}`);
    console.log(`  ${await answer()}`);
  };

  try {
    await show(session, note);
    await clear();
    const { code, css, conf } = await build();
    await loadPlugin(session, { code: code + expose([]), css, conf: JSON.parse(conf) });
    await until(() => session.evaluate(() => Boolean(window.proseTest)), 'the plugin starts');
    await session.evaluate(() => window.proseTest.open());
    await finds('in order to');

    console.log('the export');
    await session.evaluate((id, html) => {
      const { proseTest } = window;
      proseTest.saveOwn({ id: '', text: 'touch base', regex: false, fix: 'talk', message: html, language: 'any', off: false });
      proseTest.setRule('en.in-order-to', false);
      proseTest.setLimit('commasEn', 2);
      proseTest.chooseLanguage(id, 'en');
      proseTest.general({ undecided: 'de' });
      proseTest.allowWord({ matchedText: html });
      proseTest.ignore({ recordId: id, lineId: 'x', ruleId: 'en.very', matchedText: 'very' });
    }, note, HTML);
    await finds('touch base');
    const before = await held();
    assert.ok(Object.values(before).every(Boolean), 'each entry has a value');
    await enter();
    await go('Export settings');
    await session.evaluate(() => {
      const { click } = HTMLAnchorElement.prototype;
      HTMLAnchorElement.prototype.click = function () {
        HTMLAnchorElement.prototype.click = click;
        window.proseFile = fetch(this.href).then(async (r) => [this.download, r.headers.get('content-type'), await r.text()]);
      };
    });
    await session.key(' ');
    await until(() => session.evaluate(() => Boolean(window.proseFile)), 'the export starts a download');
    const [name, type, text] = await session.evaluate(() => window.proseFile);
    assert.deepEqual([name, type, JSON.parse(text)], ['prose-settings.json', 'application/json', before]);
    console.log(`  ${name}, ${text.length} characters, with ${Object.keys(before).length} entries`);

    console.log('a browser without settings');
    await clear();
    await start();
    await finds('in order to');
    await enter();
    const first = await held();
    await choose(JSON.stringify({ ...before, languages: { ...before.languages, [HTML]: 'fr' } }), 'Prose imported nothing. In the languages that you chose for notes: "<img');
    await choose(JSON.stringify({ ...before, own: [{ ...before.own[0], text: '(abc', regex: true }] }), 'Prose imported nothing. In your own patterns: number 1, "(abc": JavaScript cannot read');
    await choose(text.slice(0, -9), 'Prose imported nothing: this is no export');
    assert.deepEqual(await held(), first);
    await finds('in order to');

    console.log('the import of the good file');
    await choose(text, 'Prose imported all settings.');
    assert.deepEqual(await held(), before);
    await finds('touch base');
    const html = () => session.evaluate((words) => {
      const root = document.querySelector('.prose-host').shadowRoot;
      return [[...root.querySelectorAll('p')].filter((p) => p.textContent === words).length, root.querySelectorAll('img').length, window.proseHtml ?? null];
    }, HTML);
    assert.deepEqual(await html(), [1, 0, null], 'the allowed word is text');
    await start();
    await finds('touch base');
    assert.deepEqual(await held(), before);
    assert.deepEqual(await html(), [1, 0, null], 'the message is text');
    console.log('  after a reload: the same settings, and HTML is text');
  } finally {
    await rm(folder, { recursive: true });
    await cleanUp(session, stored);
  }
}
