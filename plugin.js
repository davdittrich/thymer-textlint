// @ts-check
// The only module that calls Thymer. It writes to a note only through src/writer.js, and only after a click.
import { createCard } from 'thymer-languagetool/src/card.js';
import { createMarks } from 'thymer-languagetool/src/marks.js';
import { createChecker, dismissalKey } from './src/checker.js';
import { createWorkerClient } from './src/worker-client.js';
import { createStore } from './src/store.js';
import { FIRST, LIMITS } from './src/limits.js';
import { renderCard, renderPanel, renderSettings } from './src/view.js';
import { createWriter, IDLE_MS } from './src/writer.js';

const PANEL = 'prose-panel';
const HIGHLIGHT = 'prose-issue';
/** The variable of plugin.css for the colour of the underlines. */
const COLOUR = '--prose-underline';
/** Our card opens this much after LT's, in ms. */
const LATER_MS = 50;
/** The least room for our card beside LT's, and the gap that LT's code leaves at the edge of the window, in pixels. */
const ROOM = 120;
const EDGE = 8;
/** Makes one side of a word look full or endless to LT's code. It is finite, so the card still follows a word that moves. */
const FAR = 1e6;
/** So many fix actions can be reverted. */
const KEPT = 20;
/** The revert button stays off this long after a revert, so a double-click reverts one action. */
const DOUBLE_CLICK_MS = 500;
const SDK_TIMEOUT_MS = 15000;
/** The user changes a text. The mouse and dictation press no key. */
const TYPING = ['keydown', 'beforeinput', 'input', 'cut', 'paste', 'drop'];
/** So often Prose looks whether LT runs. */
const LOOK_MS = 2000;
/** The public file that names the newest version. */
const NEWEST = 'https://raw.githubusercontent.com/davdittrich/thymer-textlint/main/thymer-plugin.json';
/** What the notices call the entries of the store. */
const SETTINGS = { general: 'the general settings', languages: 'the languages that you chose for notes', rules: 'the rules, groups and limits that you changed', own: 'your own patterns', allowed: 'the words that you allowed', dismissed: 'the findings that you ignored' };

/** @typedef {import('./src/checker.js').Finding} Finding */
/** A side of a word. Null: LT's code chooses it. @typedef {'above' | 'below' | null} Side */
/** @typedef {import('./src/store.js').Entries} Entries */
/** @typedef {import('./src/writer.js').Change} Change */

/**
 * Copy of `within` in LT's plugin.js: the value of the promise, or 'timeout' if Thymer does not answer.
 * @template T @param {Promise<T>} promise @returns {Promise<T | 'timeout'>}
 */
function within(promise) {
  /** @type {any} */
  let id;
  const late = new Promise((resolve) => { id = setTimeout(() => resolve('timeout'), SDK_TIMEOUT_MS); });
  return Promise.race([promise, /** @type {Promise<'timeout'>} */ (late)]).finally(() => clearTimeout(id));
}
/** Copy of `sdk` in LT's plugin.js: the value of a call of the SDK. Throws if Thymer does not answer. @template T @param {Promise<T>} promise @returns {Promise<T>} */
async function sdk(promise) {
  const value = await within(promise);
  if (value === 'timeout') throw new Error('Thymer did not answer');
  return value;
}

/** Whether both are three numbers with dots, and `version` is the later one. @param {unknown} version @param {string} installed */
function isNewer(version, installed) {
  const [a, b] = [version, installed].map((v) => (typeof v === 'string' && /^\d+\.\d+\.\d+$/.test(v) ? v.split('.').map(Number) : null));
  const i = a && b ? a.findIndex((n, at) => n !== b[at]) : -1;
  return Boolean(a && b && a[i] > b[i]);
}

/** The state of a group in the panel, from its entry in the settings. @param {boolean | undefined} on @returns {import('./src/view.js').GroupState} */
const groupState = (on) => (on === undefined ? 'recommended' : on ? 'all' : 'off');

