import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setFlagsFromString } from 'node:v8';
import vm from 'node:vm';
import { setImmediate as flush, setTimeout as sleep } from 'node:timers/promises';
import { closeProgram, connectOrStart, hiddenDesktop, hiddenWeb, open, runClients, startDesktop, startWeb, thymerTarget } from './live/run.js';
import { loadPlugin, reloadPage, removePlugin } from './live/plugin.js';
import scratch from './live/scratch.live.js';
import { addLines, findRecord } from './live/panel.live.js';

const VARIABLES = { PROSE_WORKSPACE_LT: 'Test LT', PROSE_WORKSPACE_ALONE: 'Test Alone', PROSE_DESKTOP_APP: '/opt/thymer' };
// The runner keeps files there. A test must never touch those of a live run.
const STATE = mkdtempSync(join(tmpdir(), 'prose-run-test-'));
test.after(() => rmSync(STATE, { recursive: true }));
const ENV = { ...VARIABLES, XDG_STATE_HOME: STATE };

/** A Thymer page: the globals that the runner's expressions reach, in their own realm. */
function fakePage({ workspace = 'Test Alone', hotReload = 'Prose helper', restoresHotReload = true, signedOut = false, shown = ['foreign'], unsaved = 0 } = {}) {
  const records = new Map();
  const note = (guid) => {
    const record = { trashed: false, trash() { record.trashed = true; } };
    records.set(guid, record);
    return record;
  };
  note('foreign');
  let next = 0;
  let hidden = 0;
  const plugins = [];
  const highlights = new Set(['lt-issue']);
  const plugin = (name) => {
    const p = {
      name, guid: `plugin-${plugins.length}`, trashed: false, saved: [], css: null,
    };
    plugins.push(p);
    return p;
  };
  // Like Thymer 1.0.20: an object keeps the configuration of the moment when the runner got it, and saveCSS puts it back.
  const api = (p) => {
    const { name } = p;
    return {
      getName: () => name,
      getGuid: () => p.guid,
      savePlugin: async (conf, code) => { p.name = conf.name; p.saved.push(code); return true; },
      saveCSS: async (css) => { p.name = name; p.css = css; return true; },
      trashPlugin: () => { p.trashed = true; if (p.name === 'LanguageTool') highlights.delete('lt-issue'); },
      untrashPlugin: () => { p.trashed = false; if (p.name === 'LanguageTool') highlights.add('lt-issue'); },
    };
  };
  plugin('LanguageTool');
  plugin('Other plugin');
  if (hotReload === 'Prose helper') plugin(hotReload);
  const collection = (name, prefix, isJournal = false) => ({
    getName: () => name,
    isJournalPlugin: () => isJournal,
    createRecord: () => { const guid = `${prefix}-${++next}`; note(guid); return guid; },
  });
  const data = {
    getAllCollections: async () => [collection('Journal', 'journal', true), collection('Tickets', 'ticket'), collection('Notes', 'note')],
    // Thymer does not return a note from the trash.
    getRecord: (guid) => (hidden-- <= 0 && records.get(guid)?.trashed === false ? records.get(guid) : null),
    // Thymer does not list a trashed plugin. It finds it by its ID until the app restarts.
    getAllGlobalPlugins: async () => plugins.filter((p) => !p.trashed).map(api),
    getPluginByGuid: (guid) => plugins.filter((p) => p.guid === guid && !p.unloaded).map(api)[0] ?? null,
    createGlobalPlugin: async () => api(plugin('New Plugin')),
  };
  // Thymer keeps the panels and their IDs when the page or the app starts again.
  const panels = [];
  let lastPanel = 0;
  // The list of plugins in Thymer 1.0.20 loads those from the trash when the user shows them.
  const trashButton = ({ type, subId }) => (selector) => (type === 'dialog_container' && subId === 'plugins-dialog' && selector === '[event=onShowTrashed]'
    ? { click: () => plugins.forEach((p) => { p.unloaded = false; }) } : null);
  const panel = (rootId) => {
    let navigation = { type: 'edit_panel', rootId, subId: null, workspaceGuid: 'ws1', state: { positions: ['private'] } };
    const p = { getId: () => `panel-${id}`, getNavigation: () => navigation, navigateTo: (to) => { navigation = to; }, getElement: () => ({ querySelector: trashButton(navigation) }), getActiveRecord: () => ({ guid: navigation.rootId }) };
    const id = ++lastPanel;
    return p;
  };
  panels.push(...shown.map(panel));
  const ui = {
    getPanels: () => [...panels],
    closePanel: (p) => { panels.splice(panels.indexOf(p), 1); },
    createPanel: async ({ afterPanel } = {}) => { const p = panel(null); panels.splice(afterPanel ? panels.indexOf(afterPanel) + 1 : panels.length, 0, p); return p; },
  };
  const storage = new Map();
  const globals = vm.createContext({
    document: { querySelector: (selector) => (selector.includes('password') ? (signedOut ? {} : null)
      : workspace === null || signedOut ? null : { textContent: ` ${workspace} ` }) },
    // A page also lists the stored entries as its properties.
    localStorage: new Proxy({ getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, String(v)), removeItem: (k) => storage.delete(k) }, {
      get: (own, k) => own[k] ?? storage.get(k),
      ownKeys: (own) => [...Reflect.ownKeys(own), ...storage.keys()],
      getOwnPropertyDescriptor: (own, k) => (storage.has(k) ? { value: storage.get(k), enumerable: true, configurable: true } : { ...Reflect.getOwnPropertyDescriptor(own, k), enumerable: false }),
    }),
    CSS: { highlights: { has: (name) => highlights.has(name) } },
    setTimeout, clearTimeout, data, ui, Event,
    // Thymer cancels this event while a change is not saved.
    dispatchEvent: () => unsaved-- <= 0,
    location: { reload: () => { reloads++; load(); } },
  });
  globals.window = globals;
  const pushed = [];
  if (hotReload) storage.set('hotreload-enabled', JSON.stringify({ wsguid: 'ws1', guid: plugins.find((p) => p.name === hotReload).guid }));
  let active = null;
  let reloads = 0;
  const load = () => { if (restoresHotReload) active = plugins.find((p) => p.guid === JSON.parse(storage.get('hotreload-enabled') ?? '{}').guid) ?? null; };
  load();
  globals.debugPing = () => ({ hotReloadEnabled: active !== null, name: active?.name ?? null });
  globals.refreshPlugin = async (code) => {
    if (!active) return { success: false };
    pushed.push([active.name, code]);
    vm.runInContext(`{ class AppPlugin { constructor() { this.data = data; this.ui = ui; } getWorkspaceGuid() { return 'ws1'; } }\n${code}\nnew Plugin().onLoad(); }`, globals);
    return { success: true };
  };
  const calls = [];
  let paused;
  const client = {
    Runtime: {
      evaluate: async ({ expression }) => {
        try {
          return { result: { value: await vm.runInContext(expression, globals) } };
        } catch (error) {
          return { result: {}, exceptionDetails: { exception: { description: `${error.name}: ${error.message}` } } };
        }
      },
      queryObjects: async () => ({ objects: { objectId: 'plugins' } }),
      callFunctionOn: async ({ functionDeclaration, arguments: args }) => ({
        result: { value: await vm.runInContext(`(${functionDeclaration})`, globals).apply([{}, { data }, { data, getWorkspaceGuid: () => 'ws1' }], args.map((a) => a.value)) },
      }),
    },
    Page: { bringToFront: async () => {} },
    Network: { enable: async () => {}, setBypassServiceWorker: async (a) => { calls.push(['bypass', a]); } },
    Fetch: {
      enable: async (a) => { calls.push(['enable', a]); },
      requestPaused: (handler) => { paused = handler; },
      fulfillRequest: async (a) => { calls.push(['fulfill', a]); },
      failRequest: async (a) => { calls.push(['fail', a]); },
      continueRequest: async (a) => { calls.push(['continue', a]); },
    },
    close: async () => {},
  };
  /** The app ends and starts again: the page forgets its timers and its trashed plugins. */
  const restart = () => {
    clearTimeout(globals.proseLtTimer);
    for (const p of plugins) p.unloaded = p.trashed;
    delete globals.proseHelper;
  };
  return { restart, client, records, panels, plugins, storage, pushed, calls, reloads: () => reloads, hideRecords: (reads) => { hidden = reads; }, pause: (event) => paused(event), connect: async () => client };
}

