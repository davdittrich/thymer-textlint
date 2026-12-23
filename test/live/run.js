// The runner of the tests inside Thymer: node test/live/run.js [file]. See "Inside Thymer" in the design.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, readlinkSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import CDP from 'chrome-remote-interface';
import { reloadPage, removePlugin } from './plugin.js';

const VARIABLES = ['PROSE_WORKSPACE_LT', 'PROSE_WORKSPACE_ALONE', 'PROSE_DESKTOP_APP'];
const LT_SERVER = 'https://api.languagetoolplus.com/*';
const GITHUB = 'https://raw.githubusercontent.com/*';
// The SDK has no call for the workspace name, so the runner reads the workspace button (seen in Thymer 1.0.20).
// A wrong selector finds nothing, and the runner refuses to run.
const WORKSPACE_NAME = '.id--workspace-button .overflow-ellipsis';
const HELPER = 'Prose helper';
const KEY_CODES = { Backspace: 8, Tab: 9, Enter: 13, Escape: 27, ' ': 32, End: 35, Home: 36, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Delete: 46 };
// Thymer drops a write when the page closes right after it (thymer-jira, docs/probe-results.md, kvl7.69).
export const SETTLE_MS = 10000;
const notTested = (reason) => Object.assign(new Error(reason), { code: 'NOT_TESTED' });

/** The files that the runner keeps between two runs. @param {Record<string, string | undefined>} env */
const stateDir = (env) => join(env.XDG_STATE_HOME || join(homedir(), '.local', 'state'), 'thymer-prose-live');

/** @param {{ type: string, url: string }[]} targets the first page of a Thymer account */
export const thymerTarget = (targets) => targets.find((t) => t.type === 'page' && URL.canParse(t.url)
  && /^https:\/\/(?!(www|register)\.)[a-z0-9-]+\.thymer\.com$/.test(new URL(t.url).origin));

/** The first truthy value of `read`, or null after `timeoutMs`. */
async function until(read, timeoutMs) {
  for (const end = Date.now() + timeoutMs; ;) {
    const value = await read();
    if (value) return value;
    if (Date.now() > end) return null;
    await sleep(Math.min(100, timeoutMs));
  }
}

/** A debugger client on `port`. Calls `start` once, and only if nothing listens there. */
export async function connectOrStart({ cdp = CDP, port, start, timeoutMs = 60000 }) {
  let started = false;
  let last;
  const client = await until(async () => {
    try {
      return await cdp({ port, target: thymerTarget });
    } catch (error) {
      last = error;
      if (!started && error.code === 'ECONNREFUSED') {
        started = true;
        start();
      }
      return null;
    }
  }, timeoutMs);
  if (!client) throw new Error(`no Thymer page on port ${port} (${last.code ?? last.name}). Close the program that should own this port, open the test workspace in it, and run again.`);
  return client;
}

/** Closes the program on `port`. */
export async function closeProgram({ cdp = CDP, port }) {
  const client = await cdp({ port });
  // The program often ends the connection before it answers.
  await client.Browser.close().catch(() => {});
}