/** The underlines and the card at an underlined word, both by LT's code. @param {Parameters<typeof renderCard>[2]} actions */
function createUnderlines(actions) {
  /** @type {ReturnType<typeof createCard> | null} */
  let card = null;
  /** Why LT's code asks for the word at a point: for the pointer, or because the open card follows its word or must close. @type {'point' | 'follow' | 'close'} */
  let reason = 'point';
  const refresh = (/** @type {'follow' | 'close'} */ why) => {
    reason = why;
    card?.refresh();
    reason = 'point';
  };
  /** The ranges of all findings, from LT's code. The browser does not get them. @type {Highlight} */
  let all;
  /** Those near the window, which the browser draws. In each frame after a change of the page, it spends time on every range, also on one that nobody sees. */
  const near = /** @type {Highlight & Set<StaticRange>} */ (new Highlight());
  /** The next frame, if it is asked for. */
  let frame = 0;
  const later = () => {
    frame ||= requestAnimationFrame(() => {
      frame = 0;
      const height = document.documentElement.clientHeight;
      for (const range of near) if (!all.has(range)) near.delete(range);
      /** Whether an element of a line is near the window. Its findings share the answer, as each question costs time. @type {Map<Element, boolean>} */
      const inside = new Map();
      for (const range of /** @type {Set<StaticRange>} */ (/** @type {unknown} */ (all))) {
        const el = /** @type {Element} */ (range.startContainer.parentElement);
        if (!inside.has(el)) {
          const { top, bottom } = el.getBoundingClientRect();
          // As much room as the window has, above and below it, so a quick scroll shows no line without its underline.
          inside.set(el, bottom > -height && top < 2 * height);
        }
        if (!inside.get(el)) near.delete(range);
        else if (!near.has(range)) near.add(range);
      }
    });
  };
  const marks = createMarks({
    doc: document,
    // LT's code names the highlight `lt-issue`. Here it gets our name.
    highlights: /** @type {HighlightRegistry} */ (/** @type {unknown} */ ({
      set(/** @type {string} */ _, /** @type {Highlight} */ highlight) {
        all = highlight;
        CSS.highlights.set(HIGHLIGHT, near);
      },
      delete: () => CSS.highlights.delete(HIGHLIGHT),
    })),
    onRedraw() {
      later();
      refresh('follow');
    },
  });
  const page = document.documentElement;
  const paint = (/** @type {string} */ colour) => page.style.setProperty(COLOUR, colour);
  // A scroll event does not bubble, so this listens in the capture phase.
  document.addEventListener('scroll', later, true);
  window.addEventListener('resize', later);
  const stop = () => {
    document.removeEventListener('scroll', later, true);
    window.removeEventListener('resize', later);
    cancelAnimationFrame(frame);
    page.style.removeProperty(COLOUR);
    marks.stop();
  };
  if (typeof document.body.showPopover !== 'function') return { set: marks.set, paint, stop };
  // LT's code ignores a finger. A tap becomes a resting pointer, but on the page and not on the word, so only our `at` finds the word.
  const onTap = (/** @type {MouseEvent} */ e) => {
    const { target, clientX, clientY } = e;
    if (/** @type {PointerEvent} */ (e).pointerType !== 'touch' || !marks.at(target, clientX, clientY)) return;
    page.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX, clientY, pointerType: 'mouse' }));
  };
  // A finger that goes up leaves the page. For LT's code that would close the card.
  const onLift = (/** @type {PointerEvent} */ e) => {
    if (e.pointerType === 'touch' && e.target === page) e.stopPropagation();
  };
  document.addEventListener('click', onTap, true);
  document.addEventListener('pointerleave', onLift, true);
  /** The side that LT's card leaves free at the point. @type {Side} */
  let free = null;
  /** The side that our open card took, and keeps. @type {Side} */
  let taken = null;
  card = createCard({
    doc: document,
    at(target, x, y) {
      const hit = reason === 'close' ? null : marks.at(target === page ? document.elementFromPoint(x, y) : target, x, y);
      if (!hit) return null;
      const { left, right, top, bottom } = hit.rect;
      if (reason === 'point') {
        const lt = document.querySelector('.lt-card')?.getBoundingClientRect();
        // Two edges at the same place can differ by a part of a pixel.
        free = !lt ? null : lt.top >= bottom - 1 ? 'above' : 'below';
        if (free && (free === 'above' ? top : document.documentElement.clientHeight - bottom) - EDGE < ROOM) return null;
      }
      const side = reason === 'point' ? free : taken;
      const rect = { left, right, top: side === 'below' ? top - FAR : top, bottom: side === 'above' ? bottom + FAR : bottom };
      return { ...hit, rect: /** @type {DOMRect} */ (rect) };
    },
    draw(root, finding) {
      taken = free;
      root.className = 'prose-card';
      renderCard(root, /** @type {Finding} */ (finding), actions);
    },
    clock: { setTimeout: (fn, ms) => setTimeout(fn, ms + LATER_MS), clearTimeout: (id) => clearTimeout(id) },
  });
  // LT's card can open while ours is open. Ours closes, and opens on the other side when the pointer moves again.
  const observer = new MutationObserver((records) => {
    if (records.some((r) => [...r.addedNodes].some((n) => /** @type {Element} */ (n).className === 'lt-card'))) refresh('close');
  });
  observer.observe(document.body, { childList: true });
  return {
    set: marks.set,
    paint,
    stop() {
      document.removeEventListener('click', onTap, true);
      document.removeEventListener('pointerleave', onLift, true);
      observer.disconnect();
      card?.stop();
      stop();
    },
  };
}

