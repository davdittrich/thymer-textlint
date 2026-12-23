// T5: the underlines and the cards of Prose and LT on one word. CUJ 8: the rules that LT also reports go while it runs. LT is the installed plugin, and the runner answers its requests.
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { build } from '../../dev.js';
import { addLines, cleanUp, expose, findRecord, readTexts, show, until } from './panel.live.js';
import { loadPlugin } from './plugin.js';
import { readLt } from './start.live.js';

export const workspace = 'LT';

/** The runner makes LT report each "mistaek". These rules make Prose report the same word, and a longer text around it. */
const RULES = [
  { id: 'any.test-same', group: 'wordy', pattern: ['mistaek'], fix: ['mistake'], on: true },
  { id: 'any.test-longer', group: 'wordy', pattern: ['another', 'mistaek', 'here'], fix: ['a mistake here'], on: true },
];
const LONGER = 'another mistaek here';
const LINES = Array.from({ length: 60 }, (_, i) => [`This is line ${i}, and it is plain.`]);
const [TOP, MIDDLE, NESTED, OTHER, BOTTOM] = [0, 30, 32, 34, 59];
for (const i of [TOP, MIDDLE, BOTTOM]) LINES[i] = [`We made a mistaek in line ${i}.`];
LINES[NESTED] = [`We made ${LONGER} today.`];
/** The least room for our card, and the gap at the edge of the window. The design gives the first, and LT's card the second. */
const [ROOM, EDGE] = [120, 8];

