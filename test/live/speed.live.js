// The speed for T3 and G4. A: LT alone. B: LT and Prose. C: Prose alone, while LT is in the trash.
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { build, LIMIT } from '../../dev.js';
import { addLines, cleanUp, expose, findRecord, settings, show, until } from './panel.live.js';
import { loadPlugin, removePlugin } from './plugin.js';
import { readLt } from './start.live.js';

export const workspace = 'LT';

const RUNS = 10;
const LINES = 500;
/** What LT reports in the note: the runner answers one finding for each "mistaek". */
const LT_FINDINGS = 25;
/** The limit of G4 for one task, in ms. */
const BLOCK_MS = 50;
/** The first batch and the later ones. The first pair is the one of the plugin. */
const SIZES = [[20, 200], [5, 200], [100, 200], [20, 50], [20, 500], [500, 500]];
const SENTENCES = [
  'We met at the station and talked about the plan for the spring.',
  'The report was written by two people in order to save some time.',
  'There are many reasons to walk, and the weather is really only one of them.',
  'She said that the tool is very useful, but it is clearly not finished.',
  'They utilize the old room, however, the new one has more light and a table.',
  'Bring bread, cheese, apples, a knife, some water, and a map for the long way.',
  'The door was opened, and the cat ran out before anyone could stop it.',
  'I think that the meeting on Monday can start later than it did last week.',
  'A number of notes were moved to the archive prior to the end of the year.',
  'He asked for a short answer and got a long one.',
];
/** A made-up note. A heading stands above each 50 lines, and 25 lines hold a mistake for LT. */
const NOTE = Array.from({ length: LINES }, (_, i) => (i % 50 === 0 ? [`Part ${i / 50 + 1} of the note`, 1]
  : [`${SENTENCES[i % 10]}${i % 20 === 7 ? ' This is a mistaek.' : ''} This is line ${i}.`]));

/** The bundle with a function to change the sizes of the batches. */
function withSizes(code) {
  const [first, later] = [/var FIRST_LINES = 20;/, /var LINES = 200;/];
  assert.ok(first.test(code) && later.test(code), 'the bundle has other names or other sizes for the batches');
  return code.replace(later, '$& window.proseSizes = (first, later) => { FIRST_LINES = first; LINES = later; };');
}

/** The functions of the page. Each one gives only times and counts. */
const install = (session) => session.evaluate((ltFindings) => {
  const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });
  const until = async (read) => {
    for (const end = performance.now() + 15000; !read(); await wait(2)) if (performance.now() > end) throw new Error('a check did not end in 15 seconds');
  };
  const label = (text) => [...document.querySelectorAll('.statusbar-item--label')].some((e) => e.textContent === text);
  const state = (id) => window.proseTest?.states.get(id);
  const open = (id) => {
    const { ui, ws } = window.proseHelper;
    for (const p of ui.getPanels()) if (!p.getNavigation()?.subId?.endsWith('-prose-panel')) p.navigateTo({ type: 'edit_panel', rootId: id, subId: null, workspaceGuid: ws });
  };
  window.proseSpeed = {
    /** Opens the note, and gives the ms until each plugin shows all its findings. blank: another note, shown before. lt, prose: which plugins run. */
    async open({ blank, note, lt, prose }) {
      const checked = () => {
        if (CSS.highlights.has('lt-issue') !== lt || Boolean(window.proseTest) !== prose) throw new Error('another set of plugins runs');
      };
      checked();
      open(blank);
      await until(() => (!lt || label('LT: 0')) && (!prose || state(blank)?.kind === 'done') && !state(note));
      await wait(200);
      const tasks = [];
      const observer = new PerformanceObserver((list) => tasks.push(...list.getEntries()));
      observer.observe({ type: 'longtask' });
      const times = {};
      const start = performance.now();
      const seen = (name, yes) => { if (yes && !(name in times)) times[name] = performance.now() - start; };
      open(note);
      await until(() => {
        seen('lt', lt && label(`LT: ${ltFindings}`));
        seen('first', prose && window.proseTest.findings.get(note)?.length > 0);
        seen('prose', prose && state(note)?.kind === 'done');
        return (!lt || 'lt' in times) && (!prose || 'prose' in times);
      });
      await wait(100);
      observer.disconnect();
      checked();
      return { ...times, task: Math.max(0, ...tasks.map((t) => t.duration)), findings: prose ? window.proseTest.findings.get(note).length : 0 };
    },
    /** The longest time that the page does nothing else, in ms, while it does `kind`. An upper bound for one task, because Thymer also works. */
    async block(kind, note) {
      const { port1, port2 } = new MessageChannel();
      let [longest, last, on] = [0, performance.now(), true];
      port1.onmessage = () => {
        const now = performance.now();
        longest = Math.max(longest, now - last);
        last = now;
        if (on) port2.postMessage(0);
      };
      port2.postMessage(0);
      const old = state(note);
      if (kind === 'check') {
        window.proseTest.checkNow();
        await until(() => state(note) !== old && state(note).kind === 'done');
        // The browser lays the new panel out at its next frame, and a window in the background seldom draws one. So this asks for it.
        await wait(0);
        document.querySelector('.prose-host').getBoundingClientRect();
      } else {
        await wait(100);
        if (kind === 'busy') for (const end = performance.now() + 60; performance.now() < end;);
        await wait(100);
      }
      await wait(20);
      on = false;
      port1.close();
      return longest;
    },
  };
}, LT_FINDINGS);

