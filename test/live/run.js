// The runner of the tests inside Thymer: node test/live/run.js [file]. See "Inside Thymer" in the design.
import { spawn } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import CDP from 'chrome-remote-interface';
import { removePlugin } from './plugin.js';

const VARIABLES = ['PROSE_WORKSPACE_LT', 'PROSE_WORKSPACE_ALONE', 'PROSE_DESKTOP_APP'];
const LT_SERVER = 'https://api.languagetoolplus.com/*';
// Not yet confirmed in a signed-in Thymer: the SDK has no call for the workspace name, so the runner reads the
// account button of the sidebar. A wrong selector finds nothing, and the runner refuses to run.
const WORKSPACE_NAME = '.sidebar-account-name';
// The test browser keeps its own profile, so one sign-in is enough and the everyday profile stays untouched.
const PROFILE = join(homedir(), '.local/share/thymer-textlint/chromium');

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

// The functions below run in the page. They reach only its globals.
const readName = (selector) => document.querySelector(selector)?.textContent.trim() || null;
const owned = (key) => JSON.parse(localStorage.getItem(key) ?? '[]');
const createScratch = async (key) => {
  const [collection] = await window.proseHelper.data.getAllCollections();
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
  record.trash();
  localStorage.setItem(key, JSON.stringify(notes.filter((n) => n !== guid)));
  return true;
};
const savePlaceholder = (key) => {
  const stored = JSON.parse(localStorage.getItem(key) ?? 'null');
  if (stored?.apiKey || stored?.username) return;
  localStorage.setItem(key, JSON.stringify({ username: 'placeholder', apiKey: 'placeholder', savedAt: Date.now() }));
};
const switchLt = async (key, on) => {
  const { data } = window.proseHelper;
  const guid = localStorage.getItem(key) ?? (await data.getAllGlobalPlugins()).find((p) => p.getName() === 'LanguageTool')?.getGuid();
  const plugin = guid && data.getPluginByGuid(guid);
  if (!plugin) throw new Error('no plugin "LanguageTool" in this workspace');
  if (!on) localStorage.setItem(key, guid);
  if (on) plugin.untrashPlugin();
  else plugin.trashPlugin();
  for (let i = 0; CSS.highlights.has('lt-issue') !== on; i++) {
    if (i === 100) throw new Error(`LanguageTool did not ${on ? 'start' : 'stop'}`);
    await new Promise((done) => setTimeout(done, 100));
  }
  if (on) localStorage.removeItem(key);
};

/** Answers each request of LT after 200 ms. None is ever continued, so no text leaves the computer. */
async function answerLt({ Network, Fetch }) {
  const pending = new Set();
  Fetch.requestPaused(({ requestId, request }) => {
    const { pathname } = new URL(request.url);
    const body = pathname.endsWith('/languages') ? []
      : pathname.endsWith('/words/add') ? { added: false }
        : { language: { code: 'en-US' }, matches: [] };
    const job = new Promise((done) => setTimeout(done, 200)).then(() => Fetch.fulfillRequest({
      requestId,
      responseCode: 200,
      responseHeaders: [{ name: 'Access-Control-Allow-Origin', value: '*' }, { name: 'Content-Type', value: 'application/json' }],
      body: Buffer.from(JSON.stringify(body)).toString('base64'),
    }))
      // A reload drops the request. It stays unsent.
      .catch((error) => console.error(`a request of LT was not answered (${error.name})`))
      .finally(() => pending.delete(job));
    pending.add(job);
  });
  // A service worker of Thymer would send the request from a target that this session does not intercept.
  await Network.enable();
  await Network.setBypassServiceWorker({ bypass: true });
  await Fetch.enable({ patterns: [{ urlPattern: LT_SERVER }] });
  return () => Promise.all(pending);
}

/**
 * A session in the test workspace `workspace` ('ALONE' or 'LT'). It refuses before it changes anything, then removes
 * what a stopped run left.
 * @param {{ env: Record<string, string | undefined>, workspace?: 'ALONE' | 'LT', connect: () => Promise<any>, timeoutMs?: number }} options
 */
export async function open({ env, workspace = 'ALONE', connect, timeoutMs = 60000 }) {
  const missing = VARIABLES.filter((name) => !env[name]);
  if (missing.length) throw new Error(`set ${missing.join(', ')}`);
  const client = await connect();
  const evaluate = async (fn, ...args) => {
    const { result, exceptionDetails } = await client.Runtime.evaluate({
      expression: `(${fn})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true,
    });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description?.split('\n')[0] ?? exceptionDetails.text);
    return result.value;
  };
  try {
    const expected = env[`PROSE_WORKSPACE_${workspace}`];
    const name = await until(() => evaluate(readName, WORKSPACE_NAME), timeoutMs);
    // The name that was found is not printed: it can be private.
    if (name !== expected) throw new Error(`the open workspace ${name ? 'is not' : 'shows no name, so it cannot be'} PROSE_WORKSPACE_${workspace}`);
    const answered = await answerLt(client);

    if (!await until(() => evaluate(() => typeof window.refreshPlugin === 'function'), timeoutMs)) {
      throw new Error('hot reload is not enabled on an empty plugin of this workspace');
    }
    const helper = readFileSync(new URL('./helper.js', import.meta.url), 'utf8');
    const pushed = await evaluate((code) => {
      delete window.proseHelper;
      return window.refreshPlugin(code, JSON.stringify({ ver: 1, name: 'Prose helper', icon: 'ti-flask', custom: {} }));
    }, helper);
    if (pushed?.success === false) throw new Error('hot reload refused the helper');
    const ws = await until(() => evaluate(() => window.proseHelper?.ws), timeoutMs);
    if (!ws) throw new Error('the helper did not start');

    const notes = `thymer-prose-live:${ws}:notes`;
    const stoppedLt = `thymer-prose-live:${ws}:lt`;
    const session = {
      evaluate,
      createNote: () => evaluate(createScratch, notes),
      trash: (guid) => evaluate(trashScratch, notes, guid),
      setLt: (on) => evaluate(switchLt, stoppedLt, on),
      async sweep() {
        if (await evaluate((key) => localStorage.getItem(key) !== null, stoppedLt)) await session.setLt(true);
        for (const guid of await evaluate(owned, notes)) await session.trash(guid);
      },
      async close() {
        try {
          await session.sweep();
          await removePlugin(session);
          await answered();
        } finally {
          await client.close();
        }
      },
    };
    if (workspace === 'LT') await evaluate(savePlaceholder, `thymer-lt:${ws}:creds`);
    await session.sweep();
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
}

/** Runs each file on the web and on the desktop. A file exports `default(session)` and, if it needs LT, `workspace = 'LT'`. */
async function main(files, env) {
  const clients = [
    ['web', 9222, () => launch('chromium', ['--remote-debugging-port=9222', `--user-data-dir=${PROFILE}`, '--no-first-run', '--restore-last-session'])],
    ['desktop', 9223, () => launch(env.PROSE_DESKTOP_APP, ['--remote-debugging-port=9223'])],
  ];
  const all = files.length ? files : readdirSync(import.meta.dirname).filter((f) => f.endsWith('.live.js')).map((f) => join(import.meta.dirname, f));
  for (const [platform, port, start] of clients) {
    for (const file of all) {
      const { default: run, workspace } = await import(pathToFileURL(resolve(file)).href);
      const session = await open({ env, workspace, connect: () => connectOrStart({ port, start }) });
      try {
        await run(session);
      } finally {
        await session.close();
      }
      console.log(`pass ${platform} ${file}`);
    }
  }
}

if (import.meta.main) await main(process.argv.slice(2), process.env);