const openOn = (page, more) => open({ env: ENV, connect: page.connect, timeoutMs: 50, settleMs: 0, ...more });

test('refuses to run when a workspace variable is missing, before it connects', async () => {
  for (const name of Object.keys(VARIABLES)) {
    let connected = false;
    await assert.rejects(open({ env: { ...ENV, [name]: '' }, connect: async () => { connected = true; } }), new RegExp(name));
    assert.equal(connected, false);
  }
});

test('refuses to run when the open workspace has another name, and changes nothing', async () => {
  for (const workspace of ['My private notes', null]) {
    const page = fakePage({ workspace, hotReload: null });
    await assert.rejects(openOn(page), /workspace/);
    assert.equal(page.pushed.length, 0);
    assert.equal(page.storage.size, 0);
    assert.equal(page.calls.length, 0);
  }
});

test('refuses to run when Thymer does not enable hot reload', async () => {
  const page = fakePage({ hotReload: null, restoresHotReload: false });
  await assert.rejects(openOn(page), /hot reload/);
  assert.equal(page.pushed.length, 0);
});

test('creates "Prose helper" once and enables hot reload on it without a click', async () => {
  const page = fakePage({ hotReload: null });
  await (await openOn(page)).close();
  await openOn(page);
  assert.equal(page.plugins.filter((p) => p.name === 'Prose helper').length, 1);
  assert.deepEqual(page.pushed.map(([name]) => name), ['Prose helper', 'Prose helper']);
  assert.equal(page.reloads(), 1);
});

