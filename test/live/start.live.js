import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { LIMIT } from '../../dev.js';
import { loadPlugin, removePlugin } from './plugin.js';

export const workspace = 'LT';

const WORDS = 'Grüße aus Köln, ÄÖÜß. ';
const conf = { ver: 1, icon: 'ti-flask', custom: { word: 'Übung' } };
const css = 'body { --prose-trial: "Größe"; }';

const WORKER = `let n = 0;
setInterval(() => postMessage({ tick: ++n }), 20);
onmessage = ({ data }) => postMessage({ answer: data.toUpperCase() });`;
// The trial counts the ticks of the worker: they go on until terminate() and never after it.
const TRIAL = `class Plugin extends AppPlugin {
  onLoad() {
    const trial = window.proseTrial = { ticks: 0 };
    const url = URL.createObjectURL(new Blob([${JSON.stringify(WORKER)}], { type: 'text/javascript' }));
    const worker = new Worker(url);
    worker.onerror = (event) => { trial.error = event.message || 'the worker did not start'; };
    worker.onmessage = ({ data }) => { if (data.tick) trial.ticks++; else trial.answer = data.answer; };
    worker.postMessage('grün');
    trial.stop = () => { worker.terminate(); URL.revokeObjectURL(url); };
  }
  onUnload() { window.proseTrial?.stop(); delete window.proseTrial; }
}`;

const readTrial = (session) => session.evaluate(() => {
  const { ticks, answer, error } = window.proseTrial ?? {};
  return { ticks, answer, error };
});
const readPlugin = (session, guid) => session.evaluate((id) => {
  const { code, css, json } = window.proseHelper.data.getPluginByGuid(id).getExistingCodeAndConfig();
  return { code, css, word: json.custom?.word };
}, guid);

/** T1: a worker from a Blob URL starts, answers and stops. */
async function worker(session) {
  const guid = await loadPlugin(session, { conf, code: TRIAL, css });
  assert.deepEqual(await readPlugin(session, guid), { code: TRIAL, css, word: 'Übung' });
  assert.equal(await session.evaluate(() => getComputedStyle(document.body).getPropertyValue('--prose-trial')), '"Größe"');
  await sleep(500);
  const first = await readTrial(session);
  assert.deepEqual([first.error, first.answer], [undefined, 'GRÜN']);
  await sleep(200);
  const running = await readTrial(session);
  assert.ok(running.ticks > first.ticks, 'the worker runs until it is stopped');
  await session.evaluate(() => window.proseTrial.stop());
  await sleep(100);
  const stopped = await readTrial(session);
  await sleep(500);
  assert.equal((await readTrial(session)).ticks, stopped.ticks, 'the worker still runs after terminate()');
}

export const readLt = (session) => session.evaluate(async () => {
  const lt = (await window.proseHelper.data.getAllGlobalPlugins()).filter((p) => p.getName() === 'LanguageTool');
  const text = JSON.stringify(lt.map((p) => [p.getGuid(), p.getExistingCodeAndConfig()]));
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  return { listed: lt.length, hash: bytes.toHex() };
});
const expectLt = async (session, active) => assert.equal(
  await session.evaluate(() => CSS.highlights.has('lt-issue')), active, `lt-issue should ${active ? '' : 'not '}exist`,
);

/** T6: the highlight `lt-issue` exists only while LT runs. */
async function highlight(session) {
  const before = await readLt(session);
  assert.equal(before.listed, 1);
  await expectLt(session, true);
  try {
    await session.setLt(false);
    await expectLt(session, false);
    // The control: a check that expects LT must fail now.
    await assert.rejects(expectLt(session, true), (error) => {
      console.log(`control T6: ${error.name}: ${error.message}`);
      return error.code === 'ERR_ASSERTION';
    });
  } finally {
    await session.setLt(true);
  }
  await expectLt(session, true);
  assert.equal((await readLt(session)).hash === before.hash, true, 'LanguageTool is not the same as before');
}

/** A bundle just under the limit of Thymer keeps its umlauts. */
async function bundle(session) {
  const code = (text) => `const TEXT = ${JSON.stringify(text)};
class Plugin extends AppPlugin {
  onLoad() { window.proseText = TEXT; }
  onUnload() { delete window.proseText; }
}`;
  // Thymer adds its own keys to the configuration, so 2 KiB stay free.
  const room = LIMIT - 2048 - Buffer.byteLength(code('') + css + JSON.stringify(conf));
  const text = WORDS.repeat(Math.floor(room / Buffer.byteLength(WORDS)));
  try {
    const guid = await loadPlugin(session, { conf, code: code(text), css });
    assert.equal((await readPlugin(session, guid)).code === code(text), true, 'Thymer changed the bundle');
    assert.equal(await session.evaluate(() => window.proseText) === text, true, 'the running code has another text');
    console.log(`bundle: ${Buffer.byteLength(code(text) + css + JSON.stringify(conf))} of ${LIMIT} bytes`);
  } finally {
    await removePlugin(session);
  }
}

export default async function (session) {
  await worker(session);
  await highlight(session);
  await bundle(session);
}
