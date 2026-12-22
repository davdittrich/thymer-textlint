import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { build } from '../dev.js';
import { all, fakeClock, fakeDocument, settle, text } from './fakes.js';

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

/** Runs the real bundle, with the real worker code, in a Thymer that allows only reads. */
function start(notes, { shown = [Object.keys(notes)[0]] } = {}) {
  const clock = fakeClock();
  const doc = fakeDocument();
  const seen = [];
  const handlers = new Map();
  const types = new Map();
  const urls = new Map();
  const workers = [];
  let ids = 0;

  const line = (record, [guid, value, more]) => only({ guid, parent_guid: null, type: 'text', segments: Object.freeze([Object.freeze({ type: 'text', text: value })]), record: { guid: record }, getBlockStyle: () => null, ...more }, seen, 'line');
  const panel = (record) => ({
    id: `p${++ids}`, record, type: null, element: doc.createElement('div'),
    getId() { return this.id; },
    getActiveRecord() { return this.record && { guid: this.record }; },
    getElement() { return this.element; },
    getNavigation() { return { subId: this.type && `ws-plugin-${this.type}` }; },
    isActive() { return sdk.panels[0] === this; },
    setTitle() {},
    navigateToCustomType(type) { this.type = type; types.get(type)(this); },
  });
  const sdk = {
    panels: shown.map(panel),
    data: only({
      getRecord: (guid) => (notes[guid] ? only({ getName: () => notes[guid].title, getLineItems: async () => notes[guid].lines.map((l) => line(l[3] ?? guid, l)) }, seen, 'record') : null),
    }, seen, 'data'),
    ui: only({
      getPanels: () => sdk.panels, getActivePanel: () => sdk.panels[0] ?? null,
      registerCustomPanelType: (type, fn) => types.set(type, fn),
      createPanel: async () => { sdk.panels.push(panel(null)); return sdk.panels.at(-1); },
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

    postMessage(data) { const copy = structuredClone(data); setImmediate(() => this.ended || this.scope.onmessage({ data: copy })); }

    terminate() { this.ended = true; }
  }
  const globals = vm.createContext({
    ...blocked, setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout, Worker, navigator: only({}, seen, 'navigator'),
    AppPlugin: class { data = sdk.data; ui = sdk.ui; events = sdk.events; },
    Blob: class { constructor(parts) { this.text = parts.join(''); } },
    URL: { createObjectURL: (blob) => { urls.set(`blob:${++ids}`, blob.text); return `blob:${ids}`; }, revokeObjectURL: (url) => urls.delete(url) },
  });
  const plugin = vm.runInContext(`${code}\nnew plugins.Plugin()`, globals);
  plugin.onLoad();
  return {
    plugin, sdk, seen, handlers, urls, workers, clock,
    fire: (name, ev = {}) => { for (const [id, fn] of handlers) if (id.startsWith(`${name}#`)) fn(ev); },
    /** Runs the waiting check to its end. */
    async check() { clock.tick(300); for (let i = 0; i < 10; i++) await settle(); },
    /** The text of the panel. */
    shows: () => text(sdk.panels.find((p) => p.type).element.children[0].shadowRoot),
  };
}
const NOTE = { n1: { title: 'My note', lines: [['l1', 'We do this in order to win.'], ['l2', 'A plain line.']] } };
const FINDING = 'My note | English: 1 finding | Wordy phrases (1) | Wordy phrases: consider another word for "in order to".';

test('an open note with a wordy phrase shows its finding in the panel, without a network and without LT', async () => {
  const thymer = start(NOTE);
  await thymer.plugin.open();
  assert.equal(thymer.shows(), 'Open a note to check it.');
  await thymer.check();
  assert.equal(thymer.shows(), FINDING);
  assert.deepEqual(thymer.seen, []);
});

test('the same note without the phrase shows no finding', async () => {
  const thymer = start({ n1: { title: 'My note', lines: [['l1', 'We do this to win.'], ['l2', 'A plain line.']] } });
  await thymer.plugin.open();
  await thymer.check();
  assert.equal(thymer.shows(), 'My note | English: 0 findings');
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
  const thymer = start({ ...NOTE, n2: { title: 'Other', lines: [['k1', 'Plain.']] } }, { shown: ['n1', 'n2'] });
  await thymer.plugin.open();
  await thymer.check();
  assert.equal(thymer.shows(), FINDING);
  const [first, second] = thymer.sdk.panels;
  thymer.fire('panel.focused', { panel: second });
  assert.equal(thymer.shows(), 'Other | English: 0 findings');
  thymer.fire('panel.focused', { panel: first });
  first.record = 'n2';
  thymer.fire('panel.navigated', { panel: first });
  assert.equal(thymer.shows(), 'Other | English: 0 findings');
  thymer.sdk.panels.splice(0, 2);
  thymer.fire('panel.closed');
  assert.equal(thymer.shows(), 'Open a note to check it.');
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

test('unload ends the worker, the checks and the events', async () => {
  const thymer = start(NOTE);
  await thymer.check();
  thymer.plugin.onUnload();
  assert.deepEqual([thymer.workers.map((w) => w.ended), thymer.handlers.size, thymer.urls.size, thymer.clock.timers.size], [[true], 0, 0, 0]);
});