test('trashes each "Prose helper" after the last file, also one of an earlier run, and no other plugin', async () => {
  const page = fakePage();
  page.plugins.push({ ...page.plugins.at(-1), guid: 'second' });
  const files = ['1', '2'].map((n) => `data:text/javascript,export default async (session) => { await session.evaluate(() => window.proseHelper.ws + ${n}); }`);
  const log = [];
  await runClients({ clients: [['desktop', page.connect]], files, env: ENV, log: (line) => log.push(line), timeoutMs: 50, settleMs: 0 });
  assert.deepEqual(page.plugins.map((p) => [p.name, p.trashed]), [['LanguageTool', false], ['Other plugin', false], ['Prose helper', true], ['Prose helper', true]]);
  assert.equal(page.storage.has('hotreload-enabled'), false);
  assert.equal(log.filter((line) => line.startsWith('pass')).length, 2);
  assert.equal(page.plugins.length, 4, 'the second file uses the helper of the first one');
});

test('gives hot reload back to the plugin that had it, also after a stopped run', async () => {
  const page = fakePage({ hotReload: 'Other plugin' });
  page.storage.set('hotreload-code', 'their code');
  const before = [...page.storage];
  await openOn(page);
  const session = await openOn(page);
  assert.deepEqual(new Set(page.pushed.map(([name]) => name)), new Set(['Prose helper']));
  await session.close();
  assert.deepEqual([...page.storage].filter(([key]) => key.startsWith('hotreload-') && page.storage.get(key)), before);
  await sleep(5);
  assert.equal(page.reloads(), 2);
});

test('gets the answer of a page function also when the browser frees its memory just after the function ends', async () => {
  const page = fakePage();
  const session = await openOn(page);
  setFlagsFromString('--expose-gc');
  const globals = vm.createContext({ setTimeout, queueMicrotask, collect: vm.runInNewContext('gc') });
  // As the debugger of Chromium 150, this holds the promise only weakly until its answer is on the way.
  const weakly = (promise) => {
    const held = new WeakRef(promise);
    const { promise: answer, resolve } = Promise.withResolvers();
    promise.then((value) => resolve(held.deref() ? { result: { value } } : { exceptionDetails: { text: 'Promise was collected' } }));
    return answer;
  };
  page.client.Runtime.evaluate = ({ expression }) => weakly(vm.runInContext(expression, globals));
  assert.equal(await session.evaluate(async () => {
    await new Promise((done) => { setTimeout(done, 1); });
    queueMicrotask(() => collect());
    return 'the end';
  }), 'the end');
});

test('loads the page again only when Thymer has saved its changes', async () => {
  const page = fakePage({ unsaved: 2 });
  const { evaluate } = await openOn(page);
  const answers = [];
  for (let i = 0; i < 3; i++) {
    answers.push([await evaluate(reloadPage), await evaluate(() => Boolean(window.proseOld))]);
    await sleep(5);
  }
  assert.deepEqual(answers, [[false, false], [false, false], [true, true]]);
  assert.equal(page.reloads(), 1);
});

test('creates its note in "Notes", and never in the journal', async () => {
  const session = await openOn(fakePage());
  assert.match(await session.createNote(), /^note-/);
});

test('trashes a note again when Thymer lost the trash call', async () => {
  const page = fakePage();
  const session = await openOn(page);
  const guid = await session.createNote();
  await session.close();
  page.records.get(guid).trashed = false;
  await openOn(page);
  assert.equal(page.records.get(guid).trashed, true);
});

test('waits for a note that Thymer does not show for a moment', async () => {
  const page = fakePage();
  const session = await openOn(page, { timeoutMs: 2000 });
  page.hideRecords(1);
  const guid = await session.createNote();
  assert.equal(await session.evaluate((id) => window.proseHelper.data.getRecord(id) !== null, guid), true);
  page.hideRecords(1);
  assert.equal(await session.trash(guid), true);
});

/** A session with one note. Like Thymer 1.0.20, `createLineItem` can write a line and still give null, and a read can miss it for a moment. */
function fakeNote(t, { nulls = [], late = 0, refuses = false }) {
  const lines = [];
  let calls = 0;
  let missed = 0;
  const record = {
    async createLineItem(parent, after, type, segments) {
      const answered = !nulls.includes(calls++);
      if (refuses) return null;
      const line = { guid: `line-${calls}`, type, segments, async setHeadingSize(size) { line.size = size; return true; } };
      lines.splice(after ? lines.indexOf(after) + 1 : 0, 0, line);
      if (!answered) missed = late;
      return answered ? line : null;
    },
    getLineItems: async () => (missed-- > 0 ? lines.slice(0, -1) : [...lines]),
  };
  globalThis.window = { proseHelper: { data: { getRecord: () => record } } };
  t.after(() => { delete globalThis.window; });
  t.mock.method(globalThis, 'setTimeout', (done) => setImmediate(done));
  return { lines, session: { evaluate: async (fn, ...args) => fn(...args) } };
}

test('writes each line of a note once, also when Thymer gives null for a line that it wrote', async (t) => {
  const { lines, session } = fakeNote(t, { nulls: [0, 2], late: 2 });
  await findRecord(session);
  const bold = [{ type: 'bold', text: 'c' }];
  assert.deepEqual(await addLines(session, 'note', [['Part', 1], ['same'], ['same'], [bold]]), ['line-1', 'line-2', 'line-3', 'line-4']);
  const text = (value) => [{ type: 'text', text: value }];
  assert.deepEqual(lines.map((l) => [l.type, l.size, l.segments]), [['heading', 1, text('Part')], ['text', undefined, text('same')], ['text', undefined, text('same')], ['text', undefined, bold]]);
});

