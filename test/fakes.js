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
    setTimeout(fn, ms) { timers.set(++ids, { at: time + ms, fn }); return ids; },
    clearTimeout(id) { timers.delete(id); },
    tick(ms) {
      time += ms;
      for (const [id, t] of [...timers]) if (t.at <= time && timers.delete(id)) t.fn();
    },
  };
}

/** A worker whose answers the test sends. */
export const fakeWorker = () => ({
  sent: [], ended: false, onmessage: null, onerror: null,
  postMessage(data) { this.sent.push(structuredClone(data)); },
  terminate() { this.ended = true; },
});

/** A minimal document. An element has only the members below, so code that builds HTML from text throws. */
export function fakeDocument() {
  return {
    createElement(tag) {
      const el = {
        tagName: tag.toUpperCase(), ownerDocument: this, children: [], textContent: '', className: '', shadowRoot: null,
        append(...nodes) { el.children.push(...nodes); },
        replaceChildren(...nodes) { el.children = nodes; },
        attachShadow() {
          if (el.shadowRoot) throw new Error('second attachShadow');
          el.shadowRoot = Object.assign(el.ownerDocument.createElement('shadow'), { shadowRoot: undefined });
          return el.shadowRoot;
        },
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