// The functions below run in the page. They reach only its globals.
const readAccount = (selector) => {
  const name = document.querySelector(selector)?.textContent.trim();
  return name ? { name } : document.querySelector('input[type=password]') && { signedOut: true };
};
const hotReloadName = () => { const { hotReloadEnabled, name } = window.debugPing?.() ?? {}; return hotReloadEnabled ? name : null; };
const findOrCreateHost = async ({ data }, name) => {
  const found = (await data.getAllGlobalPlugins()).find((p) => p.getName() === name);
  if (found) return found.getGuid();
  const host = await data.createGlobalPlugin();
  if (!await host?.savePlugin({ ver: 1, name, icon: 'ti-flask', custom: {} }, 'class Plugin extends AppPlugin {}')) throw new Error(`Thymer did not create "${name}"`);
  return host.getGuid();
};
const HOT_RELOAD = ['enabled', 'code', 'config', 'css'].map((k) => `hotreload-${k}`);
const SAVED_HOT_RELOAD = 'thymer-prose-live:hotreload';
const setHotReload = (plugin, guid, keys, saved) => {
  // Another plugin has hot reload: the runner gives it back at the end.
  if (localStorage.getItem(keys[0])) localStorage.setItem(saved, JSON.stringify(keys.map((k) => [k, localStorage.getItem(k)])));
  for (const key of keys) localStorage.setItem(key, '');
  localStorage.setItem(keys[0], JSON.stringify({ wsguid: plugin.getWorkspaceGuid(), guid }));
};
const giveBackHotReload = (saved) => {
  const values = JSON.parse(localStorage.getItem(saved) ?? 'null');
  if (!values) return false;
  for (const [key, value] of values) value === null ? localStorage.removeItem(key) : localStorage.setItem(key, value);
  localStorage.removeItem(saved);
  return true;
};
/** Trashes each plugin with this name, also one that an earlier run left, and hot reload no longer points at it. Gives their number. */
const trashHost = async (name, keys, saved) => {
  const { data } = window.proseHelper;
  const hosts = (await data.getAllGlobalPlugins()).filter((p) => p.getName() === name);
  const isHost = (value) => hosts.some((p) => p.getGuid() === JSON.parse(value || '{}').guid);
  if (isHost(JSON.parse(localStorage.getItem(saved) ?? '[]')[0]?.[1])) localStorage.removeItem(saved);
  if (isHost(localStorage.getItem(keys[0]))) for (const key of localStorage.getItem(saved) ? [] : keys) localStorage.removeItem(key);
  for (const host of hosts) host.trashPlugin();
  return hosts.length;
};
const owned = (key) => JSON.parse(localStorage.getItem(key) ?? '[]');
const createScratch = async (key) => {
  const collections = await window.proseHelper.data.getAllCollections();
  const collection = collections.find((c) => c.getName() === 'Notes') ?? collections.find((c) => !c.isJournalPlugin());
  const guid = collection.createRecord(`Prose scratch ${Date.now()}`);
  if (!guid) throw new Error('createRecord gave no note');
  localStorage.setItem(key, JSON.stringify([...JSON.parse(localStorage.getItem(key) ?? '[]'), guid]));
  return guid;
};
const trashScratch = (key, guid) => {
  const notes = JSON.parse(localStorage.getItem(key) ?? '[]');
  if (!notes.includes(guid)) throw new Error('the runner did not create this note');
  const record = window.proseHelper.data.getRecord(guid);
  if (!record) return false;
  // shortcut: the note stays in the list, so the next run trashes it again if Thymer lost this call. The list only
  // grows, by 40 bytes per note. Shorten it when it gets slow.
  record.trash();
  return true;
};
/** Only the IDs: `state` of a panel can hold more. */
const savePanels = (key) => localStorage.setItem(key, JSON.stringify(window.proseHelper.ui.getPanels().map((p) => {
  const { type = null, rootId = null, subId = null, workspaceGuid = null } = p.getNavigation() ?? {};
  return [p.getId(), { type, rootId, subId, workspaceGuid }];
})));
/**
 * Shows in each panel what `savePanels` stored, and closes the panels that the run added. Gives true, and forgets the
 * stored panels, when nothing is left to change. fresh: the run is still going, so any difference comes from it. After a
 * killed run, the user can have moved a panel, so only the panels that still show something of the runner change.
 */
const restorePanels = async (key, notesKey, fresh) => {
  const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
  if (!saved) return true;
  const { ui } = window.proseHelper;
  const notes = JSON.parse(localStorage.getItem(notesKey) ?? '[]');
  const scratch = (p) => notes.includes(p.getNavigation()?.rootId);
  const ours = (p) => scratch(p) || Boolean(p.getNavigation()?.subId?.endsWith('-prose-panel'));
  const same = (p, to) => ['type', 'rootId', 'subId'].every((k) => (p.getNavigation()?.[k] ?? null) === to[k]);
  const left = new Set(ui.getPanels());
  const found = new Map();
  const pair = (fits) => {
    for (const entry of saved.filter((e) => !found.has(e))) {
      const panel = [...left].find((p) => fits(p, entry));
      if (panel) found.set(entry, panel);
      left.delete(panel);
    }
  };
  pair((p, [, to]) => same(p, to));
  pair((p, [id]) => p.getId() === id && (fresh || ours(p)));
  // A panel can have another ID after a reload. The order stays.
  pair(scratch);
  pair((p) => fresh || ours(p));
  let changes = 0;
  let afterPanel;
  for (const entry of saved) {
    const [, to] = entry;
    let panel = found.get(entry);
    if (!to.type || (!panel && !fresh)) continue;
    panel ??= await ui.createPanel({ afterPanel });
    if (!panel) throw new Error('Thymer did not open a panel again');
    afterPanel = panel;
    if (same(panel, to)) continue;
    panel.navigateTo(to);
    changes++;
  }
  for (const panel of [...left].filter(ours)) {
    ui.closePanel(panel);
    changes++;
  }
  if (!changes) localStorage.removeItem(key);
  return !changes;
};
const saveSettings = (key, prefix) => localStorage.setItem(key, JSON.stringify(Object.entries(localStorage).filter(([k]) => k.startsWith(prefix))));
/** Puts back what `saveSettings` stored, and forgets it. */
const restoreSettings = (key, prefix) => {
  const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
  if (!saved) return;
  for (const k of Object.keys(localStorage)) if (k.startsWith(prefix)) localStorage.removeItem(k);
  for (const [k, value] of saved) localStorage.setItem(k, value);
  localStorage.removeItem(key);
};
const savePlaceholder = (key) => {
  const stored = JSON.parse(localStorage.getItem(key) ?? 'null');
  if (stored?.apiKey || stored?.username) return;
  localStorage.setItem(key, JSON.stringify({ username: 'placeholder', apiKey: 'placeholder', savedAt: Date.now() }));
};
const removePlaceholder = (key) => {
  if (JSON.parse(localStorage.getItem(key) ?? 'null')?.username === 'placeholder') localStorage.removeItem(key);
};
const findLt = async () => {
  const lt = (await window.proseHelper.data.getAllGlobalPlugins()).find((p) => p.getName() === 'LanguageTool');
  if (!lt) throw new Error('no plugin "LanguageTool" in this workspace');
  return lt.getGuid();
};
const switchLt = async (guid, on) => {
  const { data, ui, ws } = window.proseHelper;
  let plugin = data.getPluginByGuid(guid);
  if (!plugin && on) {
    // After a restart, the SDK finds a trashed plugin only when the list of plugins has shown it (read in the code of Thymer 1.0.20).
    const panel = await ui.createPanel({ afterPanel: ui.getPanels().at(-1) });
    panel.navigateTo({ type: 'dialog_container', rootId: null, subId: 'plugins-dialog', workspaceGuid: ws, state: {} });
    for (let i = 0; !plugin && i < 100; i++) {
      panel.getElement()?.querySelector('[event=onShowTrashed]')?.click();
      plugin = data.getPluginByGuid(guid);
      if (!plugin) await new Promise((done) => setTimeout(done, 100));
    }
    ui.closePanel(panel);
  }
  if (!plugin) throw new Error('Thymer does not find the plugin "LanguageTool", also not in the trash');
  clearTimeout(window.proseLtTimer);
  if (on) plugin.untrashPlugin();
  else {
    // The page starts LT itself if the runner dies.
    // shortcut: a test has 30 seconds without LT. Raise this when a test needs more.
    window.proseLtTimer = setTimeout(() => plugin.untrashPlugin(), 30000);
    plugin.trashPlugin();
  }
  for (let i = 0; CSS.highlights.has('lt-issue') !== on; i++) {
    if (i === 100) throw new Error(`LanguageTool did not ${on ? 'start' : 'stop'}`);
    await new Promise((done) => setTimeout(done, 100));
  }
};