export class Plugin extends AppPlugin {
  /** @type {Map<string, Finding[]>} */ findings = new Map();
  /** @type {Map<string, import('./src/checker.js').State>} */ states = new Map();
  /** The notes that a panel showed at the last event. @type {Set<string>} */ shownIds = new Set();
  /** The note that had the focus last. Copy of `activeId` in LT's plugin.js, with its rules in `focus` and `sync`. @type {string | null} */ activeId = null;
  /** The ID of the panel with a note that had the focus last. @type {string | null} */ lastPanel = null;
  /** @type {PluginPanel | null} */ panel = null;
  /** Null in a browser without `CSS.highlights`. The panel then works alone. @type {ReturnType<typeof createUnderlines> | null} */ underlines = null;
  /** The damaged entries that the store reset. @type {Set<keyof Entries>} */ reset = new Set();
  /** The entries that the browser did not save. @type {Set<keyof Entries>} */ unsaved = new Set();
  /** Why Prose turned an own pattern off, by its ID. @type {Map<string, 'hung' | 'unreadable'>} */ stoppedOwn = new Map();
  /** When the last key was pressed, for the writer. */ lastKey = -Infinity;
  /** When each line was edited last, for the writer. The oldest comes first. @type {Map<string, number>} */ edits = new Map();
  /** The changes that revert the last actions, from the oldest to the newest. Each list belongs to one note. @type {Change[][]} */ undoLists = [];
  /** The fixes and reverts that wait or write now. */ acting = 0;
  /** Runs for a moment after a revert. @type {any} */ cooling = null;
  /** The counts of the last action. */ notice = '';
  /** The answer to the last import, until the user leaves the settings. */ imported = '';
  /** @type {string[]} */ handlers = [];
  /** @type {PluginCommandPaletteCommand[]} */ commands = [];
  /** Whether an `open` is creating our panel now. */ opening = false;
  /** @type {string | null} The panel that `open` created and Thymer has not named yet. */ unnamed = null;
  /** Whether the panel still has to get the focus, because the user asked for it. */ entering = false;
  /** @type {import('./src/view.js').Tab} */ tab = 'findings';
  /** Each rule by its ID, for the settings and the list "Turned off". Null until the worker gave it. @type {Map<string, import('./src/worker-client.js').List['rules'][number]> | null} */ rules = null;
  /** Whether the worker was asked for the rules. */ asking = false;
  /** Whether `rules` belong to the present configuration, or the answer that comes will. */ listed = false;
  /** Whether the last request for the rules got no answer. */ listFailed = false;
  /** Whether LT ran at the last look. */ ltActive = false;
  /** The next look. @type {any} */ look = null;
  /** Set by `onUnload`: a late answer then has no effect. */ unloaded = false;

  /** What the panel and the card can do with a finding. @type {import('./src/view.js').CardActions} */
  actions = {
    onFix: (finding, replacement) => { this.fix([{ finding, replacement }]); },
    onIgnore: (finding) => this.ignore(finding),
    onAllowWord: (finding) => this.allowWord(finding),
    onRule: (id, on) => this.setRule(id, on),
  };

  /** What the panel can do with the note that it shows. The object stays the same, so view.js can keep the groups that did not change. @type {import('./src/view.js').Actions} */
  panelActions = {
    ...this.actions,
    onFixAll: (picks) => { this.fix(picks); },
    onRevert: () => { this.revert(); },
    onJump: ({ lineId }) => { this.jump(this.activeId ?? '', lineId); },
    onCheckNow: () => this.askCheck(),
    onGeneral: (change) => this.general(change),
    onLanguage: (choice) => this.chooseLanguage(this.activeId ?? '', choice),
    onGroup: (group, value) => this.setGroup(group, value),
    onTab: (tab) => { this.tab = tab; this.imported = ''; this.render(); },
    onLimit: (name, value) => this.setLimit(name, value),
    onDisallowWord: (word) => { this.save('allowed', (old) => old.filter((w) => w !== word)); this.checker?.filter(); },
    onOwn: (own) => this.saveOwn(own),
    onRemoveOwn: (id) => { this.save('own', (old) => old.filter((o) => o.id !== id)); this.checkNow(); },
    onList: () => { this.listFailed = false; this.render(); },
    onExport: () => this.exportAll(),
    onImport: (text) => this.importAll(text),
    onShowIgnored: (key) => { this.save('dismissed', (old) => old.filter((k) => key !== undefined && k !== key)); this.checker?.filter(); },
  };

  onKey = () => { this.lastKey = Date.now(); };

  onLoad() {
    const store = this.store = createStore(localStorage, this.getWorkspaceGuid(), (name) => this.reset.add(name));
    this.workerUrl = URL.createObjectURL(new Blob([PROSE_WORKER], { type: 'text/javascript' }));
    this.client = createWorkerClient({ start: () => new Worker(/** @type {string} */ (this.workerUrl)), clock: globalThis, onOff: (id, reason) => this.stopOwn(id, reason) });
    this.watchLt();
    this.configure();
    if (globalThis.CSS?.highlights) this.underlines = createUnderlines(this.actions);
    this.paint();
    this.checker = createChecker({
      read: (id) => this.read(id),
      check: this.client.check,
      wake: this.client.wake,
      settings: () => ({ languages: store.get('languages'), ...store.get('general'), allowed: store.get('allowed'), dismissed: store.get('dismissed') }),
      clock: globalThis,
      onFindings: (id, findings) => { this.findings.set(id, findings); this.render(); },
      onState: (id, state) => { this.states.set(id, state); this.render(); },
    });
    this.writer = createWriter({
      line: (change) => this.line(change),
      isOpen: (id) => this.shown().has(id),
      idleFor: (id) => Date.now() - Math.max(this.lastKey, this.edits.get(id) ?? -Infinity),
      clock: globalThis,
    });
    this.ui.registerCustomPanelType(PANEL, (panel) => {
      panel.setTitle('Prose');
      this.panel = panel;
      this.unnamed = null;
      this.render();
    });
    // Thymer keeps our panel open while the plugin starts again, and does not call the function above for it.
    this.panel ??= this.ui.getPanels().find((p) => this.showsUs(p)) ?? null;
    this.commands = /** @type {const} */ ([
      ['Prose: Check this note', () => this.askCheck()],
      ['Prose: Open panel', () => this.enter()],
      ['Prose: Turn checking on or off', () => this.general({ checking: !this.store?.get('general').checking })],
    ]).map(([label, onSelected]) => this.ui.addCommandPaletteCommand({ label, icon: 'check', onSelected }));
    // Edits from another device count too, because the text stays on this device.
    const edited = (/** @type {{ recordGuid: string | null }} */ { recordGuid: id }) => {
      if (id === null) this.touchShown();
      else if (this.shownIds.has(id)) this.checker?.touch(id);
    };
    this.handlers = [
      this.events.on('panel.focused', (ev) => this.focus(ev.panel)),
      this.events.on('panel.navigated', (ev) => { this.sync(); if (ev.panel.isActive()) this.focus(ev.panel); }),
      this.events.on('panel.closed', () => this.sync()),
      this.events.on('reload', () => { this.sync(); this.checker?.refresh(); }),
      ...(/** @type {const} */ (['lineitem.created', 'lineitem.undeleted'])).map((name) => this.events.on(name, edited)),
      this.events.on('lineitem.updated', (ev) => {
        if (ev.lineItemGuid) {
          const now = Date.now();
          this.edits.delete(ev.lineItemGuid);
          this.edits.set(ev.lineItemGuid, now);
          for (const [id, at] of this.edits) {
            if (now - at < IDLE_MS) break;
            this.edits.delete(id);
          }
          const segments = ev.getSegments();
          if (segments) this.writer?.edited(ev.lineItemGuid, segments);
        }
        edited(ev);
      }),
      this.events.on('lineitem.deleted', edited),
      this.events.on('record.updated', (ev) => {
        if (!ev.trashed || !ev.recordGuid) return edited(ev);
        this.drop(ev.recordGuid);
        this.render();
      }),
      // The event names only the new place.
      this.events.on('lineitem.moved', () => this.touchShown()),
      this.events.on('record.moved', () => this.touchShown()),
    ];
    // In the capture phase, so the editor cannot stop the event. Nothing in the event is read.
    for (const type of TYPING) window.addEventListener(type, this.onKey, true);
    this.focus(this.ui.getActivePanel());
    this.sync();
    this.lookForUpdate();
  }

