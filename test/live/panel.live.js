import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { build } from '../../dev.js';
import { loadPlugin, removePlugin } from './plugin.js';

const PHRASE = 'We do this in order to win.';
const PLAIN = 'We do this to win.';
const GERMAN = 'Das ist sehr gut, und wir tun es in order to win.';
// Thymer drops a write when the page closes right after it.
const SETTLE_MS = 10000;
/** Code after the bundle: the SDK cannot run a command, so a test reaches the instance. It also turns on all rules of these files, as "en", and adds the rules `more`. @param {string[]} files @param {object[]} [more] */
export const expose = (files, more = []) => `
plugins = { Plugin: class Plugin extends plugins.Plugin {
  onLoad() { super.onLoad(); window.proseTest = this; }
  onUnload() { super.onUnload(); delete window.proseTest; }
  configure() {
    const { configure } = this.client;
    const on = (rules) => rules.replaceAll('"on":false', '"on":true');
    this.client.configure = ({ rules: built, ...rest }) => {
      const rules = { ...built, any: JSON.stringify([...JSON.parse(built.any), ...${JSON.stringify(more)}]) };
      return configure({ ...rest, rules: { ...rules, ${files.map((name) => `${name}: on(rules.${name})`).join(', ')} } });
    };
    super.configure();
    this.client.configure = configure;
  }
} };`;
// The German rules and the count of commas are off at first.
const EXPOSE = expose(['any', 'de']);