/** The findings of LT in a request: one for each "mistaek", a made-up word of the speed test. @param {string} [postData] */
function ltMatches(postData) {
  const { annotation = [] } = JSON.parse(new URLSearchParams(postData).get('data') ?? '{}');
  const text = annotation.map((a) => a.text ?? a.markup).join('');
  return [...text.matchAll(/mistaek/g)].map(({ index, 0: { length } }) => ({
    message: 'Possible spelling mistake.', offset: index, length, replacements: [{ value: 'mistake' }],
    rule: { id: 'PROSE_TEST', issueType: 'misspelling', category: { id: 'TYPOS', name: 'Possible Typo' } },
  }));
}

/**
 * Answers each request of LT after `net.ms`, and the one of the update notice. None is ever continued, so nothing leaves the computer.
 * newest: the version that the public file names. Without it, that request fails. asked: collects those requests.
 * @param {any} client @param {{ ms: number, newest?: string | null, asked?: object[] }} net
 */
async function answerLt({ Network, Fetch }, net) {
  const pending = new Set();
  const send = (requestId, body) => Fetch.fulfillRequest({
    requestId,
    responseCode: 200,
    responseHeaders: [{ name: 'Access-Control-Allow-Origin', value: '*' }, { name: 'Content-Type', value: 'application/json' }],
    body: Buffer.from(JSON.stringify(body)).toString('base64'),
  });
  Fetch.requestPaused(({ requestId, request }) => {
    if (request.url.startsWith(GITHUB.slice(0, -1))) {
      net.asked?.push(request);
      (net.newest ? send(requestId, { version: net.newest }) : Fetch.failRequest({ requestId, errorReason: 'InternetDisconnected' }))
        .catch((error) => console.error(`a request for the newest version was not answered (${error.name})`));
      return;
    }
    const { pathname } = new URL(request.url);
    const body = pathname.endsWith('/languages') ? []
      : pathname.endsWith('/words/add') ? { added: false }
        : { language: { code: 'en-US' }, matches: ltMatches(request.postData) };
    const job = new Promise((done) => setTimeout(done, net.ms)).then(() => send(requestId, body))
      // A reload drops the request. It stays unsent.
      .catch((error) => console.error(`a request of LT was not answered (${error.name})`))
      .finally(() => pending.delete(job));
    pending.add(job);
  });
  // A service worker of Thymer would send the request from a target that this session does not intercept.
  await Network.enable();
  await Network.setBypassServiceWorker({ bypass: true });
  await Fetch.enable({ patterns: [{ urlPattern: LT_SERVER }, { urlPattern: GITHUB }] });
  return () => Promise.all(pending);
}