  onUnload() {
    this.unloaded = true;
    for (const type of TYPING) window.removeEventListener(type, this.onKey, true);
    this.writer?.stop();
    clearTimeout(this.cooling);
    clearTimeout(this.look);
    for (const id of this.handlers) this.events.off(id);
    for (const command of this.commands) command.remove();
    this.checker?.stop();
    this.client?.stop();
    this.underlines?.stop();
    // An element keeps its shadow root for ever, so the next start takes it again. Only its content goes.
    this.panel?.getElement()?.querySelector(':scope > .prose-host')?.shadowRoot?.replaceChildren();
    URL.revokeObjectURL(/** @type {string} */ (this.workerUrl));
  }

  /** Says that a newer version exists. This is the only request of Prose. */
  async lookForUpdate() {
    if (!this.store?.get('general').updateNotice) return;
    // The address of a page can hold the ID of a note, so the request does not name it.
    let version;
    try {
      const answer = await fetch(NEWEST, { referrerPolicy: 'no-referrer' });
      if (answer.ok) ({ version } = await answer.json());
    } catch {
      // Without a network, the next start asks again.
    }
    if (isNewer(version, PROSE_VERSION)) this.toast(`Version ${version} of Prose exists. You have ${PROSE_VERSION}. "Plugins → Check for updates" in Thymer installs it.`);
  }

  /** Looks now and again whether LT runs: it has this highlight from its start to its stop. */
  watchLt() {
    // In such a browser, LT has no highlight either.
    if (!globalThis.CSS?.highlights) return;
    const before = this.ltOff();
    this.ltActive = CSS.highlights.has('lt-issue');
    // At the start of Prose there is no checker, and `onLoad` calls `configure` itself.
    if (this.checker && this.ltOff() !== before) this.checkNow();
    this.look = setTimeout(() => this.watchLt(), LOOK_MS);
  }

  /** Whether the rules that LT also reports are off. */
  ltOff() {
    const { languageTool } = this.store?.get('general') ?? {};
    return languageTool === 'off' || (languageTool === 'auto' && this.ltActive);
  }

  /** Gives the worker its settings. This ends it, and the next request starts a new one. */
  configure() {
    const { state = {}, limits } = this.store?.get('rules') ?? {};
    this.client?.configure({ rules: PROSE_RULES, groups: PROSE_GROUPS, state, limits, own: this.store?.get('own') ?? [], ltOff: this.ltOff() });
    this.listed = false;
    this.listFailed = false;
    if (this.tab === 'settings') this.askRules();
  }

  /** The user asks for a check. */
  askCheck() {
    if (this.store?.get('general').checking) this.checkNow();
    else this.toast('Checking is off in this browser.');
  }

  /** Checks all lines of all open notes, because one worker serves them all. */
  checkNow() {
    this.configure();
    this.checker?.refresh();
  }

  /** Changes an entry of the settings. The panel says if the browser does not save it. @template {keyof Entries} K @param {K} name @param {(old: Entries[K]) => Entries[K]} change */
  save(name, change) {
    if (this.store?.set(name, change)) this.unsaved.delete(name);
    else this.unsaved.add(name);
    // Without an open note, no check follows that would draw them.
    if (this.tab === 'settings') this.render();
  }

  /** Gives the underlines the colour of the settings. */
  paint() {
    if (this.store) this.underlines?.paint(this.store.get('general').underline);
  }

  /** Saves a general setting. @param {Partial<Entries['general']>} change */
  general(change) {
    this.save('general', (old) => ({ ...old, ...change }));
    if ('underline' in change) this.paint();
    if ('undecided' in change) this.checker?.refresh();
    if ('checking' in change) this.toast(`Checking is ${change.checking ? 'on' : 'off'} in this browser.`);
    if ('checking' in change || 'languageTool' in change) this.checkNow();
  }