test('fails when Thymer writes no line', async (t) => {
  const { session } = fakeNote(t, { refuses: true });
  await findRecord(session);
  await assert.rejects(addLines(session, 'note', [['a']]), /Thymer did not create the line/);
});

test('skips a client that is not signed in, and fails when no client is left', async () => {
  const file = new URL('./live/scratch.live.js', import.meta.url).href;
  const out = fakePage({ signedOut: true });
  const lines = [];
  const options = { env: ENV, files: [file], log: (line) => lines.push(line), timeoutMs: 50, settleMs: 0 };
  await runClients({ ...options, clients: [['web', out.connect], ['desktop', fakePage().connect]] });
  assert.deepEqual(lines, ['NOT TESTED web: not signed in', `pass desktop ${file}`]);
  assert.equal(out.calls.length, 0);
  await assert.rejects(runClients({ ...options, clients: [['web', out.connect]] }), /no client/);
});

test('trashes its own note, and never a note that it did not create', async () => {
  const page = fakePage();
  const session = await openOn(page);
  const guid = await session.createNote();
  await assert.rejects(session.trash('foreign'), /did not create/);
  assert.equal(page.records.get('foreign').trashed, false);
  await session.close();
  assert.equal(page.records.get(guid).trashed, true);
  assert.equal(page.records.get('foreign').trashed, false);
});

test('the next run removes the scratch note of a stopped run', async () => {
  const page = fakePage();
  const guid = await (await openOn(page)).createNote();
  assert.equal(page.records.get(guid).trashed, false);
  await openOn(page);
  assert.equal(page.records.get(guid).trashed, true);
  assert.equal(page.records.get('foreign').trashed, false);
});

const showing = (page) => page.panels.map((p) => p.getNavigation().subId ?? p.getNavigation().rootId);
/** A live test that shows a scratch note in the first panel and opens the panel of the plugin. Then it goes on with `end`. */
const movingTest = (end) => `data:text/javascript,${encodeURIComponent(`export default async (session) => {
  const note = await session.createNote();
  await session.evaluate(async (id) => {
    const { ui, ws } = window.proseHelper;
    ui.getPanels()[0].navigateTo({ type: 'edit_panel', rootId: id, subId: null, workspaceGuid: ws });
    (await ui.createPanel({ afterPanel: ui.getPanels()[0] })).navigateTo({ type: 'custom', rootId: null, subId: 'ws1-plugin-9-prose-panel', workspaceGuid: ws });
  }, note);
  ${end}
}`)}`;
const runOn = (page, end, more) => runClients({ env: ENV, files: [movingTest(end)], log: () => {}, timeoutMs: 50, settleMs: 0, clients: [['desktop', page.connect]], ...more });

test('a live test that throws leaves each panel as before', async () => {
  const page = fakePage({ shown: ['note-a', 'note-b'] });
  await assert.rejects(runOn(page, "throw new Error('the test failed')"), /the test failed/);
  assert.deepEqual(showing(page), ['note-a', 'note-b']);
});

test('restores the panels also when they have other IDs after a reload, or when one is gone', async () => {
  for (const change of ["ui.getPanels().forEach((p, i) => { p.getId = () => 'new-' + i; });", 'ui.closePanel(ui.getPanels()[2]);']) {
    const page = fakePage({ shown: ['note-a', 'note-b'] });
    await runOn(page, `await session.evaluate(() => { const { ui } = window.proseHelper; ${change} });`);
    assert.deepEqual(showing(page), ['note-a', 'note-b']);
  }
});

test('restores the panels also when another part of the cleanup fails', async () => {
  const page = fakePage({ shown: ['note-a'] });
  await assert.rejects(runOn(page, "await session.evaluate(() => { window.proseHelper.data.getAllGlobalPlugins = async () => { throw new Error('no plugins'); }; });"), /no plugins/);
  assert.deepEqual(showing(page), ['note-a']);
});

test('a signal stops the test, and leaves each panel as before', async () => {
  const page = fakePage({ shown: ['note-a'] });
  const stop = new AbortController();
  globalThis.proseStop = () => stop.abort(new Error('stopped by SIGINT'));
  await assert.rejects(runOn(page, 'globalThis.proseStop(); await session.evaluate(() => { window.after = true; });', { signal: stop.signal }), /stopped by SIGINT/);
  delete globalThis.proseStop;
  assert.deepEqual(showing(page), ['note-a']);
  assert.equal(page.records.get('note-1').trashed, true);
});

const PROSE = 'thymer-prose:ws1:';
const proseSettings = (page) => [...page.storage].filter(([key]) => key.startsWith(PROSE)).sort();
/** Changes, removes and adds a setting of Prose, as a live test does. */
const CHANGE = `await session.evaluate((p) => { localStorage.setItem(p + 'own', '[1]'); localStorage.removeItem(p + 'rules'); localStorage.setItem(p + 'allowed', '[2]'); }, '${PROSE}');`;
const withSettings = () => {
  const page = fakePage();
  page.storage.set(`${PROSE}own`, '[]').set(`${PROSE}rules`, '{"state":{}}');
  return [page, proseSettings(page)];
};