const median = (values) => { const v = values.toSorted((a, b) => a - b); return (v[(v.length - 1) >> 1] + v[v.length >> 1]) / 2; };
const ms = (value) => `${value.toFixed(0)} ms`;
/** The median counts: Thymer itself can block the page during a run. */
const blocks = (values) => `${ms(median(values))} (worst run ${ms(Math.max(...values))})`;
const task = (value) => (value ? ms(value) : 'none over 50 ms');
async function repeat(count, run) {
  const out = [];
  for (let i = 0; i < count; i++) out.push(await run(i));
  return out;
}

export default async function (session) {
  await findRecord(session);
  const stored = await settings(session);
  const lt = await readLt(session);
  assert.equal(lt.listed, 1);
  const [blank, note] = [await session.createNote(), await session.createNote()];
  await addLines(session, blank, [['We walk to the old house and see the garden.']]);
  await addLines(session, note, NOTE);
  const { code, css, conf, size } = await build();
  console.log(`bundle: ${size} of ${LIMIT} bytes. Note: ${LINES} lines, ${NOTE.join('').length} characters, ${LT_FINDINGS} findings of LT. Each time is the median of ${RUNS} runs, from the opening of the note.`);
  /** The goals that fail with the start settings. With all groups on, the test only prints it. */
  const failed = [];
  const open = (more) => session.evaluate((options) => window.proseSpeed.open(options), { blank, note, lt: false, prose: true, ...more });
  const block = (kind) => session.evaluate((...args) => window.proseSpeed.block(...args), kind, note);
  /** Runs `job` without LT. The page starts LT again after 30 seconds, so a job must be shorter. */
  const withoutLt = async (job) => {
    await session.setLt(false);
    // Thymer still works after it stopped a plugin.
    await sleep(1000);
    return job();
  };

  try {
    await show(session, note);
    await install(session);
    const [idle, busy] = [await repeat(RUNS, () => block('idle')), await repeat(RUNS, () => block('busy'))];
    console.log(`control, longest block: ${blocks(idle)} without work, ${blocks(busy)} with a task of 60 ms`);
    assert.ok(median(busy) >= 60, 'the measurement does not see a task of 60 ms');

    for (const [name, files] of [['start settings', []], ['all groups on', ['any', 'en', 'de']]]) {
      const a = await repeat(RUNS, () => open({ lt: true, prose: false }));
      await loadPlugin(session, { code: withSizes(code) + expose(files), css, conf: JSON.parse(conf) });
      await until(() => session.evaluate(() => Boolean(window.proseTest)), 'the plugin starts');
      await session.evaluate(() => window.proseTest.open());
      // Thymer names a new panel some milliseconds later. Before that, `open` below would put the note into it.
      await until(() => session.evaluate(() => window.proseTest.panelOpen()), 'the panel opens');
      const b = await repeat(RUNS, () => open({ lt: true }));
      const c = await withoutLt(() => repeat(RUNS, () => open()));
      const [normal, slow] = await withoutLt(async () => {
        const first = await repeat(RUNS, () => block('check'));
        await session.slow(4);
        try {
          return [first, await repeat(RUNS, () => block('check'))];
        } finally {
          await session.slow(1);
        }
      });

      const goal = (text, holds) => {
        console.log(`  ${holds ? 'holds' : 'FAILS'}: ${text}`);
        if (!holds && !files.length) failed.push(text);
      };
      const of = (runs, key) => median(runs.map((r) => r[key]));
      const worst = (runs) => Math.max(...runs.map((r) => r.task));
      assert.equal(new Set([...b, ...c].map((r) => r.findings)).size, 1, 'the runs have different findings');
      console.log(`${name}: ${c[0].findings} findings of Prose
  A, LT alone: LT ${ms(of(a, 'lt'))}. Longest task on the page: ${task(worst(a))}
  B, both: LT ${ms(of(b, 'lt'))}, Prose ${ms(of(b, 'prose'))}, its first finding ${ms(of(b, 'first'))}. Longest task on the page: ${task(worst(b))}
  C, Prose alone: ${ms(of(c, 'prose'))}, its first finding ${ms(of(c, 'first'))}. Longest task on the page: ${task(worst(c))}
  Longest block during "Check this note": ${blocks(normal)}. At a quarter of the speed: ${blocks(slow)}`);
      goal('the last finding of Prose comes no later than the last one of LT alone', Math.max(of(b, 'prose'), of(c, 'prose')) <= of(a, 'lt'));
      goal('beside Prose, LT needs at most 10% longer', of(b, 'lt') <= 1.1 * of(a, 'lt'));
      goal(`no task of Prose blocks the page for more than ${BLOCK_MS} ms`, median(normal) <= BLOCK_MS);
      goal('also at a quarter of the speed', median(slow) <= BLOCK_MS);

      if (files.length) {
        const bySize = SIZES.map(() => ({ opened: [], blocks: [] }));
        // One run of each size after the other, so a slow moment of the computer meets all sizes.
        for (let i = 0; i < RUNS; i++) {
          await withoutLt(async () => {
            for (const [k, sizes] of SIZES.entries()) {
              await session.evaluate((first, later) => window.proseSizes(first, later), ...sizes);
              bySize[k].opened.push(await open());
              bySize[k].blocks.push(await block('check'));
            }
          });
        }
        console.log('batches, all groups on, without LT:');
        SIZES.forEach(([first, later], k) => console.log(`  ${first}, then ${later}: first finding ${ms(of(bySize[k].opened, 'first'))}, all ${ms(of(bySize[k].opened, 'prose'))}, longest block ${blocks(bySize[k].blocks)}`));
      }
      await session.setLt(true);
      await removePlugin(session);
      await until(() => session.evaluate(() => !window.proseTest), 'the plugin ends');
    }
  } finally {
    await session.setLt(true);
    await session.evaluate(() => { delete window.proseSpeed; delete window.proseSizes; });
    await cleanUp(session, stored);
  }
  assert.equal((await readLt(session)).hash === lt.hash, true, 'LanguageTool is not the same as before');
  console.log('LanguageTool is the same as before');
  assert.deepEqual(failed, [], 'goals that fail with the start settings');
}
