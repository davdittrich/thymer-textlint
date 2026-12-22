// @ts-check
// The only module that calls Thymer. It never writes to a note.
import { createChecker } from './src/checker.js';
import { createWorkerClient } from './src/worker-client.js';
import { renderPanel } from './src/view.js';

const PANEL = 'prose-panel';

/** @typedef {import('./src/checker.js').Finding} Finding */

export class Plugin extends AppPlugin {
  /** @type {Map<string, Finding[]>} */ findings = new Map();
  /** @type {Map<string, import('./src/checker.js').State>} */ states = new Map();
  /** The notes that a panel showed at the last event. @type {Set<string>} */ shownIds = new Set();
  /** The note that had the focus last. @type {string | null} */ activeId = null;
  /** @type {PluginPanel | null} */ panel = null;
  /** @type {string[]} */ handlers = [];

  onLoad() {
    this.workerUrl = URL.createObjectURL(new Blob([PROSE_WORKER], { type: 'text/javascript' }));
    this.client = createWorkerClient({ start: () => new Worker(/** @type {string} */ (this.workerUrl)), config: { rules: PROSE_RULES, groups: PROSE_GROUPS }, clock: globalThis });
    this.checker = createChecker({
      read: (id) => this.read(id),
      check: this.client.check,
      clock: globalThis,
      onFindings: (id, findings) => { this.findings.set(id, findings); },
      onState: (id, state) => { this.states.set(id, state); this.render(); },
    });
    this.ui.registerCustomPanelType(PANEL, (panel) => {
      panel.setTitle('Prose');
      this.panel = panel;
      this.render();
    });
    this.handlers = [
      this.events.on('panel.focused', (ev) => this.focus(ev.panel)),
      this.events.on('panel.navigated', (ev) => { this.sync(); if (ev.panel.isActive()) this.focus(ev.panel); }),
      this.events.on('panel.closed', () => this.sync()),
      this.events.on('reload', () => { this.sync(); for (const id of this.shownIds) this.checker?.touch(id); }),
    ];
    this.focus(this.ui.getActivePanel());
    this.sync();
  }

  onUnload() {
    for (const id of this.handlers) this.events.off(id);
    this.checker?.stop();
    this.client?.stop();
    URL.revokeObjectURL(/** @type {string} */ (this.workerUrl));
  }

  /** The notes that panels show now. */
  shown() {
    return new Set(this.ui.getPanels().flatMap((p) => p.getActiveRecord()?.guid ?? []));
  }

  /** Forgets the notes that no panel shows any more, and checks the newly shown ones. */
  sync() {
    const now = this.shown();
    for (const id of this.shownIds) {
      if (now.has(id)) continue;
      this.checker?.drop(id);
      this.findings.delete(id);
      this.states.delete(id);
    }
    for (const id of now) if (!this.shownIds.has(id)) this.checker?.touch(id);
    this.shownIds = now;
    if (this.activeId && !now.has(this.activeId)) this.activeId = null;
    this.render();
  }

  /** @param {PluginPanel | null} panel */
  focus(panel) {
    const id = panel?.getActiveRecord()?.guid;
    if (!id) return;
    this.activeId = id;
    this.render();
  }

  /**
   * Copy of `read` in LT's plugin.js.
   * @param {string} noteId @returns {Promise<import('thymer-languagetool/src/text.js').NoteInput | null>}
   */
  async read(noteId) {
    const record = this.shown().has(noteId) ? this.data.getRecord(noteId) : null;
    if (!record) return null;
    const items = await record.getLineItems(false);
    return {
      recordId: noteId,
      title: record.getName(),
      titleEditable: false,
      // getLineItems also returns the lines of embedded notes. They belong to other notes.
      lines: items.filter((i) => i.record.guid === noteId).map((i) => ({
        id: i.guid, parentId: i.parent_guid, type: i.type, blockStyle: i.type === 'block' ? i.getBlockStyle() : null, segments: i.segments,
      })),
    };
  }

  /** Whether the element of our panel still shows it: a note can open in the same place. Copy of `panelOpen` in LT's plugin.js. */
  panelOpen() {
    const id = this.panel?.getId();
    return Boolean(id) && this.ui.getPanels().some((p) => p.getId() === id && p.getNavigation()?.subId?.endsWith(`-${PANEL}`));
  }

  /** shortcut: two calls at once open two panels, and a failed call says nothing. ttl-zjn.6 adds the command that calls it. */
  async open() {
    if (this.panelOpen()) return;
    const panel = await this.ui.createPanel({ afterPanel: this.ui.getActivePanel() ?? undefined });
    panel?.navigateToCustomType(PANEL);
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
      shadow.append(style, root);
    }
    return /** @type {HTMLElement} */ (shadow.children[1]);
  }

  render() {
    const element = this.panelOpen() ? this.panel?.getElement() : null;
    if (!element) return;
    const id = this.activeId ?? '';
    /** @type {Map<string, import('./src/view.js').Group>} */
    const groups = new Map();
    for (const finding of this.findings.get(id) ?? []) {
      const group = groups.get(finding.categoryId) ?? { id: finding.categoryId, title: finding.categoryName, findings: [] };
      group.findings.push(finding);
      groups.set(group.id, group);
    }
    renderPanel(this.root(element), {
      title: this.data.getRecord(id)?.getName() ?? '',
      state: this.states.get(id),
      groups: [...groups.values()].sort((a, b) => b.findings.length - a.findings.length),
    });
  }
}