/**
 * Runs in the page, on the answer of a function. The debugger of Chromium 150 holds a promise only weakly. If the browser
 * frees its memory between the end of the promise and the answer, the debugger says "Promise was collected". So this
 * keeps the promise until the answer is on its way. A promise that nothing can end still gives that error.
 */
const kept = (answer) => {
  const keep = () => { setTimeout(() => answer); };
  answer?.then?.(keep, keep);
  return answer;
};

/**
 * Runs `fn(plugin, ...args)` in the page, with any loaded plugin as the first argument. The debugger finds the plugins
 * in memory, so this needs no hot reload.
 */
async function withPlugin({ Runtime }, fn, ...args) {
  const { result: base } = await Runtime.evaluate({
    expression: '(() => { let p = JournalCorePlugin.prototype; for (let up; (up = Object.getPrototypeOf(p)) !== Object.prototype;) p = up; return p; })()',
  });
  const { objects } = await Runtime.queryObjects({ prototypeObjectId: base.objectId });
  const { result, exceptionDetails } = await Runtime.callFunctionOn({
    objectId: objects.objectId,
    functionDeclaration: `function (...args) { return (${kept})((${fn})(this.find((p) => p.data?.createGlobalPlugin && p.getWorkspaceGuid), ...args)); }`,
    arguments: args.map((value) => ({ value })), awaitPromise: true, returnByValue: true,
  });
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description?.split('\n')[0] ?? exceptionDetails.text);
  return result.value;
}

/** Points hot reload at the plugin "Prose helper", which it creates if it is missing. Never at a plugin of another project. */
async function enableHotReload(client, evaluate, { timeoutMs, settleMs }) {
  if (await evaluate((key) => localStorage.getItem(key) !== null, HOT_RELOAD[0]) && await until(() => evaluate(hotReloadName), timeoutMs) === HELPER) return;
  // Thymer loads all plugins in one step. Before that step the helper would look absent, and a second one would follow.
  const loaded = await until(() => withPlugin(client, (plugin) => Boolean(plugin)).catch(() => false), timeoutMs);
  if (!loaded) throw new Error('Thymer loaded no plugin, so hot reload cannot start');
  const guid = await withPlugin(client, findOrCreateHost, HELPER);
  await withPlugin(client, setHotReload, guid, HOT_RELOAD, SAVED_HOT_RELOAD);
  await sleep(settleMs);
  if (!await until(() => evaluate(reloadPage), timeoutMs)) throw new Error('Thymer does not save its changes, so the page cannot load again');
  // The name shows last, about one second after the plugins.
  const ready = async () => await evaluate(hotReloadName) === HELPER && (await evaluate(readAccount, WORKSPACE_NAME))?.name;
  if (await until(() => ready().catch(() => false), timeoutMs)) return;
  throw new Error('Thymer did not enable hot reload on "Prose helper"');
}

/** Runs functions in the page of a debugger client. */
const evaluator = ({ Runtime }) => async (fn, ...args) => {
  const { result, exceptionDetails } = await Runtime.evaluate({ expression: `(${kept})((${fn})(...${JSON.stringify(args)}))`, awaitPromise: true, returnByValue: true });
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description?.split('\n')[0] ?? exceptionDetails.text);
  return result.value;
};

/** Opens a window of the desktop app for the same account. Gives false in the browser. */
const openWindow = async () => {
  if (!window.thymerDesktopAPI) return false;
  const account = (await window.accounts.getAccounts()).find(({ url }) => new URL(url).origin === location.origin);
  if (!account) throw new Error('the app does not list this account');
  await window.thymerDesktopAPI.newWindow(account.url);
  return true;
};

/**
 * A second client of the same account and workspace, without a sign-in. Thymer reports its edits as those of another device.
 * It has `evaluate`, `window.proseHelper` and no other member of a session.
 */