  /** Saves the language of a note. "auto" removes it. @param {string} noteId @param {import('./src/view.js').Choice} choice */
  chooseLanguage(noteId, choice) {
    this.save('languages', ({ [noteId]: _, ...others }) => (choice === 'auto' ? others : { ...others, [noteId]: choice }));
    this.checker?.refresh();
  }

  /** Hides the same text of the rule in the line of the finding. @param {Finding} finding */
  ignore(finding) {
    const key = dismissalKey(finding);
    this.save('dismissed', (old) => [...old.filter((k) => k !== key), key]);
    this.checker?.filter();
  }

  /** Hides each finding on the text of this one. @param {Finding} finding */
  allowWord({ matchedText }) {
    this.save('allowed', (old) => [...old.filter((word) => word !== matchedText), matchedText]);
    this.checker?.filter();
  }

  /** Adds an own pattern, or changes the one with its ID. A new one never gets the ID of a deleted one, because the ignored findings hold it. @param {import('./src/own.js').Own} own */
  saveOwn(own) {
    this.stoppedOwn.delete(own.id);
    const id = `own.${Math.random().toString(36).slice(2, 10).padEnd(8, '0')}`;
    this.save('own', (old) => (old.some((o) => o.id === own.id) ? old.map((o) => (o.id === own.id ? own : o)) : [...old, { ...own, id }]));
    this.checkNow();
  }

  /** Downloads a file with all settings. */
  exportAll() {
    const url = URL.createObjectURL(new Blob([this.store?.exportAll() ?? ''], { type: 'application/json' }));
    Object.assign(document.createElement('a'), { href: url, download: 'prose-settings.json' }).click();
    // The browser can still read it for a moment after the click.
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    // The store can find a damaged entry.
    this.render();
  }

  /** Replaces all settings with those of a file, or none of them. @param {string} text */
  importAll(text) {
    if (this.unloaded || !this.store) return;
    const result = this.store.importAll(text);
    // Also after an error: the browser can keep a part of the file.
    this.paint();
    if ('ok' in result) {
      this.imported = 'Prose imported all settings.';
      for (const old of [this.reset, this.unsaved, this.stoppedOwn]) old.clear();
      this.checkNow();
    } else {
      const { name, left, text: reason } = result.error;
      if (left) this.checkNow();
      this.imported = left ? `Prose imported only a part. This browser did not put back ${left.map((n) => SETTINGS[n]).join(', ')}.` : `Prose imported nothing${name ? `. In ${SETTINGS[name]}` : ''}: ${reason}`;
    }
    this.render();
  }

  /** @param {string} id @param {boolean} on */
  setOwn(id, on) {
    this.save('own', (old) => old.map((o) => (o.id === id ? { ...o, off: !on } : o)));
  }

  /** The worker client left this pattern out, so no check starts again. @param {string} id @param {'hung' | 'unreadable'} reason */
  stopOwn(id, reason) {
    this.stoppedOwn.set(id, reason);
    this.setOwn(id, false);
    this.render();
  }

  /** @param {string} id @param {boolean} on */
  setRule(id, on) {
    if (id.startsWith('own.')) {
      this.stoppedOwn.delete(id);
      this.setOwn(id, on);
    } else this.save('rules', ({ state, ...more }) => ({ ...more, state: { ...state, [id]: on } }));
    this.checkNow();
  }

  /** @param {string} id @param {import('./src/view.js').GroupState} value */
  setGroup(id, value) {
    this.save('rules', ({ state: { [id]: _, ...others }, ...more }) => ({ ...more, state: value === 'recommended' ? others : { ...others, [id]: value === 'all' } }));
    this.checkNow();
  }

  /** @param {string} name of a limit in src/limits.js @param {number | string[]} value */
  setLimit(name, value) {
    this.save('rules', ({ limits, ...more }) => ({ ...more, limits: { ...limits, [name]: value } }));
    this.checkNow();
  }

  /** The list "Turned off": groups first. It shows the ID of a rule until the worker gave the titles. @param {Record<string, boolean>} state @returns {import('./src/view.js').Off[]} */
  turnedOff(state) {
    const off = Object.keys(state).filter((id) => !state[id]);
    const isGroup = (/** @type {string} */ id) => Object.hasOwn(PROSE_GROUPS, id);
    return [
      ...off.filter(isGroup).map((id) => ({ id, title: PROSE_GROUPS[id], group: true })),
      ...off.filter((id) => !isGroup(id)).map((id) => {
        const rule = this.rules?.get(id);
        return { id, title: rule ? `${PROSE_GROUPS[rule.group]}: ${rule.title}` : id, group: false, groupOff: rule && state[rule.group] === false };
      }),
      ...(this.store?.get('own') ?? []).filter((o) => o.off).map(({ id, text }) => ({ id, title: `${PROSE_GROUPS.own}: "${text}"`, group: false, groupOff: state.own === false })),
    ];
  }

