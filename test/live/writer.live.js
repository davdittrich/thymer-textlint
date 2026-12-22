// T4a and CUJ 1: single fixes and reverts in Thymer, also while a second client edits the line, and while the user types in it.
// T4b and CUJ 2: the same with all findings of a group or a rule.
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { build } from '../../dev.js';
import { cleanUp, expose, findRecord, settings, show, until } from './panel.live.js';
import { loadPlugin } from './plugin.js';
import { install, middle } from './two-plugins.live.js';

/** The engine deletes only adverbs that it knows. */
const delet = (word) => ({ id: `any.test-${word}`, group: 'wordy', pattern: [word], fix: [''], on: true });
const RULES = [...['really', 'basically', 'extremely', 'actually'].map(delet), { id: 'any.test-zze', group: 'wordy', pattern: ['zze'], fix: ['new'], on: true }];
const text = (value) => ({ type: 'text', text: value });
const [bold, italic] = ['bold', 'italic'].map((type) => (value) => ({ type, text: value }));
const CODE = { type: 'code', text: 'x' };
const LINES = [
  [text('We do this in order to win.')],
  [text('This is a line of the test, and it is plain.')],
  [text('It is '), bold('really'), text(' good.')],
  [bold('It is '), text('basically'), italic(' good.')],
  [CODE, text('extremely'), bold(' it is good.')],
  [text('It works. Actually this works.')],
  [text('They have a zze word.')],
];
const [PHRASE, , EMPTIED, BEFORE, AFTER, START, WAIT] = LINES.keys();

/** T4b: 100 lines with three fixes each. No line has a digit, so each digit in the note is one that the test typed. */
const NAMES = Array.from({ length: 100 }, (_, i) => `K${'aeiouklmnr'[Math.floor(i / 10)]}${'aeiouklmnr'[i % 10]}`);
const OLD = NAMES.map((name) => `We utilize cup ${name} in order to find a really good place.`);
const FIXED = NAMES.map((name) => `We use cup ${name} to find a good place.`);

/** Changes a line of the note, as an edit of the user in this client. It refuses any line that is not in the note of this run. */
const setLine = (client, note, id, segments) => client.evaluate(async (record, guid, value) => {
  const item = await window.proseHelper.data.getLineItem(guid);
  if (item?.record.guid !== record || !/^Prose scratch \d+$/.test(window.proseHelper.data.getRecord(record)?.getName())) throw new Error('this line is not in the scratch note');
  if (!await item.setSegments(value)) throw new Error('Thymer did not change the line');
}, note, id, segments);
const readLines = (client, note) => client.evaluate(async (id) => (await (await window.proseRecord(id)).getLineItems(false)).map((l) => l.segments), note);
const join = (segments) => segments.map((s) => s.text).join('');