async function openSecond(first, { cdp, expected, net, timeoutMs }) {
  const { port } = first;
  const pages = async () => (await cdp.List({ port })).filter((t) => t.type === 'page');
  const known = new Set((await pages()).map((t) => t.id));
  const inTab = !await evaluator(first)(openWindow);
  if (inTab) await first.Target.createTarget({ url: await evaluator(first)(() => location.origin) });
  const target = await until(async () => (await pages()).find((t) => !known.has(t.id)), timeoutMs);
  if (!target) throw new Error('no second window opened');
  const client = await cdp({ port, target });
  const evaluate = evaluator(client);
  if (inTab) {
    // The new tab hides the first one, and a hidden page draws no underline. This draws both. With a second window of the
    // browser instead, a page stopped answering in one run.
    await client.Emulation.setFocusEmulationEnabled({ enabled: true });
    await first.Page.bringToFront();
  }
  // The plugins of this window run too, so no request of LT may leave it either.
  const answered = await answerLt(client, net);
  const close = async () => {
    await answered();
    await client.close();
    // `windowClose()` of the app did nothing in some runs.
    await cdp.Close({ port, id: target.id });
    if (!await until(async () => !(await pages()).some((t) => t.id === target.id), timeoutMs)) throw new Error('the second window did not close');
    await first.Page.bringToFront();
  };
  try {
    const name = await until(() => evaluate(readAccount, WORKSPACE_NAME).then((a) => a?.name).catch(() => null), timeoutMs);
    if (name !== expected) throw new Error('the second window shows another workspace, or none');
    const ws = await evaluator(first)(() => window.proseHelper.ws);
    const ready = await until(() => withPlugin(client, ({ data, ui }, ws) => {
      window.proseHelper ??= { data, ui, ws };
      return true;
    }, ws).catch(() => false), timeoutMs);
    if (!ready) throw new Error('the second window loaded no plugin');
    return { evaluate, close };
  } catch (error) {
    await close();
    throw error;
  }
}

/**
 * A session in the test workspace `workspace` ('ALONE' or 'LT'). It refuses before it changes anything, then removes
 * what a stopped run left.
 * @param {{ env: Record<string, string | undefined>, workspace?: 'ALONE' | 'LT', connect: () => Promise<any>, cdp?: any, signal?: AbortSignal, timeoutMs?: number, settleMs?: number }} options
 */