test('a live test that throws, or that a signal stops, leaves the settings of Prose as before', async () => {
  for (const [end, reason] of [["throw new Error('the test failed');", /the test failed/], ['globalThis.proseStop(); await session.evaluate(() => {});', /stopped by SIGINT/]]) {
    const [page, before] = withSettings();
    const stop = new AbortController();
    globalThis.proseStop = () => stop.abort(new Error('stopped by SIGINT'));
    await assert.rejects(runOn(page, `${CHANGE} ${end}`, { signal: stop.signal }), reason);
    delete globalThis.proseStop;
    assert.deepEqual(proseSettings(page), before);
    assert.equal(page.storage.has('thymer-prose-live:ws1:settings'), false);
  }
});

test('the next run puts back the settings of Prose that a killed run changed', async () => {
  const [page, before] = withSettings();
  await killedRun(page, CHANGE);
  assert.notDeepEqual(proseSettings(page), before);
  await openOn(page);
  assert.deepEqual(proseSettings(page), before);
});

/** A run that is killed after it moved the panels: nothing cleans up. */
const killedRun = async (page, end = '') => {
  const session = await openOn(page);
  await session.save();
  await (await import(movingTest(end))).default(session);
};

test('the next run restores the panels of a killed run, from a record that holds only IDs', async () => {
  const page = fakePage({ shown: ['note-a', 'note-b'] });
  await killedRun(page);
  assert.deepEqual(showing(page), ['note-1', 'ws1-plugin-9-prose-panel', 'note-b']);
  const record = page.storage.get('thymer-prose-live:ws1:panels');
  assert.deepEqual(JSON.parse(record)[0], ['panel-1', { type: 'edit_panel', rootId: 'note-a', subId: null, workspaceGuid: 'ws1' }]);
  assert.doesNotMatch(record, /private/);
  await openOn(page);
  assert.deepEqual(showing(page), ['note-a', 'note-b']);
  assert.equal(page.storage.has('thymer-prose-live:ws1:panels'), false);
});

test('after a killed run, keeps what the user did with the panels since', async () => {
  const page = fakePage({ shown: ['note-a', 'note-b'] });
  await killedRun(page);
  page.panels[0].navigateTo({ type: 'edit_panel', rootId: 'note-c', subId: null, workspaceGuid: 'ws1' });
  page.panels.pop();
  await openOn(page);
  assert.equal(showing(page)[0], 'note-c');
  assert.equal(showing(page).some((id) => id.endsWith('-prose-panel')), false);
});

test('a session of "npm run dev" stores no panels, and closes none', async () => {
  const page = fakePage({ shown: ['note-a', 'note-b'] });
  await (await openOn(page)).close();
  assert.deepEqual(showing(page), ['note-a', 'note-b']);
  assert.equal([...page.storage.keys()].some((key) => key.endsWith(':panels')), false);
});

test('the scratch-note test creates one note and trashes it', async () => {
  const page = fakePage();
  const session = await openOn(page);
  await scratch(session);
  assert.equal(page.records.size, 2);
  assert.equal(page.records.get('note-1').trashed, true);
});

test('the scratch-note test fails when nothing was trashed', async () => {
  const page = fakePage();
  const session = await openOn(page);
  page.records.get = () => undefined;
  await assert.rejects(scratch(session));
});

test('closing the session trashes "Prose (test)"', async () => {
  const page = fakePage();
  const session = await openOn(page);
  await loadPlugin(session, { conf: {}, code: 'class Plugin {}', css: '' });
  await session.close();
  assert.equal(page.plugins.find((p) => p.name === 'Prose (test)').trashed, true);
  assert.equal(page.plugins[0].trashed, false);
});

test('answers a request of LT locally after 200 ms and never passes it on', async (t) => {
  const page = fakePage();
  await openOn(page);
  assert.deepEqual(page.calls[0], ['bypass', { bypass: true }]);
  assert.deepEqual(page.calls[1], ['enable', { patterns: [{ urlPattern: 'https://api.languagetoolplus.com/*' }, { urlPattern: 'https://raw.githubusercontent.com/*' }] }]);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  page.pause({ requestId: 'r1', request: { url: 'https://api.languagetoolplus.com/v2/check' } });
  t.mock.timers.tick(199);
  await flush();
  assert.equal(page.calls.length, 2);
  t.mock.timers.tick(1);
  await flush();
  assert.equal(page.calls.length, 3);
  const [kind, answer] = page.calls[2];
  assert.equal(kind, 'fulfill');
  assert.equal(answer.requestId, 'r1');
  assert.equal(answer.responseCode, 200);
  assert.deepEqual(JSON.parse(Buffer.from(answer.body, 'base64')), { language: { code: 'en-US' }, matches: [] });
});

