import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { build } from '../../dev.js';
import { loadPlugin, removePlugin } from './plugin.js';

const PHRASE = 'We do this in order to win.';
const PLAIN = 'We do this to win.';
// The plugin has no command yet, so the test reaches its instance.
const EXPOSE = `
plugins = { Plugin: class Plugin extends plugins.Plugin {
  onLoad() { super.onLoad(); window.proseTest = this; }
  onUnload() { super.onUnload(); delete window.proseTest; }
} };`;

/** While Thymer reloads its list of notes, getRecord does not find a note for some milliseconds. So the page waits for it. */
const findRecord = (session) => session.evaluate(() => {
  window.proseRecord = async (id) => {
    for (let i = 0; i < 100; i++) {
      const record = window.proseHelper.data.getRecord(id);
      if (record) return record;
      await new Promise((resolve) => { setTimeout(resolve, 100); });
    }
    throw new Error('Thymer does not show the scratch note');
  };
});
const addLine = (session, note, text) => session.evaluate(async (id, value) => {
  const line = await (await window.proseRecord(id)).createLineItem(null, null, 'text', [{ type: 'text', text: value }], null);
  if (!line) throw new Error('Thymer did not create the line');
}, note, text);
const setLine = (session, note, text) => session.evaluate(async (id, value) => {
  const [line] = await (await window.proseRecord(id)).getLineItems(false);
  if (!await line.setSegments([{ type: 'text', text: value }])) throw new Error('Thymer did not change the line');
}, note, text);
const readLines = (session, note) => session.evaluate(async (id) => (await (await window.proseRecord(id)).getLineItems(false)).map((l) => l.segments), note);
const titleOf = (session, note) => session.evaluate(async (id) => (await window.proseRecord(id)).getName(), note);

/** Shows `note` in each panel except the one of the plugin, so the plugin never sees another one. The page keeps what the panels showed. */
async function show(session, note) {
  await session.evaluate((id) => {
    const { ui, ws } = window.proseHelper;
    const panels = ui.getPanels().filter((p) => !p.getNavigation()?.subId?.endsWith('-prose-panel'));
    window.proseBefore ??= panels.map((p) => [p.getId(), p.getNavigation()]);
    for (const p of panels) p.navigateTo({ type: 'edit_panel', rootId: id, subId: null, workspaceGuid: ws });
  }, note);
  await until(async () => session.evaluate((id) => {
    const shown = window.proseHelper.ui.getPanels().flatMap((p) => p.getActiveRecord()?.guid ?? []);
    return shown.length > 0 && shown.every((guid) => guid === id);
  }, note), 'each panel shows the scratch note');
}
const showBefore = (session) => session.evaluate(() => {
  for (const p of window.proseHelper.ui.getPanels()) {
    const [, before] = window.proseBefore?.find(([id]) => id === p.getId()) ?? [];
    if (before) p.navigateTo(before);
  }
  delete window.proseBefore;
  delete window.proseRecord;
});

async function until(read, what) {
  for (const end = Date.now() + 15000; Date.now() < end; await sleep(100)) if (await read()) return;
  throw new Error(`waited 15 seconds: ${what}`);
}

/** The texts in the panel, once it shows the result for the note with this title. */
async function panel(session, title) {
  let texts;
  await until(async () => {
    texts = await session.evaluate(() => {
      const root = document.querySelector('.prose-host')?.shadowRoot.querySelector('.prose-panel');
      return [...root?.querySelectorAll('h2, p, h3, li') ?? []].map((e) => e.textContent);
    });
    return texts[0] === title && !texts[1].endsWith('checking');
  }, 'the panel shows the result');
  return texts.slice(1);
}

/** A note with a wordy phrase shows its finding in the panel. The control: the same note without the phrase shows none. */
export default async function (session) {
  await findRecord(session);
  const [note, other] = [await session.createNote(), await session.createNote()];
  const [title, otherTitle] = [await titleOf(session, note), await titleOf(session, other)];
  await addLine(session, note, PHRASE);
  await addLine(session, other, 'A plain line.');
  try {
    await show(session, note);
    const { code, css, conf, size } = await build();
    // Prose must start and check without LT. The runner starts LT again if this test fails.
    await session.setLt(false);
    await loadPlugin(session, { code: code + EXPOSE, css, conf: JSON.parse(conf) });
    await until(() => session.evaluate(() => Boolean(window.proseTest)), 'the plugin starts');
    await session.evaluate(() => window.proseTest.open());

    const found = await panel(session, title);
    assert.deepEqual(found, ['English: 1 finding', 'Wordy phrases (1)', 'Wordy phrases: consider another word for "in order to".']);
    assert.deepEqual(await readLines(session, note), [[{ type: 'text', text: PHRASE }]], 'the plugin changed the note');
    await session.setLt(true);
    console.log(`panel without LT: ${found.join(' | ')} (${size} bytes)`);

    await setLine(session, note, PLAIN);
    await show(session, other);
    assert.deepEqual(await panel(session, otherTitle), ['English: 0 findings']);
    await show(session, note);
    const control = await panel(session, title);
    assert.deepEqual(control, ['English: 0 findings']);
    console.log(`control: ${control.join(' | ')}`);
  } finally {
    // The plugin ends before the panels show other notes again.
    await session.evaluate(() => { if (window.proseTest?.panelOpen()) window.proseHelper.ui.closePanel(window.proseTest.panel); });
    await removePlugin(session);
    await until(() => session.evaluate(() => !window.proseTest), 'the plugin ends');
    await showBefore(session);
  }
}
