// T4a and CUJ 1: single fixes and reverts in Thymer, also while a second client edits the line, and while the user types in it.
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
  const note = await session.createNote();
  const ids = await session.evaluate(async (id, lines) => {
    const record = await window.proseRecord(id);
    const guids = [];
    let last = null;
    for (const segments of lines) {
      last = await record.createLineItem(null, last, 'text', segments, null);
      if (!last) throw new Error('Thymer did not create the line');
      guids.push(last.guid);
    }
    return guids;
  }, note, LINES);
  const expected = structuredClone(LINES);
  const same = async (what, client = session) => {
    await until(async () => JSON.stringify(await readLines(client, note)) === JSON.stringify(expected), `${what}: the note has the expected text`).catch(async (error) => {
      throw new Error(`${error.message}. It has: ${JSON.stringify(await readLines(client, note))}`);
    });
  };
  await same('at the start');

  /** Before each click that writes: every note on the screen, and every finding, is of this run. */
  const onlyOurs = () => session.evaluate((id) => {
    const shown = window.proseHelper.ui.getPanels().flatMap((p) => p.getActiveRecord()?.guid ?? []);
    const findings = [...window.proseTest.findings.values()].flat();
    const lists = window.proseTest.undoLists.flat();
    if (!shown.length || shown.some((guid) => guid !== id) || window.proseTest.activeId !== id || findings.some((f) => f.recordId !== id) || lists.some((c) => c.noteId !== id)) throw new Error('another note is open');
  }, note);
  /** Presses a button of the panel with the mouse. */
  const press = async (label) => {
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
    await session.click(...middle(await place()));
  };
  const state = () => session.evaluate(() => ({ acting: window.proseTest.acting, notice: window.proseTest.notice }));
  /** Waits for the end of an action, and gives its message. */
  const ends = async (what) => {
    await until(async () => (await state()).acting === 0, `${what}: the action ends`);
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
    });
    await cleanUp(session, stored);
  }
}
