import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { fakeEditorDom, fakeTarget } from 'thymer-languagetool/test/fakes.js';
import { createCard } from 'thymer-languagetool/src/card.js';
import { build } from '../dev.js';
import { all, fakeClock, fakeDocument, fakeStorage, settle, text } from './fakes.js';

const { code } = await build();

/** `target`, but any member without a value throws. So a call of the SDK that a test does not allow, such as a write, fails the test. */
const only = (target, seen, name = 'SDK') => new Proxy(target, {
  get(object, key) {
    if (key in object || typeof key === 'symbol' || key === 'then') return object[key];
    seen.push(`${name}.${key}`);
    throw new Error(`${name}.${key} is not allowed`);
  },
  set(_, key) {
    seen.push(`${name}.${key} =`);
    throw new Error(`${name}.${key} is not allowed`);
  },
});

/** Runs the real bundle, with the real worker code, in a Thymer that allows only reads. `rules` can change the rules on their way to the worker. `page`: the globals of a browser that draws underlines. `writes`: the notes can change, and it collects each write. `fetch`: the network answers. */
function start(notes, { shown = [Object.keys(notes)[0]], storage = fakeStorage(), rules = (built) => built, page = {}, noteElement, writes, fetch, bundle = code } = {}) {
  const clock = fakeClock();
  const doc = fakeDocument();
  const seen = [];
  const handlers = new Map();
  const types = new Map();
  const urls = new Map();
  const workers = [];
  const [toasts, jumps] = [[], []];
  let commands = [];
  let ids = 0;

  const line = (record, [guid, value, more]) => only({ guid, parent_guid: null, type: 'text', segments: Object.freeze(typeof value === 'string' ? [Object.freeze({ type: 'text', text: value })] : value), record: { guid: record }, getBlockStyle: () => null, getHeadingSize: () => 1, ...more }, seen, 'line');
  const stored = (record, l) => line(l[3] ?? record, writes ? [l[0], l[1], { ...l[2], setSegments: async (segments) => {
    writes.push([l[0], segments.map((s) => s.text).join('')]);
    l[1] = segments;
    // As Thymer, report the edits that the write replaced, and then the write.
    for (const text of [...writes.replaced?.splice(0) ?? [], segments]) thymer.fire('lineitem.updated', { ...edit(record), lineItemGuid: l[0], getSegments: () => text });
    return true;
  } }] : l);
  const panel = (record) => ({
    id: `p${++ids}`, record, type: null, element: (record && noteElement?.(record)) || doc.createElement('div'),
    getId() { return this.id; },
    getActiveRecord() { return this.record && { guid: this.record }; },
    getElement() { return this.element; },
    getNavigation() { return { subId: this.type && `ws1-${this.owner ?? 'plugin1'}-${this.type}` }; },
    isActive() { return sdk.panels[0] === this; },
    setTitle() {},
    navigateToCustomType(type) { this.type = type; types.get(type)(this); },
    navigateTo(place) { jumps.push([this.id, place]); },
  });
  const sdk = {
    panels: shown.map(panel),
    data: only({
      getRecord: (guid) => (notes[guid] ? only({ getName: () => notes[guid].title, getLineItems: async () => notes[guid].lines.map((l) => stored(guid, l)) }, seen, 'record') : null),
      ...(writes && { getLineItem: async (guid) => Object.entries(notes).flatMap(([record, { lines }]) => lines.filter((l) => l[0] === guid).map((l) => stored(record, l)))[0] ?? null }),
    }, seen, 'data'),
    ui: only({
      getPanels: () => sdk.panels, getActivePanel: () => sdk.panels[0] ?? null,
      // As in Thymer, a panel that is already open does not call the function of a new start.
      registerCustomPanelType: (type, fn) => types.set(type, fn),
      addCommandPaletteCommand: (command) => { commands.push(command); return { remove: () => { commands = commands.filter((c) => c !== command); } }; },
      addToaster: ({ message }) => { toasts.push(message); },
      createPanel: async () => {
        if (sdk.openPanel) return sdk.openPanel();
        sdk.panels.push(panel(null));
        return sdk.panels.at(-1);
      },
      closePanel: (closed) => { sdk.panels = sdk.panels.filter((p) => p !== closed); },
    }, seen, 'ui'),
    events: only({ on: (name, fn) => { const id = `${name}#${++ids}`; handlers.set(id, fn); return id; }, off: (id) => handlers.delete(id) }, seen, 'events'),
  };
  const network = (name) => function blocked() { seen.push(name); throw new Error(`${name}: the network is blocked`); };
  const blocked = Object.fromEntries(['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'importScripts'].map((name) => [name, network(name)]));
  class Worker {
    constructor(url) {
      assert.ok(urls.has(url), 'the worker needs a live Blob URL');
      this.ended = false;
      this.scope = vm.createContext({ ...blocked, onmessage: null, postMessage: (data) => setImmediate(() => this.ended || this.onmessage({ data: structuredClone(data) })) });
      vm.runInContext(urls.get(url), this.scope);
      workers.push(this);
    }

    postMessage(data) { const copy = structuredClone(data.rules ? { ...data, rules: rules(data.rules) } : data); setImmediate(() => this.ended || this.scope.onmessage({ data: copy })); }

    terminate() { this.ended = true; }
  }
  const window = page.window ?? fakeTarget();
  const globals = vm.createContext({
    window, Date: { now: clock.now }, ...page, ...blocked, ...(fetch && { fetch }), setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout, Worker,
    requestAnimationFrame: (fn) => clock.setTimeout(fn, 0), cancelAnimationFrame: clock.clearTimeout, localStorage: storage, navigator: only({}, seen, 'navigator'),
    AppPlugin: class { data = sdk.data; ui = sdk.ui; events = sdk.events; getWorkspaceGuid() { return 'ws1'; } getGuid() { return 'plugin1'; } },
    Blob: class { constructor(parts) { this.text = parts.join(''); } },
    URL: { createObjectURL: (blob) => { urls.set(`blob:${++ids}`, blob.text); return `blob:${ids}`; }, revokeObjectURL: (url) => urls.delete(url) },
  });
  const load = () => {
    const plugin = vm.runInContext(`${bundle}\nnew plugins.Plugin()`, globals);
    plugin.onLoad();
    return plugin;
  };
  const thymer = {
    plugin: load(), doc, sdk, seen, window, handlers, urls, workers, clock, storage, toasts, jumps,
    commands: () => commands.map((c) => c.label),
    /** Runs a command of the plugin. */
    async command(label) { commands.find((c) => c.label === label).onSelected(); for (let i = 0; i < 10; i++) await settle(); },
    /** Presses a button of the panel. */
    press: (label) => all(sdk.panels.find((p) => p.type).element.children[0].shadowRoot).find((e) => e.tagName === 'BUTTON' && e.textContent === label).click(),
    /** Chooses the language of the note in the panel. */
    async choose(value) {
      const select = all(sdk.panels.find((p) => p.type).element.children[0].shadowRoot).find((e) => e.tagName === 'SELECT');
      select.value = value;
      select.listeners.change();
      for (let i = 0; i < 10; i++) await settle();
    },
    /** The marked words of the findings in the panel. */
    found: () => [...thymer.shows().matchAll(/(?:consider another word for|instead of|Delete|text-cli on) "([^"]+)"[.:]/g)].map(([, word]) => word),
    restart() { thymer.plugin.onUnload(); thymer.plugin = load(); },
    fire: (name, ev = {}) => { for (const [id, fn] of handlers) if (id.startsWith(`${name}#`)) fn(ev); },
    /** Runs the waiting check to its end. */
    async check(ms = 300) { clock.tick(ms); for (let i = 0; i < 10; i++) await settle(); },
    /** The text of the panel. */
    shows: () => text(sdk.panels.find((p) => p.type).element.children[0].shadowRoot),
  };
  return thymer;
}
const NOTE = { n1: { title: 'My note', lines: [['l1', 'We do this in order to win.'], ['l2', 'A plain line.']] } };
const LANGUAGE = 'Language | Automatic | English | German';
const BUTTONS = `${LANGUAGE} | Check this note | Turn checking off | Revert last change | Settings`;
/** The buttons of a group for its three states. */
const STATES = 'off | recommended | all';
const FINDING = `My note | English: 1 finding | ${BUTTONS} | Wordy phrases (1) | ${STATES} | Use "to" instead of "in order to". | Replace with "to" | Go to line | …`;
/** An edit on this device or on another one. */
const edit = (recordGuid, isLocal = true) => ({ recordGuid, source: { isLocal }, getSegments: () => null });

test('an open note with a wordy phrase shows its finding in the panel, without a network and without LT', async () => {
  const thymer = start(NOTE);
  await thymer.plugin.open();
  assert.equal(thymer.shows(), `My note | Checking | ${BUTTONS}`);
  await thymer.check();
  assert.equal(thymer.shows(), FINDING);
  assert.deepEqual(thymer.seen, []);
});

test('the same note without the phrase shows no finding', async () => {
  const thymer = start({ n1: { title: 'My note', lines: [['l1', 'We do this to win.'], ['l2', 'A plain line.']] } });
  await thymer.plugin.open();
  await thymer.check();
  assert.equal(thymer.shows(), `My note | English: 0 findings | ${BUTTONS}`);
});

test('opening, checking and closing a note writes nothing', async () => {
  const thymer = start(NOTE);
  await thymer.plugin.open();
  await thymer.check();
  thymer.fire('reload');
  await thymer.check();
  assert.equal(thymer.shows(), FINDING);
  thymer.sdk.panels.shift();
  thymer.fire('panel.closed');
  thymer.plugin.onUnload();
  // The fake SDK records each call that is not a read.
  assert.deepEqual(thymer.seen, []);
});

test('checks no line of another note that stands in the open note', async () => {
  const thymer = start({ n1: { title: 'My note', lines: [...NOTE.n1.lines, ['x1', 'They go in order to lose.', {}, 'n2']] } });
  await thymer.plugin.open();
  await thymer.check();
  assert.equal(thymer.shows(), FINDING);
});

test('follows the note that has the focus, and forgets a closed note', async () => {
  const thymer = start({ ...NOTE, n2: { title: 'Other', lines: [['k1', 'This is plain.']] } }, { shown: ['n1', 'n2'] });
  await thymer.plugin.open();
  await thymer.check();
  assert.equal(thymer.shows(), FINDING);
  const [first, second] = thymer.sdk.panels;
  thymer.fire('panel.focused', { panel: second });
  assert.equal(thymer.shows(), `Other | English: 0 findings | ${BUTTONS}`);
  thymer.fire('panel.focused', { panel: first });
  first.record = 'n2';
  thymer.fire('panel.navigated', { panel: first });
  assert.equal(thymer.shows(), `Other | English: 0 findings | ${BUTTONS}`);
  thymer.sdk.panels.splice(0, 2);
  thymer.fire('panel.closed');
  assert.equal(thymer.shows(), 'Open a note to check it. | Settings');
});

test('shows a note that opens while the panel itself has the focus', async () => {
  const thymer = start({ ...NOTE, n2: { title: 'Other', lines: [['k1', 'This is plain.']] } });
  await thymer.plugin.open();
  thymer.sdk.panels.reverse();
  const note = thymer.sdk.panels[1];
  note.record = 'n2';
  thymer.fire('panel.navigated', { panel: note });
  await thymer.check();
  assert.equal(thymer.shows(), `Other | English: 0 findings | ${BUTTONS}`);
});

test('draws in the shadow root of its own element, keeps the styles, and draws nothing over a note in the same place', async () => {
  const thymer = start(NOTE);
  await thymer.plugin.open();
  await thymer.check();
  const panel = thymer.sdk.panels.at(-1);
  const [host] = panel.element.children;
  assert.deepEqual([panel.element.children.length, panel.element.shadowRoot, host.className], [1, null, 'prose-host']);
  assert.equal(all(host.shadowRoot).filter((e) => e.tagName === 'STYLE').length, 1);
  panel.type = null;
  thymer.fire('panel.focused', { panel: thymer.sdk.panels[0] });
  assert.equal(panel.element.children.length, 1);
  const before = host.shadowRoot.children[1].children;
  thymer.fire('reload');
  assert.equal(host.shadowRoot.children[1].children, before);
});

test('unload removes what the plugin added, and a late answer has no effect', async () => {
  const thymer = start(NOTE);
  await thymer.plugin.open();
  await thymer.check();
  thymer.plugin.checker.refresh();
  thymer.plugin.onUnload();
  // The time limit of a reading that runs ends with its answer.
  await settle();
  assert.deepEqual([thymer.workers.map((w) => w.ended), thymer.handlers.size, thymer.urls.size, thymer.clock.timers.size, thymer.commands()], [[true], 0, 0, 0, []]);
  await thymer.check();
  assert.deepEqual([thymer.workers.length, thymer.shows(), thymer.toasts], [1, '', []]);
});

test('a second start reuses the shadow root and shows the findings again, also if the panel itself has the focus', async () => {
  const thymer = start(NOTE);
  await thymer.plugin.open();
  await thymer.check();
  thymer.sdk.panels.reverse();
  const { element } = thymer.sdk.panels[0];
  const [host] = element.children;
  const { shadowRoot } = host;
  thymer.restart();
  await thymer.check();
  assert.deepEqual([element.children.length, element.children[0] === host, host.shadowRoot === shadowRoot, shadowRoot.children.length], [1, true, true, 2]);
  assert.equal(thymer.shows(), FINDING);
  assert.equal(thymer.commands().length, 3);
  await thymer.command('Prose: Open panel');
  assert.equal(thymer.sdk.panels.length, 2);
  // Another plugin can have a panel of the same type, for example a test copy.
  thymer.sdk.panels[0].owner = 'plugin2';
  thymer.restart();
  await thymer.command('Prose: Open panel');
  assert.equal(thymer.sdk.panels.length, 3);
});

test('an edit of an open note, also from another device, starts a check after a second', async () => {
  for (const name of ['lineitem.created', 'lineitem.updated', 'lineitem.deleted', 'lineitem.undeleted', 'lineitem.moved', 'record.updated', 'record.moved']) {
    const note = { title: 'My note', lines: [['l1', 'A plain line.']] };
    const thymer = start({ n1: note });
    await thymer.plugin.open();
    await thymer.check();
    note.lines = NOTE.n1.lines;
    // An event about a move names the new place, which can be another note.
    thymer.fire(name, { ...edit(name.endsWith('.moved') ? 'n2' : 'n1', false), trashed: null });
    await thymer.check(999);
    assert.equal(thymer.shows(), `My note | English: 0 findings | ${BUTTONS}`, name);
    await thymer.check(1);
    assert.equal(thymer.shows(), FINDING, name);
  }
});

test('an edit of a closed note starts no check, one without a note checks the open notes, and a deleted note is forgotten', async () => {
  const thymer = start(NOTE);
  await thymer.plugin.open();
  await thymer.check();
  thymer.fire('lineitem.updated', edit('n2', false));
  assert.equal(thymer.clock.timers.size, 0);
  thymer.fire('lineitem.deleted', edit(null));
  assert.equal(thymer.clock.timers.size, 1);
  thymer.fire('record.updated', { ...edit('n1'), trashed: true });
  assert.deepEqual([thymer.clock.timers.size, thymer.shows()], [0, 'Open a note to check it. | Settings']);
});

test('reads no note that its panel left without an event', async () => {
  const thymer = start(NOTE);
  thymer.sdk.panels[0].record = null;
  await thymer.check();
  assert.equal(thymer.workers.length, 0);
});

test('the panel lists the findings of a group with a replacement first', async () => {
  const thymer = start({ n1: { title: 'My note', lines: [['l1', 'Put simply, they went to the market.'], ['l2', 'We utilize it.']] } });
  await thymer.plugin.open();
  await thymer.check();
  assert.equal(thymer.shows(), `My note | English: 2 findings | ${BUTTONS} | Wordy phrases (2) | ${STATES} | Use "use" instead of "utilize". | Replace with "use" | Go to line | …`
    + ' | Wordy phrases: consider another word for "Put simply". | Go to line | …');
});

test('shows the first findings while the check goes on', async () => {
  const thymer = start({ n1: { title: 'My note', lines: Array.from({ length: 30 }, (_, i) => [`l${i}`, 'We do this in order to win.']) } });
  await thymer.plugin.open();
  thymer.clock.tick(300);
  const seen = new Set();
  for (let i = 0; i < 20; i++) {
    await settle();
    seen.add(thymer.shows().replace(/(\(\d+\)).*/, '$1'));
  }
  assert.ok(seen.has(`My note | English: checking | ${BUTTONS} | Wordy phrases (19)`), [...seen].join('\n'));
  assert.ok(seen.has(`My note | English: 30 findings | ${BUTTONS} | Wordy phrases (30)`));
});

test('a note that Thymer does not give for a moment is checked a second later', async () => {
  const notes = {};
  const thymer = start(notes, { shown: ['n1'] });
  await thymer.plugin.open();
  await thymer.check();
  assert.match(thymer.shows(), /Thymer did not give the note\. Try again\./);
  notes.n1 = NOTE.n1;
  await thymer.check(1000);
  assert.equal(thymer.shows(), FINDING);
});

test('the panel says after 15 seconds that Thymer did not answer, and the note is checked again when it does', async () => {
  const thymer = start(NOTE);
  const { getRecord } = thymer.sdk.data;
  const silent = { ...thymer.sdk.data, getRecord: () => ({ getName: () => 'My note', getLineItems: () => new Promise(() => {}) }) };
  await thymer.plugin.open();
  thymer.plugin.data = silent;
  await thymer.check();
  await thymer.check(14999);
  assert.doesNotMatch(thymer.shows(), /did not/);
  await thymer.check(1);
  assert.match(thymer.shows(), /Thymer did not give the note\. Try again\./);
  thymer.plugin.jump('n1', null);
  await thymer.check(15000);
  assert.deepEqual(thymer.toasts, ['Cannot show the line.']);
  thymer.plugin.data = { ...silent, getRecord };
  await thymer.check(15000);
  await thymer.check(1000);
  assert.equal(thymer.shows(), FINDING);
});

test('the command "Prose: Open panel" opens one panel, also when it runs twice, and says when Thymer opens none', async () => {
  const thymer = start(NOTE);
  assert.deepEqual(thymer.commands(), ['Prose: Check this note', 'Prose: Open panel', 'Prose: Turn checking on or off']);
  await Promise.all([thymer.command('Prose: Open panel'), thymer.command('Prose: Open panel')]);
  await thymer.command('Prose: Open panel');
  assert.deepEqual([thymer.sdk.panels.length, thymer.toasts], [2, []]);

  for (const open of [async () => null, async () => { throw new Error('no panel'); }]) {
    const failing = start(NOTE);
    failing.sdk.openPanel = open;
    await failing.command('Prose: Open panel');
    assert.deepEqual([failing.sdk.panels.length, failing.toasts], [1, ['Cannot open the panel.']]);
  }
});

test('the command "Prose: Open panel" puts the focus on a button of the panel, also if it is open, and only a moment later than the command', async () => {
  const thymer = start(NOTE);
  const moves = [];
  thymer.doc.onFocus = (el) => moves.push(el.textContent || el.tagName);
  await thymer.command('Prose: Open panel');
  await thymer.check(0);
  assert.deepEqual(moves.splice(0), ['INPUT', 'Check this note'], 'the first check still waits');
  await thymer.check();
  moves.length = 0;
  await thymer.command('Prose: Open panel');
  assert.deepEqual(moves, []);
  await thymer.check(0);
  // Thymer lets the focus go only to a text field, so it goes there first.
  assert.deepEqual([moves, thymer.sdk.panels.at(-1).element.children.length], [['INPUT', 'Check this note'], 1]);
  await thymer.command('Prose: Open panel');
  thymer.plugin.onUnload();
  await thymer.check(0);
  assert.equal(moves.length, 2);
});

test('the command "Prose: Open panel" puts the focus on a button also when Thymer shows the panel only later, and only once', async () => {
  const thymer = start(NOTE);
  const moves = [];
  thymer.doc.onFocus = (el) => moves.push(el.textContent || el.tagName);
  const { createPanel } = thymer.sdk.ui;
  thymer.sdk.openPanel = async () => {
    thymer.sdk.openPanel = null;
    const panel = await createPanel();
    const { navigateToCustomType } = panel;
    panel.navigateToCustomType = (type) => { thymer.clock.setTimeout(() => navigateToCustomType.call(panel, type), 8); };
    return panel;
  };
  await thymer.command('Prose: Open panel');
  await thymer.check(7);
  assert.deepEqual(moves, []);
  await thymer.check(1);
  await thymer.check(0);
  assert.deepEqual(moves, ['INPUT', 'Check this note']);
  await thymer.check();
  // A redraw gives the focus back to the button that had it. Only the command goes through a text field.
  assert.equal(moves.filter((name) => name === 'INPUT').length, 1, 'a later redraw takes no focus');

  // A panel that did not open leaves no wish for the focus behind.
  const failing = start(NOTE);
  failing.doc.onFocus = (el) => moves.push(el.tagName);
  failing.sdk.openPanel = async () => null;
  await failing.command('Prose: Open panel');
  failing.sdk.openPanel = null;
  await failing.plugin.open();
  await failing.check();
  assert.equal(moves.filter((name) => name === 'INPUT').length, 1);
});

test('the command "Prose: Open panel" opens one panel while Thymer has not named it yet, and a new one if that panel closes first', async () => {
  const thymer = start(NOTE);
  const { createPanel } = thymer.sdk.ui;
  thymer.sdk.openPanel = async () => {
    const { openPanel } = thymer.sdk;
    thymer.sdk.openPanel = null;
    const panel = await createPanel();
    thymer.sdk.openPanel = openPanel;
    const { navigateToCustomType } = panel;
    panel.navigateToCustomType = (type) => { thymer.clock.setTimeout(() => navigateToCustomType.call(panel, type), 8); };
    return panel;
  };
  await thymer.command('Prose: Open panel');
  await thymer.command('Prose: Open panel');
  assert.equal(thymer.sdk.panels.length, 2);
  thymer.sdk.ui.closePanel(thymer.sdk.panels.at(-1));
  await thymer.command('Prose: Open panel');
  assert.equal(thymer.sdk.panels.length, 2);
});

test('"Check this note" checks all lines of the open notes again with a new worker', async () => {
  const thymer = start(NOTE);
  await thymer.plugin.open();
  await thymer.check();
  await thymer.command('Prose: Check this note');
  assert.deepEqual(thymer.workers.map((w) => w.ended), [true, false]);
  assert.equal(thymer.shows(), FINDING);
  thymer.press('Check this note');
  await thymer.check();
  assert.deepEqual(thymer.workers.map((w) => w.ended), [true, true, false]);
});

test('with a note in two panels, "Go to line" moves the one that had the focus last, if it still shows the note', async () => {
  const thymer = start({ ...NOTE, n2: { title: 'Other', lines: [['m1', 'Plain.']] } }, { shown: ['n1', 'n1'] });
  const [first, second] = thymer.sdk.panels;
  await thymer.plugin.open();
  await thymer.check();
  const moves = async () => {
    thymer.press('Go to line');
    for (let i = 0; i < 10; i++) await settle();
    return thymer.jumps.splice(0).map(([id]) => id);
  };
  assert.deepEqual(await moves(), [first.id]);
  thymer.fire('panel.focused', { panel: second });
  // A click in our panel gives it the focus.
  thymer.fire('panel.focused', { panel: thymer.sdk.panels.at(-1) });
  assert.deepEqual(await moves(), [second.id]);
  second.record = 'n2';
  assert.deepEqual(await moves(), [first.id]);
  second.record = 'n1';
  thymer.sdk.panels = thymer.sdk.panels.filter((p) => p !== second);
  assert.deepEqual(await moves(), [first.id]);
});

test('checking stays off after a reload, reads no note and starts no worker, until the user turns it on', async () => {
  const thymer = start(NOTE);
  await thymer.plugin.open();
  await thymer.check();
  await thymer.command('Prose: Turn checking on or off');
  const off = `My note | Off | ${LANGUAGE} | Check this note | Turn checking on | Revert last change | Settings`;
  assert.equal(thymer.shows(), off);
  thymer.restart();
  await thymer.check();
  thymer.fire('lineitem.updated', edit('n1'));
  await thymer.check(1000);
  assert.deepEqual([thymer.shows(), thymer.workers.map((w) => w.ended)], [off, [true]]);
  thymer.press('Turn checking on');
  await thymer.check();
  assert.equal(thymer.shows(), FINDING);
  assert.deepEqual(thymer.toasts, ['Checking is off in this browser.', 'Checking is on in this browser.']);
});

test('while checking is off, "Check this note" says so and starts no check, also if another tab turned it off', async () => {
  const thymer = start(NOTE);
  await thymer.plugin.open();
  await thymer.check();
  const workers = thymer.workers.length;
  thymer.storage.setItem('thymer-prose:ws1:general', '{"checking":false}');
  thymer.press('Check this note');
  await thymer.command('Prose: Check this note');
  assert.deepEqual([thymer.toasts, thymer.workers.length, thymer.workers.at(-1).ended], [Array(2).fill('Checking is off in this browser.'), workers, false]);
});

test('the command "Prose: Open panel" puts the focus on a button that works, also while checking is off', async () => {
  const thymer = start(NOTE, { storage: fakeStorage([['thymer-prose:ws1:general', '{"checking":false}']]) });
  const moves = [];
  thymer.doc.onFocus = (el) => moves.push(el.textContent || el.tagName);
  await thymer.command('Prose: Open panel');
  await thymer.check(0);
  assert.deepEqual(moves, ['INPUT', 'Turn checking on']);
});

test('the panel says when the browser does not save a setting, until it saves it', async () => {
  const thymer = start(NOTE);
  await thymer.plugin.open();
  const { setItem } = thymer.storage;
  thymer.storage.setItem = () => { throw new Error('QuotaExceededError'); };
  await thymer.command('Prose: Turn checking on or off');
  assert.match(thymer.shows(), /^This browser did not save the general settings\. Your last change holds until the reload\. \| My note \| Off \| /);
  await thymer.choose('de');
  assert.match(thymer.shows(), /\| This browser did not save the languages that you chose for notes\. Your last change holds until the reload\. \| My note/);
  thymer.storage.setItem = setItem;
  await thymer.command('Prose: Turn checking on or off');
  await thymer.choose('en');
  assert.equal(thymer.shows(), FINDING);
});

/** Each rule is on, and one more is for every language. */
const allRules = ({ en, de }) => {
  const on = (text) => JSON.stringify(JSON.parse(text).map((rule) => ({ ...rule, on: true })));
  return { en: on(en), de: on(de), any: JSON.stringify([{ id: 'any.neutral', group: 'usage', pattern: ['neutral'], on: true }]) };
};

test('CUJ 6: a German note gets only German and neutral rules, an English one only English and neutral, an undecided one only neutral', async () => {
  const words = 'neutral, sehr, very';
  for (const [text, name, found] of [
    [`Das ist ein Satz auf Deutsch, und er hat Wörter: ${words}.`, 'German', ['neutral', 'sehr']],
    [`The walk to the market with these words: ${words}`, 'English', ['neutral', 'very']],
    ['Milch, Brot, Butter, Salz, Pfeffer, neutral, sehr, very', 'Undecided language', ['neutral']],
  ]) {
    const thymer = start({ n1: { title: 'Words', lines: [['l1', text]] } }, { rules: allRules });
    await thymer.plugin.open();
    await thymer.check();
    assert.deepEqual([thymer.shows().split(' | ')[1], thymer.found().sort()], [`${name}: ${found.length} finding${found.length === 1 ? '' : 's'}`, found]);
  }
});

test('CUJ 7: the language that the user chose changes the findings, also after a reload, until "Automatic"', async () => {
  const thymer = start({ n1: { title: 'Words', lines: [['l1', 'Sehr gut, the Voice of Germany, very British.']] } }, { rules: allRules });
  await thymer.plugin.open();
  await thymer.check();
  assert.deepEqual([thymer.shows().split(' | ')[1], thymer.found()], ['English: 1 finding', ['very']]);
  await thymer.choose('de');
  assert.deepEqual([thymer.shows().split(' | ')[1], thymer.found()], ['German: 1 finding', ['Sehr']]);
  thymer.restart();
  await thymer.check();
  assert.deepEqual([thymer.shows().split(' | ')[1], thymer.found()], ['German: 1 finding', ['Sehr']]);
  await thymer.choose('auto');
  assert.deepEqual([thymer.shows().split(' | ')[1], thymer.found()], ['English: 1 finding', ['very']]);
  assert.equal(thymer.storage.getItem('thymer-prose:ws1:languages'), '{}');
  assert.deepEqual(thymer.seen, []);
});

test('the stored language for undecided notes works', async () => {
  const storage = fakeStorage([['thymer-prose:ws1:general', '{"checking":true,"undecided":"de"}']]);
  const thymer = start({ n1: { title: 'My note', lines: [['l1', 'Milch, Brot']] } }, { storage });
  await thymer.plugin.open();
  await thymer.check();
  assert.equal(thymer.shows(), `My note | German: 0 findings | ${BUTTONS}`);
});

test('CUJ 5: a damaged entry is reset alone, and the panel says so until the reload', async () => {
  const [general, languages] = ['thymer-prose:ws1:general', 'thymer-prose:ws1:languages'];
  const DAMAGED = {
    [general]: 'the general settings', [languages]: 'the languages that you chose for notes', 'thymer-prose:ws1:rules': 'the rules, groups and limits that you changed',
    'thymer-prose:ws1:allowed': 'the words that you allowed', 'thymer-prose:ws1:dismissed': 'the findings that you ignored',
  };
  for (const [damaged, label] of Object.entries(DAMAGED)) {
    const storage = fakeStorage([[general, '{"checking":true,"undecided":"de"}'], [languages, '{"n1":"en"}'], [damaged, '{']]);
    const thymer = start(NOTE, { storage });
    await thymer.plugin.open();
    await thymer.check();
    assert.equal(thymer.shows(), `Prose could not read ${label}, so it reset them. | ${FINDING}`, label);
    assert.equal(storage.getItem(general), damaged === general ? '{"checking":true,"undecided":"ask","updateNotice":false,"languageTool":"auto","underline":"#1a73e8"}' : '{"checking":true,"undecided":"de"}');
    assert.equal(storage.getItem(languages), damaged === languages ? '{}' : '{"n1":"en"}');
    thymer.restart();
    await thymer.check();
    assert.equal(thymer.shows(), FINDING);
  }
});

test('"Go to line" shows the line in the panel of the note, and the first line for the title', async () => {
  const thymer = start({ n1: { title: 'Win in order to go', lines: [['x1', 'Of another note.', {}, 'n2'], ...NOTE.n1.lines] } });
  await thymer.plugin.open();
  await thymer.check();
  const jump = (id) => all(thymer.sdk.panels.find((p) => p.type).element.children[0].shadowRoot).filter((e) => e.textContent === 'Go to line')[id].click();
  jump(0);
  await settle();
  jump(1);
  await settle();
  const place = { type: 'edit_panel', rootId: 'n1', subId: null, workspaceGuid: 'ws1', itemGuid: 'l1', highlight: true };
  assert.deepEqual(JSON.parse(JSON.stringify(thymer.jumps)), [[thymer.sdk.panels[0].id, place], [thymer.sdk.panels[0].id, place]]);
  thymer.sdk.panels[0].navigateTo = async () => false;
  jump(0);
  await settle();
  thymer.sdk.panels.shift();
  jump(0);
  await settle();
  assert.deepEqual(thymer.toasts, ['Cannot show the line.', 'Open the note first.']);
});

test('the first code rules report in the panel, and an embedded note is the content of its section', async () => {
  const heading = (size) => ({ type: 'heading', getHeadingSize: () => size });
  const thymer = start({ n1: { title: 'My note', lines: [
    ['h1', 'Plan', heading(1)], ['h2', 'Later', heading(2)], ['h3', 'Result', heading(1)],
    ['l1', 'The cat was chased by the the dog (and we saw it.'], ['l2', 'We saw a cat, a dog, a fish, a bird, a cow, and a pig.'],
    ['h4', 'Embedded', heading(1)], ['x', '', { type: 'transclusion' }], ['y', 'They saw the the end.', { parent_guid: 'x' }, 'n2'],
  ] } }, { rules: ({ any, ...more }) => ({ ...more, any: any.replaceAll('"on":false', '"on":true') }) });
  thymer.plugin.setRule('en.passive', true);
  await thymer.plugin.open();
  await thymer.check();
  const [, count, ...rest] = thymer.shows().split(' | ');
  assert.equal(count, 'English: 5 findings');
  assert.deepEqual(rest.slice(BUTTONS.split(' | ').length).filter((t) => !['Go to line', '…', ...STATES.split(' | ')].includes(t)).sort(), [
    'Empty sections (1)', 'Length and readability (1)', 'Passive voice (1)', 'Repeated words (1)', 'This mark has no partner.', 'This may be passive voice. Consider an active verb.',
    'This section is empty.', 'This sentence has many commas. Consider two sentences.', 'This word stands twice in a row.', 'Unmatched brackets and quotes (1)',
  ]);
  assert.equal(thymer.plugin.findings.get('n1').find((f) => f.ruleId === 'any.empty-section').lineId, 'h2');
  assert.deepEqual(thymer.seen, []);
});

test('the lines for the whole note have their heading size and the number of their parents', async () => {
  const thymer = start({ n1: { title: 'My note', lines: [['h', 'Plan', { type: 'heading', getHeadingSize: () => 3, parent_guid: 'n1' }], ['a', 'x', { parent_guid: 'h' }], ['b', 'x', { type: 'ulist', parent_guid: 'a' }]] } });
  assert.deepEqual([...(await thymer.plugin.read('n1')).lines].map((l) => [l.level, l.depth]), [[3, 0], [0, 1], [0, 2]]);
});

test('puts the lines in the order of the note, although Thymer gives all lines of one depth first', async () => {
  const heading = (size, parent) => ({ type: 'heading', getHeadingSize: () => size, parent_guid: parent });
  const thymer = start({ n1: { title: 'My note', lines: [
    ['a', 'Plan', heading(1, 'n1')], ['c', 'Result', heading(1, 'n1')], ['b', 'Later', heading(2, 'a')], ['d', 'We utilize it.', { parent_guid: 'c' }], ['e', 'Under later.', { parent_guid: 'b' }],
  ] } });
  assert.deepEqual([...(await thymer.plugin.read('n1')).lines].map((l) => [l.id, l.depth]), [['a', 0], ['b', 1], ['e', 2], ['c', 0], ['d', 1]]);
});

/**
 * Thymer with a page of 1000 by 800 pixels, and the pointer. Each word of a line takes the place `at`. LT's own fakes hold the page.
 * `highlights: false` and `popovers: false` are older browsers. `lt`: LT started before the plugin.
 */
function startOnPage(notes, { at = { top: 400, bottom: 420 }, places = {}, highlights = true, popovers = true, lt = false, ...options } = {}) {
  const dom = fakeEditorDom();
  if (lt) dom.highlights.set('lt-issue', new Set());
  const { doc, body } = dom;
  const place = { left: 100, right: 200, ...at };
  if (!popovers) delete body.showPopover;
  // A browser reports each new child of the body, after the code that added it.
  const { append } = body;
  body.append = (node) => { append(node); queueMicrotask(() => dom.mutate([{ type: 'childList', addedNodes: [node], removedNodes: [] }])); };
  doc.querySelector = (selector) => body.children.find((c) => `.${c.className}` === selector) ?? null;
  const style = new Map();
  doc.documentElement.style = { setProperty: (name, value) => style.set(name, value), removeProperty: (name) => style.delete(name) };
  const { createElement, createRange } = doc;
  doc.createRange = () => Object.assign(createRange(), { getBoundingClientRect() { return this.getClientRects()[0]; } });
  doc.createElement = (tag) => {
    const el = createElement(tag);
    el.getBoundingClientRect = () => ({ top: parseFloat(el.style.top), bottom: parseFloat(el.style.top) + el.offsetHeight });
    return el;
  };
  const lines = new Map();
  const draw = (id, content) => {
    const line = dom.line(id, [['lineitem-text', content]]);
    line.children[0].children[0].children[0].rects = [places[id] ?? place];
    lines.set(id, line);
    return line;
  };
  const panels = new Map();
  const drawNote = (id) => {
    panels.get(id).setChildren(notes[id].lines.map(([line, content]) => draw(line, content)));
    dom.mutate();
  };
  const drawLine = (id, index) => {
    const [line, content] = notes[id].lines[index];
    const panel = panels.get(id);
    panel.setChildren(panel.children.with(index, draw(line, content)));
    dom.mutate();
  };
  const thymer = start(notes, {
    ...options,
    page: { window: doc.defaultView, document: doc, MutationObserver: doc.defaultView.MutationObserver, Highlight: doc.defaultView.Highlight, PointerEvent: class { constructor(type, props) { Object.assign(this, { type, buttons: 0 }, props); } }, CSS: highlights ? { highlights: dom.highlights } : {} },
    noteElement(id) {
      const element = dom.el('panel');
      panels.set(id, element);
      body.setChildren([...body.children, element]);
      drawNote(id);
      return element;
    },
  });
  const words = (id) => lines.get(id).children[0].children[0];
  doc.documentElement.dispatchEvent = (event) => doc.fire(event.type, { target: doc.documentElement, ...event });
  const page = {
    dom, place, drawNote, drawLine,
    /** The colour that the page gives to the underlines, or undefined. */
    colour: () => style.get('--prose-underline'),
    /** The underlined texts of a highlight. */
    marked: (name = 'prose-issue') => { thymer.clock.tick(0); return [...dom.highlights.get(name) ?? []].map(dom.rangeText); },
    /** Moves the pointer on the line. */
    point(id, x = 110) {
      doc.under = words(id);
      doc.fire('pointermove', { target: words(id), clientX: x, clientY: place.top + 10, pointerType: 'mouse', buttons: 0 });
    },
    /** Taps with a finger. The browser sends the click last, and only for a tap: not after a scroll. */
    tap(target, { x = 110, click = true } = {}) {
      doc.under = target;
      const event = { target, clientX: x, clientY: place.top + 10, pointerType: 'touch', buttons: 0 };
      doc.fire('pointerdown', event);
      doc.fire(click ? 'pointerup' : 'pointercancel', event);
      const left = doc.fire('pointerleave', { ...event, target: doc.documentElement });
      if (!left.stopped) doc.documentElement.fire('pointerleave', event);
      if (click) doc.fire('click', event);
    },
    words,
    async wait(ms) { thymer.clock.tick(ms); await settle(); },
    card: () => doc.querySelector('.prose-card'),
    lt: () => doc.querySelector('.lt-card'),
    /** LT's own card code, for a finding on the words right of `left`. */
    startLt({ height = 100, left = 100 } = {}) {
      const hit = { issue: {}, line: {}, rect: place };
      return createCard({ doc, clock: thymer.clock, at: (target, x) => (target?.closest?.('.line-div') && x >= left ? hit : null), draw: (root) => { root.offsetHeight = height; } });
    },
    /** Where a card is: above the word, below it, or null if it is closed. A card on the word throws. */
    side(card) {
      if (!card) return null;
      const box = card.getBoundingClientRect();
      if (box.bottom <= place.top) return 'above';
      if (box.top >= place.bottom) return 'below';
      throw new Error(`a card covers the word: ${JSON.stringify([box, place])}`);
    },
  };
  return Object.assign(thymer, page);
}

test('underlines each finding of an open note on its words, until the words change, under a name of its own', async () => {
  const notes = structuredClone(NOTE);
  const thymer = startOnPage(notes);
  await thymer.check();
  assert.deepEqual([thymer.marked(), [...thymer.dom.highlights.keys()]], [['in order to'], ['prose-issue']]);
  notes.n1.lines[0][1] = 'We do this to win.';
  thymer.drawNote('n1');
  assert.deepEqual(thymer.marked(), []);
  thymer.fire('lineitem.updated', edit('n1'));
  notes.n1.lines[1][1] = 'They utilize it.';
  thymer.drawNote('n1');
  await thymer.check(1000);
  assert.deepEqual(thymer.marked(), ['utilize']);
  thymer.sdk.panels.shift();
  thymer.fire('panel.closed');
  assert.deepEqual(thymer.marked(), []);
  assert.deepEqual(thymer.seen, []);
});

test('underlines only the findings near the window, also after a scroll and a resize, because each underline costs time in each frame', async () => {
  const at = (top) => ({ left: 100, right: 200, top, bottom: top + 20 });
  // The window has 800 pixels, and the same room above and below it counts.
  const places = { l1: at(-821), l2: at(-819), l3: at(1599), l4: at(1601) };
  const words = ['one', 'two', 'three', 'four'];
  const thymer = startOnPage({ n1: { title: 'My note', lines: words.map((word, i) => [`l${i + 1}`, `We utilize ${word}.`]) } }, { places });
  const { doc, highlights } = thymer.dom;
  const lines = () => { thymer.marked(); return [...highlights.get('prose-issue')].map((range) => Object.keys(places).find((id) => places[id] === range.getBoundingClientRect())).sort(); };
  await thymer.check();
  assert.deepEqual(lines(), ['l2', 'l3']);
  for (const place of Object.values(places)) { place.top += 100; place.bottom += 100; }
  assert.deepEqual(lines(), ['l2', 'l3']);
  doc.fire('scroll');
  assert.deepEqual(lines(), ['l1', 'l2']);
  doc.documentElement.clientHeight = 900;
  doc.defaultView.fire('resize');
  assert.deepEqual(lines(), ['l1', 'l2', 'l3', 'l4']);
  doc.documentElement.clientHeight = 100;
  doc.fire('scroll');
  assert.deepEqual(lines(), []);
});

test('without CSS.highlights the panel works alone, and without popovers there are underlines but no card', async () => {
  for (const [options, marked] of [[{ highlights: false }, []], [{ popovers: false }, ['in order to']]]) {
    const thymer = startOnPage(NOTE, options);
    await thymer.plugin.open();
    await thymer.check();
    assert.deepEqual([thymer.shows(), thymer.marked()], [FINDING, marked]);
    thymer.point('l1');
    await thymer.wait(1000);
    assert.equal(thymer.card(), null);
    thymer.plugin.onUnload();
  }
});

test('pointing at the underlined words opens a card with the message and the replacement', async () => {
  const thymer = startOnPage(NOTE);
  await thymer.check();
  thymer.point('l2');
  await thymer.wait(1000);
  assert.equal(thymer.card(), null);
  thymer.point('l1');
  await thymer.wait(349);
  assert.equal(thymer.card(), null);
  await thymer.wait(1);
  assert.equal(text(thymer.card()), 'Use "to" instead of "in order to". | Replace with "to" | Ignore here | Always allow this word | Turn off this rule');
  assert.deepEqual([thymer.side(thymer.card()), thymer.lt()], ['below', null]);
});

test('a tap with a finger on the underlined words opens our card alone, and a tap elsewhere closes it', async () => {
  const thymer = startOnPage(NOTE);
  await thymer.check();
  thymer.startLt();
  thymer.tap(thymer.words('l1'), { click: false });
  await thymer.wait(1000);
  assert.equal(thymer.card(), null, 'a scroll that starts on the words is no tap');
  thymer.tap(thymer.words('l2'));
  await thymer.wait(1000);
  assert.equal(thymer.card(), null, 'no finding is there');
  thymer.tap(thymer.words('l1'));
  await thymer.wait(1000);
  const card = thymer.card();
  assert.deepEqual([thymer.side(card), thymer.lt()], ['below', null]);
  thymer.tap(card);
  thymer.tap(card, { click: false });
  await thymer.wait(1000);
  assert.equal(thymer.card(), card, 'a finger on the card, also one that scrolls it, leaves it open');
  thymer.tap(thymer.words('l2'));
  assert.equal(thymer.card(), null);
});

test('a tap opens no card if a card of LT leaves less than 120 pixels', async () => {
  for (const [top, ours] of [[128, 'above'], [127, null]]) {
    const thymer = startOnPage(NOTE, { at: { top, bottom: top + 20 } });
    await thymer.check();
    // As a card of LT that stays, below the words.
    const lt = Object.assign(thymer.dom.doc.createElement('div'), { className: 'lt-card' });
    lt.style.top = `${top + 20}px`;
    thymer.dom.body.append(lt);
    await settle();
    thymer.tap(thymer.words('l1'));
    await thymer.wait(1000);
    assert.equal(thymer.side(thymer.card()), ours, String(top));
  }
});

test('beside a card of LT, ours takes the other side of the word, and stays closed without 120 pixels there', async () => {
  for (const [name, at, height, lt, ours] of [
    ['middle', { top: 400, bottom: 420 }, 100, 'below', 'above'],
    ['bottom', { top: 640, bottom: 660 }, 200, 'above', 'below'],
    ['128 pixels above the word', { top: 128, bottom: 148 }, 100, 'below', 'above'],
    ['127 pixels above the word', { top: 127, bottom: 147 }, 100, 'below', null],
    ['128 pixels below the word', { top: 652, bottom: 672 }, 200, 'above', 'below'],
    ['127 pixels below the word', { top: 653, bottom: 673 }, 200, 'above', null],
  ]) {
    const thymer = startOnPage(NOTE, { at });
    await thymer.check();
    thymer.startLt({ height });
    thymer.point('l1');
    await thymer.wait(300);
    assert.deepEqual([thymer.side(thymer.lt()), thymer.side(thymer.card())], [lt, null], name);
    await thymer.wait(50);
    assert.deepEqual([thymer.side(thymer.lt()), thymer.side(thymer.card())], [lt, ours], name);
  }
});

test('a late card of LT closes ours, which opens on the other side at the next movement and keeps that side', async () => {
  const thymer = startOnPage(NOTE);
  await thymer.check();
  thymer.startLt({ left: 150 });
  // Only our finding is at the start of the words, and LT's stands inside it.
  thymer.point('l1');
  await thymer.wait(350);
  assert.deepEqual([thymer.lt(), thymer.side(thymer.card())], [null, 'below']);
  thymer.point('l1', 160);
  await thymer.wait(300);
  assert.deepEqual([thymer.side(thymer.lt()), thymer.card()], ['below', null]);
  thymer.point('l1', 161);
  await thymer.wait(350);
  assert.deepEqual([thymer.side(thymer.lt()), thymer.side(thymer.card())], ['below', 'above']);
  // LT's card goes, and the pointer moves on the word. The word moves a little, and ours follows it on its side.
  const card = thymer.card();
  thymer.lt().remove();
  thymer.point('l1', 162);
  Object.assign(thymer.place, { top: 405, bottom: 425 });
  thymer.dom.mutate();
  assert.deepEqual([thymer.card() === card, thymer.side(card), card.style.top], [true, 'above', '305px']);
});

test('the open card stays open while the user edits another line, and closes when its own words change', async () => {
  const notes = structuredClone(NOTE);
  const thymer = startOnPage(notes);
  await thymer.check();
  thymer.point('l1');
  await thymer.wait(350);
  const card = thymer.card();
  assert.ok(card);
  const change = async (line, content) => {
    notes.n1.lines[line][1] = content;
    // As Thymer does, draws only the line that changed.
    thymer.drawLine('n1', line);
    thymer.fire('lineitem.updated', edit('n1'));
    await thymer.check(1000);
  };
  await change(1, 'They utilize it.');
  assert.deepEqual([thymer.marked().sort(), thymer.card() === card], [['in order to', 'utilize'], true]);
  await change(0, 'We do this to win.');
  assert.deepEqual([thymer.marked(), thymer.card()], [['utilize'], null]);
});

test('unload removes the underlines, the open card and each listener of the page', async () => {
  const thymer = startOnPage(NOTE);
  await thymer.check();
  thymer.point('l1');
  await thymer.wait(350);
  assert.ok(thymer.card());
  thymer.plugin.onUnload();
  const { doc, highlights, observers } = thymer.dom;
  assert.deepEqual([thymer.card(), [...highlights.keys()], observers.filter((o) => o.target).length, thymer.clock.timers.size], [null, [], 0, 0]);
  assert.deepEqual([doc, doc.defaultView, doc.documentElement].map((t) => t.listeners.length), [0, 0, 0]);
});

test('the page has the stored colour of the underlines, follows the settings and an import, and loses it at the end', async () => {
  const COLOUR = 'Colour of the underlines';
  for (const popovers of [true, false]) {
    const thymer = startOnPage(NOTE, { popovers, storage: fakeStorage([['thymer-prose:ws1:general', '{"underline":"#aa00aa"}']]) });
    assert.equal(thymer.colour(), '#aa00aa');
    await thymer.plugin.open();
    await press(thymer, 'Settings');
    assert.equal(fieldOf(thymer, COLOUR).value, '#aa00aa');
    await enter(thymer, COLOUR, '#008000');
    assert.equal(thymer.colour(), '#008000');
    thymer.restart();
    assert.equal(thymer.colour(), '#008000');
    const file = (underline) => JSON.stringify({ ...USED, general: { ...USED.general, underline } });
    thymer.plugin.importAll(file('red'));
    assert.equal(thymer.colour(), '#008000');
    thymer.plugin.importAll(file('#112233'));
    assert.deepEqual([thymer.colour(), JSON.parse(thymer.plugin.store.exportAll()).general.underline], ['#112233', '#112233']);
    thymer.plugin.onUnload();
    assert.equal(thymer.colour(), undefined);
  }
});

test('after an import that the browser could not take back, the page has the colour that the store has', () => {
  const storage = fakeStorage();
  const { setItem } = storage;
  let full = false;
  const thymer = startOnPage(NOTE, { storage });
  storage.setItem = (key, value) => { full ||= key.endsWith('dismissed'); if (full) throw new Error('QuotaExceededError'); setItem(key, value); };
  storage.removeItem = storage.setItem;
  thymer.plugin.importAll(JSON.stringify(USED));
  assert.deepEqual([thymer.colour(), thymer.plugin.store.get('general').underline], ['#008000', '#008000']);
});

const TIP = 'Ctrl+Z does not undo it reliably. Use "Revert last change".';
const DONE = `1 fix applied, 0 skipped. ${TIP}`;
const WHY = 'A fix is skipped if the text changed, if no safe fix exists, or if Thymer does not answer.';
const WAITING = 'Waiting for a pause in typing.';
/** A Thymer whose notes can change, with an open panel. */
async function startWriting(lines = NOTE.n1.lines, { notes = {}, ...options } = {}) {
  const it = { notes: structuredClone({ n1: { title: 'My note', lines }, ...notes }), writes: [] };
  const thymer = Object.assign(start(it.notes, { writes: it.writes, ...options }), it);
  await thymer.plugin.open();
  await thymer.check();
  /** The text of a line. */
  thymer.line = (guid) => { const [, value] = Object.values(thymer.notes).flatMap((n) => n.lines).find((l) => l[0] === guid); return typeof value === 'string' ? value : value.map((s) => s.text).join(''); };
  thymer.button = (label) => all(thymer.sdk.panels.find((p) => p.type).element.children[0].shadowRoot).find((e) => e.tagName === 'BUTTON' && e.textContent.startsWith(label));
  /** Presses a button long after the last edit, and lets the action end. */
  thymer.act = async (label) => { await thymer.check(1500); thymer.button(label).click(); await thymer.check(0); await thymer.check(500); };
  /** The message at the top of the panel. */
  thymer.notice = () => all(thymer.sdk.panels.find((p) => p.type).element.children[0].shadowRoot).find((e) => e.role === 'status').textContent;
  thymer.close = (id) => { thymer.sdk.panels = thymer.sdk.panels.filter((p) => p.record !== id); thymer.fire('panel.closed'); };
  thymer.reopen = async (id) => { thymer.sdk.panels.unshift({ ...thymer.sdk.panels[0], id: `again-${id}`, record: id, type: null }); thymer.fire('panel.navigated', { panel: thymer.sdk.panels[0] }); await thymer.check(); };
  return thymer;
}

test('CUJ 1: a click on the replacement in the panel writes only that text, and "Revert last change" restores it', async () => {
  const thymer = await startWriting();
  assert.equal(thymer.button('Revert').disabled, true);
  thymer.button('Replace').click();
  assert.equal(thymer.notice(), WAITING);
  await thymer.check(0);
  assert.deepEqual(thymer.writes, [['l1', 'We do this to win.']]);
  assert.equal(thymer.notice(), WAITING);
  await thymer.check(500);
  assert.equal(thymer.shows(), `${DONE} | My note | English: 0 findings | ${BUTTONS.replace('change', 'change in "My note"')}`);
  assert.equal(thymer.line('l2'), 'A plain line.');
  await thymer.act('Revert');
  assert.deepEqual(thymer.writes.slice(1), [['l1', 'We do this in order to win.']]);
  assert.equal(thymer.shows(), `1 fix reverted, 0 skipped. | ${FINDING}`);
  assert.deepEqual(thymer.seen, []);
});

test('an edit that a fix or a revert replaced is named, also in a message, and "Revert last change" brings it back', async () => {
  const [typed, again] = ['We do this in order to win, I think.', 'We do that.'].map((text) => [{ type: 'text', text }]);
  const LOST = '1 edit came at the same moment and was replaced. "Revert last change" brings it back. ';
  const thymer = await startWriting();
  thymer.writes.replaced = [typed];
  await thymer.act('Replace');
  assert.equal(thymer.notice(), `${LOST}${DONE}`);
  assert.deepEqual(thymer.toasts, [thymer.notice()]);
  thymer.writes.replaced = [again];
  await thymer.act('Revert');
  assert.deepEqual([thymer.line('l1'), thymer.notice()], [typed[0].text, `${LOST}1 fix reverted, 0 skipped.`]);
  await thymer.check(500);
  await thymer.act('Revert');
  assert.deepEqual([thymer.line('l1'), thymer.notice()], [again[0].text, '1 fix reverted, 0 skipped.']);
  assert.equal(thymer.button('Revert').disabled, true);
});

test('a click on the replacement in the card writes it, and a message says so without a panel', async () => {
  const writes = [];
  const thymer = startOnPage(structuredClone(NOTE), { writes });
  await thymer.check();
  thymer.point('l1');
  await thymer.wait(350);
  all(thymer.card()).find((e) => e.textContent === 'Replace with "to"').listeners.click({ detail: 1 });
  await thymer.check(0);
  await thymer.check(500);
  assert.deepEqual([writes, thymer.toasts], [[['l1', 'We do this to win.']], [DONE]]);
});

test('a key press, or an edit of the line on any device, delays the write by 1,500 ms', async () => {
  for (const [name, happens] of [
    ...['keydown', 'beforeinput', 'input', 'cut', 'paste', 'drop'].map((type) => [type, (thymer) => thymer.window.fire(type)]),
    ['edit', (thymer) => thymer.fire('lineitem.updated', { ...edit('n1', false), lineItemGuid: 'l1' })],
  ]) {
    const thymer = await startWriting();
    happens(thymer);
    await thymer.check(1000);
    happens(thymer);
    thymer.button('Replace').click();
    await thymer.check(1499);
    assert.deepEqual([thymer.writes, thymer.notice()], [[], WAITING], name);
    await thymer.check(1);
    assert.equal(thymer.writes.length, 1, name);
  }
});

test('an edit of the line during the wait leads to no write, and the message counts it as skipped', async () => {
  const thymer = await startWriting();
  thymer.window.fire('keydown');
  thymer.button('Replace').click();
  await thymer.check(700);
  thymer.notes.n1.lines[0][1] = 'We do this in order to win, I think.';
  thymer.fire('lineitem.updated', { ...edit('n1', false), lineItemGuid: 'l1' });
  await thymer.check(1500);
  await thymer.check(500);
  assert.deepEqual([thymer.writes, thymer.line('l1'), thymer.notice()], [[], 'We do this in order to win, I think.', `0 fixes applied, 1 skipped. ${WHY}`]);
  assert.equal(thymer.button('Revert').disabled, true);
});

test('finds a line that getLineItem does not give among the lines of the note, and never writes on a line of another note', async () => {
  const thymer = await startWriting();
  const { getLineItem } = thymer.sdk.data;
  Object.defineProperty(thymer.plugin, 'data', { value: { getRecord: thymer.sdk.data.getRecord, getLineItem: async () => null } });
  await thymer.act('Replace');
  assert.deepEqual(thymer.writes, [['l1', 'We do this to win.']]);
  // The line moved into another note, with the same text.
  thymer.plugin.data.getLineItem = getLineItem;
  const [moved] = thymer.notes.n1.lines.splice(0, 1);
  thymer.notes.n2 = { title: 'Other', lines: [moved] };
  await thymer.act('Revert');
  assert.deepEqual([thymer.writes.length, thymer.notice()], [1, `0 fixes reverted, 1 skipped. ${WHY}`]);
});

test('a write without an answer ends after 15 seconds, and a reading without one is skipped', async () => {
  const never = () => new Promise(() => {});
  for (const [getLineItem, notice, off] of [
    [async () => ({ record: { guid: 'n1' }, segments: [{ type: 'text', text: NOTE.n1.lines[0][1] }], setSegments: never }), `0 fixes applied, 0 skipped. 1 may not have applied. ${TIP}`, false],
    [never, `0 fixes applied, 1 skipped. ${WHY}`, true],
  ]) {
    const thymer = await startWriting();
    Object.defineProperty(thymer.plugin, 'data', { value: { getRecord: thymer.sdk.data.getRecord, getLineItem } });
    thymer.button('Replace').click();
    await thymer.check(0);
    await thymer.check(14999);
    assert.equal(thymer.notice(), WAITING);
    await thymer.check(1);
    assert.deepEqual([thymer.notice(), thymer.button('Revert').disabled], [notice, off]);
  }
});

test('after an error in the middle of "Fix all", "Revert last change" restores the lines before it', async () => {
  const lines = [['l1', 'We utilize it.'], ['l2', 'They utilize it.']];
  const thymer = await startWriting(lines);
  const { getRecord, getLineItem } = thymer.sdk.data;
  let broken = true;
  Object.defineProperty(thymer.plugin, 'data', { value: { getRecord, async getLineItem(id) {
    const item = await getLineItem(id);
    return id === 'l2' && broken ? { record: item.record, segments: item.segments, setSegments() { throw new Error('no'); } } : item;
  } } });
  await thymer.act('Fix all 2');
  assert.deepEqual([thymer.writes, thymer.plugin.acting], [[['l1', 'We use it.']], 0]);
  assert.equal(thymer.notice(), `1 fix applied, 0 skipped. 1 may not have applied. ${TIP}`);
  broken = false;
  await thymer.act('Revert');
  assert.deepEqual(lines.map(([id]) => thymer.line(id)), lines.map(([, text]) => text));
});

test('an action that ends with an error leaves no message about an older one, and "Revert last change" can be used again', async () => {
  const thymer = await startWriting([['l1', 'We utilize it.'], ['l2', 'They utilize it.']]);
  await thymer.act('Replace');
  const { apply } = thymer.plugin.writer;
  thymer.plugin.writer.apply = async () => { throw new Error('no'); };
  await assert.rejects(thymer.plugin.fix([]));
  assert.deepEqual([thymer.plugin.acting, thymer.button('Revert').disabled, thymer.plugin.notice], [0, false, '']);
  thymer.plugin.writer.apply = apply;
  await thymer.act('Revert');
  assert.equal(thymer.line('l1'), 'We utilize it.');
});

test('the settings also show the message of an action that ends while they are open', async () => {
  const thymer = await startWriting();
  thymer.button('Replace').click();
  thymer.button('Settings').click();
  assert.equal(thymer.notice(), WAITING);
  await thymer.check(0);
  await thymer.check(500);
  assert.equal(thymer.notice(), DONE);
});

test('a revert without an answer keeps its list, and a second click takes the change back', async () => {
  const thymer = await startWriting();
  await thymer.act('Replace');
  const { getRecord, getLineItem } = thymer.sdk.data;
  Object.defineProperty(thymer.plugin, 'data', { value: { getRecord, getLineItem: () => new Promise(() => {}) } });
  await thymer.act('Revert');
  await thymer.check(15000);
  await thymer.check(500);
  assert.equal(thymer.button('Revert').disabled, false);
  thymer.plugin.data.getLineItem = getLineItem;
  await thymer.act('Revert');
  assert.equal(thymer.line('l1'), 'We do this in order to win.');
});

test('keeps the last 20 lists, and reverts them from the newest to the oldest', async () => {
  const lines = Array.from({ length: 21 }, (_, i) => [`l${i}`, `We utilize line ${i}.`]);
  const thymer = await startWriting(lines);
  for (let i = 0; i < 21; i++) await thymer.act('Replace');
  assert.deepEqual(thymer.writes.map(([id]) => id), lines.map(([id]) => id));
  thymer.writes.length = 0;
  for (let i = 0; i < 20; i++) {
    await thymer.act('Revert');
    await thymer.check(500);
  }
  assert.deepEqual(thymer.writes.map(([id]) => id), lines.slice(1).map(([id]) => id).reverse());
  assert.equal(thymer.button('Revert').disabled, true);
});

test('a second click on "Revert last change" does nothing while the first one runs, and for 500 ms after it', async () => {
  const thymer = await startWriting([['l1', 'We utilize it.'], ['l2', 'They utilize it.']]);
  await thymer.act('Replace');
  await thymer.act('Replace');
  thymer.writes.length = 0;
  await thymer.check(1500);
  const revert = thymer.button('Revert');
  revert.click();
  revert.click();
  assert.equal(thymer.button('Revert').disabled, true);
  await thymer.check(0);
  await thymer.check(500);
  revert.click();
  assert.equal(thymer.button('Revert').disabled, true);
  await thymer.check(499);
  assert.deepEqual([thymer.writes, thymer.button('Revert').disabled], [[['l2', 'They utilize it.']], true]);
  await thymer.check(1);
  assert.equal(thymer.button('Revert').disabled, false);
});

test('while a fix waits, a revert cannot take an older action', async () => {
  const thymer = await startWriting([['l1', 'We utilize it.'], ['l2', 'They utilize it.']]);
  await thymer.act('Replace');
  thymer.window.fire('keydown');
  const revert = thymer.button('Revert');
  thymer.button('Replace').click();
  assert.equal(thymer.button('Revert').disabled, true);
  revert.click();
  await thymer.check(1500);
  await thymer.check(500);
  assert.deepEqual(thymer.writes, [['l1', 'We use it.'], ['l2', 'They use it.']]);
});

test('a closed note keeps its list and blocks no older one, and a deleted line does not block either', async () => {
  const notes = { n2: { title: 'Other', lines: [['k1', 'They utilize it.'], ['k2', 'You utilize it.']] } };
  const thymer = await startWriting([['l1', 'We utilize it.']], { notes, shown: ['n1', 'n2'] });
  const [first, second] = thymer.sdk.panels;
  thymer.fire('panel.focused', { panel: second });
  await thymer.act('Replace');
  await thymer.act('Replace');
  thymer.fire('panel.focused', { panel: first });
  await thymer.act('Replace');
  thymer.writes.length = 0;
  thymer.close('n1');
  assert.equal(thymer.button('Revert').textContent, 'Revert last change in "Other"');
  thymer.notes.n2.lines.pop();
  await thymer.act('Revert');
  await thymer.check(500);
  assert.deepEqual(thymer.writes, []);
  await thymer.act('Revert');
  await thymer.check(500);
  assert.deepEqual([thymer.writes, thymer.button('Revert').disabled], [[['k1', 'They utilize it.']], true]);
  await thymer.reopen('n1');
  assert.equal(thymer.button('Revert').textContent, 'Revert last change in "My note"');
  await thymer.act('Revert');
  assert.deepEqual(thymer.writes[1], ['l1', 'We utilize it.']);
});

test('a note that closes during the revert keeps its list', async () => {
  const thymer = await startWriting();
  await thymer.act('Replace');
  thymer.window.fire('keydown');
  thymer.button('Revert').click();
  thymer.close('n1');
  await thymer.check(1500);
  await thymer.check(500);
  assert.equal(thymer.writes.length, 1);
  await thymer.reopen('n1');
  await thymer.act('Revert');
  assert.deepEqual(thymer.writes[1], ['l1', 'We do this in order to win.']);
});

test('after "Replace", "Fix all", "Revert", "Ignore here" and "Turn off this rule", a control beside the old one has the focus, and it changes no text', async () => {
  for (const label of ['Replace with', 'Fix all', 'Revert', 'Ignore here', 'Turn off this rule', 'off']) {
    const thymer = await startWriting([['l1', 'We utilize it.'], ['l2', 'They utilize it in order to win.'], ['l3', 'You utilize it.']]);
    if (label === 'Revert') await thymer.act('Replace with');
    thymer.button('…').click();
    await thymer.check(1500);
    thymer.button(label).focus();
    thymer.button(label).click(0);
    await thymer.check(0);
    await thymer.check(500);
    await thymer.check(500);
    const focused = thymer.sdk.panels.find((p) => p.type).element.children[0].shadowRoot.getRootNode().activeElement;
    assert.ok(focused && !/^(Replace|Fix all|Revert)/.test(focused.textContent), `${label}: ${focused?.textContent}`);
  }
});

test('CUJ 2: one click fixes each finding of a rule with one write per line, and one click reverts them', async () => {
  const lines = Array.from({ length: 12 }, (_, i) => [`l${i}`, `We utilize line ${i}.`]);
  const thymer = await startWriting([...lines, ['x', 'We do this in order to win.']]);
  await thymer.act('Replace 12 x "utilize" with "use"');
  assert.deepEqual(thymer.writes, lines.map(([id, text]) => [id, text.replace('utilize', 'use')]));
  assert.equal(thymer.notice(), `12 fixes applied, 0 skipped. ${TIP}`);
  // The user edits a line after the fix.
  thymer.notes.n1.lines[3][1] = 'We use line 3, I think.';
  thymer.writes.length = 0;
  await thymer.act('Revert');
  assert.deepEqual(thymer.writes, lines.filter((_, i) => i !== 3));
  assert.equal(thymer.notice(), `11 fixes reverted, 1 skipped. ${WHY}`);
  assert.deepEqual([thymer.line('l3'), thymer.line('x')], ['We use line 3, I think.', 'We do this in order to win.']);
});

test('"Fix all" of a group writes several fixes in a line at once and counts findings, and a second click does no harm', async () => {
  const [old, next] = [['We utilize it in order to win.', 'They utilize it.'], ['We use it to win.', 'They use it.']];
  const thymer = await startWriting(old.map((text, i) => [`l${i}`, text]));
  await thymer.check(1500);
  const button = thymer.button('Fix all 3');
  button.click();
  button.click();
  assert.equal(thymer.notice(), WAITING);
  await thymer.check(0);
  await thymer.check(500);
  await thymer.check(500);
  assert.deepEqual(thymer.writes, next.map((text, i) => [`l${i}`, text]));
  await thymer.act('Revert');
  await thymer.check(500);
  assert.deepEqual([old.map((_, i) => thymer.line(`l${i}`)), thymer.button('Revert').disabled], [old, true]);
});

test('unload during the wait writes nothing, and removes the listener and the timers', async () => {
  const thymer = await startWriting();
  thymer.window.fire('keydown');
  thymer.button('Replace').click();
  await thymer.check(0);
  thymer.plugin.onUnload();
  assert.deepEqual([thymer.window.listeners.length, thymer.clock.timers.size], [0, 0]);
  await thymer.check(5000);
  assert.deepEqual(thymer.writes, []);
  const again = await startWriting();
  await again.act('Replace');
  await again.act('Revert');
  again.plugin.onUnload();
  assert.equal(again.clock.timers.size, 0);
});

/** `en.in-order-to` finds the first two lines, and "utilize" is another rule of the same group. */
const QUIET = { n1: { title: 'My note', lines: [['l1', 'We do this in order to win.'], ['l2', 'They do it in order to lose.'], ['l3', 'We utilize it.']] } };
const quietNote = async (options) => {
  const thymer = start(QUIET, options);
  await thymer.plugin.open();
  await thymer.check();
  return thymer;
};
const ids = (thymer) => [...thymer.plugin.findings.get('n1')].map((f) => f.lineId);

test('CUJ 3: "Ignore here", "Always allow this word" and "Turn off this rule" hide the finding, also after a reload', async () => {
  for (const [label, left, entry, stored, workers] of [
    ['Ignore here', ['l2', 'l3'], 'dismissed', '["n1:l1:en.in-order-to:in order to"]', 1],
    ['Always allow this word', ['l3'], 'allowed', '["in order to"]', 1],
    ['Turn off this rule', ['l3'], 'rules', '{"state":{"en.in-order-to":false}}', 2],
  ]) {
    const thymer = await quietNote();
    assert.deepEqual(ids(thymer), ['l1', 'l2', 'l3']);
    thymer.press('…');
    thymer.press(label);
    if (workers === 1) assert.deepEqual(ids(thymer), left, `${label}: at once`);
    await thymer.check();
    // Only a changed rule starts a worker.
    assert.deepEqual([ids(thymer), thymer.workers.length, thymer.storage.getItem(`thymer-prose:ws1:${entry}`)], [left, workers, stored], label);
    assert.match(thymer.shows(), new RegExp(`^My note \\| English: ${left.length} finding`));
    thymer.restart();
    await thymer.check();
    assert.deepEqual(ids(thymer), left, `${label}: after a reload`);
    assert.deepEqual(thymer.seen, []);
  }
});

test('the three actions work in the card too', async () => {
  for (const [label, left] of [['Ignore here', ['l2', 'l3']], ['Always allow this word', ['l3']], ['Turn off this rule', ['l3']]]) {
    const thymer = startOnPage(QUIET);
    await thymer.check();
    thymer.point('l1');
    await thymer.wait(350);
    all(thymer.card()).find((e) => e.textContent === label).listeners.click({ detail: 1 });
    await thymer.check();
    assert.deepEqual([ids(thymer), thymer.marked().length], [left, left.length], label);
  }
});

test('a turned-off rule and a turned-off group stand in "Turned off", also after a reload, and can be turned on again', async () => {
  const thymer = await quietNote();
  thymer.press('…');
  thymer.press('Turn off this rule');
  await thymer.check();
  const list = () => /Turned off .*/.exec(thymer.shows())?.[0];
  thymer.press('Turned off (1)');
  assert.equal(list(), 'Turned off (1) | Wordy phrases: "in order to" | Turn on');
  thymer.press('off');
  await thymer.check();
  assert.deepEqual(ids(thymer), []);
  const both = `Turned off (2) | Wordy phrases | ${STATES} | Wordy phrases: "in order to" | Group is off`;
  assert.equal(list(), both);
  thymer.restart();
  await thymer.check();
  thymer.press('Turned off (2)');
  assert.equal(list(), both);
  assert.deepEqual(ids(thymer), []);
  thymer.press('recommended');
  await thymer.check();
  assert.deepEqual(ids(thymer), ['l3']);
  assert.equal(thymer.storage.getItem('thymer-prose:ws1:rules'), '{"state":{"en.in-order-to":false}}');
  thymer.press('Turn on');
  await thymer.check();
  assert.deepEqual([ids(thymer), list()], [['l1', 'l2', 'l3'], undefined]);
  assert.deepEqual(thymer.seen, []);
});

test('"all" turns on each rule of a group, except those that the user turned off, and "off" wins over a rule that the user turned on', async () => {
  // "very" is on as delivered, and "clearly" is not.
  const thymer = start({ n1: { title: 'My note', lines: [['l1', 'This is very good.'], ['l2', 'It clearly works.']] } });
  const { plugin } = thymer;
  await plugin.open();
  await thymer.check();
  assert.deepEqual(ids(thymer), ['l1']);
  for (const [change, left] of [
    [() => plugin.setGroup('weak', 'all'), ['l1', 'l2']],
    [() => plugin.setRule('en.clearly', false), ['l1']],
    [() => plugin.setRule('en.clearly', true), ['l1', 'l2']],
    [() => plugin.setGroup('weak', 'off'), []],
    [() => plugin.setGroup('weak', 'recommended'), ['l1', 'l2']],
  ]) {
    change();
    await thymer.check();
    assert.deepEqual(ids(thymer).sort(), left);
  }
});

test('two tabs that turn off different rules both keep their change', async () => {
  const storage = fakeStorage();
  const [one, two] = [await quietNote({ storage }), await quietNote({ storage })];
  one.plugin.setRule('en.in-order-to', false);
  two.plugin.setRule('en.utilize', false);
  await two.check();
  assert.deepEqual(ids(two), []);
  one.restart();
  await one.check();
  assert.deepEqual(ids(one), []);
});

test('the worker lists each rule with its group, its title and whether it is on', async () => {
  const thymer = await quietNote();
  thymer.plugin.setRule('en.in-order-to', false);
  const { rules } = await thymer.plugin.client.check({ list: true });
  const rule = (id) => rules.find((r) => r.id === id);
  assert.deepEqual(rule('en.in-order-to'), { id: 'en.in-order-to', group: 'wordy', title: '"in order to"', message: undefined, on: false, ltOff: false });
  assert.deepEqual(rule('any.empty-section'), { id: 'any.empty-section', group: 'sections', title: 'This section is empty.', message: 'This section is empty.', on: true, ltOff: false });
  assert.deepEqual([rule('de.äußerst').title, rule('de.äußerst').on], ['"äußerst"', false]);
  assert.equal(new Set(rules.map((r) => r.id)).size, rules.length);
  const titles = rules.map((r) => r.title);
  for (const title of ['"ADD"', '"father of *"', '"ablebodied/able-bodied"', '"*wise"']) assert.ok(titles.includes(title), title);
  assert.deepEqual(titles.filter((title) => !/[\p{L}\p{N}]/u.test(title)), []);
  assert.deepEqual(titles.filter((title) => /[\\^]|\{text\}/.test(title)), [], 'a person reads the title, so an expression is none');
  assert.ok(titles.includes('"…" is hyperbolic.') && titles.includes('Apostrophes aren\'t needed for decades.'));
});

test('without a turned-off rule, no request for the list goes to the worker', async () => {
  const thymer = await quietNote();
  const { check } = thymer.plugin.client;
  const lists = [];
  thymer.plugin.client.check = (request) => { if (request.list) lists.push(request); return check(request); };
  thymer.plugin.setGroup('wordy', 'off');
  await thymer.check();
  assert.equal(lists.length, 0);
  thymer.plugin.setRule('en.utilize', false);
  await thymer.check();
  thymer.plugin.setRule('en.very', false);
  await thymer.check();
  assert.equal(lists.length, 1);
});

/** The control of a field in the settings. */
const fieldOf = (thymer, label) => all(thymer.sdk.panels.find((p) => p.type).element.children[0].shadowRoot).find((e) => e.tagName === 'LABEL' && e.textContent === label).children[0];
/** Types a value into a field and leaves it, or chooses one in a list. */
const enter = async (thymer, label, value) => {
  const input = fieldOf(thymer, label);
  input.value = value;
  input.listeners[label.startsWith('Search') ? 'input' : 'change']();
  await thymer.check();
};
const press = async (thymer, label) => {
  thymer.press(label);
  await thymer.check();
};
const storedAs = (thymer, name) => thymer.storage.getItem(`thymer-prose:ws1:${name}`);

test('the settings show all groups, and the panel stays there while a check goes on', async () => {
  const thymer = await quietNote();
  await press(thymer, 'Settings');
  const shown = thymer.shows();
  assert.match(shown, /^Findings \| Search the rules \| Wordy phrases \(\d+\) \| off \| recommended \| all \| Show rules \| Weak and vague words \(\d+\)/);
  for (const title of ['Clichés and jargon', 'Passive voice', 'Unmatched brackets and quotes']) assert.ok(shown.includes(`${title} (`), title);
  thymer.fire('lineitem.updated', edit('n1'));
  await thymer.check(1000);
  assert.equal(thymer.shows(), shown);
  await press(thymer, 'Findings');
  assert.match(thymer.shows(), /^My note \| English: 3 findings/);
  assert.deepEqual(thymer.seen, []);
});

test('a rule without a finding can be found by its words and turned on, also after a reload', async () => {
  const thymer = start({ n1: { title: 'My note', lines: [['l1', 'It remarkably works.']] } });
  await thymer.plugin.open();
  await thymer.check();
  await press(thymer, 'Settings');
  await enter(thymer, 'Search the rules', 'remarkably');
  assert.match(thymer.shows(), /Search the rules \| Weak and vague words: "remarkably" \| Turn on \| Limits/);
  await press(thymer, 'Turn on');
  // The worker says that it is on now.
  assert.match(thymer.shows(), /"remarkably" \| Turn off \| Limits/);
  assert.deepEqual([storedAs(thymer, 'rules'), ids(thymer)], ['{"state":{"en.remarkably":true}}', ['l1']]);
  await press(thymer, 'Turn off');
  assert.deepEqual([storedAs(thymer, 'rules'), ids(thymer)], ['{"state":{"en.remarkably":false}}', []]);
  await enter(thymer, 'Search the rules', '');
  // "Weak and vague words" is the second group.
  all(thymer.sdk.panels.at(-1).element.children[0].shadowRoot).filter((e) => e.textContent === 'all')[1].click();
  await thymer.check();
  assert.equal(storedAs(thymer, 'rules'), '{"state":{"en.remarkably":false,"weak":true}}');
});

test('considerate language and mild words are off at first, and each group brings only its own words', async () => {
  const lines = ['He walks home.', 'He or she walks home.', 'She/he walks home.', 'Able-bodied people met the Chairman.', 'We walk past the cemetery.', 'He has ADD, and we add salt.'];
  const thymer = start({ n1: { title: 'My note', lines: lines.map((text, i) => [`l${i}`, text]) } });
  await thymer.plugin.open();
  const words = async (group, state) => {
    thymer.plugin.setGroup(group, state);
    await thymer.check();
    return thymer.found();
  };
  await thymer.check();
  assert.deepEqual(thymer.found(), []);
  assert.deepEqual(await words('considerate', 'all'), ['He', 'Able-bodied', 'Chairman', 'He', 'ADD']);
  // Joblint has "he" and "she" too, also in a pair, and its message is another one.
  assert.match(thymer.shows(), /Considerate language \(9\).*Consider "chair", "head" or "chairperson" instead of "Chairman"\./);
  await words('considerate', 'recommended');
  assert.deepEqual(await words('mild-words', 'all'), ['cemetery']);
  assert.deepEqual(thymer.seen, []);
});

const COMMAS = { n1: { title: 'My note', lines: [['l1', 'We saw a cat, a dog, a fish and a bird.']] } };

test('a changed limit changes the findings, and stays after a reload', async () => {
  const thymer = start(COMMAS, { storage: fakeStorage([['thymer-prose:ws1:rules', '{"state":{"length":true}}']]) });
  await thymer.plugin.open();
  await thymer.check();
  assert.deepEqual(ids(thymer), []);
  await press(thymer, 'Settings');
  assert.equal(fieldOf(thymer, 'Commas in an English sentence').value, '4');
  await enter(thymer, 'Commas in an English sentence', '1');
  assert.deepEqual([ids(thymer), storedAs(thymer, 'rules')], [['l1'], '{"state":{"length":true},"limits":{"commasEn":1}}']);
  await enter(thymer, 'Commas in a German sentence', '9');
  thymer.restart();
  await thymer.check();
  assert.deepEqual([ids(thymer), storedAs(thymer, 'rules')], [['l1'], '{"state":{"length":true},"limits":{"commasEn":1,"commasDe":9}}']);
  await press(thymer, 'Settings');
  assert.deepEqual(['Commas in an English sentence', 'Commas in a German sentence'].map((label) => fieldOf(thymer, label).value), ['1', '9']);
  await enter(thymer, 'Commas in an English sentence', '2');
  assert.deepEqual(ids(thymer), []);
});

test('both limits of the reading score can be changed', async () => {
  const [words, score] = ['Words that an English sentence may have before it counts as hard to read', 'Reading score that an English sentence may have'];
  const text = `${Array(15).fill('Tables').join(' ')}.`; // 15 words, score 14.9
  const thymer = start({ n1: { title: 'My note', lines: [['l1', text]] } }, { storage: fakeStorage([['thymer-prose:ws1:rules', '{"state":{"any.repeated-word":false,"en.readability":true}}'], ['thymer-prose:ws1:languages', '{"n1":"en"}']]) });
  await thymer.plugin.open();
  await thymer.check();
  assert.deepEqual(ids(thymer), ['l1']);
  await press(thymer, 'Settings');
  assert.deepEqual([words, score].map((label) => fieldOf(thymer, label).value), ['14', '12']);
  for (const [label, strict, loose] of [[words, '14', '15'], [score, '14', '15']]) {
    await enter(thymer, label, loose);
    assert.deepEqual(ids(thymer), [], label);
    await enter(thymer, label, strict);
    assert.deepEqual(ids(thymer), ['l1'], label);
  }
});

test('both shares of a German note can be changed, and a value above 1 comes back', async () => {
  const text = `${'Wartung und '.repeat(3)}${'könnte und '.repeat(3)}${'und '.repeat(38)}`; // 3 of each in 50 words
  const labels = ['Share of nouns such as "Durchführung" that is too high in a German note', 'Share of words such as "könnte" that is too high in a German note'];
  const thymer = start({ n1: { title: 'My note', lines: [['l1', text]] } }, { storage: fakeStorage([['thymer-prose:ws1:rules', '{"state":{"any.repeated-word":false,"de.noun-style":true,"de.hedges":true}}'], ['thymer-prose:ws1:languages', '{"n1":"de"}']]) });
  await thymer.plugin.open();
  await thymer.check();
  assert.equal(ids(thymer).length, 6);
  await press(thymer, 'Settings');
  assert.deepEqual(labels.map((label) => [fieldOf(thymer, label).value, fieldOf(thymer, label).step]), [['0.06', '0.005'], ['0.025', '0.005']]);
  for (const [i, label] of labels.entries()) {
    await enter(thymer, label, '0.065');
    assert.equal(ids(thymer).length, 3 - 3 * i, label);
  }
  await enter(thymer, labels[0], '6');
  assert.equal(fieldOf(thymer, labels[0]).value, '0.065');
});

test('two tabs that change different limits both keep their change', async () => {
  const storage = fakeStorage();
  const [one, two] = [start(COMMAS, { storage }), start(COMMAS, { storage })];
  one.plugin.setLimit('commasEn', 1);
  two.plugin.setLimit('commasDe', 1);
  assert.equal(storedAs(two, 'rules'), '{"state":{},"limits":{"commasEn":1,"commasDe":1}}');
});

test('the language for undecided notes changes the note, without a message about checking', async () => {
  const thymer = start({ n1: { title: 'My note', lines: [['l1', 'Milch, Brot']] } });
  await thymer.plugin.open();
  await thymer.check();
  assert.match(thymer.shows(), /^My note \| Undecided language/);
  await press(thymer, 'Settings');
  await enter(thymer, 'Language for undecided notes', 'de');
  assert.equal(storedAs(thymer, 'general'), '{"checking":true,"undecided":"de","updateNotice":false,"languageTool":"auto","underline":"#1a73e8"}');
  await press(thymer, 'Findings');
  assert.match(thymer.shows(), /^My note \| German: 0 findings/);
  assert.deepEqual([thymer.toasts, thymer.workers.length], [[], 1]);
});

test('an allowed word can go, and "Show ignored findings again" brings all of them back', async () => {
  const thymer = await quietNote();
  thymer.press('…');
  thymer.press('Ignore here');
  thymer.press('…');
  thymer.press('Always allow this word');
  assert.deepEqual(ids(thymer), ['l3']);
  await press(thymer, 'Settings');
  assert.ok(thymer.shows().includes('| Allowed words (1) | in order to | Remove | Ignored findings (1) | Show ignored findings again |'));
  await press(thymer, 'Remove');
  assert.deepEqual([ids(thymer), storedAs(thymer, 'allowed')], [['l2', 'l3'], '[]']);
  await press(thymer, 'Show ignored findings again');
  assert.deepEqual([ids(thymer), storedAs(thymer, 'dismissed')], [['l1', 'l2', 'l3'], '[]']);
  assert.ok(thymer.shows().includes('| Allowed words (0) | Ignored findings (0) | Show ignored findings again |'));
  assert.equal(thymer.workers.length, 1);
});

test('the settings work without an open note, and say when the browser does not save them', async () => {
  const thymer = await quietNote();
  thymer.sdk.panels.shift();
  thymer.fire('panel.closed');
  await press(thymer, 'Settings');
  await enter(thymer, 'Search the rules', 'utilize');
  // Two changes in a row: the first one ends the request for the list, and the second one the next request.
  thymer.press('Turn off');
  thymer.plugin.setRule('en.very', false);
  await thymer.check();
  assert.match(thymer.shows(), /"utilize" \| Turn on/);
  thymer.storage.setItem = () => { throw new Error('QuotaExceededError'); };
  await enter(thymer, 'Commas in an English sentence', '1');
  assert.match(thymer.shows(), /^Findings \| This browser did not save the rules, groups and limits that you changed\./);
});

test('a worker that does not start leaves the settings usable, is asked again only after a click, and then its list comes', async () => {
  const FAILED = /Prose could not load the list of rules\. \| Try again/;
  const thymer = await quietNote();
  const { check } = thymer.plugin.client;
  let asked = 0;
  thymer.plugin.client.check = async () => { asked++; return null; };
  await press(thymer, 'Settings');
  assert.match(thymer.shows(), FAILED);
  for (let i = 0; i < 3; i++) thymer.plugin.render();
  await press(thymer, 'Findings');
  await press(thymer, 'Settings');
  assert.equal(asked, 1);
  await press(thymer, 'Try again');
  assert.equal(asked, 2);
  assert.match(thymer.shows(), FAILED);
  await enter(thymer, 'Commas in an English sentence', '1');
  assert.equal(storedAs(thymer, 'rules'), '{"state":{},"limits":{"commasEn":1}}');
  thymer.plugin.client.check = check;
  await press(thymer, 'Try again');
  assert.doesNotMatch(thymer.shows(), /could not load|not here yet/);
  assert.match(thymer.shows(), /Wordy phrases \(\d+\)/);
  // The list of before still shows, but it is not the one of the new settings.
  thymer.plugin.client.check = async () => null;
  thymer.plugin.checkNow();
  for (let i = 0; i < 10; i++) await settle();
  assert.match(thymer.shows(), FAILED);
  assert.match(thymer.shows(), /Wordy phrases \(\d+\)/);
});

test('Thymer gets no key from a field of the panel, but still those from a button', async () => {
  const thymer = await quietNote();
  const root = thymer.sdk.panels.at(-1).element.children[0].shadowRoot.children[1];
  const passes = (type, tagName) => {
    let passed = true;
    root.listeners[type]({ target: { tagName }, stopPropagation() { passed = false; } });
    return passed;
  };
  for (const type of ['keydown', 'keypress', 'keyup']) assert.deepEqual(['INPUT', 'SELECT', 'BUTTON'].map((tag) => passes(type, tag)), [false, false, true], type);
});

test('undo and redo do nothing in a field, because the browser would go on in the note', async () => {
  const thymer = await quietNote();
  const root = thymer.sdk.panels.at(-1).element.children[0].shadowRoot.children[1];
  const cancels = (tagName, key, more) => {
    let cancelled = false;
    root.listeners.keydown({ target: { tagName }, key, ...more, stopPropagation() {}, preventDefault() { cancelled = true; } });
    return cancelled;
  };
  assert.deepEqual([['z', { ctrlKey: true }], ['Z', { metaKey: true }], ['y', { ctrlKey: true }]].map(([key, more]) => cancels('INPUT', key, more)), [true, true, true]);
  assert.deepEqual([cancels('INPUT', 'z', {}), cancels('INPUT', 'a', { ctrlKey: true }), cancels('BUTTON', 'z', { ctrlKey: true })], [false, false, false]);
});

/** Adds an own pattern with the form of the settings, which must be open. */
const addOwn = async (thymer, typed, { kind = 'phrase', fix = '', language = 'any' } = {}) => {
  for (const [label, value] of [['Kind of pattern', kind], ['Phrase or expression', typed], ['Replacement', fix], ['Language of the pattern', language]]) fieldOf(thymer, label).value = value;
  await press(thymer, 'Add');
};
const ownOf = (thymer) => JSON.parse(storedAs(thymer, 'own') ?? '[]');

test('an own phrase reports like a delivered rule, and can be fixed, reverted, changed and deleted', async () => {
  const writes = [];
  const thymer = start({ n1: { title: 'My note', lines: [['l1', 'We touch base with them soon.']] } }, { writes });
  await thymer.plugin.open();
  await thymer.check();
  await press(thymer, 'Settings');
  assert.match(thymer.shows(), /My patterns \(0\) \|.* Allowed words/);
  assert.ok(!/My patterns \(0\) \| off \| recommended \| all \| Show rules/.test(thymer.shows()), 'the own patterns are no group of rules');
  await addOwn(thymer, 'touch base', { fix: 'talk' });
  const [{ id, ...stored }] = ownOf(thymer);
  assert.match(id, /^own\.\w{8}$/);
  assert.deepEqual(stored, { text: 'touch base', regex: false, fix: 'talk', message: '', language: 'any', off: false });
  await press(thymer, 'Findings');
  assert.ok(thymer.shows().includes(`My patterns (1) | ${STATES} | Use "talk" instead of "touch base". | Replace with "talk"`), thymer.shows());
  await press(thymer, 'Replace with "talk"');
  await thymer.check(1500);
  await thymer.check(1000);
  assert.deepEqual([writes.at(-1), ids(thymer)], [['l1', 'We talk with them soon.'], []]);
  await press(thymer, 'Revert last change in "My note"');
  await thymer.check(1500);
  await thymer.check(1000);
  assert.deepEqual([writes.at(-1), ids(thymer)], [['l1', 'We touch base with them soon.'], ['l1']]);
  await press(thymer, 'Settings');
  await press(thymer, 'Edit');
  fieldOf(thymer, 'Phrase or expression').value = 'touch bases';
  await press(thymer, 'Save');
  assert.deepEqual([ownOf(thymer).map((o) => [o.id, o.text]), ids(thymer)], [[[id, 'touch bases']], []]);
  thymer.restart();
  await thymer.check();
  await press(thymer, 'Settings');
  assert.ok(thymer.shows().includes('"touch bases", replaced with "talk"'));
  await press(thymer, 'Delete');
  assert.deepEqual([ownOf(thymer), thymer.seen], [[], []]);
});

test('a new pattern does not take over what the user ignored for a deleted one', async () => {
  const thymer = start({ n1: { title: 'My note', lines: [['l1', 'We touch base with them soon.']] } });
  await thymer.plugin.open();
  await press(thymer, 'Settings');
  await addOwn(thymer, 'touch base');
  await press(thymer, 'Findings');
  await press(thymer, '…');
  await press(thymer, 'Ignore here');
  assert.deepEqual(ids(thymer), []);
  await press(thymer, 'Settings');
  const [{ id }] = ownOf(thymer);
  // Somebody deletes it in another window while the form changes it.
  await press(thymer, 'Edit');
  thymer.storage.setItem('thymer-prose:ws1:own', '[]');
  await press(thymer, 'Save');
  assert.notEqual(ownOf(thymer)[0].id, id);
  assert.deepEqual(ids(thymer), ['l1']);
});

test('"Turn off this rule" turns an own pattern off, "Turned off" names it, and no state of the group turns it on', async () => {
  const thymer = start({ n1: { title: 'My note', lines: [['l1', 'We touch base with them soon.']] } });
  await thymer.plugin.open();
  await press(thymer, 'Settings');
  await addOwn(thymer, 'touch base');
  await press(thymer, 'Findings');
  await press(thymer, '…');
  await press(thymer, 'Turn off this rule');
  assert.deepEqual([ids(thymer), ownOf(thymer)[0].off, storedAs(thymer, 'rules')], [[], true, null]);
  thymer.plugin.setGroup('own', 'all');
  await thymer.check();
  assert.deepEqual(ids(thymer), []);
  await press(thymer, 'Turned off (1)');
  assert.ok(thymer.shows().endsWith('Turned off (1) | My patterns: "touch base" | Turn on'));
  await press(thymer, 'Turn on');
  assert.deepEqual([ids(thymer), ownOf(thymer)[0].off], [['l1'], false]);
  thymer.plugin.setGroup('own', 'off');
  await thymer.check();
  assert.deepEqual(ids(thymer), []);
});

test('an expression that hangs goes off, also after a reload, and the panel names it', async () => {
  const items = ['(a+)+b', 'plain'].map((text, i) => ({ id: `own.0000000${i}`, text, regex: true, fix: '', message: '', language: 'any', off: false }));
  const thymer = start({ n1: { title: 'My note', lines: [['l1', 'This is a plain line.']] } }, { storage: fakeStorage([['thymer-prose:ws1:own', JSON.stringify(items)]]) });
  await thymer.plugin.open();
  // The first expression never ends: no message of this worker arrives after its start.
  const { push } = thymer.workers;
  thymer.workers.push = (worker) => {
    thymer.workers.push = push;
    setImmediate(() => {
      const { onmessage } = worker;
      worker.onmessage = ({ data }) => { if (data.running === items[0].id) { onmessage({ data }); worker.onmessage = () => {}; } };
    });
    return push.call(thymer.workers, worker);
  };
  await thymer.check();
  assert.equal(thymer.plugin.findings.get('n1'), undefined);
  await thymer.check(5000);
  const NOTICE = 'Your expression "(a+)+b" took too long, so Prose turned it off. Edit it in the settings, or turn it on again.';
  assert.deepEqual([ownOf(thymer).map((o) => o.off), ids(thymer), thymer.workers.length], [[true, false], ['l1'], 2]);
  assert.ok(thymer.shows().startsWith(NOTICE) && thymer.shows().endsWith('Turned off (1)'), thymer.shows());
  thymer.restart();
  await thymer.check();
  assert.deepEqual([ids(thymer), thymer.workers.length], [['l1'], 3]);
  await press(thymer, 'Turned off (1)');
  assert.ok(thymer.shows().endsWith('My patterns: "(a+)+b" | Turn on'));
});

test('a stored expression that this browser cannot read goes off, and the notice goes when the user deletes it', async () => {
  const thymer = start(NOTE, { storage: fakeStorage([['thymer-prose:ws1:own', JSON.stringify([{ id: 'own.00000000', text: '(abc', regex: true, fix: '', message: '', language: 'any', off: false }])]]) });
  await thymer.plugin.open();
  await thymer.check();
  assert.ok(thymer.shows().startsWith('Prose cannot use your pattern "(abc", so it turned it off.'), thymer.shows());
  assert.ok(!thymer.shows().includes('These rules failed'));
  assert.deepEqual([ownOf(thymer)[0].off, ids(thymer)], [true, ['l1']]);
  await press(thymer, 'Settings');
  await press(thymer, 'Delete');
  assert.ok(!thymer.shows().includes('Prose cannot use'));
});

test('the panel says that it removed a damaged own pattern, and keeps the others', async () => {
  const good = { id: 'own.00000000', text: 'win', regex: false, fix: '', message: '', language: 'any', off: false };
  const thymer = start(NOTE, { storage: fakeStorage([['thymer-prose:ws1:own', JSON.stringify([good, { id: 'own.1' }])]]) });
  await thymer.plugin.open();
  await thymer.check();
  assert.ok(thymer.shows().startsWith('Prose could not read all of your own patterns, so it removed the damaged ones.'));
  assert.deepEqual([ownOf(thymer), ids(thymer)], [[good], ['l1', 'l1']]);
});

/** Chooses a file with this text in the settings, which must be open. */
const importText = async (thymer, words) => {
  const input = fieldOf(thymer, 'Import settings from a file');
  input.files = [{ size: words.length, text: async () => words }];
  await input.listeners.change();
  for (let i = 0; i < 3; i++) await thymer.check();
};
/** The settings of the user, as in the file. */
const USED = {
  general: { checking: true, undecided: 'de', updateNotice: false, languageTool: 'off', underline: '#008000' }, languages: { n1: 'en' }, rules: { state: { 'en.in-order-to': false } },
  own: [{ id: 'own.00000000', text: 'plain', regex: false, fix: '', message: '<img src=x onerror=alert(1)>', language: 'any', off: false }], allowed: ['<b>very</b>'], dismissed: ['n1:l9:own.00000000:plain'],
};

test('the export downloads one file, and its import gives another browser the same settings and checks again', async () => {
  const links = [];
  const document = { createElement: (tag) => ({ click() { links.push([tag, this.download, thymer.urls.get(this.href)]); } }) };
  const thymer = start(NOTE, { page: { document }, storage: fakeStorage(Object.entries(USED).map(([name, value]) => [`thymer-prose:ws1:${name}`, JSON.stringify(value)])) });
  await thymer.plugin.open();
  await press(thymer, 'Settings');
  const before = thymer.urls.size;
  await press(thymer, 'Export settings');
  const [[tag, name, file]] = links;
  assert.deepEqual([links.length, tag, name, JSON.parse(file)], [1, 'a', 'prose-settings.json', USED]);
  await thymer.check(60000);
  assert.equal(thymer.urls.size, before);

  const other = start(NOTE);
  await other.plugin.open();
  await other.check();
  assert.deepEqual(ids(other), ['l1']);
  await press(other, 'Settings');
  await importText(other, file);
  assert.deepEqual(Object.keys(USED).map((entry) => JSON.parse(storedAs(other, entry))), Object.values(USED));
  assert.ok(other.shows().endsWith('| Prose imported all settings.'), other.shows());
  assert.ok(other.shows().includes('| <b>very</b> | Remove |'));
  await press(other, 'Findings');
  assert.deepEqual(ids(other), ['l2']);
  assert.ok(other.shows().includes('| <img src=x onerror=alert(1)> |'), other.shows());
  await press(other, 'Settings');
  assert.ok(!other.shows().includes('Prose imported'), 'the answer goes with the tab');
  assert.deepEqual([thymer.seen, other.seen], [[], []]);
});

test('forgets when a line was edited after the wait of the writer', async () => {
  const thymer = await startWriting();
  const fire = (lineItemGuid) => thymer.fire('lineitem.updated', { ...edit('n9', false), lineItemGuid });
  for (const id of ['a', 'b']) fire(id);
  await thymer.check(1000);
  fire('a');
  await thymer.check(500);
  fire('c');
  assert.deepEqual([...thymer.plugin.edits.keys()], ['a', 'c']);
});

test('the settings name what a failed import could not put back', async () => {
  const storage = fakeStorage([['thymer-prose:ws1:allowed', '["old"]']]);
  const thymer = start(NOTE, { storage });
  await thymer.plugin.open();
  await thymer.check();
  await press(thymer, 'Settings');
  const file = JSON.stringify({ ...JSON.parse(thymer.plugin.store.exportAll()), allowed: ['new'] });
  const { setItem } = storage;
  let full = false;
  storage.setItem = (key, value) => { full ||= key.endsWith('dismissed'); if (full) throw new Error('QuotaExceededError'); setItem(key, value); };
  await importText(thymer, file);
  assert.ok(thymer.shows().includes('Prose imported only a part. This browser did not put back the words that you allowed.'), thymer.shows());
});

test('an import with one damaged item changes nothing, and the settings name the item', async () => {
  const thymer = start(NOTE, { storage: fakeStorage([['thymer-prose:ws1:allowed', '["old"]']]) });
  await thymer.plugin.open();
  await press(thymer, 'Settings');
  const before = [...thymer.storage.items];
  for (const [file, answer] of [
    [{ ...USED, languages: { '<b>n2</b>': 'fr' } }, 'Prose imported nothing. In the languages that you chose for notes: "<b>n2</b>" is damaged.'],
    [{ ...USED, own: [{ ...USED.own[0], text: '(abc', regex: true }] }, 'Prose imported nothing. In your own patterns: number 1, "(abc": JavaScript cannot read this expression: Unterminated group'],
    [{}, 'Prose imported nothing. In the general settings: they are missing in the file.'],
    [[], 'Prose imported nothing: this is no export of Prose.'],
  ]) {
    await importText(thymer, JSON.stringify(file));
    assert.ok(thymer.shows().endsWith(`| ${answer}`), thymer.shows());
    assert.deepEqual([...thymer.storage.items], before);
  }
});

test('an import ends the notices about the old settings', async () => {
  const thymer = start(NOTE, { storage: fakeStorage([['thymer-prose:ws1:general', '{'], ['thymer-prose:ws1:own', JSON.stringify([{ ...USED.own[0], text: '(abc', regex: true }])]]) });
  await thymer.plugin.open();
  await thymer.check();
  thymer.storage.setItem = ((set) => function (key, value) { if (this.full) throw new Error('QuotaExceededError'); set.call(this, key, value); })(thymer.storage.setItem);
  thymer.storage.full = true;
  await press(thymer, 'Settings');
  await enter(thymer, 'Language for undecided notes', 'en');
  thymer.storage.full = false;
  assert.match(thymer.shows(), /could not read the general settings.*did not save the general settings.*cannot use your pattern/);
  await importText(thymer, JSON.stringify({ ...USED, own: [{ ...USED.own[0], off: true }] }));
  assert.ok(thymer.shows().startsWith('Findings | Search the rules'), thymer.shows());
});

test('a file that arrives after the plugin ended changes nothing', async () => {
  const thymer = start(NOTE);
  await thymer.plugin.open();
  await press(thymer, 'Settings');
  const input = fieldOf(thymer, 'Import settings from a file');
  thymer.plugin.onUnload();
  input.files = [{ size: 9, text: async () => JSON.stringify(USED) }];
  await input.listeners.change();
  assert.deepEqual([...thymer.storage.items], []);
});

const ADDRESS = 'https://raw.githubusercontent.com/davdittrich/thymer-textlint/main/thymer-plugin.json';
const NOTICE_ON = '{"checking":true,"undecided":"ask","updateNotice":true,"languageTool":"auto","underline":"#1a73e8"}';
/** Starts Prose with this installed version while the public file has `published`. Gives the messages and the requests. */
async function startWith(published, { installed, general = NOTICE_ON, answer = async () => ({ ok: true, json: async () => ({ version: published }) }) } = {}) {
  const requests = [];
  const thymer = start(NOTE, {
    storage: fakeStorage(general ? [['thymer-prose:ws1:general', general]] : []),
    bundle: installed && (await build(installed)).code,
    fetch: (...args) => { requests.push(structuredClone(args)); return answer(); },
  });
  await thymer.check(60000);
  assert.deepEqual(thymer.seen, []);
  return { thymer, toasts: thymer.toasts, requests };
}

test('with the update notice on, a newer version gives a message after one request that names no page', async () => {
  const { toasts, requests } = await startWith('1.3.0', { installed: '1.2.3' });
  assert.deepEqual(toasts, ['Version 1.3.0 of Prose exists. You have 1.2.3. "Plugins → Check for updates" in Thymer installs it.']);
  assert.deepEqual(requests, [[ADDRESS, { referrerPolicy: 'no-referrer' }]]);
});

for (const [name, published, installed, expected] of [
  ['an equal version', '1.2.3', '1.2.3', 0],
  ['an older version', '1.2.3', '1.3.0', 0],
  ['an older version with larger numbers further right', '1.9.9', '2.0.0', 0],
  ['a newer version with two digits in one part', '1.10.0', '1.9.0', 1],
  ['an older version with one digit where the installed one has two', '1.9.0', '1.10.0', 0],
  ['a newer last number', '1.2.10', '1.2.9', 1],
]) test(`the update notice with ${name}: ${expected ? 'a message' : 'no message'}`, async () => {
  const { toasts, requests } = await startWith(published, { installed });
  assert.deepEqual([toasts.length, requests.length], [expected, 1]);
});

test('the update notice ignores a version that is not three numbers with dots', async () => {
  for (const version of ['9.9', '9.9.9.9', 'v9.9.9', '9.9.9-beta', ' 9.9.9', '9.9.9\n', '9..9', '<b>9.9.9</b>', '', 9, null, undefined, ['9.9.9'], { toString: '9.9.9' }]) {
    assert.deepEqual((await startWith(version)).toasts, [], JSON.stringify(version));
  }
});

test('the update notice compares with the version in package.json', async () => {
  const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal((await startWith(version)).toasts.length, 0);
  assert.match((await startWith('999.0.0')).toasts[0], new RegExp(`You have ${version.replaceAll('.', '\\.')}\\.`));
});

test('with the update notice off, also at first and after damaged settings, Prose makes no request', async () => {
  for (const general of [null, '{"checking":true,"undecided":"ask"}', NOTICE_ON.replace('"updateNotice":true', '"updateNotice":false'), NOTICE_ON.replace('"updateNotice":true', '"updateNotice":"yes"'), '{']) {
    const { toasts, requests, thymer } = await startWith('999.0.0', { general });
    thymer.restart();
    await thymer.check(60000);
    assert.deepEqual([toasts, requests], [[], []], String(general));
  }
});

test('if the request for the newest version fails, nothing happens and the checks go on', async () => {
  const failures = {
    'no network': async () => { throw new TypeError('Failed to fetch'); },
    'a blocked call': () => { throw new Error('blocked'); },
    'no such file': async () => ({ ok: false, status: 404, json: async () => { throw new SyntaxError('no JSON'); } }),
    'an error with a version': async () => ({ ok: false, status: 500, json: async () => ({ version: '999.0.0' }) }),
    'other JSON': async () => ({ ok: true, json: async () => null }),
    'no answer': () => new Promise(() => {}),
  };
  for (const [name, answer] of Object.entries(failures)) {
    const { thymer, toasts, requests } = await startWith('', { answer });
    assert.deepEqual([toasts, requests.length, ids(thymer)], [[], 1, ['l1']], name);
    await thymer.plugin.open();
    assert.equal(thymer.shows(), FINDING, name);
  }
});

test('each start makes one request, and an answer after the unload shows nothing', async () => {
  const answers = [];
  const { thymer, toasts, requests } = await startWith('', { answer: () => new Promise((resolve) => { answers.push(() => resolve({ ok: true, json: async () => ({ version: '999.0.0' }) })); }) });
  thymer.fire('reload');
  await thymer.command('Prose: Check this note');
  await thymer.check(600000);
  assert.equal(requests.length, 1);
  thymer.restart();
  answers[0]();
  await thymer.check();
  assert.deepEqual([requests.length, toasts], [2, []]);
  answers[1]();
  await thymer.check();
  assert.equal(toasts.length, 1);
});

test('the settings turn the update notice on for the next start, without a request, a check or a message now', async () => {
  const { thymer, toasts, requests } = await startWith('999.0.0', { general: null });
  await thymer.plugin.open();
  await press(thymer, 'Settings');
  const LABEL = 'Look for a newer version at each start';
  assert.equal(fieldOf(thymer, LABEL).value, 'off');
  const checks = thymer.workers.map((w) => w.ended);
  await enter(thymer, LABEL, 'on');
  assert.equal(storedAs(thymer, 'general'), NOTICE_ON);
  assert.deepEqual([requests, toasts, thymer.workers.map((w) => w.ended)], [[], [], checks]);
  thymer.restart();
  await thymer.check();
  assert.deepEqual([requests.length, toasts.length], [1, 1]);
  await press(thymer, 'Settings');
  await enter(thymer, LABEL, 'off');
  thymer.restart();
  await thymer.check();
  assert.deepEqual([requests.length, storedAs(thymer, 'general')], [1, NOTICE_ON.replace('"updateNotice":true', '"updateNotice":false')]);
});

/** LanguageTool also reports the first line, and only Prose the second one. */
const BESIDE = { n1: { title: 'My note', lines: [['l1', 'This is an adequate enough plan.'], ['l2', 'We do this in order to win.']] } };
const [SHARED, OURS] = ['en.adequate-enough', 'en.in-order-to'];
const LT_NOTICE = 'Rules that LanguageTool also reports are off, because LT is active.';
const LT_SETTING = 'Rules that LanguageTool also reports';
/** `runLt(on)` starts or stops LT, `rules` are those of the findings, and `later` passes the time until the next look at LT. */
async function startBeside(options) {
  const thymer = startOnPage(BESIDE, options);
  await thymer.check();
  return Object.assign(thymer, {
    runLt: (on) => (on ? thymer.dom.highlights.set('lt-issue', new Set()) : thymer.dom.highlights.delete('lt-issue')),
    rules: () => [...thymer.plugin.findings.get('n1')].map((f) => f.ruleId),
    later: async () => { await thymer.check(2000); await thymer.check(); },
  });
}

test('CUJ 8: a mistake that LanguageTool also reports is ours without LT, and goes within 2 seconds when LT starts, also after a stop and a reload of LT', async () => {
  const thymer = await startBeside();
  assert.deepEqual([thymer.rules(), thymer.marked()], [[SHARED, OURS], ['adequate enough', 'in order to']]);
  thymer.runLt(true);
  await thymer.check(1600);
  assert.deepEqual(thymer.rules(), [SHARED, OURS]);
  for (const on of [true, false, true]) {
    thymer.runLt(on);
    await thymer.later();
    assert.deepEqual([thymer.rules(), thymer.marked()], on ? [[OURS], ['in order to']] : [[SHARED, OURS], ['adequate enough', 'in order to']]);
  }
  const workers = thymer.workers.length;
  thymer.runLt(false);
  thymer.runLt(true);
  await thymer.later();
  assert.deepEqual([thymer.rules(), thymer.workers.length], [[OURS], workers], 'nothing changed, so no check starts');
  assert.deepEqual(thymer.seen, []);
});

test('with LT on, exactly the rules with the mark are off, also one that the user turned on', async () => {
  const thymer = await startBeside({ lt: true });
  assert.deepEqual(thymer.rules(), [OURS]);
  const list = async () => (await thymer.plugin.client.check({ list: true })).rules;
  thymer.plugin.setRule(SHARED, true);
  const beside = await list();
  thymer.runLt(false);
  await thymer.later();
  const alone = await list();
  const marked = new Set(['any', 'en', 'de'].flatMap((name) => JSON.parse(readFileSync(new URL(`../rules/built/${name}.json`, import.meta.url), 'utf8')).filter((r) => r.lt).map((r) => r.id)));
  assert.ok(marked.has(SHARED) && !marked.has(OURS) && alone.some((r) => marked.has(r.id) && r.on));
  assert.deepEqual(beside, alone.map((r) => (marked.has(r.id) ? { ...r, on: false, ltOff: true } : r)));
});

test('"Automatic" follows LT, "Always on" and "Always off" do not, also after a reload', async () => {
  for (const [value, beside, alone] of [['auto', [OURS], [SHARED, OURS]], ['on', [SHARED, OURS], [SHARED, OURS]], ['off', [OURS], [OURS]]]) {
    const thymer = await startBeside({ lt: true });
    thymer.plugin.general({ languageTool: value });
    await thymer.check();
    assert.deepEqual([thymer.rules(), thymer.toasts], [beside, []], value);
    thymer.restart();
    await thymer.check();
    assert.deepEqual(thymer.rules(), beside, value);
    const workers = thymer.workers.length;
    thymer.runLt(false);
    await thymer.later();
    assert.deepEqual([thymer.rules(), thymer.workers.length > workers], [alone, value === 'auto'], value);
  }
});

test('the panel says that the rules are off because LT is active, and never without LT', async () => {
  const thymer = startOnPage(BESIDE, { lt: true });
  await thymer.plugin.open();
  await thymer.check();
  assert.ok(thymer.shows().includes(`| ${LT_NOTICE} You can change this in the settings. | Settings |`));
  await press(thymer, 'Settings');
  await enter(thymer, LT_SETTING, 'on');
  await press(thymer, 'Findings');
  await thymer.check();
  assert.ok(thymer.shows().includes('English: 2 findings') && !thymer.shows().includes('LanguageTool'));
  await press(thymer, 'Settings');
  await enter(thymer, LT_SETTING, 'auto');
  thymer.dom.highlights.delete('lt-issue');
  await thymer.check(2000);
  await press(thymer, 'Findings');
  await thymer.check();
  assert.ok(thymer.shows().includes('English: 2 findings') && !/LanguageTool|LT/.test(thymer.shows()));
  assert.deepEqual(thymer.toasts, []);
});

test('without CSS.highlights, LT counts as not active', async () => {
  const thymer = await startBeside({ highlights: false });
  assert.deepEqual([thymer.rules(), thymer.plugin.ltOff()], [[SHARED, OURS], false]);
});
