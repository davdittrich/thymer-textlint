// Test fakes, started from test/fakes.js of thymer-languagetool 0.2.0 (MIT).

/** Lets pending promise callbacks run. */
export const settle = () => new Promise((resolve) => setImmediate(resolve));

/** A clock that the test moves: `tick(ms)` runs the due timers. */
export function fakeClock() {
  let time = 0;
  let ids = 0;
  const timers = new Map();
  return {
    timers,
    now: () => time,
    setTimeout(fn, ms) { timers.set(++ids, { at: time + ms, fn }); return ids; },
    clearTimeout(id) { timers.delete(id); },
    tick(ms) {
      time += ms;
      for (const [id, t] of [...timers]) if (t.at <= time && timers.delete(id)) t.fn();
    },
  };
}

/** The storage of a browser. */
export function fakeStorage(entries = []) {
  const items = new Map(entries);
  return { items, getItem: (key) => items.get(key) ?? null, setItem(key, value) { items.set(key, value); }, removeItem(key) { items.delete(key); } };
}

/** A worker whose answers the test sends. */
export const fakeWorker = () => ({
  sent: [], ended: false, onmessage: null, onerror: null,
  postMessage(data) { this.sent.push(structuredClone(data)); },
  terminate() { this.ended = true; },
});

/** A minimal document. An element has only the members below, so code that builds HTML from text throws. */
export function fakeDocument() {
  let focused = null;
  return {
    createElement(tag) {
      const el = {
        tagName: tag.toUpperCase(), ownerDocument: this, children: [], textContent: '', className: '', shadowRoot: null,
        listeners: {},
        addEventListener(name, fn) { el.listeners[name] = fn; },
        /** detail: 2 is the second click of a double-click, and 0 a key. timeStamp: when, in ms. */
        click(detail = 1, timeStamp = 0) { if (!el.disabled) el.listeners.click({ detail, timeStamp }); },
        focus() { focused = el; this.ownerDocument.onFocus?.(el); },
        // As in a browser, only the shadow root knows what has the focus. The document has no activeElement here.
        getRootNode: () => ({ activeElement: all(el).includes(focused) ? focused : null }),
        append(...nodes) { el.children.push(...nodes); for (const node of nodes) node.parent = el; },
        insertBefore(node, next) {
          node.remove();
          el.children.splice(next ? el.children.indexOf(next) : el.children.length, 0, node);
          node.parent = el;
        },
        remove() { if (el.parent) el.parent.children = el.parent.children.filter((c) => c !== el); },
        replaceChildren(...nodes) { el.children = nodes; for (const node of nodes) node.parent = el; },
        contains: (node) => all(el).includes(node),
        /** Only for ':active'. A test sets `pressed` on the element under the mouse. */
        matches: () => all(el).some((e) => e.pressed),
        attachShadow() {
          if (el.shadowRoot) throw new Error('second attachShadow');
          el.shadowRoot = Object.assign(el.ownerDocument.createElement('shadow'), { shadowRoot: undefined });
          return el.shadowRoot;
        },
        /** Only for a list of tags. */
        querySelectorAll: (tags) => all(el).filter((e) => tags.split(', ').includes(e.tagName.toLowerCase())),
        // The one selector form that the plugin uses.
        querySelector: (selector) => el.children.find((c) => selector === `:scope > .${c.className}`) ?? null,
      };
      for (const name of ['innerHTML', 'outerHTML']) Object.defineProperty(el, name, { set() { throw new Error(`${name} used`); } });
      return el;
    },
  };
}
/** Each element under `root`, depth first. */
export const all = (root) => [root, ...root.children.flatMap(all)];
/** The text of `root` and its descendants, without styles. */
export const text = (root) => all(root).filter((e) => e.tagName !== 'STYLE').map((e) => e.textContent).filter(Boolean).join(' | ');