  /** Gets the rules for the present configuration. If the worker does not answer, only the user or a changed setting asks again. */
  async askRules() {
    if (this.asking || this.listed || this.listFailed) return;
    this.asking = true;
    /** @type {import('./src/worker-client.js').List | null} */
    let answer;
    // A changed setting ends the request.
    do {
      this.listed = true;
      answer = await this.client?.check({ list: true });
    } while (!this.listed);
    this.asking = false;
    this.listed = Boolean(answer);
    this.listFailed = !answer;
    if (answer) this.rules = new Map(answer.rules.map((rule) => [rule.id, rule]));
    this.render();
  }

  /** @param {string} message */
  toast(message) {
    if (!this.unloaded) this.ui.addToaster({ title: 'Prose', message, dismissible: true, autoDestroyTime: 5000 });
  }

  /** The notes that panels show now. */
  shown() {
    return new Set(this.ui.getPanels().flatMap((p) => p.getActiveRecord()?.guid ?? []));
  }

  touchShown() {
    for (const id of this.shownIds) this.checker?.touch(id);
  }

  /** Stops the check of the note and forgets its findings. @param {string} id */
  drop(id) {
    this.checker?.drop(id);
    this.findings.delete(id);
    this.states.delete(id);
  }

  /** Forgets the notes that no panel shows any more, and checks the newly shown ones. */
  sync() {
    const now = this.shown();
    for (const id of this.shownIds) if (!now.has(id)) this.drop(id);
    for (const id of now) if (!this.shownIds.has(id)) this.checker?.touch(id);
    this.shownIds = now;
    // Our own panel can have the focus. Then the first note that a panel shows counts.
    if (!this.activeId || !now.has(this.activeId)) this.activeId = [...now][0] ?? null;
    this.render();
  }

  /** @param {PluginPanel | null} panel */
  focus(panel) {
    const id = panel?.getActiveRecord()?.guid;
    if (!id) return;
    this.activeId = id;
    this.lastPanel = panel.getId();
    this.render();
  }

  /**
   * Copy of `read` in LT's plugin.js. Gives null if checking is off or no panel shows the note.
   * @param {string} noteId @returns {Promise<import('./src/checker.js').NoteInput | null>}
   */
  async read(noteId) {
    if (!this.store?.get('general').checking || !this.shown().has(noteId)) return null;
    const record = this.data.getRecord(noteId);
    if (!record) throw new Error('no note');
    // getLineItems also returns the lines of embedded notes. They belong to other notes.
    const items = (await sdk(record.getLineItems(false))).filter((i) => i.record.guid === noteId);
    // It gives all lines of one depth before the next, and the lines of a section stand under its heading.
    const ids = new Set(items.map((i) => i.guid));
    /** The lines under each line, and under null those of the note itself. @type {Map<string | null, typeof items>} */
    const under = new Map();
    for (const item of items) {
      const parent = item.parent_guid !== null && ids.has(item.parent_guid) ? item.parent_guid : null;
      const lines = under.get(parent);
      if (lines) lines.push(item);
      else under.set(parent, [item]);
    }
    /** @param {string | null} parent @param {number} depth @returns {import('./src/checker.js').NoteInput['lines']} */
    const linesUnder = (parent, depth) => (under.get(parent) ?? []).flatMap((i) => [{
      id: i.guid, parentId: i.parent_guid, type: i.type, blockStyle: i.type === 'block' ? i.getBlockStyle() : null, segments: i.segments,
      level: i.type === 'heading' ? i.getHeadingSize() : 0, depth,
    }, ...linesUnder(i.guid, depth + 1)]);
    return {
      recordId: noteId,
      title: record.getName(),
      titleEditable: false,
      lines: linesUnder(null, 0),
    };
  }

  /**
   * The line of a change, for the writer. Copy of the reading and the write in `writeFix` in LT's plugin.js, with their time limit.
   * @param {Change} change
   */
  async line({ noteId, lineId }) {
    const item = await within(this.data.getLineItem(lineId))
      ?? await within((this.data.getRecord(noteId)?.getLineItems(false) ?? Promise.resolve([])).then((lines) => lines.find((l) => l.guid === lineId)));
    if (item === 'timeout') return item;
    // A line can move into another note, and an embedded line belongs to one.
    if (item?.record.guid !== noteId) return null;
    return {
      segments: item.segments,
      // The segments are those of Thymer, with some texts changed.
      write: (/** @type {import('./src/writer.js').Segments} */ segments) => within(item.setSegments(/** @type {PluginLineItemSegment[]} */ (segments))),
    };
  }

  /** One action, also for many findings: one click reverts it. @param {import('./src/checker.js').BulkPick[]} picks */
  fix(picks) {
    const { changes, skipped } = /** @type {NonNullable<typeof this.checker>} */ (this.checker).plan(picks);
    return this.act('applied', changes, skipped, ({ undo }) => {
      if (undo.length) this.undoLists = [...this.undoLists, undo].slice(-KEPT);
    });
  }

  /** The list that a revert takes: the newest one of an open note. While an action waits there is none, so a click never reverts an older action. */
  newest() {
    if (this.acting || this.cooling !== null) return undefined;
    const shown = this.shown();
    return [...this.undoLists].reverse().find(([change]) => shown.has(change.noteId));
  }

  async revert() {
    const list = this.newest();
    if (!list) return;
    await this.act('reverted', list, 0, ({ kept, lost }) => {
      // An edit that the revert replaced comes on the list too.
      const next = [...kept, ...lost];
      this.undoLists.splice(this.undoLists.indexOf(list), 1, ...(next.length ? [next] : []));
      this.cooling = setTimeout(() => { this.cooling = null; this.render(); }, DOUBLE_CLICK_MS);
    });
  }