test('answers the update notice itself, and without a version as if there were no network', async () => {
  const page = fakePage();
  const session = await openOn(page);
  const url = 'https://raw.githubusercontent.com/davdittrich/thymer-textlint/main/thymer-plugin.json';
  const ask = async () => { page.pause({ requestId: 'r1', request: { url, method: 'GET', headers: { Accept: '*/*' } } }); await flush(); return page.calls.at(-1); };
  assert.deepEqual(await ask(), ['fail', { requestId: 'r1', errorReason: 'InternetDisconnected' }]);
  session.publish('1.2.3');
  const [kind, answer] = await ask();
  assert.deepEqual([kind, answer.responseCode, JSON.parse(Buffer.from(answer.body, 'base64'))], ['fulfill', 200, { version: '1.2.3' }]);
  assert.deepEqual(session.asked(), Array(2).fill({ url, method: 'GET', headers: { Accept: '*/*' } }));
});

test('answers LT with one finding for each made-up word "mistaek", at its offset in the text', async (t) => {
  const page = fakePage();
  await openOn(page);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const annotation = [{ text: 'A mistaek.' }, { markup: '\n\n', interpretAs: '\n\n' }, { text: 'No mistake, one mistaek' }];
  const postData = new URLSearchParams({ data: JSON.stringify({ annotation }), language: 'auto' }).toString();
  page.pause({ requestId: 'r1', request: { url: 'https://api.languagetoolplus.com/v2/check', postData } });
  t.mock.timers.tick(200);
  await flush();
  const { matches } = JSON.parse(Buffer.from(page.calls[2][1].body, 'base64'));
  assert.deepEqual(matches.map((m) => [m.offset, m.length, m.replacements]), [[2, 7, [{ value: 'mistake' }]], [28, 7, [{ value: 'mistake' }]]]);
});

test('saves the placeholder key only in the LT workspace and only if no key is stored', async () => {
  const key = 'thymer-lt:ws1:creds';
  const alone = fakePage();
  await openOn(alone);
  assert.equal(alone.storage.has(key), false);

  const page = fakePage({ workspace: 'Test LT' });
  await openOn(page, { workspace: 'LT' });
  const { username, apiKey } = JSON.parse(page.storage.get(key));
  assert.deepEqual([username, apiKey], ['placeholder', 'placeholder']);
  // LT would send the text of real notes with it after the run.
  await (await openOn(page, { workspace: 'LT' })).close();
  assert.equal(page.storage.has(key), false);

  for (const stored of ['{"username":"u","apiKey":"stored"}', '{"username":"u","apiKey":""}']) {
    page.storage.set(key, stored);
    await openOn(page, { workspace: 'LT' });
    assert.equal(page.storage.get(key), stored);
  }
});

test('stops and starts LT, also after a run that left it stopped', async () => {
  const page = fakePage({ workspace: 'Test LT' });
  const session = await openOn(page, { workspace: 'LT' });
  await session.setLt(false);
  assert.equal(page.plugins[0].trashed, true);
  await openOn(page, { workspace: 'LT' });
  assert.equal(page.plugins[0].trashed, false);
});

test('the next run takes the same LT out of the trash when the app ended while LT was off', async () => {
  const page = fakePage({ shown: ['note-a'], workspace: 'Test LT' });
  const session = await openOn(page, { workspace: 'LT' });
  await session.setLt(false);
  const count = page.plugins.length;
  page.restart();
  // Chromium writes the storage of a page to the disk some seconds later, so a killed app can lose what the runner put there.
  page.storage.clear();
  page.storage.set('hotreload-enabled', JSON.stringify({ wsguid: 'ws1', guid: page.plugins.find((p) => p.name === 'Prose helper').guid }));
  await openOn(page, { workspace: 'LT' });
  assert.deepEqual([page.plugins[0].name, page.plugins[0].trashed, page.plugins.length], ['LanguageTool', false, count]);
  assert.deepEqual(showing(page), ['note-a']);
  // The run is over for LT: when the owner puts it in the trash, it stays there.
  page.plugins[0].trashed = true;
  await openOn(page, { workspace: 'LT' });
  assert.equal(page.plugins[0].trashed, true);
});

test('starts LT again without the runner, 30 seconds after the last stop', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const page = fakePage({ workspace: 'Test LT' });
  const session = await openOn(page, { workspace: 'LT' });
  await session.setLt(false);
  await session.setLt(true);
  t.mock.timers.tick(20000);
  await session.setLt(false);
  t.mock.timers.tick(29999);
  assert.equal(page.plugins[0].trashed, true);
  t.mock.timers.tick(1);
  assert.equal(page.plugins[0].trashed, false);
});

test('finds "Prose (test)" or creates it once, also in the trash', async () => {
  const page = fakePage();
  const session = await openOn(page);
  const bundle = { conf: { name: 'Prose (test)' }, code: 'class Plugin {}', css: 'a {}' };
  const count = page.plugins.length;
  const guid = await loadPlugin(session, bundle);
  assert.equal(await loadPlugin(session, bundle), guid);
  await removePlugin(session);
  assert.equal(await loadPlugin(session, bundle), guid);
  assert.equal(page.plugins.length, count + 1);
  const made = page.plugins.at(-1);
  assert.deepEqual([made.name, made.trashed, made.css], ['Prose (test)', false, 'a {}']);
});

test('empties "Prose (test)" and trashes it, and no other plugin', async () => {
  const page = fakePage();
  const session = await openOn(page);
  await loadPlugin(session, { conf: {}, code: 'class Plugin { big = 1; }', css: 'a {}' });
  await removePlugin(session);
  const made = page.plugins.at(-1);
  assert.deepEqual([made.name, made.trashed, made.saved.at(-1), made.css], ['Prose (test)', true, 'class Plugin extends AppPlugin {}', '']);
  assert.equal(page.plugins.filter((p) => p.trashed).length, 1);
});

