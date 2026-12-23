// CUJ 3: "Ignore here", "Always allow this word" and "Turn off this rule" stay after a reload. Also the list "Turned off", the keyboard, and a second window that changes the same entry.
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { build } from '../../dev.js';
import { addLines, cleanUp, expose, findRecord, reload, settings, show, until } from './panel.live.js';
import { loadPlugin, reloadPage } from './plugin.js';
import { install, middle } from './two-plugins.live.js';

// Thymer drops a write when the page closes right after it.
const SETTLE_MS = 10000;
const LINES = [['We do this in order to win.'], ['They do it in order to lose.'], ['We utilize it.']];

const readLines = (session, note) => session.evaluate(async (id) => (await (await window.proseRecord(id)).getLineItems(false)).map((l) => [l.guid, l.segments]), note);

export default async function (session) {
  await findRecord(session);
  const stored = await settings(session);
  const note = await session.createNote();
  await addLines(session, note, LINES);
  const before = await readLines(session, note);
  const ids = before.map(([id]) => id);

  /** Waits until exactly these lines have a finding and the check is done. */
  const finds = async (expected, what, client = session) => {
    const read = () => client.evaluate((id) => [window.proseTest.states.get(id)?.kind, (window.proseTest.findings.get(id) ?? []).map((f) => f.lineId)], note);
    await until(async () => JSON.stringify(await read()) === JSON.stringify(['done', expected.map((i) => ids[i])]), `${what}: findings on the lines ${expected.join(', ') || '(none)'}`);
    console.log(`  ${what}: ${expected.length} findings left`);
  };
  /** The text of the list "Turned off", or null. */
  const turnedOff = () => session.evaluate(() => {
    const button = [...document.querySelector('.prose-host').shadowRoot.querySelectorAll('button')].find((b) => b.textContent.startsWith('Turned off'));
    return button ? [button, ...button.nextElementSibling.querySelectorAll('p, button')].map((e) => e.textContent).join(' | ') : null;
  });
  const lists = (expected) => until(async () => await turnedOff() === expected, `"Turned off" is: ${expected}`);
  const focused = () => session.evaluate(() => document.activeElement?.className === 'prose-host' && document.activeElement.shadowRoot.activeElement?.textContent);
  /** Goes with the command and then the tab key to a button of the panel, and presses the space bar. No mouse and no script moves the focus. */
  const press = async (label) => {
    if (await focused() === false) {
      await session.key('p', { ctrl: true });
      await until(() => session.evaluate(() => document.activeElement?.tagName === 'INPUT'), 'the command palette opens');
      await until(() => session.evaluate(() => Boolean(document.querySelector('.autocomplete--option-selected'))), 'the command palette lists commands');
      for (const letter of 'open panel') {
        await session.key(letter);
        // The palette misses letters that come faster than a person types.
        await sleep(60);
      }
      await until(() => session.evaluate(() => [...document.querySelectorAll('.autocomplete--option-selected')].some((e) => e.textContent.includes('Prose: Open panel'))), 'the command is selected');
      await session.key('Enter');
      await until(focused, 'the command moves the focus into the panel');
    }
    for (let i = 0; await focused() !== label; i++) {
      assert.ok(i < 60, `the tab key reaches "${label}"`);
      await session.key('Tab');
    }
    await session.key(' ');
  };
  const again = async () => {
    await reload(session);
    await show(session, note);
    await session.evaluate(() => window.proseTest.open());
  };

  let second;
  try {
    // The second window shows the note before the plugin starts, so the plugin never sees another note there.
    await show(session, note);
    second = await session.second();
    await findRecord(second);
    await show(second, note);
    await session.evaluate((keys) => keys.forEach((key) => localStorage.removeItem(key)), stored.map(([key]) => key));
    await install(session);
    const { code, css, conf } = await build();
    await loadPlugin(session, { code: code + expose([]), css, conf: JSON.parse(conf) });
    await until(() => session.evaluate(() => Boolean(window.proseTest)), 'the plugin starts');
    await session.evaluate(() => window.proseTest.open());
    await finds([0, 1, 2], 'at the start');
    // A window gets the plugin only when it loads its page. The note is in it already, and Thymer shows it again.
    await sleep(SETTLE_MS);
    await until(() => second.evaluate(reloadPage), 'Thymer saves its changes');
    await until(() => second.evaluate(() => Boolean(!window.proseOld && window.proseTest)).catch(() => false), 'the plugin starts in the second window');
    await second.evaluate(() => {
      const { data, ui } = window.proseTest;
      window.proseHelper = { data, ui, ws: window.proseTest.getWorkspaceGuid() };
    });
    await findRecord(second);
    await show(second, note);
    await second.evaluate(() => window.proseTest.open());
    await finds([0, 1, 2], 'at the start, second window', second);

    console.log('"Ignore here", with the mouse in the card');
    const word = () => session.evaluate((...args) => window.proseCards.word(...args), 'prose-issue', ids[0]);
    await session.mouse(1, 1);
    await until(word, 'the words have their underline');
    await session.evaluate((...args) => window.proseCards.scroll(...args), ids[0], 'center');
    await session.mouse(...middle(await word()));
    const place = () => session.evaluate(() => {
      const button = [...document.querySelectorAll('.prose-card button')].find((b) => b.textContent === 'Ignore here');
      const { left, right, top, bottom } = button?.getBoundingClientRect() ?? {};
      return button && button === document.elementFromPoint((left + right) / 2, (top + bottom) / 2) && { left, right, top, bottom };
    });
    await until(place, 'our card opens');
    console.log(`  the card: ${await session.evaluate(() => [...document.querySelectorAll('.prose-card > *')].map((e) => e.textContent).join(' | '))}`);
    await session.click(...middle(await place()));
    await finds([1, 2], 'at once');
    await again();
    await finds([1, 2], 'after a reload');

    console.log('"Always allow this word", with the keyboard in the panel');
    await press('…');
    await press('Always allow this word');
    await finds([2], 'at once');
    await again();
    await finds([2], 'after a reload');

    console.log('"Turn off this rule", with the keyboard in the panel');
    await press('…');
    await press('Turn off this rule');
    await finds([], 'at once');
    await again();
    await finds([], 'after a reload');
    await press('Turned off (1)');
    await lists('Turned off (1) | Wordy phrases: "utilize" | Turn on');

    console.log('the second window turns off a group, and does not know the change of the first one');
    await second.evaluate(() => [...document.querySelector('.prose-host').shadowRoot.querySelectorAll('button')].find((b) => b.textContent === 'off').click());
    await finds([], 'in the second window', second);
    await again();
    await press('Turned off (2)');
    await lists('Turned off (2) | Wordy phrases | off | recommended | all | Wordy phrases: "utilize" | Group is off');
    console.log(`  ${await turnedOff()}`);

    console.log('both on again, with the keyboard');
    await press('recommended');
    await lists('Turned off (1) | Wordy phrases: "utilize" | Turn on');
    await press('Turn on');
    await finds([2], 'the rule is on again');
    assert.equal(await turnedOff(), null);
    assert.deepEqual(await readLines(session, note), before, 'the plugin changed the note');
  } finally {
    await second?.close();
    await session.mouse(1, 1);
    await session.evaluate(() => { window.proseCards?.stop(); delete window.proseCards; });
    await cleanUp(session);
  }
}