  /** Writes the changes, and says how many findings got them. @param {'applied' | 'reverted'} what @param {Change[]} changes @param {number} skipped @param {(result: import('./src/writer.js').Result) => void} keep */
  async act(what, changes, skipped, keep) {
    this.acting++;
    this.notice = '';
    try {
      this.render();
      const result = await /** @type {NonNullable<typeof this.writer>} */ (this.writer).apply(changes);
      if (this.unloaded) return;
      keep(result);
      skipped += result.skipped;
      const lost = result.lost.length;
      this.notice = [
        ...(lost ? [`${lost} edit${lost === 1 ? '' : 's'} came at the same moment and ${lost === 1 ? 'was' : 'were'} replaced. "Revert last change" brings ${lost === 1 ? 'it' : 'them'} back.`] : []),
        `${result.applied} fix${result.applied === 1 ? '' : 'es'} ${what}, ${skipped} skipped.`,
        ...(result.unknown ? [`${result.unknown} may not have ${what === 'applied' ? 'applied' : 'been reverted'}.`] : []),
        ...(skipped ? ['A fix is skipped if the text changed, if no safe fix exists, or if Thymer does not answer.'] : []),
        ...(what === 'applied' && result.undo.length ? ['Ctrl+Z does not undo it reliably. Use "Revert last change".'] : []),
      ].join(' ');
      if (lost || !this.panelOpen()) this.toast(this.notice);
      for (const id of new Set(changes.map((c) => c.noteId))) if (this.shownIds.has(id)) this.checker?.touch(id, { now: true });
    } finally {
      // Also after an error, or "Revert last change" would stay off until the reload.
      this.acting--;
      this.render();
    }
  }

  /** Whether the panel shows our type. A test copy of this plugin has the same type, but another ID. @param {PluginPanel} panel */
  showsUs(panel) {
    return Boolean(panel.getNavigation()?.subId?.endsWith(`-${this.getGuid()}-${PANEL}`));
  }

  /** Whether the element of our panel still shows it: a note can open in the same place. Copy of `panelOpen` in LT's plugin.js. */
  panelOpen() {
    const id = this.panel?.getId();
    return Boolean(id) && this.ui.getPanels().some((p) => p.getId() === id && this.showsUs(p));
  }

  /** Copy of `open` in LT's plugin.js. */
  async open() {
    if (this.opening || this.panelOpen() || this.ui.getPanels().some((p) => p.getId() === this.unnamed)) return;
    this.opening = true;
    try {
      const panel = await this.ui.createPanel({ afterPanel: this.ui.getActivePanel() ?? undefined });
      // A panel created across an unload is closed again.
      if (this.unloaded) return void (panel && this.ui.closePanel(panel));
      this.unnamed = panel?.getId() ?? null;
      panel?.navigateToCustomType(PANEL);
      if (panel?.getElement()) return;
      if (panel) this.ui.closePanel(panel);
      throw new Error('no panel');
    } catch {
      this.entering = false;
      this.toast('Cannot open the panel.');
    } finally {
      this.opening = false;
    }
  }

  /** Opens the panel and puts the focus into it. This is the way into the panel with the keyboard. */
  async enter() {
    this.entering = true;
    await this.open();
    // Thymer can show a new panel only after this. Then the redraw of that panel takes the focus.
    if (this.panelOpen()) this.takeFocus();
  }

  /** Puts the focus on the first button of the panel that works. */
  takeFocus() {
    // The command palette gives the focus back to the note when it closes.
    setTimeout(() => {
      const element = !this.unloaded && this.panelOpen() && this.panel?.getElement();
      const button = [...(element && element.querySelector(':scope > .prose-host')?.shadowRoot?.querySelectorAll('button')) || []].find((b) => !b.disabled);
      if (!this.entering || !element || !button) return;
      this.entering = false;
      // The editor of Thymer takes the focus back, unless it goes to a text field. From there it can go on.
      const field = element.ownerDocument.createElement('input');
      element.append(field);
      field.focus();
      button.focus();
      field.remove();
    }, 0);
  }

  /** Copy of `jump` in LT's plugin.js. Shows a line, or the title, in a panel that shows its note, at best the one that had the focus last. @param {string} noteId @param {string | null} lineId */
  async jump(noteId, lineId) {
    const panels = this.ui.getPanels().filter((p) => p.getId() !== this.panel?.getId() && p.getActiveRecord()?.guid === noteId);
    const panel = panels.find((p) => p.getId() === this.lastPanel) ?? panels[0];
    if (!panel) return this.toast('Open the note first.');
    try {
      // For the title, the first line of the note: navigateTo scrolls only to a line, and the title stands above it.
      const itemGuid = lineId ?? (await sdk(this.data.getRecord(noteId)?.getLineItems(false) ?? Promise.resolve([]))).find((l) => l.record.guid === noteId)?.guid;
      if (this.unloaded) return;
      const found = await panel.navigateTo({ type: 'edit_panel', rootId: noteId, subId: null, workspaceGuid: this.getWorkspaceGuid(), itemGuid, highlight: true });
      if (found === false) this.toast('Cannot show the line.');
    } catch {
      this.toast('Cannot show the line.');
    }
  }