test('starts the app only if nothing listens on the port', async () => {
  let started = 0;
  const cdp = async () => { if (!started) throw Object.assign(new Error(), { code: 'ECONNREFUSED' }); return 'client'; };
  assert.equal(await connectOrStart({ cdp, port: 9223, start: () => { started++; }, timeoutMs: 2000 }), 'client');
  assert.equal(started, 1);
  assert.equal(await connectOrStart({ cdp, port: 9223, start: () => { started++; }, timeoutMs: 2000 }), 'client');
  assert.equal(started, 1);
});

test('starts Thorium on a hidden screen, with a profile of its own and never the one of the owner, with the password store of the desktop, and only if none runs', () => {
  const launched = [];
  const web = ({ status = 1, error, desktop = 'XFCE' } = {}) => startWeb({
    desktop, profile: '/state/thorium', run: (command, args) => { if (command === 'gamescope') return { error }; assert.deepEqual([command, args], ['pgrep', ['-if', 'thorium']]); return { status }; }, start: (...args) => { launched.push(args); return 'child'; },
  });
  // 0: a match. 2 and 3: pgrep failed. null: pgrep did not start.
  for (const status of [0, 2, 3, null]) assert.throws(() => web({ status }), { code: 'NOT_TESTED' });
  assert.throws(() => web({ error: Object.assign(new Error(), { code: 'ENOENT' }) }), { code: 'NOT_TESTED' });
  assert.throws(() => web({ desktop: '' }), { code: 'NOT_TESTED' });
  assert.deepEqual(launched, []);
  assert.equal(web(), 'child');
  assert.deepEqual(launched, [['gamescope', ['--backend', 'headless', '-W', '1600', '-H', '1000', '--', 'env', 'XDG_CURRENT_DESKTOP=XFCE',
    'thorium-browser', '--ozone-platform=x11', '--remote-debugging-port=9222', '--user-data-dir=/state/thorium', '--no-first-run', '--disable-frame-rate-limit']]]);
});

/** A browser with these tabs. `log` gets each call that opens, closes or reads something. */
function fakeBrowser(urls, log) {
  const tabs = urls.map((url, i) => ({ id: `tab-${i}`, type: 'page', url }));
  const cdp = async ({ target }) => {
    log.push(['connect', target]);
    return { target, close: async () => {}, Network: { enable: async () => {}, setBypassServiceWorker: async () => {} }, Fetch: { requestPaused: () => {}, enable: async () => { log.push(['no text to LT', target]); } }, Browser: { close: async () => { log.push(['close browser']); } } };
  };
  cdp.List = async () => tabs;
  cdp.New = async ({ url }) => { log.push(['new', url]); return { id: 'own' }; };
  cdp.Close = async ({ id }) => { log.push(['close', id]); };
  return cdp;
}

test('uses its own tab in Thorium, keeps the text of the other Thymer tabs from LT, and closes its tab and the browser', async () => {
  const log = [];
  const child = screen();
  const web = hiddenWeb({ desktop: fakeApp(null, log), cdp: fakeBrowser(['https://example.org/', 'https://acme.thymer.com/x'], log), start: () => child, timeoutMs: 50, settleMs: 0, closeMs: 50 });
  assert.equal((await web.connect()).target, 'own');
  assert.equal((await web.connect()).target, 'own');
  await web.close();
  await ended(child);
  assert.deepEqual(log, [['connect', 'tab-1'], ['no text to LT', 'tab-1'], ['new', 'https://acme.thymer.com'], ['connect', 'own'], ['connect', 'own'], ['close', 'own'], ['connect', undefined], ['close browser']]);
});

/** The desktop app, with the address of its page. `log` gets each call. */
const fakeApp = (origin, log) => ({
  connect: async () => {
    log.push(['open app']);
    if (!origin) throw Object.assign(new Error('the desktop app already runs'), { code: 'NOT_TESTED' });
    return { Runtime: { evaluate: async ({ expression }) => ({ result: { value: vm.runInNewContext(expression, { location: { origin } }) } }) }, close: async () => { log.push(['leave app']); } };
  },
  close: async () => { log.push(['close app']); },
});

test('without a tab of Thymer, takes the address from the desktop app, closes the app, and opens its own tab', async (t) => {
  const log = [];
  const child = screen();
  const printed = ['log', 'error'].map((name) => t.mock.method(console, name, () => {}));
  const web = hiddenWeb({ desktop: fakeApp('https://acme.thymer.com', log), cdp: fakeBrowser(['https://example.org/'], log), start: () => child, timeoutMs: 50, settleMs: 0, closeMs: 50 });
  assert.equal((await web.connect()).target, 'own');
  assert.equal((await web.connect()).target, 'own');
  await web.close();
  await ended(child);
  assert.deepEqual(log, [['open app'], ['leave app'], ['close app'], ['new', 'https://acme.thymer.com'], ['connect', 'own'], ['connect', 'own'], ['close', 'own'], ['connect', undefined], ['close browser']]);
  for (const { mock } of printed) assert.equal(mock.callCount(), 0);
});

