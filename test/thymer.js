// Prose in a fake Thymer, for the tests of the whole plugin.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { fakeEditorDom, fakeTarget } from 'thymer-languagetool/test/fakes.js';
import { createCard } from 'thymer-languagetool/src/card.js';
import { build } from '../dev.js';
import { all, fakeClock, fakeDocument, fakeStorage, settle, text } from './fakes.js';

const isPlace = (e) => e.tagName === 'DIV' && e.children[0]?.tagName === 'B';

export const { code } = await build();

/** `target`, but any member without a value throws. So a call of the SDK that a test does not allow, such as a write, fails the test. */
export const only = (target, seen, name = 'SDK') => new Proxy(target, {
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
export function start(notes, { shown = [Object.keys(notes)[0]], storage = fakeStorage(), rules = (built) => built, page = {}, noteElement, writes, fetch, bundle = code } = {}) {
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
    found: () => [...thymer.shows().matchAll(/(?:consider another word for|the sentence without|instead of|Delete|text-cli on) "([^"]+)"[.:]/g)].map(([, word]) => word),
    restart() { thymer.plugin.onUnload(); thymer.plugin = load(); },
    fire: (name, ev = {}) => { for (const [id, fn] of handlers) if (id.startsWith(`${name}#`)) fn(ev); },
    /** Runs the waiting check to its end. */
    async check(ms = 300) { clock.tick(ms); for (let i = 0; i < 10; i++) await settle(); },
    /** The text of the panel. */
    /** The text of the panel without the words around the findings, which `places` has. */
    shows() {
      const root = sdk.panels.find((p) => p.type).element.children[0].shadowRoot;
      const places = all(root).filter(isPlace).flatMap(all);
      return all(root).filter((e) => !places.includes(e)).flatMap((e) => text({ ...e, children: [] }) || []).join(' | ');
    },
    /** Each finding of the panel in its words. */
    places: () => all(sdk.panels.find((p) => p.type).element.children[0].shadowRoot).filter(isPlace).map((e) => all(e).map((c) => c.textContent).join('')),
  };
  return thymer;
}
export const NOTE = { n1: { title: 'My note', lines: [['l1', 'We do this in order to win.'], ['l2', 'A plain line.']] } };
export const LANGUAGE = 'Language | Automatic | English | German';
export const BUTTONS = `${LANGUAGE} | Check this note | Turn checking off | Revert last change | Settings`;
/** The buttons of a group for its three states. */
export const STATES = 'off | recommended | all';
export const FINDING = `My note | English: 1 finding | ${BUTTONS} | Wordy phrases (1) | ${STATES} | Use "to" instead of "in order to". | Replace with "to" | Go to line | …`;
/** An edit on this device or on another one. */
export const edit = (recordGuid, isLocal = true) => ({ recordGuid, source: { isLocal }, getSegments: () => null });

/**
 * Thymer with a page of 1000 by 800 pixels, and the pointer. Each word of a line takes the place `at`. LT's own fakes hold the page.
 * `highlights: false` and `popovers: false` are older browsers. `lt`: LT started before the plugin.
 */
export function startOnPage(notes, { at = { top: 400, bottom: 420 }, places = {}, highlights = true, popovers = true, lt = false, ...options } = {}) {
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
  const { createElement } = doc;
  doc.createElement = (tag) => {
    const el = createElement(tag);
    el.getBoundingClientRect = () => ({ top: parseFloat(el.style.top), bottom: parseFloat(el.style.top) + el.offsetHeight });
    return el;
  };
  const lines = new Map();
  /** The line of each measurement of a place. */
  const measured = [];
  const draw = (id, content) => {
    const line = dom.line(id, [['lineitem-text', content]]);
    const [span] = line.children[0].children;
    Object.assign(span.children[0], { rects: [places[id] ?? place], parentElement: span });
    span.getBoundingClientRect = () => { measured.push(id); return places[id] ?? place; };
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
    dom, place, drawNote, drawLine, measured,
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

export const TIP = 'Ctrl+Z does not undo it reliably. Use "Revert last change".';
export const DONE = `1 fix applied, 0 skipped. ${TIP}`;
export const WHY = 'A fix is skipped if the text changed, if no safe fix exists, or if Thymer does not answer.';
export const WAITING = 'Waiting for a pause in typing.';
/** A Thymer whose notes can change, with an open panel. */
export async function startWriting(lines = NOTE.n1.lines, { notes = {}, ...options } = {}) {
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

/** `en.in-order-to` finds the first two lines, and "utilize" is another rule of the same group. */
export const QUIET = { n1: { title: 'My note', lines: [['l1', 'We do this in order to win.'], ['l2', 'They do it in order to lose.'], ['l3', 'We utilize it.']] } };
export const quietNote = async (options) => {
  const thymer = start(QUIET, options);
  await thymer.plugin.open();
  await thymer.check();
  return thymer;
};
export const ids = (thymer) => [...thymer.plugin.findings.get('n1')].map((f) => f.lineId);

/** The control of a field in the settings. */
export const fieldOf = (thymer, label) => all(thymer.sdk.panels.find((p) => p.type).element.children[0].shadowRoot).find((e) => e.tagName === 'LABEL' && e.textContent === label).children[0];
/** Types a value into a field and leaves it, or chooses one in a list. */
export const enter = async (thymer, label, value) => {
  const input = fieldOf(thymer, label);
  input.value = value;
  input.listeners[label.startsWith('Search') ? 'input' : 'change']();
  await thymer.check();
};
export const press = async (thymer, label) => {
  thymer.press(label);
  await thymer.check();
};
export const storedAs = (thymer, name) => thymer.storage.getItem(`thymer-prose:ws1:${name}`);