  /** The element that view.js draws in. A shadow root on Thymer's own element would hide a note that opens there. @param {HTMLElement} element */
  root(element) {
    const doc = element.ownerDocument;
    let host = /** @type {HTMLElement | null} */ (element.querySelector(':scope > .prose-host'));
    if (!host) {
      host = doc.createElement('div');
      host.className = 'prose-host';
      element.append(host);
    }
    const shadow = host.shadowRoot ?? host.attachShadow({ mode: 'open' });
    if (!shadow.children.length) {
      const [style, root] = [doc.createElement('style'), doc.createElement('div')];
      style.textContent = PROSE_PANEL_CSS;
      root.className = 'prose-panel';
      // Thymer would run its shortcuts while the user types here: Ctrl+K opens its window and takes the focus.
      const stop = (/** @type {KeyboardEvent} */ event) => {
        if (!/^(?:INPUT|SELECT)$/.test(/** @type {Element} */ (event.target).tagName)) return;
        event.stopPropagation();
        // The browser has one undo list for the page. After the field it goes on in the note, and the next letters land there.
        if ((event.ctrlKey || event.metaKey) && /^[zy]$/i.test(event.key)) event.preventDefault();
      };
      for (const type of /** @type {const} */ (['keydown', 'keypress', 'keyup'])) root.addEventListener(type, stop);
      shadow.append(style, root);
    }
    return /** @type {HTMLElement} */ (shadow.children[1]);
  }

  /** Underlines the findings of each shown note. Copy of `underline` in LT's plugin.js. */
  underline() {
    /** @type {Map<Element, Finding[]>} */
    const now = new Map();
    for (const p of this.ui.getPanels()) {
      const id = p.getActiveRecord()?.guid;
      const element = id && p.getElement();
      if (id && element) now.set(element, this.findings.get(id) ?? []);
    }
    this.underlines?.set(now);
  }

  /** What happened to the settings. */
  notices() {
    return [
      ...[...this.reset].map((name) => `Prose could not read ${name === 'own' ? 'all of ' : ''}${SETTINGS[name]}, ${name === 'own' ? 'so it removed the damaged ones' : 'so it reset them'}.`),
      ...[...this.unsaved].map((name) => `This browser did not save ${SETTINGS[name]}. Your last change holds until the reload.`),
      ...(this.store?.get('own') ?? []).filter((o) => o.off && this.stoppedOwn.has(o.id)).map(({ id, text }) => (this.stoppedOwn.get(id) === 'hung'
        ? `Your expression "${text}" took too long, so Prose turned it off. Edit it in the settings, or turn it on again.`
        : `Prose cannot use your pattern "${text}", so it turned it off. Edit it in the settings.`)),
    ];
  }

  /** Draws the second tab. @param {HTMLElement} root */
  renderSettings(root) {
    const store = /** @type {NonNullable<typeof this.store>} */ (this.store);
    this.askRules();
    // The store can find a damaged entry, so it is read before the notices.
    const [{ state, limits }, general, own, allowed, dismissed] = [store.get('rules'), store.get('general'), store.get('own'), store.get('allowed'), store.get('dismissed')];
    const values = { ...FIRST, ...limits };
    const rules = this.rules && [...this.rules.values()];
    renderSettings(root, {
      notices: this.notices(),
      failed: this.listFailed,
      groups: rules && Object.entries(PROSE_GROUPS).filter(([id]) => id !== 'own').map(([id, title]) => ({ id, title, state: groupState(state[id]), rules: rules.filter((r) => r.group === id) })),
      limits: Object.entries(LIMITS).map(([name, { label }]) => ({ name, label, value: values[/** @type {keyof typeof LIMITS} */ (name)] })),
      general,
      own,
      ownState: groupState(state.own),
      allowed,
      dismissed,
      imported: this.imported,
      notice: this.notice,
      waiting: this.acting > 0,
    }, this.panelActions);
  }

  render() {
    if (this.unloaded) return;
    this.underline();
    const element = this.panelOpen() ? this.panel?.getElement() : null;
    if (!element) return;
    if (this.entering) this.takeFocus();
    if (this.tab === 'settings') return this.renderSettings(this.root(element));
    const id = this.activeId ?? '';
    // The store can find a damaged entry, so it is read before the notices.
    const { state = {} } = this.store?.get('rules') ?? {};
    const languageChoice = this.store?.get('languages')[id] ?? 'auto';
    /** @type {Map<string, import('./src/view.js').Group>} */
    const groups = new Map();
    for (const finding of this.findings.get(id) ?? []) {
      const group = groups.get(finding.categoryId) ?? { id: finding.categoryId, title: finding.categoryName, state: groupState(state[finding.categoryId]), findings: [] };
      group.findings.push(finding);
      groups.set(group.id, group);
    }
    const undoId = this.newest()?.[0].noteId;
    const off = this.turnedOff(state);
    const shown = this.states.get(id);
    // The findings come first, so a check that runs does not wait for the titles.
    if (!this.rules && off.some((o) => !o.group) && shown && shown.kind !== 'checking') this.askRules();
    renderPanel(this.root(element), {
      title: this.data.getRecord(id)?.getName() ?? '',
      state: shown,
      languageChoice,
      notices: this.notices(),
      notice: this.notice,
      waiting: this.acting > 0,
      undoTitle: undoId ? this.data.getRecord(undoId)?.getName() ?? '' : null,
      groups: [...groups.values()].sort((a, b) => b.findings.length - a.findings.length),
      off,
      ltOff: this.ltActive && this.store?.get('general').languageTool === 'auto',
    }, this.panelActions);
  }
}