export async function open({ env, workspace = 'ALONE', connect, cdp = CDP, signal, timeoutMs = 60000, settleMs = SETTLE_MS }) {
  const missing = VARIABLES.filter((name) => !env[name]);
  if (missing.length) throw new Error(`set ${missing.join(', ')}`);
  const client = await connect();
  const evaluate = evaluator(client);
  try {
    const expected = env[`PROSE_WORKSPACE_${workspace}`];
    const account = await until(() => evaluate(readAccount, WORKSPACE_NAME), timeoutMs);
    if (account?.signedOut) throw notTested('not signed in');
    const name = account?.name;
    // The name that was found is not printed: it can be private.
    if (name !== expected) throw new Error(`the open workspace ${name ? 'is not' : 'shows no name, so it cannot be'} PROSE_WORKSPACE_${workspace}`);
    const net = { ms: 200, newest: null, asked: [] };
    const answered = await answerLt(client, net);

    await enableHotReload(client, evaluate, { timeoutMs, settleMs });
    const helper = readFileSync(new URL('./helper.js', import.meta.url), 'utf8');
    const pushed = await evaluate((code, name) => {
      delete window.proseHelper;
      return window.refreshPlugin(code, JSON.stringify({ ver: 1, name, icon: 'ti-flask', custom: {} }));
    }, helper, HELPER);
    if (pushed?.success === false) throw new Error('hot reload refused the helper');
    const ws = await until(() => evaluate(() => window.proseHelper?.ws), timeoutMs);
    if (!ws) throw new Error('the helper did not start');

    const notes = `thymer-prose-live:${ws}:notes`;
    const credentials = `thymer-lt:${ws}:creds`;
    // The ID of LT while it is off. A file, because Chromium writes the storage of a page to the disk some seconds later.
    const stoppedLt = join(stateDir(env), `lt-${ws}`);
    const panels = `thymer-prose-live:${ws}:panels`;
    const settings = [`thymer-prose-live:${ws}:settings`, `thymer-prose:${ws}:`];
    const restore = async (fresh) => {
      // Thymer shows a change of a panel a moment later.
      if (!await until(() => evaluate(restorePanels, panels, notes, fresh), timeoutMs)) throw new Error('a panel does not show again what it showed before the run');
    };
    const session = {
      /** After `signal`, each call of a test fails, so the test ends and the runner cleans up. */
      evaluate: async (fn, ...args) => {
        signal?.throwIfAborted();
        return evaluate(fn, ...args);
      },
      /** Makes the page `rate` times slower. 1 is the normal speed, which also returns when the runner disconnects. @param {number} rate */
      slow: (rate) => client.Emulation.setCPUThrottlingRate({ rate }),
      /** Moves the mouse to a point of the page. @param {number} x @param {number} y */
      mouse: (x, y) => client.Input.dispatchMouseEvent({ type: 'mouseMoved', x, y }),
      /** Presses and releases the left button of the mouse at a point. @param {number} x @param {number} y */
      async click(x, y) {
        for (const type of ['mousePressed', 'mouseReleased']) await client.Input.dispatchMouseEvent({ type, x, y, button: 'left', clickCount: 1 });
      },
      /** Presses a key: a name such as "Shift", or one character, which the page gets as text. With `ctrl`, it gets no text. @param {string} key @param {{ ctrl?: boolean }} [options] */
      async key(key, { ctrl = false } = {}) {
        // A page can read these too, and the browser needs them for a key that edits a field.
        const windowsVirtualKeyCode = KEY_CODES[key] ?? (/^[a-z0-9]$/i.test(key) ? key.toUpperCase().charCodeAt(0) : 0);
        const code = /^[a-z]$/i.test(key) ? `Key${key.toUpperCase()}` : /^\d$/.test(key) ? `Digit${key}` : key === ' ' ? 'Space' : key.length > 1 ? key : '';
        const more = { key, modifiers: ctrl ? 2 : 0, windowsVirtualKeyCode, code };
        await client.Input.dispatchKeyEvent({ type: 'keyDown', ...more, ...(key.length === 1 && !ctrl && { text: key }), ...(key === 'Enter' && { text: '\r' }) });
        await client.Input.dispatchKeyEvent({ type: 'keyUp', ...more });
      },
      /** Presses a key that opens the file dialog of the page, and gives this file in its place. No window opens. @param {string} key @param {string} file its full path */
      async chooseFile(key, file) {
        await client.Page.enable();
        await client.Page.setInterceptFileChooserDialog({ enabled: true });
        let node;
        client.once('Page.fileChooserOpened', ({ backendNodeId }) => { node = backendNodeId; });
        await session.key(key);
        if (!await until(async () => node, timeoutMs)) throw new Error('the page opened no file dialog');
        await client.DOM.setFileInputFiles({ files: [file], backendNodeId: node });
      },
      /** Opens a second client of the workspace. The test closes it. */
      second: () => openSecond(client, { cdp, expected, net, timeoutMs }),
      /** Taps on a point with a finger. @param {number} x @param {number} y */
      async tap(x, y) {
        await client.Input.dispatchTouchEvent({ type: 'touchStart', touchPoints: [{ x, y }] });
        await client.Input.dispatchTouchEvent({ type: 'touchEnd', touchPoints: [] });
      },
      /** Gives the page another size, or its own again. The window stays as it is, and the page gets its size back when the runner disconnects. @param {{ width: number, height: number } | null} size */
      size: (size) => (size ? client.Emulation.setDeviceMetricsOverride({ ...size, deviceScaleFactor: 0, mobile: false }) : client.Emulation.clearDeviceMetricsOverride()),
      // While Thymer reloads its list of notes, getRecord does not find a new note for some milliseconds.
      async createNote() {
        const guid = await evaluate(createScratch, notes);
        if (!await until(() => evaluate((id) => window.proseHelper.data.getRecord(id) !== null, guid), timeoutMs)) throw new Error('Thymer does not show the new note');
        return guid;
      },
      trash: async (guid) => await until(() => evaluate(trashScratch, notes, guid), timeoutMs) === true,
      /** The time until LT gets an answer to its next requests. @param {number} ms */
      delayLt: (ms) => { net.ms = ms; },
      /** The version that the update notice finds, or null for no network. @param {string | null} version */
      publish: (version) => { net.newest = version; },
      /** The requests of the update notice, from the first one. */
      asked: () => [...net.asked],
      /** Stops or starts LT. If the run is killed in between, the next `open` starts it. @param {boolean} on */
      async setLt(on) {
        const guid = existsSync(stoppedLt) ? readFileSync(stoppedLt, 'utf8') : await evaluate(findLt);
        if (!on) {
          mkdirSync(stateDir(env), { recursive: true });
          writeFileSync(stoppedLt, guid);
        }
        await evaluate(switchLt, guid, on);
        if (on) rmSync(stoppedLt, { force: true });
      },
      /** Removes what this run or a stopped one left, except the panels. */
      async sweep() {
        if (existsSync(stoppedLt)) await session.setLt(true);
        for (const guid of await evaluate(owned, notes)) await evaluate(trashScratch, notes, guid);
        await evaluate(removePlaceholder, credentials);
      },
      /** `close` shows again what the panels show now, and puts the settings of Prose back. If the run is killed, the next `open` does it. */
      async save() {
        await evaluate(savePanels, panels);
        await evaluate(saveSettings, ...settings);
      },
      /** @param {{ last?: boolean }} [options] last: no other file follows, so the helper goes too */
      async close({ last = false } = {}) {
        const errors = [];
        for (const step of [
          // A test can stop while the page loads again.
          () => until(() => evaluate(() => Boolean(window.proseHelper)).catch(() => false), timeoutMs),
          // The plugin ends before its settings come back and the panels show the notes of the user again. The scratch notes go when no panel shows them.
          () => removePlugin({ evaluate }),
          () => evaluate(restoreSettings, ...settings),
          () => restore(true),
          () => session.sweep(),
          answered,
          async () => { if (last) console.log(`removed "${HELPER}": ${await evaluate(trashHost, HELPER, HOT_RELOAD, SAVED_HOT_RELOAD)}`); },
          async () => {
            if (!await evaluate(giveBackHotReload, SAVED_HOT_RELOAD)) return;
            await sleep(settleMs);
            if (!await until(() => evaluate(reloadPage), timeoutMs)) throw new Error('Thymer does not save its changes, so the page cannot load again');
          },
          () => client.close(),
        ]) await step().catch((error) => errors.push(error));
        if (errors.length) throw errors[0];
      },
    };
    // Without the focus, the page gets no key.
    await client.Page.bringToFront();
    if (await evaluate((key) => localStorage.getItem(key) !== null, panels)) {
      await removePlugin({ evaluate });
      await restore(false).catch((error) => {
        console.error(`after a killed run: ${error.message}`);
        return evaluate((key) => localStorage.removeItem(key), panels);
      });
    }
    await evaluate(restoreSettings, ...settings);
    await session.sweep();
    if (workspace === 'LT') await evaluate(savePlaceholder, credentials);
    return session;
  } catch (error) {
    await client.close();
    throw error;
  }
}