test('with an address from neither the browser nor the app, the web is not tested, and the browser still closes cleanly', async () => {
  const log = [];
  const child = screen();
  const web = hiddenWeb({ desktop: fakeApp(null, log), cdp: fakeBrowser(['https://example.org/'], log), start: () => child, timeoutMs: 50, settleMs: 0, closeMs: 50 });
  await assert.rejects(web.connect(), { code: 'NOT_TESTED', message: /the desktop app already runs/ });
  await web.close();
  await ended(child);
  assert.deepEqual(log, [['open app'], ['close app'], ['connect', undefined], ['close browser']]);
});

test('closes each client before the next one starts, also if it is not tested', async () => {
  const log = [];
  const client = (name, page) => [name, () => { log.push(`open ${name}`); return page.connect(); }, async () => { log.push(`close ${name}`); }];
  const file = new URL('./live/scratch.live.js', import.meta.url).href;
  await runClients({ env: ENV, files: [file], log: () => {}, timeoutMs: 50, settleMs: 0, clients: [client('web', fakePage({ signedOut: true })), client('desktop', fakePage())] });
  assert.deepEqual(log, ['open web', 'close web', 'open desktop', 'close desktop']);
});

test('skips the web client when Thorium already runs, and tests the desktop app', async () => {
  const file = new URL('./live/scratch.live.js', import.meta.url).href;
  const lines = [];
  const web = hiddenWeb({ desktop: fakeApp(null, []), start: () => startWeb({ run: () => ({ status: 0 }), start: () => assert.fail('started Thorium') }) });
  await runClients({ env: ENV, files: [file], log: (line) => lines.push(line), timeoutMs: 50, settleMs: 0, clients: [['web', web.connect, web.close], ['desktop', fakePage().connect]] });
  assert.deepEqual(lines, ['NOT TESTED web: Thorium already runs', `pass desktop ${file}`]);
});

test('starts the desktop app on a hidden screen, and never on the screen of the user', () => {
  const launched = [];
  const desktop = ({ running = false, error } = {}) => startDesktop({ app: '/opt/thymer', running: () => running, run: () => ({ error }), start: (...args) => { launched.push(args); } });
  assert.throws(() => desktop({ running: true }), { code: 'NOT_TESTED' });
  assert.throws(() => desktop({ error: Object.assign(new Error(), { code: 'ENOENT' }) }), { code: 'NOT_TESTED' });
  assert.deepEqual(launched, []);
  desktop();
  assert.deepEqual(launched, [['gamescope', ['--backend', 'headless', '-W', '1600', '-H', '1000', '--', '/opt/thymer', '--remote-debugging-port=9223', '--disable-frame-rate-limit']]]);
});

/** A program that starts another one, as gamescope does. */
const screen = () => spawn('sh', ['-c', 'sleep 60 & wait'], { detached: true, stdio: 'ignore' });
/** Resolves when no process of the group is left. The test fails by its time limit otherwise. */
const ended = async (child) => {
  for (;;) {
    try { process.kill(-child.pid, 0); } catch (error) { assert.equal(error.code, 'ESRCH'); return; }
    await sleep(10);
  }
};

test('a hidden app that does not start is not tested, and leaves no process', async () => {
  const child = screen();
  const exit = once(child, 'exit');
  // Never the default `close`: it sends Browser.close to the real port 9223 and ends a running app.
  const close = async () => { throw new Error('nothing listens'); };
  const desktop = hiddenDesktop({ app: 'x', start: () => child, connect: async () => { throw new Error('no page'); }, close });
  await assert.rejects(desktop.connect(), { code: 'NOT_TESTED' });
  await desktop.close();
  await exit;
  await ended(child);
});

test('starts the hidden app once, and ends its screen when the app closes or hangs', async () => {
  for (const hangs of [false, true]) {
    const child = screen();
    const exit = once(child, 'exit');
    let started = 0;
    const desktop = hiddenDesktop({
      app: 'x', settleMs: 0, closeMs: 100, connect: async () => 'client',
      start: () => { started++; return child; },
      close: async () => { if (!hangs) process.kill(-child.pid, 'SIGTERM'); },
    });
    assert.equal(await desktop.connect(), 'client');
    assert.equal(await desktop.connect(), 'client');
    assert.equal(started, 1);
    await desktop.close();
    await exit;
    assert.equal(child.signalCode, hangs ? 'SIGKILL' : 'SIGTERM');
    await ended(child);
  }
});

test('closes a program that ends the connection before it answers', async () => {
  let closed = 0;
  await closeProgram({ port: 9223, cdp: async () => ({ Browser: { close: async () => { closed++; throw new Error('WebSocket connection closed'); } } }) });
  assert.equal(closed, 1);
});

test('takes only a page of a Thymer account', () => {
  const page = (url, type = 'page') => ({ url, type });
  const good = page('https://acme.thymer.com/');
  assert.equal(thymerTarget([page('https://www.thymer.com/'), page('https://thymer.com/'), page('https://acme.thymer.com.evil.test/'), page('https://acme.thymer.com/', 'worker'), good]), good);
});