/** While Thymer reloads its list of notes, getRecord does not find a note for some milliseconds. So the page waits for it. */
export const findRecord = (session) => session.evaluate(() => {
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
/** Adds lines in this order. Each one is a text, or a heading with its size. */
export const addLines = (session, note, lines) => session.evaluate(async (id, values) => {
  const record = await window.proseRecord(id);
  let last = null;
  for (const [text, size] of values) {
    last = await record.createLineItem(null, last, size ? 'heading' : 'text', [{ type: 'text', text }], null);
    if (!last || (size && !await last.setHeadingSize(size))) throw new Error('Thymer did not create the line');
  }
}, note, lines);
const setLine = (session, note, text) => session.evaluate(async (id, value) => {
  const [line] = await (await window.proseRecord(id)).getLineItems(false);
  if (!await line.setSegments([{ type: 'text', text: value }])) throw new Error('Thymer did not change the line');
}, note, text);
const readLines = (session, note) => session.evaluate(async (id) => (await (await window.proseRecord(id)).getLineItems(false)).map((l) => l.segments), note);
const titleOf = (session, note) => session.evaluate(async (id) => (await window.proseRecord(id)).getName(), note);

/** Shows `note` in each panel except the one of the plugin, so the plugin never sees another one. The page keeps what the panels showed. */
export async function show(session, note) {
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

export async function until(read, what) {
  for (const end = Date.now() + 15000; Date.now() < end; await sleep(100)) if (await read()) return;
  throw new Error(`waited 15 seconds: ${what}`);
}

/** Waits until the panel shows these texts below the title. */
export async function shows(session, title, expected) {
  let texts;
  await until(async () => {
    texts = await session.evaluate(() => {
      const root = document.querySelector('.prose-host')?.shadowRoot.querySelector('.prose-panel');
      return [...root?.querySelectorAll('h2, p, h3') ?? []].map((e) => e.textContent);
    });
    return JSON.stringify(texts) === JSON.stringify([title, ...expected]);
  }, `the panel shows: ${expected.join(' | ')}`).catch((error) => {
    // Another title can be the one of a note of the owner, so it is not printed.
    throw new Error(`${error.message}. It shows: ${texts[0] === title ? texts.slice(1).join(' | ') : 'another note'}`);
  });
}

const FOUND = ['English: 1 finding', 'Wordy phrases (1)', 'Use "to" instead of "in order to".'];
const NOTHING = ['English: 0 findings'];
const FOUND_GERMAN = ['German: 1 finding', 'Weak and vague words (1)', 'Weak and vague words: consider another word for "sehr".'];

/** One line for each of the first five code rules. The section "Later" is empty, and "Plan" is not, because it holds "Later". */
const PROBLEMS = [['Plan', 1], ['Later', 2], ['Result', 1], ['The cat was chased.'], ['We saw the the cat.'], ['The cat sat (on the mat.'], ['We saw a cat, a dog, a fish, a bird, a cow, and a pig.']];
const FOUND_PROBLEMS = ['English: 5 findings', 'Empty sections (1)', 'This section is empty.', 'Passive voice (1)', 'This may be passive voice. Consider an active verb.',
  'Repeated words (1)', 'This word stands twice in a row.', 'Unmatched brackets and quotes (1)', 'This mark has no partner.',
  'Length and readability (1)', 'This sentence has many commas. Consider two sentences.'];

const choose = (session, value) => session.evaluate((language) => {
  const select = document.querySelector('.prose-host').shadowRoot.querySelector('select');
  select.value = language;
  select.dispatchEvent(new Event('change'));
}, value);

/** Loads the page again. The panels can have other IDs after it, but the same order. */
export async function reload(session) {
  const before = await session.evaluate(() => window.proseBefore);
  await sleep(SETTLE_MS);
  await session.evaluate(() => { window.proseOld = true; setTimeout(() => location.reload()); });
  await until(() => session.evaluate(() => Boolean(!window.proseOld && window.proseHelper && window.proseTest)).catch(() => false), 'the page and both plugins start again');
  await findRecord(session);
  await until(() => session.evaluate((old) => {
    const panels = window.proseHelper.ui.getPanels().filter((p) => !p.getNavigation()?.subId?.endsWith('-prose-panel'));
    if (panels.length < old.length) return false;
    window.proseBefore = old.map(([, navigation], i) => [panels[i].getId(), navigation]);
    return true;
  }, before), 'the panels open again');
}

/** The stored settings of Prose. The test puts them back, because a choice of the user is among them. */
export const settings = (session) => session.evaluate(() => ['general', 'languages', 'rules', 'allowed', 'dismissed'].map((name) => {
  const key = `thymer-prose:${window.proseHelper.ws}:${name}`;
  return [key, localStorage.getItem(key)];
}));
const putBack = (session, entries) => session.evaluate((old) => {
  for (const [key, value] of old) value === null ? localStorage.removeItem(key) : localStorage.setItem(key, value);
}, entries);

/** Removes the plugin and its panel, puts the settings of Prose back, and shows again what the panels showed. */
export async function cleanUp(session, stored) {
  // The plugin ends before the panels show other notes again. Thymer would keep an open panel of it, also after a restart.
  const ours = () => session.evaluate(() => {
    const { ui } = window.proseHelper;
    const panels = ui.getPanels().filter((p) => p.getNavigation()?.subId?.endsWith('-prose-panel'));
    for (const p of panels) ui.closePanel(p);
    return panels.length;
  });
  await until(async () => await ours() === 0, 'the panel of the plugin closes');
  await removePlugin(session);
  await until(() => session.evaluate(() => !window.proseTest), 'the plugin ends');
  await putBack(session, stored);
  assert.deepEqual(await settings(session), stored);
  console.log(`stored settings as before: ${stored.filter(([, value]) => value !== null).length} entries`);
  await showBefore(session);
}

/**
 * A note with a wordy phrase shows its finding in the panel, and stays checked while it changes and after a second start.
 * The control: the same note without the phrase shows none.
 * A note with one problem for each of the first five code rules shows five findings.
 * A German and an English note get only the rules of their language, and the language that the user chose stays after a reload.
 */
export default async function (session) {
  await findRecord(session);
  const stored = await settings(session);
  const [note, other, german, problems] = [await session.createNote(), await session.createNote(), await session.createNote(), await session.createNote()];
  const [title, otherTitle, germanTitle, problemsTitle] = [await titleOf(session, note), await titleOf(session, other), await titleOf(session, german), await titleOf(session, problems)];
  await addLine(session, note, PHRASE);
  await addLine(session, other, 'A plain line.');
  await addLine(session, german, GERMAN);
  await addLines(session, problems, PROBLEMS);
  try {
    await show(session, note);
    const { code, css, conf, size } = await build();
    // Prose must start and check without LT. The runner starts LT again if this test fails.
    await session.setLt(false);
    await loadPlugin(session, { code: code + EXPOSE, css, conf: JSON.parse(conf) });
    await until(() => session.evaluate(() => Boolean(window.proseTest)), 'the plugin starts');
    await session.evaluate(() => window.proseTest.open());

    await shows(session, title, FOUND);
    assert.deepEqual(await readLines(session, note), [[{ type: 'text', text: PHRASE }]], 'the plugin changed the note');
    await session.setLt(true);
    console.log(`panel without LT: ${FOUND.join(' | ')} (${size} bytes)`);

    await setLine(session, note, PLAIN);
    await shows(session, title, NOTHING);
    await setLine(session, note, PHRASE);
    await shows(session, title, FOUND);
    console.log('edits of the open note: finding gone, finding back');

    const jump = await session.evaluate(async () => {
      const plugin = window.proseTest;
      const toasts = [];
      plugin.toast = (message) => toasts.push(message);
      const { jump } = plugin;
      let done;
      plugin.jump = (...args) => { done = jump.apply(plugin, args); return done; };
      [...document.querySelector('.prose-host').shadowRoot.querySelectorAll('button')].find((b) => b.textContent === 'Go to line').click();
      await done;
      delete plugin.jump;
      delete plugin.toast;
      return { ran: Boolean(done), toasts };
    });
    assert.deepEqual(jump, { ran: true, toasts: [] });
    await shows(session, title, FOUND);
    console.log('"Go to line": Thymer found the line');

    // Two calls at once open no second panel.
    const panels = () => session.evaluate(() => window.proseHelper.ui.getPanels().length);
    const before = await panels();
    await session.evaluate(() => Promise.all([window.proseTest.open(), window.proseTest.open()]));
    assert.equal(await panels(), before);

    await session.evaluate(() => {
      window.proseTest.old = true;
      window.proseRoot = document.querySelector('.prose-host').shadowRoot;
    });
    await loadPlugin(session, { code: `${code}${EXPOSE}\n`, css, conf: JSON.parse(conf) });
    await until(() => session.evaluate(() => Boolean(window.proseTest && !window.proseTest.old)), 'the plugin starts again');
    const again = await session.evaluate(async () => {
      const open = window.proseTest.panelOpen();
      await window.proseTest.open();
      return { open, commands: window.proseTest.commands.length };
    });
    await shows(session, title, FOUND);
    const root = await session.evaluate(() => {
      const hosts = [...document.querySelectorAll('.prose-host')];
      const same = hosts[0].shadowRoot === window.proseRoot;
      delete window.proseRoot;
      return { hosts: hosts.length, same, styles: hosts[0].shadowRoot.querySelectorAll('style').length };
    });
    console.log(`second start: ${JSON.stringify({ ...again, ...root })}`);
    assert.deepEqual({ ...again, ...root }, { open: true, commands: 3, hosts: 1, same: true, styles: 1 });

    await setLine(session, note, PLAIN);
    await show(session, other);
    await shows(session, otherTitle, NOTHING);
    await show(session, note);
    await shows(session, title, NOTHING);
    console.log(`control: ${NOTHING.join(' | ')}`);

    await show(session, problems);
    await shows(session, problemsTitle, FOUND_PROBLEMS);
    // Thymer gives the lines under a heading later than all headings, so the order of the texts is left out here.
    const texts = (await readLines(session, problems)).map((segments) => segments.map((s) => s.text).join(''));
    assert.deepEqual(texts.sort(), PROBLEMS.map(([text]) => text).sort(), 'the plugin changed the note');
    const marked = await session.evaluate((id) => window.proseTest.findings.get(id).map((f) => [f.ruleId, f.matchedText]), problems);
    assert.equal(marked.find(([rule]) => rule === 'any.empty-section')?.[1], 'Later');
    console.log(`the first code rules: ${marked.map((m) => m.join(' ')).join(' | ')}`);
    await show(session, note);

    await setLine(session, note, `${PHRASE} Sehr gut.`);
    await shows(session, title, FOUND);
    await show(session, german);
    await shows(session, germanTitle, FOUND_GERMAN);
    console.log(`German note: ${FOUND_GERMAN.join(' | ')} (the English note does not report "Sehr")`);
    await choose(session, 'en');
    await shows(session, germanTitle, FOUND);
    await reload(session);
    await show(session, german);
    await session.evaluate(() => window.proseTest.open());
    await shows(session, germanTitle, FOUND);
    assert.equal(await session.evaluate(() => document.querySelector('.prose-host').shadowRoot.querySelector('select').value), 'en');
    console.log(`language "English" chosen, page loaded again: ${FOUND.join(' | ')}`);
    await choose(session, 'auto');
    await shows(session, germanTitle, FOUND_GERMAN);
    assert.deepEqual(await readLines(session, german), [[{ type: 'text', text: GERMAN }]], 'the plugin changed the note');
    console.log('"Automatic": German again');
  } finally {
    await cleanUp(session, stored);
  }
}