function launch(command, args) {
  const child = spawn(command, args, { detached: true, stdio: 'ignore' });
  child.on('error', (error) => console.error(`cannot start ${command} (${error.code})`));
  child.unref();
  return child;
}

/** The desktop app on the screen of the user, for `npm run dev`. @param {Record<string, string | undefined>} env @param {() => void} [onStart] */
export const connectDesktop = (env, onStart) => connectOrStart({
  port: 9223,
  start: () => { launch(env.PROSE_DESKTOP_APP, ['--remote-debugging-port=9223']); onStart?.(); },
});

/** Whether the desktop app runs. Electron keeps a link to "host-pid" while it does, and a crash leaves the link behind. */
function appRuns() {
  try {
    const link = readlinkSync(join(process.env.XDG_CONFIG_HOME || join(homedir(), '.config'), 'Thymer', 'SingletonLock'));
    process.kill(Number(link.split('-').at(-1)), 0);
    return true;
  } catch (error) {
    return error.code === 'EPERM';
  }
}

/** Starts a program on a screen that nobody sees, so a test never opens a window on the screen of the user. @param {string[]} command */
function startHidden(run, start, command) {
  if (run('gamescope', ['--version']).error) throw notTested('gamescope is not installed, and the tests open no window on your screen');
  // The hidden screen paces only one window. The last option makes the program draw 60 frames per second without that.
  return start('gamescope', ['--backend', 'headless', '-W', '1600', '-H', '1000', '--', ...command, '--disable-frame-rate-limit']);
}

/** Starts the desktop app on the hidden screen. A running app would open the window itself, so it is left alone. */
export function startDesktop({ app, running = appRuns, run = spawnSync, start = launch }) {
  if (running()) throw notTested('the desktop app already runs');
  return startHidden(run, start, [app, '--remote-debugging-port=9223']);
}

/**
 * Starts Thorium on the hidden screen, with a profile of its own. With the profile of the owner, a run changed the stored
 * session, and the owner lost open tabs and tab groups. A running Thorium can own port 9222, so it is left alone.
 */
export function startWeb({ profile = join(stateDir(process.env), 'thorium'), run = spawnSync, start = launch, desktop = process.env.XDG_CURRENT_DESKTOP } = {}) {
  // Only status 1 means "no match". Any other program with this word in its command line also counts as Thorium.
  if (run('pgrep', ['-if', 'thorium']).status !== 1) throw notTested('Thorium already runs');
  // The browser chooses the store of its cookie key by this variable, and gamescope changes it. With another store, the
  // browser cannot read the cookies of the sign-in.
  if (!desktop) throw notTested('XDG_CURRENT_DESKTOP is not set, so Thorium could not read its cookies');
  return startHidden(run, start, ['env', `XDG_CURRENT_DESKTOP=${desktop}`, 'thorium-browser', '--ozone-platform=x11', '--remote-debugging-port=9222', `--user-data-dir=${profile}`, '--no-first-run']);
}

/** A program on the hidden screen: `connect` starts it once, `close` ends it and its screen, and `kill` ends both at once. */
function hidden({ port, what, start, connect, close, timeoutMs = 60000, settleMs = SETTLE_MS, closeMs = 15000 }) {
  let child;
  let up = false;
  const kill = (signal = 'SIGKILL') => {
    if (!child?.pid) return;
    // The whole group: gamescope, its X server and the program.
    try { process.kill(-child.pid, signal); } catch (error) { if (error.code !== 'ESRCH') throw error; }
  };
  return {
    kill,
    async connect() {
      child ??= start();
      try {
        const client = await connect({ port, start: () => {}, timeoutMs });
        up = true;
        return client;
      } catch (error) {
        throw up ? error : notTested(`${what} cannot be used on the hidden screen (${error.message})`);
      }
    },
    async close() {
      if (!child) return;
      if (up) await sleep(settleMs);
      // A program that did not answer gets a signal, so it can still save its files.
      await close({ port }).catch(() => kill('SIGTERM'));
      await until(() => child.exitCode !== null || child.signalCode !== null, closeMs);
      kill();
      child = undefined;
      up = false;
    },
  };
}