/** The functions of the page. They read only the lines whose IDs they get. */
export const install = (session) => session.evaluate(() => {
  const box = (rect) => rect && { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
  /** The plugins draw static ranges, and only a live one has a place and a text. */
  const live = (found) => {
    const made = document.createRange();
    made.setStart(found.startContainer, found.startOffset);
    made.setEnd(found.endContainer, found.endOffset);
    return made;
  };
  // More than one panel can show the note. The tests use the first one.
  const range = (name, id) => {
    const line = document.querySelector(`.listitem[data-guid="${id}"]`);
    const found = [...CSS.highlights.get(name) ?? []].find((r) => line?.contains(r.startContainer));
    return found && live(found);
  };
  const off = new AbortController();
  /** The last movement of the mouse, with the line under it, and the events after it that can close a card or stop one that is to open. */
  let last = null;
  document.addEventListener('pointermove', ({ target, clientX: x, clientY: y }) => {
    last = { x, y, line: target.closest?.('.line-div'), at: performance.now(), events: [] };
  }, { capture: true, passive: true, signal: off.signal });
  for (const type of ['scroll', 'resize', 'keydown', 'pointerdown', 'pointerleave']) {
    window.addEventListener(type, (e) => {
      // Each element that the pointer leaves gets this event, and only the one of the page counts.
      if (type !== 'pointerleave' || e.target === document.documentElement) last?.events.push(`${type} after ${Math.round(performance.now() - last.at)} ms`);
    }, { capture: true, passive: true, signal: off.signal });
  }
  document.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') window.proseCards.taps++; }, { capture: true, signal: off.signal });
  window.proseCards = {
    stop: () => off.abort(),
    /** Why a card may not have opened at the last movement of the mouse. It holds no text of a note. */
    why() {
      if (!last) return 'the mouse did not move';
      const { x, y, line, at, events } = last;
      const now = document.elementFromPoint(x, y)?.closest('.line-div');
      const marked = (name) => [...CSS.highlights.get(name) ?? []].some((r) => now?.contains(r.startContainer)
        && [...live(r).getClientRects()].some((b) => x >= b.left && x <= b.right && y >= b.top && y <= b.bottom));
      return JSON.stringify({
        ms: Math.round(performance.now() - at), onLine: Boolean(line), sameLine: now === line, lt: marked('lt-issue'), ours: marked('prose-issue'),
        cards: ['.lt-card', '.prose-card'].filter((c) => document.querySelector(c)), focus: document.hasFocus(), events: events.slice(0, 10),
      });
    },
    taps: 0,
    async scroll(id, block) {
      const line = document.querySelector(`.listitem[data-guid="${id}"]`);
      line.scrollIntoView({ block });
      // Prose underlines only the words near the window, and draws the others in the next frame.
      for (let i = 0; i < 10 && !range('prose-issue', id); i++) await new Promise((done) => { requestAnimationFrame(done); });
      // A bar of Thymer can cover the line at an edge.
      const free = () => {
        const { left, right, top, bottom } = range('prose-issue', id).getBoundingClientRect();
        return line.contains(document.elementFromPoint((left + right) / 2, (top + bottom) / 2));
      };
      let scroller = line;
      while (scroller && (scroller.scrollHeight <= scroller.clientHeight || !/auto|scroll/.test(getComputedStyle(scroller).overflowY))) scroller = scroller.parentElement;
      // In a short note, nothing scrolls.
      scroller ??= document.documentElement;
      for (let i = 0; i < 40 && !free(); i++) scroller.scrollBy(0, block === 'end' ? 5 : -5);
      if (!free()) throw new Error('something covers the line');
      // The browser reports a scroll with its next frame, and that closes the cards. So the test waits for two frames.
      for (let i = 0; i < 2; i++) await new Promise((done) => { requestAnimationFrame(done); });
    },
    /** The underlined text of a line, its place, and the place of its first word. */
    word(name, id) {
      const found = range(name, id);
      if (!found) return null;
      const first = found.cloneRange();
      first.setEnd(found.startContainer, found.startOffset + found.toString().split(' ')[0].length);
      return { text: found.toString(), ...box(found.getBoundingClientRect()), first: box(first.getBoundingClientRect()) };
    },
    style(name, id) {
      const style = getComputedStyle(range(name, id).startContainer.parentElement, `::highlight(${name})`);
      return `${style.textDecorationLine} ${style.textDecorationStyle} ${style.textDecorationColor}`;
    },
    cards: () => ({
      lt: box(document.querySelector('.lt-card')?.getBoundingClientRect()), ours: box(document.querySelector('.prose-card')?.getBoundingClientRect()),
      text: document.querySelector('.prose-card')?.textContent, height: document.documentElement.clientHeight, width: document.documentElement.clientWidth,
    }),
  };
});

export const middle = ({ left, right, top, bottom }) => [(left + right) / 2, (top + bottom) / 2];
const side = (card, word) => (!card ? 'closed' : card.top >= word.bottom - 1 ? 'below' : card.bottom <= word.top + 1 ? 'above' : 'ON THE WORD');

export default async function (session) {
  await findRecord(session);
  const lt = await readLt(session);
  assert.equal(lt.listed, 1);
  const note = await session.createNote();
  const ids = await addLines(session, note, LINES);
  const texts = () => readTexts(session, note);
  const expected = LINES.map(([text]) => text);
  /** Changes a line, as an edit of the user. */
  const setLine = (line, text) => {
    expected[line] = text;
    return session.evaluate(async (id, guid, value) => {
      const item = (await (await window.proseRecord(id)).getLineItems(false)).find((l) => l.guid === guid);
      if (!await item.setSegments([{ type: 'text', text: value }])) throw new Error('Thymer did not change the line');
    }, note, ids[line], text);
  };
  const word = (line, name = 'prose-issue') => session.evaluate((...args) => window.proseCards.word(...args), name, ids[line]);
  const cards = () => session.evaluate(() => window.proseCards.cards());
  /** Prose underlines only the words near the window, so this goes to each line. The middle one is the last. */
  const underlined = async (name) => {
    for (const line of [TOP, BOTTOM, NESTED, MIDDLE]) {
      await until(async () => {
        await session.evaluate((id) => document.querySelector(`.listitem[data-guid="${id}"]`)?.scrollIntoView({ block: 'center' }), ids[line]);
        return word(line, name);
      }, `the word in line ${line} has its underline ${name}`);
    }
  };
  /** Moves the pointer away, until both cards are closed. */
  const away = async () => {
    await session.mouse(1, 1);
    await until(async () => { const { lt: a, ours } = await cards(); return !a && !ours; }, 'both cards close');
  };
  /** Scrolls the line there. */
  const scroll = async (line, block) => {
    await away();
    await session.evaluate((...args) => window.proseCards.scroll(...args), ids[line], block);
  };
  const states = { both: ({ lt: a, ours }) => a && ours, lt: ({ lt: a, ours }) => a && !ours, ours: ({ lt: a, ours }) => !a && ours };
  /** Waits for cards. At a stop, the message says what the page did since the last movement of the mouse. */
  const untilCards = (read, what) => until(read, what).catch(async (error) => {
    throw new Error(`${error.message}. Since the last movement: ${await session.evaluate(() => window.proseCards.why())}`);
  });
  /** Waits for these cards, and long enough to see that no other one opens. @param {keyof typeof states} open */
  const opens = async (open, what) => {
    await untilCards(async () => states[open](await cards()), `${what}: open is ${open}`);
    await sleep(500);
    const now = await cards();
    assert.ok(states[open](now), `${what}: open is no longer ${open}`);
    return now;
  };
  /** No card covers the word or the other card, or leaves the window. */
  const check = (name, w, now) => {
    const [a, b] = [side(now.lt, w), side(now.ours, w)];
    console.log(`  ${name}: page ${now.width} x ${now.height}, word at ${w.top.toFixed(0)} to ${w.bottom.toFixed(0)}, LT ${a}, ours ${b}`);
    assert.ok(![a, b].includes('ON THE WORD'), `${name}: a card covers the word`);
    assert.ok(a === 'closed' || a !== b, `${name}: both cards are on one side`);
    for (const card of [now.lt, now.ours]) if (card) assert.ok(card.top >= 0 && card.bottom <= now.height && card.left >= 0 && card.right <= now.width, `${name}: a card leaves the window`);
    return b;
  };
  /** Points at the word at three places. Ours must be open exactly if the other side has room. */
  const places = async (name) => {
    const seen = [];
    for (const [line, block, place] of [[MIDDLE, 'center', 'middle'], [TOP, 'start', 'top'], [BOTTOM, 'end', 'bottom']]) {
      await scroll(line, block);
      const w = await word(line);
      await session.mouse(...middle(w));
      await untilCards(async () => (await cards()).lt, `${name}, ${place}: the card of LT opens`);
      await sleep(600);
      const now = await cards();
      const room = (side(now.lt, w) === 'below' ? w.top : now.height - w.bottom) - EDGE;
      seen.push(check(`${name}, ${place}`, w, now));
      assert.equal(Boolean(now.ours), room >= ROOM, `${name}, ${place}: ${room.toFixed(0)} pixels are free`);
    }
    return seen;
  };
  /** Clicks the replacement in each open card at the word, and restores the line after each click. */
  const clicks = async (name, line, block, results) => {
    const text = expected[line];
    for (const [card, label, result] of results) {
      await scroll(line, block);
      await sleep(300);
      await session.mouse(...middle(await word(line, 'lt-issue')));
      await untilCards(async () => (await cards()).lt, `${name}: the card of LT opens`);
      await sleep(600);
      if (card === 'ours' && !(await cards()).ours) {
        console.log(`  ${name}: ours is closed, as there is no room`);
        continue;
      }
      const at = await session.evaluate((id, selector, start) => {
        const { ui } = window.proseHelper;
        const shown = ui.getPanels().flatMap((p) => p.getActiveRecord()?.guid ?? []);
        if (!shown.length || shown.some((guid) => guid !== id)) throw new Error('another note is open');
        const found = [...document.querySelectorAll(`${selector} button`)].filter((b) => b.textContent === start);
        if (found.length !== 1) return null;
        const { left, right, top, bottom } = found[0].getBoundingClientRect();
        return found[0] === document.elementFromPoint((left + right) / 2, (top + bottom) / 2) && { left, right, top, bottom };
      }, note, card === 'ours' ? '.prose-card' : '.lt-card', label);
      assert.ok(at, `${name}: the button in the card of ${card} is not free`);
      const [x, y] = middle(at);
      await session.mouse(x, y);
      await session.click(x, y);
      expected[line] = result;
      await until(async () => JSON.stringify(await texts()) === JSON.stringify(expected), `${name}: a click in the card of ${card} writes the replacement`);
      console.log(`  ${name}: a click on "${label}" in the card of ${card} gave "${result}"`);
      await setLine(line, text);
      await until(async () => await word(line) && await word(line, 'lt-issue'), `${name}: both underlines are back`);
    }
  };
  /** The clicks on a word that both plugins found. */
  const both = (line) => [['ours', 'Replace with "mistake"', expected[line].replace('mistaek', 'mistake')], ['lt', 'mistake', expected[line].replace('mistaek', 'mistake')]];
  const pageSize = () => session.evaluate(() => [innerWidth, innerHeight]);
  const size = await pageSize();
  /** Gives the page this size in its own pixels. The desktop app has a zoom, so the debugger needs other numbers. */
  const resize = async (width, height) => {
    await away();
    const sized = async (w, h) => {
      const before = String(await pageSize());
      await session.size({ width: Math.round(w), height: Math.round(h) });
      await until(async () => String(await pageSize()) !== before, 'the page gets another size');
    };
    await sized(width, height);
    const [w, h] = await pageSize();
    // A browser without a zoom has the right size already.
    if (w !== width || h !== height) await sized(width * width / w, height * height / h);
    // The lines wrap again.
    await sleep(500);
  };

  try {
    await install(session);
    await show(session, note);
    const { code, css, conf } = await build();
    await loadPlugin(session, { code: code + expose([], RULES, true), css, conf: JSON.parse(conf) });
    await until(() => session.evaluate(() => Boolean(window.proseTest)), 'the plugin starts');
    await underlined('prose-issue');
    await underlined('lt-issue');
    // In one call, because the page can still move a little after it opened.
    const [ours, theirs] = await session.evaluate((id) => ['prose-issue', 'lt-issue'].map((name) => window.proseCards.word(name, id)), ids[MIDDLE]);
    assert.deepEqual(ours, theirs, 'both underlines are on the same word');
    assert.equal(ours.text, 'mistaek');
    const styles = await session.evaluate((id) => ['prose-issue', 'lt-issue'].map((name) => window.proseCards.style(name, id)), ids[MIDDLE]);
    console.log(`both underlines on "${ours.text}": ${styles.join(' | ')}`);
    assert.deepEqual(styles, ['underline dashed rgb(26, 115, 232)', 'underline wavy rgb(217, 48, 37)']);
    const colour = (value) => session.evaluate((underline, id) => {
      window.proseTest.general({ underline });
      return ['prose-issue', 'lt-issue'].map((name) => window.proseCards.style(name, id));
    }, value, ids[MIDDLE]);
    assert.deepEqual(await colour('#008000'), ['underline dashed rgb(0, 128, 0)', 'underline wavy rgb(217, 48, 37)'], 'the underline of Prose alone has the chosen colour');
    assert.deepEqual(await colour('#1a73e8'), styles);
    console.log('another colour from the settings: Prose follows at once, LT keeps its own');

    console.log('one word, both cards');
    assert.equal((await places('window'))[0], 'above', 'in the middle, both cards are open');

    // The control: the checks of this test see a card on the word.
    const w0 = await word(BOTTOM);
    assert.throws(() => check('control', w0, { width: 1000, height: 800, ours: w0 }), /covers the word/);

    console.log('CUJ 4: a click in each card');
    for (const [line, block, place] of [[MIDDLE, 'center', 'middle'], [TOP, 'start', 'top'], [BOTTOM, 'end', 'bottom']]) await clicks(place, line, block, both(line));
    await clicks('longer underline', NESTED, 'center', [['ours', 'Replace with "a mistake here"', 'We made a mistake here today.'], ['lt', 'mistake', 'We made another mistake here today.']]);

    console.log('the user edits another line');
    await scroll(MIDDLE, 'center');
    await session.mouse(...middle(await word(MIDDLE)));
    await opens('both', 'before the edit');
    await session.evaluate(() => { window.proseOpen = document.querySelector('.prose-card'); });
    await setLine(OTHER, 'Now this line has a mistaek too.');
    await until(() => word(OTHER), 'the edited line gets its underline');
    const kept = await session.evaluate(() => { const same = window.proseOpen === document.querySelector('.prose-card'); delete window.proseOpen; return same; });
    assert.equal(kept, true, 'our card closed');
    check('after the edit', await word(MIDDLE), await opens('both', 'after the edit'));

    console.log('an underline of LT inside a longer one of ours');
    await scroll(NESTED, 'center');
    const [long, inner] = [await word(NESTED), await word(NESTED, 'lt-issue')];
    assert.deepEqual([long.text, inner.text], [LONGER, 'mistaek']);
    await session.mouse(...middle(long.first));
    check('on the first word', long, await opens('ours', 'on the first word'));
    const [x, y] = middle(inner);
    await session.mouse(x, y);
    check('on the word of LT', long, await opens('lt', 'on the word of LT'));
    await session.mouse(x + 1, y);
    check('at the next movement', long, await opens('both', 'at the next movement'));

    console.log('a late finding of LT');
    await scroll(MIDDLE, 'center');
    // LT gets its answer long after our card is open.
    session.delayLt(4000);
    await setLine(MIDDLE, 'Here is a mistaek that LT finds late.');
    await until(async () => (await word(MIDDLE))?.text && !await word(MIDDLE, 'lt-issue'), 'only Prose underlines the word');
    const late = await word(MIDDLE);
    const [lateX, lateY] = middle(late);
    await session.mouse(lateX, lateY);
    const alone = await opens('ours', 'before LT has an answer');
    check('before LT has an answer', late, alone);
    assert.ok(alone.text.startsWith('Use "mistake" instead of "mistaek".Replace with "mistake"'));
    await until(() => word(MIDDLE, 'lt-issue'), 'LT underlines the word');
    session.delayLt(200);
    assert.ok(states.ours(await cards()), 'our card stays open when the underline of LT appears');
    await session.mouse(lateX + 1, lateY);
    check('LT found the word', late, await opens('lt', 'LT found the word'));
    await session.mouse(lateX + 2, lateY);
    check('at the next movement', late, await opens('both', 'at the next movement'));

    console.log('small windows, with the mouse');
    for (const height of [420, 260]) {
      // The sidebar of Thymer takes about 290 pixels of the width.
      await resize(560, height);
      await places('small window');
      await clicks('small window', MIDDLE, 'center', both(MIDDLE));
    }

    console.log('a small window, with a finger');
    await resize(560, 420);
    await scroll(MIDDLE, 'center');
    const small = await word(MIDDLE);
    await session.tap(...middle(small));
    // LT's card code ignores a finger, so only ours opens.
    check('after a tap on the word', small, await opens('ours', 'after a tap on the word'));
    assert.equal(await session.evaluate(() => window.proseCards.taps), 1, 'the tap did not arrive');
    // Beside the word, in its own line, where no card is.
    await session.tap(small.right + 60, middle(small)[1]);
    await until(async () => !(await cards()).ours, 'a tap elsewhere closes the card');
    await session.evaluate(() => window.proseTest.open());
    await until(() => session.evaluate(() => window.proseTest.panelOpen()), 'the panel opens');
    // In a small window, Thymer puts the panel beside the page until it is the active one.
    await session.evaluate(() => window.proseHelper.ui.setActivePanel(window.proseTest.panel));
    const button = () => session.evaluate(() => {
      const root = document.querySelector('.prose-host')?.shadowRoot;
      const found = [...root?.querySelectorAll('button') ?? []].find((b) => b.textContent === 'Check this note');
      if (!found) return null;
      found.scrollIntoView({ block: 'center' });
      const { left, right, top, bottom } = found.getBoundingClientRect();
      return found === root.elementFromPoint((left + right) / 2, (top + bottom) / 2) && { left, right, top, bottom };
    });
    await until(button, 'the panel shows its button');
    await session.evaluate((id) => { window.proseCards.state = window.proseTest.states.get(id); }, note);
    await session.tap(...middle(await button()));
    await until(() => session.evaluate((id) => { const now = window.proseTest.states.get(id); return now !== window.proseCards.state && now.kind === 'done'; }, note), 'the tap on "Check this note" starts a check');
    console.log('  a tap on "Check this note" in the panel: the note is checked again');

    console.log('CUJ 8: LT stops, starts late, and starts again at once');
    await session.size(null);
    await until(async () => String(await pageSize()) === String(size), 'the page has its old size');
    await setLine(OTHER, 'This is an adequate enough plan.');
    await session.evaluate(() => { window.proseTest.same = true; });
    /** The rules that report in the line, their replacements, the underlined text, whether the rules of the test still report, and what the panel says about LT. */
    const beside = () => session.evaluate((id, line) => {
      const { same, findings } = window.proseTest;
      const all = findings.get(id) ?? [];
      document.querySelector(`.listitem[data-guid="${line}"]`)?.scrollIntoView({ block: 'center' });
      const panel = document.querySelector('.prose-host').shadowRoot.querySelector('.prose-panel').textContent;
      return JSON.stringify([
        all.filter((f) => f.lineId === line).map((f) => [f.ruleId, ...f.replacements]), window.proseCards.word('prose-issue', line)?.text ?? null,
        all.some((f) => f.ruleId === 'any.test-same'), panel.includes('Rules that LanguageTool also reports are off, because LT is active.'), /LanguageTool|LT/.test(panel), same,
      ]);
    }, note, ids[OTHER]);
    const ON = JSON.stringify([[], null, true, true, true, true]);
    const ALONE = JSON.stringify([[['en.adequate-enough', 'adequate']], 'adequate enough', true, false, false, true]);
    const becomes = async (state, what) => {
      let now;
      await until(async () => { now = await beside(); return now === state; }, what).catch((error) => { throw new Error(`${error.message}. It is ${now}`); });
      console.log(`  ${what}: ${now}`);
    };
    await becomes(ON, 'with LT, only our other rules report');
    try {
      await session.setLt(false);
      await becomes(ALONE, 'without LT, Prose finds the mistake, and says nothing about LT');
      await session.setLt(true);
      await becomes(ON, 'after a late start of LT');
      await session.setLt(false);
    } finally {
      await session.setLt(true);
    }
    // Longer than the time between two looks at LT, and a check.
    await sleep(4000);
    await becomes(ON, 'after LT stopped and started at once');
    assert.deepEqual(await texts(), expected, 'a plugin changed the note');
  } finally {
    await session.size(null);
    await session.mouse(1, 1);
    await session.evaluate(() => {
      window.proseCards?.stop();
      delete window.proseCards;
    });
    await cleanUp(session);
  }
  await until(async () => String(await pageSize()) === String(size), 'the page has its old size');
  assert.equal((await readLt(session)).hash === lt.hash, true, 'LanguageTool is not the same as before');
  console.log('the size of the page and LanguageTool are the same as before');
}