export default async function (session) {
  await findRecord(session);
  const stored = await settings(session);
  /** The note that the test uses now, and all notes of this run. */
  let note = await session.createNote();
  const notes = [note];
  const create = (id, texts) => session.evaluate(async (guid, lines) => {
    const record = await window.proseRecord(guid);
    const guids = [];
    let last = null;
    for (const segments of lines) {
      last = await record.createLineItem(null, last, 'text', segments, null);
      if (!last) throw new Error('Thymer did not create the line');
      guids.push(last.guid);
    }
    return guids;
  }, id, texts);
  const ids = await create(note, LINES);
  const expected = structuredClone(LINES);
  const same = async (what, client = session) => {
    await until(async () => JSON.stringify(await readLines(client, note)) === JSON.stringify(expected), `${what}: the note has the expected text`).catch(async (error) => {
      throw new Error(`${error.message}. It has: ${JSON.stringify(await readLines(client, note))}`);
    });
  };
  await same('at the start');

  /** Before each click that writes: every note on the screen, and every finding, is of this run. */
  const onlyOurs = () => session.evaluate((id, all) => {
    const shown = window.proseHelper.ui.getPanels().flatMap((p) => p.getActiveRecord()?.guid ?? []);
    const findings = [...window.proseTest.findings.values()].flat();
    const lists = window.proseTest.undoLists.flat();
    if (!shown.length || shown.some((guid) => guid !== id) || window.proseTest.activeId !== id || findings.some((f) => f.recordId !== id) || lists.some((c) => !all.includes(c.noteId))) throw new Error('another note is open');
  }, note, notes);
  /** Presses a button of the panel with the mouse. */
  const press = async (label, times = 1) => {
    const place = () => session.evaluate((start) => {
      const root = document.querySelector('.prose-host')?.shadowRoot;
      const found = [...root?.querySelectorAll('button') ?? []].filter((b) => b.textContent.startsWith(start) && !b.disabled);
      if (found.length !== 1) return null;
      found[0].scrollIntoView({ block: 'center' });
      const { left, right, top, bottom } = found[0].getBoundingClientRect();
      return found[0] === root.elementFromPoint((left + right) / 2, (top + bottom) / 2) && { left, right, top, bottom };
    }, label);
    await until(place, `the panel shows the button ${label}`);
    await onlyOurs();
    const at = middle(await place());
    for (let i = 1; i <= times; i++) await session.click(...at);
  };
  const state = () => session.evaluate(() => ({ acting: window.proseTest.acting, notice: window.proseTest.notice }));
  /** Waits for the end of an action, and gives its message. */
  const ends = async (what) => {
    for (const end = Date.now() + 120000; (await state()).acting; await sleep(100)) if (Date.now() > end) throw new Error(`${what}: the action did not end`);
    const { notice } = await state();
    const shown = await session.evaluate(() => [...document.querySelector('.prose-host')?.shadowRoot.querySelectorAll('p') ?? []].map((p) => p.textContent));
    if (shown.length) assert.ok(shown.includes(notice), `${what}: the panel shows the message`);
    return notice;
  };
  const APPLIED = '1 fix applied, 0 skipped. Ctrl+Z does not undo it reliably. Use "Revert last change".';
  const SKIPPED = '0 fixes applied, 1 skipped. A fix is skipped if the text changed or if no safe fix exists.';
  const found = (line) => session.evaluate((id, guid) => window.proseTest.findings.get(id)?.some((f) => f.lineId === guid), note, ids[line]);
  const word = (line) => session.evaluate((...args) => window.proseCards.word(...args), 'prose-issue', ids[line]);
  /** Points at the underlined words of a line and presses the button in our card. */
  const pressInCard = async (line, label) => {
    await session.mouse(1, 1);
    await until(() => word(line), 'the words have their underline');
    await session.evaluate((...args) => window.proseCards.scroll(...args), ids[line], 'center');
    await session.mouse(...middle(await word(line)));
    const place = () => session.evaluate((name) => {
      const button = [...document.querySelectorAll('.prose-card button')].find((b) => b.textContent === name);
      const { left, right, top, bottom } = button?.getBoundingClientRect() ?? {};
      return button && button === document.elementFromPoint((left + right) / 2, (top + bottom) / 2) && { left, right, top, bottom };
    }, label);
    await until(place, 'our card opens');
    await onlyOurs();
    await session.click(...middle(await place()));
  };

  let second;
  try {
    // The second client shows the note before the plugin starts, so the plugin never sees another note there.
    await show(session, note);
    second = await session.second();
    await findRecord(second);
    await show(second, note);
    await same('in the second client', second);

    await install(session);
    const { code, css, conf } = await build();
    await loadPlugin(session, { code: code + expose([], RULES), css, conf: JSON.parse(conf) });
    await until(() => session.evaluate(() => Boolean(window.proseTest)), 'the plugin starts');
    await session.evaluate((guid) => {
      window.proseEvents = [];
      window.proseTest.handlers.push(window.proseTest.events.on('lineitem.updated', (ev) => { if (ev.lineItemGuid === guid) window.proseEvents.push(ev.source.isLocal); }));
    }, ids[WAIT]);
    await session.evaluate(() => window.proseTest.open());
    await until(() => found(WAIT), 'the findings are there');

    console.log('T4a: an edit in a second client during the wait');
    // The control: without an edit, the same steps write the fix.
    await session.key('Shift');
    await press('Replace with "new"');
    assert.equal(await ends('control'), APPLIED);
    expected[WAIT] = [text('They have a new word.')];
    await same('control');
    await same('control, in the second client', second);
    await press('Revert last change');
    await ends('control, revert');
    expected[WAIT] = LINES[WAIT];
    await same('control, revert');
    const DELAYS = [0, 200, 400, 600, 800, 1000, 1200];
    for (const [i, ms] of DELAYS.entries()) {
      // The write of the round before is an edit too, and delays this one.
      await sleep(1600);
      await until(() => found(WAIT), 'the finding is there');
      await session.evaluate(() => { window.proseEvents.length = 0; });
      await session.key('Shift');
      await press('Replace with "new"');
      await sleep(ms);
      assert.equal((await state()).acting, 1, 'the fix does not wait any more');
      expected[WAIT] = [text(`They have a zze word, and ${i + 1} more.`)];
      await setLine(second, note, ids[WAIT], expected[WAIT]);
      assert.equal(await ends(`edit after ${ms} ms`), SKIPPED);
      await same(`edit after ${ms} ms`);
      await same(`edit after ${ms} ms, in the second client`, second);
      assert.deepEqual(await session.evaluate(() => window.proseEvents), [false], 'Thymer reports one edit of another device, and no write');
    }
    console.log(`  the edit came ${DELAYS.join(', ')} ms after the click: the edit stays, and nothing was written ("${SKIPPED}")`);

    // An edit at the moment of the write. No client can compare and write in one step, so the edit can be lost. Then the message must say so, and the revert must bring the edit back.
    const race = async (name, i, happens) => {
      expected[WAIT] = LINES[WAIT];
      await setLine(second, note, ids[WAIT], expected[WAIT]);
      await same('before the race');
      await sleep(1600);
      await until(() => found(WAIT), 'the finding is there');
      const mine = [text(`They have a zze word, ${name} ${i}.`)];
      await happens(mine);
      const notice = await ends(name);
      await sleep(1000);
      const [a, b] = [join((await readLines(session, note))[WAIT]), join((await readLines(second, note))[WAIT])];
      const lost = a !== mine[0].text;
      assert.equal(a, b, `${name} ${i}: both clients have the same text`);
      assert.equal(notice.startsWith('1 edit came at the same moment and was replaced.'), lost, `${name} ${i}: the line has "${a}", and the message says "${notice}"`);
      if (lost) {
        await press('Revert last change');
        assert.equal(await ends(`${name}, revert`), '1 fix reverted, 0 skipped.');
        expected[WAIT] = mine;
        await same(`${name}, revert`);
        await same(`${name}, revert, in the second client`, second);
      }
      return `${lost ? 'replaced, and back after the revert' : 'stays'}, "${notice.split('. ').filter((s) => !/Ctrl|A fix is/.test(s)).join('. ')}"`;
    };
    const count = (list) => JSON.stringify(Object.fromEntries(Object.entries(Object.groupBy(list, (o) => o)).map(([o, all]) => [o, all.length])));
    const outcomes = [];
    for (let i = 0; i < 12; i++) {
      outcomes.push(await race('race', i, async (mine) => {
        await press('Replace with "new"');
        await sleep(i * 3);
        await setLine(second, note, ids[WAIT], mine);
      }));
    }
    console.log(`  12 edits, 0 to 33 ms after a click without a wait: ${count(outcomes)}`);

    // A slow connection of this client: each message of its page to the part of Thymer that both windows share leaves late.
    const slow = [];
    for (const [i, ms] of [100, 200, 400, 100, 200, 400].entries()) {
      slow.push(await race('slow race', i, async (mine) => {
        await session.evaluate((ms) => {
          const { line } = window.proseTest;
          const { postMessage } = MessagePort.prototype;
          window.proseFast = () => { MessagePort.prototype.postMessage = postMessage; };
          window.proseTest.line = async function (change) {
            const at = await line.call(this, change);
            return at && { ...at, write(segments) {
              window.proseTest.line = line;
              MessagePort.prototype.postMessage = function (...args) { setTimeout(() => postMessage.apply(this, args), ms); };
              return at.write(segments);
            } };
          };
        }, ms);
        await press('Replace with "new"');
        await sleep(ms / 2);
        await setLine(second, note, ids[WAIT], mine);
        await until(async () => (await state()).acting === 0, 'the slow action ends');
        await session.evaluate(() => window.proseFast());
      }));
    }
    console.log(`  6 edits, while the write needs 100, 200 or 400 ms: ${count(slow)}`);
    const [first, firstExpected] = [note, expected.splice(0)];
    const open = async (texts) => {
      note = await session.createNote();
      notes.push(note);
      const guids = await create(note, texts.map((t) => [text(t)]));
      await show(session, note);
      await show(second, note);
      return guids;
    };
    const textsOf = async (client = session) => (await readLines(client, note)).map(join);
    const foundAll = (count) => until(() => session.evaluate((id, n) => window.proseTest.states.get(id)?.kind === 'done' && window.proseTest.findings.get(id)?.length === n, note, count), `${count} findings are there`);

    console.log('T4b: "Fix all" on 100 lines with three fixes each, while the user types');
    const many = await open(OLD);
    const scroll = (line) => session.evaluate((guid) => document.querySelector(`.listitem[data-guid="${guid}"]`).scrollIntoView({ block: 'center' }), many[line]);
    /** Puts the caret at the end of a line. A click on a button of the panel takes the focus from the note, so this comes after it. */
    const caret = async (line) => {
      const place = await session.evaluate((guid) => {
        const range = document.createRange();
        range.selectNodeContents(document.querySelector(`.listitem[data-guid="${guid}"] .line-div`));
        const { right, top, bottom } = [...range.getClientRects()].at(-1);
        return { left: right - 1, right: right - 1, top, bottom };
      }, many[line]);
      await session.click(...middle(place));
      await session.key('End');
    };
    /** Types up to 12 bursts of digits during the action. A burst starts when the writer goes on, or a bit later. Without an end, the writer would wait at this line all the time. */
    const type = async (start) => {
      let typed = '';
      await sleep(start);
      for (let burst = 1; burst <= 12 && (await state()).acting; burst++) {
        await onlyOurs();
        for (let i = 0; i < 4; i++) {
          await session.key(String(typed.length % 10));
          typed += typed.length % 10;
          await sleep(40);
        }
        await sleep(1460 + start);
      }
      return typed;
    };
    const sorted = (value) => [...value.replace(/\D/g, '')].sort().join('');
    /** Compares the note with the message of "Fix all". mine: the edits of the second client, by line. typedIn, in the result: the line with the caret. */
    const compare = async (what, notice, typed, mine) => {
      const now = await textsOf();
      assert.equal(sorted(now.join('')), sorted(typed), `${what}: typed characters are lost: ${now.filter((t) => /\d/.test(t)).join(' | ')}`);
      // The writes make lines shorter, so the click can hit a line below the measured one. All characters must stand where the first one went.
      const [typedIn, ...others] = now.flatMap((t, i) => (/\d/.test(t) ? [i] : []));
      assert.deepEqual(others, [], `${what}: the typed characters stand in more than one line`);
      const plain = now.map((t) => t.replace(/\d/g, ''));
      const [, applied, skipped] = /(\d+) fix(?:es)? applied, (\d+) skipped/.exec(notice).map(Number);
      const unknown = Number(/(\d+) may not have applied/.exec(notice)?.[1] ?? 0);
      const lost = Number(/^(\d+) edits? came/.exec(notice)?.[1] ?? 0);
      const touched = new Set([...Object.keys(mine).map(Number), ...(typed ? [typedIn] : [])]);
      for (const [i, t] of plain.entries()) {
        const may = i in mine ? [mine[i], FIXED[i]] : touched.has(i) ? [OLD[i], FIXED[i]] : [FIXED[i]];
        assert.ok(may.includes(t), `${what}: line ${i} has "${t}"`);
      }
      assert.equal(applied + skipped + unknown, 300, `${what}: ${notice}`);
      const replaced = Object.keys(mine).filter((i) => plain[i] === FIXED[i]).map(Number);
      assert.equal(lost, replaced.length, `${what}: ${replaced.length} edits were replaced, and the message says "${notice}"`);
      // Each line that nobody touched counts as applied, and so does a line whose edit was replaced. The line with the caret can count as each of the three.
      const sure = 3 * (100 - touched.size + replaced.length);
      const caretIn = typed && !(typedIn in mine) ? 3 : 0;
      assert.ok(applied === sure || applied === sure + caretIn, `${what}: ${sure} fixes are in the note, and the message says "${notice}"`);
      if (caretIn) assert.ok(plain[typedIn] === FIXED[typedIn] ? skipped <= 3 * Object.keys(mine).length : applied === sure, `${what}: the line with the caret has "${now[typedIn]}", and the message says "${notice}"`);
      return { counts: `${applied} applied, ${skipped} skipped, ${unknown} unknown`, lost, plain, replaced, typedIn };
    };
    /** Reads the note 0.5 to 5 seconds after the action. The writer read it before the action ended. */
    const stays = async (what, plain) => {
      for (const ms of [500, 1500, 3000]) {
        await sleep(ms);
        assert.deepEqual((await textsOf()).map((t) => t.replace(/\d/g, '')), plain, `${what}: the text changed after the second reading`);
      }
    };
    /** Puts the old text back into the lines that differ, as an edit of the user. */
    const reset = async () => {
      for (const [i, t] of (await textsOf()).entries()) if (t !== OLD[i]) await setLine(session, note, many[i], [text(OLD[i])]);
      await sleep(1600);
      await foundAll(300);
    };
    const revertAll = async (what, { plain, replaced, typedIn }, typed, mine) => {
      await sleep(600);
      await press('Revert last change');
      const notice = await ends(`${what}, revert`);
      const now = await textsOf();
      assert.equal(sorted(now.join('')), sorted(typed), `${what}, revert: typed characters are lost`);
      for (const [i, t] of now.map((t) => t.replace(/\d/g, '')).entries()) {
        const old = i in mine ? mine[i] : i === typedIn && typed ? plain[i] : OLD[i];
        assert.equal(t, old, `${what}, revert: line ${i}, "${notice}"`);
      }
      assert.ok(notice.startsWith(`${3 * (100 - new Set([...Object.keys(mine).map(Number), ...(typed ? [typedIn] : [])]).size + replaced.length)} fixes reverted`), `${what}, revert: ${notice}`);
    };
    /** Delays each message of this page to the part of Thymer that both windows share. */
    const slowDown = (ms) => session.evaluate((delay) => {
      const { postMessage } = MessagePort.prototype;
      window.proseFast = () => { MessagePort.prototype.postMessage = postMessage; };
      MessagePort.prototype.postMessage = function (...args) { setTimeout(() => postMessage.apply(this, args), delay); };
    }, ms);

    await foundAll(300);
    let allLost = 0;
    for (const [round, line, start, edits, ms] of [
      ['no typing', 50, null, [], 0],
      ...[[50, 0], [99, 20], [0, 50], [50, 100], [99, 200], [0, 400]].map(([line, start]) => ['typing', line, start, [], 0]),
      ...[5, 25].map((from) => ['edits of the second window', 50, null, [from, from + 10, from + 20, from + 30, from + 60], 0]),
      ...[[50, 100, 20], [99, 300, 50]].map(([line, start, ms]) => ['typing and edits, slow messages', line, start, [35, 45, 55, 65, 75], ms]),
      // Eight times, the second window edits the first line that still has its old text: its write can be on its way.
      ...[0, 0, 0, 50].map((ms) => ['edits at the moment of the write', 50, null, null, ms]),
    ]) {
      const what = start === null ? round : `${round}, line ${line}, ${start} ms after the pause`;
      if (start !== null) await scroll(line);
      await sleep(1600);
      await press('Fix all 300');
      const began = Date.now();
      if (start !== null) await caret(line);
      if (ms) await slowDown(ms);
      const mine = {};
      const edit = async () => {
        for (let n = 0; n < (edits?.length ?? 8); n++) {
          const i = edits?.[n] ?? (await textsOf(second)).findIndex((t, k) => t === OLD[k]);
          mine[i] = `My own words about cup ${NAMES[i]}.`;
          await setLine(second, note, many[i], [text(mine[i])]);
        }
      };
      const [typed] = await Promise.all([start === null ? '' : type(start), edit()]);
      const notice = await ends(what);
      const took = Date.now() - began;
      if (ms) await session.evaluate(() => window.proseFast());
      // Typed text reaches the SDK up to a second later.
      await sleep(1200);
      const result = await compare(what, notice, typed, mine);
      allLost += result.lost;
      await stays(what, result.plain);
      assert.deepEqual(await textsOf(second), await textsOf(), `${what}: both windows have the same text`);
      console.log(`  ${what}${ms ? `, ${ms} ms late` : ''}: ${result.counts}, ${typed.length} typed characters and ${Object.keys(mine).length} edits, ${result.lost} replaced and named, ${took} ms`);
      await revertAll(what, result, typed, mine);
      await reset();
    }
    assert.ok(allLost, 'no edit was replaced, so the message and the revert of a lost edit were not tested');

    console.log('CUJ 2: one click for each finding of a rule, a double-click, and the revert');
    const twelve = NAMES.slice(0, 12).map((name) => `They utilize cup ${name}.`);
    const twelveIds = await open(twelve);
    await foundAll(12);
    await session.evaluate((id) => {
      window.proseWrites = [];
      window.proseTest.handlers.push(window.proseTest.events.on('lineitem.updated', (ev) => { if (ev.recordGuid === id) window.proseWrites.push(ev.lineItemGuid); }));
    }, note);
    const lists = () => session.evaluate((id) => window.proseTest.undoLists.filter(([change]) => change.noteId === id).length, note);
    const before = await lists();
    await sleep(1600);
    await press('Replace 12 x "utilize" with "use"');
    assert.equal(await ends('CUJ 2'), APPLIED.replace('1 fix', '12 fixes'));
    const fixedTwelve = twelve.map((t) => t.replace('utilize', 'use'));
    assert.deepEqual(await textsOf(), fixedTwelve);
    assert.deepEqual((await session.evaluate(() => window.proseWrites)).sort(), twelveIds.toSorted(), 'each line is written once');
    await setLine(second, note, twelveIds[3], [text('They use another cup.')]);
    await until(async () => (await textsOf())[3] === 'They use another cup.', 'the edit arrives');
    await sleep(600);
    await press('Revert last change');
    assert.match(await ends('CUJ 2, revert'), /^11 fixes reverted, 1 skipped\./);
    assert.deepEqual(await textsOf(), twelve.with(3, 'They use another cup.'));
    assert.equal(await lists(), before);
    console.log('  12 lines written once each, 11 reverted, and the edited one stays');
    await foundAll(11);
    await sleep(1600);
    await press('Replace 11 x "utilize" with "use"', 2);
    await ends('double-click');
    assert.equal(await lists(), before + 1, 'a double-click adds one revert list');
    assert.deepEqual(await textsOf(), fixedTwelve.with(3, 'They use another cup.'));
    await sleep(600);
    await press('Revert last change');
    await ends('double-click, revert');
    assert.deepEqual(await textsOf(), twelve.with(3, 'They use another cup.'));
    console.log('  a double-click wrote each line once, and one revert restored them');

    note = first;
    expected.push(...firstExpected);
    await show(session, note);
    await show(second, note);
    await until(() => found(EMPTIED), 'the findings of the first note are there');
    expected[WAIT] = [text('They have a plain word.')];
    await setLine(second, note, ids[WAIT], expected[WAIT]);
    await same('after the race');
    const other = second;
    second = null;
    await other.close();

    console.log('T4a: fixes that delete a word, and their reverts');
    await sleep(1600);
    const steps = [
      [EMPTIED, 'really', [text('It is good.')]],
      [BEFORE, 'basically', [bold('It is'), italic(' good.')]],
      [AFTER, 'extremely', [CODE, bold('it is good.')]],
      [START, 'Actually', [text('It works. This works.')]],
    ];
    for (const [line, name, next] of steps) {
      await press(`Delete "${name}"`);
      assert.equal(await ends(name), APPLIED);
      expected[line] = next;
      await same(name);
      console.log(`  ${JSON.stringify(LINES[line])} became ${JSON.stringify(next)}`);
    }
    for (const [line, name] of steps.toReversed()) {
      await press('Revert last change');
      assert.equal(await ends(`revert of ${name}`), '1 fix reverted, 0 skipped.');
      expected[line] = LINES[line];
      await same(`revert of ${name}`);
      await until(() => found(line), `the finding on ${name} is back`);
    }
    console.log('  four reverts: each line has its old text and format');

    console.log('CUJ 1: a click in the card, and the revert');
    await pressInCard(PHRASE, 'Replace with "to"');
    assert.equal(await ends('CUJ 1'), APPLIED);
    expected[PHRASE] = [text('We do this to win.')];
    await same('CUJ 1');
    console.log(`  "${join(LINES[PHRASE])}" became "${join(expected[PHRASE])}", and no other line changed`);
    // A change of the fixed line, so the revert must not write.
    expected[PHRASE] = [text('We do this to win, and more.')];
    await setLine(session, note, ids[PHRASE], expected[PHRASE]);
    await press('Revert last change');
    assert.match(await ends('revert on a changed line'), /^0 fixes reverted, 1 skipped\./);
    await same('revert on a changed line');
    expected[PHRASE] = LINES[PHRASE];
    await setLine(session, note, ids[PHRASE], expected[PHRASE]);
    await until(() => found(PHRASE), 'the finding is back');
    await pressInCard(PHRASE, 'Replace with "to"');
    await ends('second fix');
    await sleep(600);
    await press('Revert last change');
    assert.equal(await ends('CUJ 1, revert'), '1 fix reverted, 0 skipped.');
    await same('CUJ 1, revert');
    console.log('  the revert restored the line, and did not write on a changed one');

    console.log('the user types in the line during the wait');
    await until(() => found(PHRASE), 'the finding is back');
    await sleep(1600);
    // A click at the end of the line sets the caret. The keys go there only if the focus is in this line.
    const end = await session.evaluate((guid) => {
      const line = document.querySelector(`.listitem[data-guid="${guid}"] .line-div`);
      const range = document.createRange();
      range.selectNodeContents(line);
      const { right, top, bottom } = [...range.getClientRects()].at(-1);
      return { left: right - 1, right: right - 1, top, bottom };
    }, ids[PHRASE]);
    await session.click(...middle(end));
    await sleep(300);
    await session.key('End');
    await pressInCard(PHRASE, 'Replace with "to"');
    for (const key of ' and so') {
      await onlyOurs();
      await session.key(key);
      await sleep(120);
    }
    const notice = await ends('typing');
    await sleep(1000);
    const typed = await readLines(session, note);
    const typedAll = typed.map(join).join('\n');
    assert.ok(typedAll.includes(' and so'), `the typed text is lost. The note has: ${typedAll}`);
    assert.equal(notice, SKIPPED);
    assert.equal(join(typed[PHRASE]), 'We do this in order to win. and so');
    console.log(`  "${join(typed[PHRASE])}": the typed text is there, and nothing was written`);
    expected[PHRASE] = typed[PHRASE];

    console.log('a deleted line');
    await until(() => found(EMPTIED), 'the finding is there');
    await press('Delete "really"');
    await ends('before the deletion');
    await session.evaluate(async (record, guid) => {
      const item = await window.proseHelper.data.getLineItem(guid);
      if (item?.record.guid !== record || !await item.delete()) throw new Error('Thymer did not delete the line');
    }, note, ids[EMPTIED]);
    expected.splice(EMPTIED, 1);
    await same('after the deletion');
    await sleep(600);
    await press('Revert last change');
    assert.match(await ends('revert of a deleted line'), /^0 fixes reverted, 1 skipped\./);
    await same('revert of a deleted line');
    console.log('  the revert wrote nothing');
  } finally {
    await second?.close();
    await session.mouse(1, 1);
    await session.evaluate(() => {
      window.proseFast?.();
      delete window.proseFast;
      document.removeEventListener('pointerdown', window.proseCards?.onTap, true);
      delete window.proseCards;
      delete window.proseEvents;
      delete window.proseWrites;
    });
    await cleanUp(session, stored);
  }
}