export const hiddenDesktop = ({ app, start = startDesktop, connect = connectOrStart, close = closeProgram, ...options }) => hidden({
  port: 9223, what: 'the desktop app', start: () => start({ app }), connect, close, ...options,
});

/** The address of the account in the desktop app. It is private, so it stays in memory. The app is closed again: the web test comes first. */
async function appOrigin(desktop) {
  try {
    const client = await desktop.connect();
    try { return await evaluator(client)(() => location.origin); } finally { await client.close(); }
  } finally {
    await desktop.close();
  }
}

/** Thorium. The tests use a tab of their own, which opens the account of an open Thymer tab, or else of the desktop app. */
export function hiddenWeb({ desktop, cdp = CDP, start = startWeb, ...options }) {
  let own;
  return hidden({
    port: 9222,
    what: 'Thorium',
    start,
    async connect({ port, timeoutMs }) {
      if (!own) {
        const tabs = await until(async () => {
          const found = (await cdp.List({ port }).catch(() => [])).filter((t) => thymerTarget([t]));
          return found.length ? found : null;
        }, timeoutMs) ?? [];
        // The tests can store a placeholder key for LT. LT in another tab would send the text of real notes with it.
        for (const { id } of tabs) {
          const answers = cdp({ port, target: id }).then((client) => answerLt(client, { ms: 200 }));
          if (!await Promise.race([answers, sleep(timeoutMs, null, { ref: false })])) throw new Error('a tab of Thymer does not answer');
        }
        own = (await cdp.New({ port, url: tabs.length ? new URL(tabs[0].url).origin : await appOrigin(desktop) })).id;
      }
      return cdp({ port, target: own });
    },
    async close({ port }) {
      if (own) await cdp.Close({ port, id: own }).catch(() => {});
      own = undefined;
      await closeProgram({ cdp, port });
    },
    // It saves its profile, which holds the sign-in.
    closeMs: 30000,
    ...options,
  });
}

/**
 * Runs each file on each client. A file exports `default(session)` and, if it needs LT, `workspace = 'LT'`.
 * A client has a name, `connect` and, if it must end before the next one starts, `close`.
 * A client that is not signed in, or that already runs, is skipped with a line. Only a person can change that.
 */
export async function runClients({ clients, files, env, log = console.log, ...options }) {
  let passed = 0;
  for (const [platform, connect, close] of clients) {
    try {
      for (const file of files) {
        options.signal?.throwIfAborted();
        const { default: run, workspace } = await import(file);
        const session = await open({ env, workspace, connect, ...options });
        let passes = false;
        try {
          await session.save();
          await run(session);
          passes = true;
        } finally {
          await session.close({ last: !passes || file === files.at(-1) });
        }
        log(`pass ${platform} ${file}`);
        passed++;
      }
    } catch (error) {
      if (error.code !== 'NOT_TESTED') throw error;
      log(`NOT TESTED ${platform}: ${error.message}`);
    } finally {
      // An open debugger port lets any local program control Thymer, so the runner closes what it started.
      await close?.();
    }
  }
  if (!passed) throw new Error('no client was tested');
}

const webOff = () => { throw notTested('the web test runs only with PROSE_WEB=1'); };

async function main(args, env) {
  const files = args.length ? args : readdirSync(import.meta.dirname).filter((f) => f.endsWith('.live.js')).map((f) => join(import.meta.dirname, f));
  const desktop = hiddenDesktop({ app: env.PROSE_DESKTOP_APP });
  const web = hiddenWeb({ desktop });
  const stop = new AbortController();
  // Nobody sees the hidden programs, so a stopped run must end them.
  const kill = () => {
    for (const program of [web, desktop]) program.kill('SIGTERM');
    setTimeout(() => { web.kill(); desktop.kill(); process.exit(1); }, 3000);
  };
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.on(signal, () => {
      // The first signal stops the test, and the runner cleans up. A second one, or a cleanup that hangs, ends all at once.
      if (stop.signal.aborted) return kill();
      console.error(`${signal}: the runner puts the panels and the settings back, which takes up to a minute`);
      stop.abort(new Error(`stopped by ${signal}`));
      setTimeout(kill, 60000).unref();
    });
  }
  await runClients({
    env,
    signal: stop.signal,
    files: files.map((f) => pathToFileURL(resolve(f)).href),
    clients: [['web', env.PROSE_WEB === '1' ? web.connect : webOff, web.close], ['desktop', desktop.connect, desktop.close]],
  });
}

// No top-level await: the live files import this module, and an await here would keep that import from ever ending.
if (import.meta.main) void main(process.argv.slice(2), process.env);
