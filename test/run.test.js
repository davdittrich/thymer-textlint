import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import vm from 'node:vm';
import { setImmediate as flush, setTimeout as sleep } from 'node:timers/promises';
import { closeProgram, connectOrStart, hiddenDesktop, open, runClients, startDesktop, startWeb, thymerTarget } from './live/run.js';
import { loadPlugin, removePlugin } from './live/plugin.js';
import scratch from './live/scratch.live.js';

const ENV = { PROSE_WORKSPACE_LT: 'Test LT', PROSE_WORKSPACE_ALONE: 'Test Alone', PROSE_DESKTOP_APP: '/opt/thymer' };

/** A Thymer page: the globals that the runner's expressions reach, in their own realm. */
function fakePage({ workspace = 'Test Alone', hotReload = 'Prose helper', restoresHotReload = true, signedOut = false } = {}) {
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
    getPluginByGuid: (guid) => plugins.filter((p) => p.guid === guid).map(api)[0] ?? null,
    createGlobalPlugin: async () => api(plugin('New Plugin')),
  };
  const storage = new Map();
  const globals = vm.createContext({
    document: { querySelector: (selector) => (selector.includes('password') ? (signedOut ? {} : null)
      : workspace === null || signedOut ? null : { textContent: ` ${workspace} ` }) },
    localStorage: { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, String(v)), removeItem: (k) => storage.delete(k) },
    CSS: { highlights: { has: (name) => highlights.has(name) } },
    setTimeout, clearTimeout, data,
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
    vm.runInContext(`{ class AppPlugin { constructor() { this.data = data; } getWorkspaceGuid() { return 'ws1'; } }\n${code}\nnew Plugin().onLoad(); }`, globals);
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
    Page: { reload: async () => { reloads++; load(); }, bringToFront: async () => {} },
    Network: { enable: async () => {}, setBypassServiceWorker: async (a) => { calls.push(['bypass', a]); } },
    Fetch: {
      enable: async (a) => { calls.push(['enable', a]); },
      requestPaused: (handler) => { paused = handler; },
      fulfillRequest: async (a) => { calls.push(['fulfill', a]); },
      continueRequest: async (a) => { calls.push(['continue', a]); },
    },
    close: async () => {},
  };
  return { client, records, plugins, storage, pushed, calls, reloads: () => reloads, hideRecords: (reads) => { hidden = reads; }, pause: (event) => paused(event), connect: async () => client };
}

const openOn = (page, more) => open({ env: ENV, connect: page.connect, timeoutMs: 50, settleMs: 0, ...more });

test('refuses to run when a workspace variable is missing, before it connects', async () => {
  for (const name of Object.keys(ENV)) {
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

test('gives hot reload back to the plugin that had it, also after a stopped run', async () => {
  const page = fakePage({ hotReload: 'Other plugin' });
  page.storage.set('hotreload-code', 'their code');
  const before = [...page.storage];
  await openOn(page);
  const session = await openOn(page);
  assert.deepEqual(new Set(page.pushed.map(([name]) => name)), new Set(['Prose helper']));
  await session.close();
  assert.deepEqual([...page.storage].filter(([key]) => key.startsWith('hotreload-') && page.storage.get(key)), before);
  assert.equal(page.reloads(), 2);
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
  assert.deepEqual(page.calls[1], ['enable', { patterns: [{ urlPattern: 'https://api.languagetoolplus.com/*' }] }]);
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

test('starts Thorium with the port only if pgrep finds none', () => {
  const launched = [];
  const web = (status) => startWeb({ run: (...args) => { assert.deepEqual(args, ['pgrep', ['-if', 'thorium']]); return { status }; }, start: (...args) => launched.push(args) });
  // 0: a match. 2 and 3: pgrep failed. null: pgrep did not start.
  for (const status of [0, 2, 3, null]) assert.throws(() => web(status), { code: 'NOT_TESTED' });
  assert.deepEqual(launched, []);
  web(1);
  assert.deepEqual(launched, [['thorium-browser', ['--remote-debugging-port=9222', '--restore-last-session']]]);
});

test('skips the web client when Thorium runs without the port, and tests the desktop app', async () => {
  const file = new URL('./live/scratch.live.js', import.meta.url).href;
  const lines = [];
  const cdp = async () => { throw Object.assign(new Error(), { code: 'ECONNREFUSED' }); };
  const web = () => connectOrStart({ cdp, port: 9222, start: () => startWeb({ run: () => ({ status: 0 }), start: () => assert.fail('started Thorium') }), timeoutMs: 50 });
  await runClients({ env: ENV, files: [file], log: (line) => lines.push(line), timeoutMs: 50, settleMs: 0, clients: [['web', web], ['desktop', fakePage().connect]] });
  assert.deepEqual(lines, ['NOT TESTED web: Thorium runs without debugger port 9222', `pass desktop ${file}`]);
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
  const desktop = hiddenDesktop({ app: 'x', start: () => child, connect: async () => { throw new Error('no page'); } });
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
