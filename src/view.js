// @ts-check
// Draws the panel from its arguments alone. Each text of a note or a source goes in through textContent, never as HTML.
import { TITLE } from 'thymer-languagetool/src/text.js';
import { hasFix, isWhole, MAX_LENGTH } from './checker.js';
import { isLimit, isList, isShare } from './limits.js';
import { refusal } from './own.js';
import { LT_CHOICES } from './store.js';

const LANGUAGES = { en: 'English', de: 'German' };
/** The setting for the rules that LanguageTool also reports. */
const LT_LABEL = 'Rules that LanguageTool also reports';
/** A list shows so many findings or rules, and so many more after each click. A long list blocks the page. */
const STEP = 100;
/** No export has so many bytes, because a browser stores less than that. */
const MAX_FILE = 2e7;
/** The labels of the form for an own pattern, in the order of `ownForm`. */
const OWN_FIELDS = ['Kind of pattern', 'Phrase or expression', 'Replacement', 'Message', 'Language of the pattern'];
/** What the form shows for a pattern, or for a new one. @param {import('./own.js').Own} [own] */
const ownForm = (own) => [own?.regex ? 'regex' : 'phrase', own?.text ?? '', own?.fix ?? '', own?.message ?? '', own?.language ?? 'any'];

/** @typedef {'auto' | 'en' | 'de'} Choice */
/** all: each rule of the group. recommended: each one as delivered. @typedef {'off' | 'recommended' | 'all'} GroupState */
/** @typedef {{ id: string, title: string, state: GroupState, findings: import('./checker.js').Finding[] }} Group */
/** on: the worker uses it. ltOff: it is off because LanguageTool also reports it. @typedef {{ id: string, title: string, on: boolean, ltOff?: boolean }} Rule */
/** @typedef {{ id: string, title: string, state: GroupState, rules: Rule[] }} RuleGroup */
/** An entry of the list "Turned off". group: it is a group. groupOff: the group of the rule is off too. @typedef {{ id: string, title: string, group: boolean, groupOff?: boolean }} Off */
/**
 * onJump: `lineId` null means the title. onShowIgnored: without a key, all come back. onList: asks for the rules again. onOwn: adds the pattern, or changes the one with its ID.
 * @typedef {{ onJump(place: { lineId: string | null }): void, onCheckNow(): void, onGeneral(change: Partial<import('./store.js').Entries['general']>): void,
 *   onLanguage(choice: Choice): void, onFix(finding: import('./checker.js').Finding, replacement: string): void,
 *   onFixAll(picks: import('./checker.js').BulkPick[]): void, onRevert(): void,
 *   onIgnore(finding: import('./checker.js').Finding): void, onAllowWord(finding: import('./checker.js').Finding): void,
 *   onRule(id: string, on: boolean): void, onGroup(id: string, state: GroupState): void,
 *   onTab(tab: Tab): void, onLimit(name: string, value: number | string[]): void, onDisallowWord(word: string): void, onShowIgnored(key?: string): void,
 *   onList(): void, onOwn(own: import('./own.js').Own): void, onRemoveOwn(id: string): void, onExport(): void, onImport(text: string): void }} Actions
 */
/** @typedef {'findings' | 'settings'} Tab */
/** @typedef {Pick<Actions, 'onFix' | 'onIgnore' | 'onAllowWord' | 'onRule'>} CardActions */

/** What each control belongs to, so a redraw finds the control that had the focus. @type {WeakMap<Element, unknown>} */
const owners = new WeakMap();
/** The buttons that change a note. A redraw never puts the focus on another one of them, because the next press of a key would change a text that nobody chose. @type {WeakSet<Element>} */
const writers = new WeakSet();
/** The button that a key pressed last, or the control that got its focus in a redraw, and when, in ms. @type {{ node: Element | null, at: number }} */
const pressed = { node: null, at: -Infinity };
/** A second press within this time belongs to the first one, as for a double-click. */
const DOUBLE_PRESS_MS = 500;
/** The findings whose further actions are open, and the panels whose list "Turned off" is open. A redraw keeps them open. @type {WeakSet<object>} */
const opened = new WeakSet();
/** How many findings of a group of a note each panel shows, if the user asked for more. @type {WeakMap<HTMLElement, Map<string, number>>} */
const lengths = new WeakMap();
/** The groups that each panel shows, and their elements. @type {WeakMap<HTMLElement, Map<string, { group: Group, actions: Actions, node: HTMLElement }>>} */
const drawn = new WeakMap();

/** The element of each finding that each panel drew, with its button to the line and its button for the rule. @type {WeakMap<HTMLElement, WeakMap<import('./checker.js').Finding, { actions: Actions, node: HTMLElement, go: HTMLElement, all?: HTMLElement }>>} */
const cards = new WeakMap();

/** A number for each finding: `keep` compares text, but a button acts on the object. @type {WeakMap<object, number>} */
const serials = new WeakMap();
let serialCount = 0;
/** @param {object[]} objects */
const serial = (objects) => objects.map((o) => serials.get(o) ?? (serials.set(o, ++serialCount), serialCount));

/** The parts that the last call for each panel drew, with the data that they show. @type {WeakMap<HTMLElement, Map<string, { data: string, actions: Actions, nodes: HTMLElement[] }>>} */
const parts = new WeakMap();

/**
 * What the settings of each panel keep between two calls. fields: each input with its label and its last value from the store. open: the groups whose rules show. sizes: how many rules a list shows, if the user asked for more.
 * editing: the ID of the own pattern in the form, or '' for a new one. refused: why the form did not save it, or ''.
 * @type {WeakMap<HTMLElement, { fields: Map<string, { label: HTMLElement, input: HTMLInputElement | HTMLSelectElement, saved: string }>,
 *   open: Set<string>, sizes: Map<string, number>, editing: string, refused: string, model: SettingsModel }>}
 */
const tabs = new WeakMap();

/** @param {Document} doc @param {string} tag @param {string} [text] @param {HTMLElement[]} [children] */
function el(doc, tag, text = '', children = []) {
  const node = doc.createElement(tag);
  node.textContent = text;
  node.append(...children);
  return node;
}

/** @param {Document} doc @param {string} label @param {unknown} owner @param {() => void} onClick */
function button(doc, label, owner, onClick) {
  const node = /** @type {HTMLButtonElement} */ (el(doc, 'button', label));
  // A redraw can put another button under the pointer or the focus before the second click of a double-click. A key gives the detail 0 for each press.
  node.addEventListener('click', ({ detail, timeStamp }) => {
    const second = detail === 0 && pressed.node === node && timeStamp - pressed.at < DOUBLE_PRESS_MS;
    if (detail === 0) Object.assign(pressed, { node, at: timeStamp });
    if (detail < 2 && !second) onClick();
  });
  // After another key, a press is a new one: "Add", a correction in the form, and "Add" again.
  node.addEventListener('keydown', ({ key }) => { if (key !== 'Enter' && key !== ' ') pressed.node = null; });
  owners.set(node, owner);
  return node;
}

/** A button that changes a note. @type {typeof button} */
function writing(...args) {
  const node = button(...args);
  writers.add(node);
  return node;
}

/** A button for each replacement. @param {Document} doc @param {import('./checker.js').Finding} finding @param {Pick<Actions, 'onFix'>} actions */
function fixes(doc, finding, actions) {
  return (hasFix(finding) ? finding.replacements : []).map((r) => writing(doc, r ? `Replace with "${r}"` : `Delete "${finding.matchedText}"`, `${serial([finding])} ${r}`, () => actions.onFix(finding, r)));
}

/** The finding in its words. @param {Document} doc @param {import('./checker.js').Finding} finding */
function place(doc, { matchedText, around }) {
  if (!around?.some((text) => text.trim())) return [];
  return [el(doc, 'div', around[0], [el(doc, 'b', matchedText), el(doc, 'span', around[1])])];
}

/** What a bulk action does with a finding: the user made no choice, so it takes only a replacement that the engine marks as "first". @param {import('./checker.js').Finding} finding */
const pick = (finding) => ({ finding, replacement: hasFix(finding) && finding.shortMessage === 'first' ? finding.replacements[0] : null });

/** The texts in quotation marks, without other forms with a capital. @param {string[]} texts */
function named(texts) {
  const low = texts.map((t) => t.toLowerCase());
  return texts.filter((_, i) => low.indexOf(low[i]) === i).map((t) => `"${t}"`).join(' or ');
}

/**
 * A button that fixes all these findings, if at least two have a replacement that needs no choice. The writer counts the others as skipped.
 * @param {Document} doc @param {import('./checker.js').Finding[]} findings @param {unknown} owner @param {Pick<Actions, 'onFixAll'>} actions
 * @param {(able: import('./checker.js').Finding[]) => string} label those that it fixes
 */
function fixAll(doc, findings, owner, actions, label) {
  const able = findings.filter((f) => pick(f).replacement !== null);
  return able.length < 2 ? [] : [writing(doc, label(able), owner, () => actions.onFixAll(findings.map(pick)))];
}

/** The findings of a group. A finding keeps its element, and the list stays. @param {HTMLElement} root @param {Group} group @param {Actions} actions */
function items(root, { id, findings }, actions) {
  const doc = root.ownerDocument;
  const known = lengths.get(root) ?? new Map();
  lengths.set(root, known);
  const made = cards.get(root) ?? new WeakMap();
  cards.set(root, made);
  const key = `${findings[0].recordId} ${id}`;
  /** @type {Map<string, import('./checker.js').Finding[]>} */
  const rules = new Map();
  for (const f of findings) {
    const rule = rules.get(f.ruleId);
    if (rule) rule.push(f);
    else rules.set(f.ruleId, [f]);
  }
  const item = (/** @type {import('./checker.js').Finding} */ f) => {
    let card = made.get(f);
    if (card?.actions !== actions) {
      const go = button(doc, 'Go to line', f, () => actions.onJump(f));
      const li = el(doc, 'li', '', [el(doc, 'p', f.message), ...place(doc, f), ...fixes(doc, f, actions), go]);
      more(li, '…', f, `more ${serial([f])}`, () => quiet(doc, f, actions)).ariaLabel = `More actions for "${f.matchedText}"`;
      made.set(f, card = { actions, node: li, go });
    }
    const rule = /** @type {import('./checker.js').Finding[]} */ (rules.get(f.ruleId));
    const [all] = rule[0] !== f ? [] : keep(root, `findings: rule ${id} ${f.ruleId}`, serial(rule), actions, () => fixAll(doc, rule, `rule ${serial(rule)}`, actions, (able) => {
      const [old, value] = [named(able.map((a) => a.matchedText)), named(able.map((a) => a.replacements[0]))];
      return value === '""' ? `Delete ${able.length} x ${old}` : `Replace ${able.length} x ${old} with ${value}`;
    }));
    if (card.all !== all) {
      card.all?.remove();
      if (all) card.node.insertBefore(all, card.go);
      card.all = all;
    }
    return card.node;
  };
  const size = () => known.get(key) ?? STEP;
  const [node] = keep(root, `findings: list ${id}`, [findings[0].recordId], actions, () => [el(doc, 'ul')]);
  const shown = findings.slice(0, size()).map(item);
  // A browser updates the range of each underline in the page for each element that goes away, so many single removals block it.
  // But a button loses its click or its focus if its list moves meanwhile.
  const held = node.matches(':active') || node.contains(/** @type {ShadowRoot} */ (root.getRootNode()).activeElement);
  // Empty first: with arguments, the browser takes each card that stays out alone.
  if (!held && [...node.children].some((child) => !shown.includes(/** @type {HTMLElement} */ (child)))) node.replaceChildren();
  replace(node, shown);
  if (findings.length <= size()) return [node];
  return [node, ...keep(root, `findings: show ${id}`, serial(findings), actions, () => {
    const label = () => `Show ${Math.min(findings.length - size(), STEP)} more`;
    const next = button(doc, label(), `show ${id}`, () => {
      const added = findings.slice(size(), size() + STEP).map(item);
      known.set(key, size() + STEP);
      node.append(...added);
      if (findings.length > size()) {
        next.textContent = label();
        return;
      }
      next.remove();
      moveFocus(next, [...added[0].querySelectorAll('button')].filter((b) => !writers.has(b))[0]);
    });
    return [next];
  })];
}

/** The actions that quiet a finding. @param {Document} doc @param {import('./checker.js').Finding} finding @param {Omit<CardActions, 'onFix'>} actions */
function quiet(doc, finding, actions) {
  const { ruleId } = finding;
  const id = serial([finding]);
  return [
    button(doc, 'Ignore here', `ignore ${id}`, () => actions.onIgnore(finding)),
    ...(isWhole(finding) ? [] : [button(doc, 'Always allow this word', `allow ${id}`, () => actions.onAllowWord(finding))]),
    button(doc, 'Turn off this rule', `rule ${id}`, () => actions.onRule(ruleId, false)),
  ];
}

/** Adds a button that shows and hides what `draw` gives. `key` stands for it in `opened`. @param {HTMLElement} parent @param {string} label @param {object} key @param {unknown} owner @param {() => HTMLElement[]} draw */
function more(parent, label, key, owner, draw) {
  const doc = parent.ownerDocument;
  /** @type {HTMLElement | undefined} */
  let box;
  const node = button(doc, label, owner, () => {
    if (!opened.delete(key)) opened.add(key);
    show();
  });
  const show = () => {
    const open = opened.has(key);
    node.ariaExpanded = String(open);
    // A closed one has no box, because each element of a long list costs time.
    box?.remove();
    box = open ? el(doc, 'div', '', draw()) : undefined;
    if (box) parent.append(box);
  };
  parent.append(node);
  show();
  return node;
}

/** @param {Document} doc @param {Pick<Group, 'id' | 'title' | 'state'>} group @param {Actions} actions */
function states(doc, { id, title, state }, actions) {
  const node = el(doc, 'div', '', /** @type {const} */ (['off', 'recommended', 'all']).map((value) => {
    const choice = button(doc, value, `group ${id} ${value}`, () => actions.onGroup(id, value));
    choice.ariaPressed = String(value === state);
    return choice;
  }));
  node.role = 'group';
  node.ariaLabel = `Rules of the group ${title}`;
  return node;
}

/** The list "Turned off". @param {Document} doc @param {Off[]} off @param {Actions} actions */
function turnedOff(doc, off, actions) {
  return [el(doc, 'ul', '', off.map(({ id, title, group, groupOff }) => {
    if (group) return el(doc, 'li', '', [el(doc, 'p', title), states(doc, { id, title, state: 'off' }, actions)]);
    return ruleItem(doc, { id, title, on: false }, Boolean(groupOff), actions);
  }))];
}

/** @param {Document} doc @param {Rule} rule @param {boolean} groupOff @param {Actions} actions */
function ruleItem(doc, { id, title, on, ltOff }, groupOff, actions) {
  const node = button(doc, groupOff ? 'Group is off' : ltOff ? 'Off beside LanguageTool' : on ? 'Turn off' : 'Turn on', `on ${id}`, () => actions.onRule(id, !on));
  node.disabled = groupOff || Boolean(ltOff);
  return el(doc, 'li', '', [el(doc, 'p', title), node]);
}

/** @param {Document} doc @param {Record<string, string>} options the labels, by their value */
function select(doc, options) {
  return /** @type {HTMLSelectElement} */ (el(doc, 'select', '', Object.entries(options).map(([value, label]) => {
    const option = /** @type {HTMLOptionElement} */ (el(doc, 'option', label));
    option.value = value;
    return option;
  })));
}

/** @param {Document} doc @param {Choice} choice @param {Actions} actions */
function languages(doc, choice, actions) {
  const node = select(doc, { auto: 'Automatic', ...LANGUAGES });
  node.value = choice;
  node.addEventListener('change', () => actions.onLanguage(/** @type {Choice} */ (node.value)));
  owners.set(node, 'language');
  return el(doc, 'label', 'Language', [node]);
}

/** The elements of the groups. A group keeps its element, because the layout of a new list blocks the page and a click needs its button. @param {HTMLElement} root @param {Group[]} groups @param {Actions} actions */
function sections(root, groups, actions) {
  const doc = root.ownerDocument;
  const before = drawn.get(root);
  const now = new Map(groups.map((g) => {
    const old = before?.get(g.id);
    if (old && old.actions === actions && old.group.title === g.title && old.group.state === g.state
      && old.group.findings.length === g.findings.length && g.findings.every((f, i) => f === old.group.findings[i])) return [g.id, old];
    const node = old?.actions === actions ? old.node : el(doc, 'section');
    replace(node, [
      el(doc, 'h3', `${g.title} (${g.findings.length})`),
      ...keep(root, `findings: all ${g.id}`, serial(g.findings), actions, () => fixAll(doc, g.findings, `all ${serial(g.findings)}`, actions, (able) => `Fix all ${able.length}`)),
      ...keep(root, `findings: states ${g.id}`, [g.title, g.state], actions, () => [states(doc, g, actions)]),
      ...items(root, g, actions),
    ]);
    return [g.id, { group: g, actions, node }];
  }));
  drawn.set(root, now);
  return [...now.values()].map(({ node }) => node);
}

/** Like `replaceChildren`, but an element that stays is not moved, because the browser would lay it out again. @param {HTMLElement} root @param {HTMLElement[]} nodes */
function replace(root, nodes) {
  for (const child of [...root.children]) if (!nodes.includes(/** @type {HTMLElement} */ (child))) child.remove();
  nodes.forEach((node, i) => { if (root.children[i] !== node) root.insertBefore(node, root.children[i] ?? null); });
}

/** @param {Element | null} from @param {HTMLElement} to */
function moveFocus(from, to) {
  if (pressed.node === from) pressed.node = to;
  to.focus({ preventScroll: true });
}

/**
 * Gives a function that puts the focus back after a redraw: on the control with the same owner, or else on the nearest one that changes no note.
 * @param {HTMLElement} root
 */
function keepFocus(root) {
  const controls = () => [.../** @type {NodeListOf<HTMLButtonElement>} */ (root.querySelectorAll('button, select, input'))].filter((e) => !e.disabled);
  // Inside a shadow root, document.activeElement is only the host.
  const active = /** @type {ShadowRoot} */ (root.getRootNode()).activeElement;
  const at = controls().findIndex((e) => e === active);
  const owner = active && owners.get(active);
  return () => {
    const now = controls();
    if (at < 0 || now.some((e) => e === active)) return;
    const next = now.find((e) => owners.get(e) === owner) ?? [...now.slice(at), ...now.slice(0, at).reverse()].find((e) => !writers.has(e));
    if (next) moveFocus(active, next);
  };
}

/**
 * The elements of a part. A part that did not change keeps them: a browser gives no click if the button goes away between the press and the release.
 * @param {HTMLElement} root @param {string} name @param {unknown} data all that `make` shows @param {Actions} actions @param {() => HTMLElement[]} make
 */
function keep(root, name, data, actions, make) {
  const known = parts.get(root) ?? new Map();
  parts.set(root, known);
  const text = JSON.stringify(data);
  let old = known.get(name);
  if (old?.data !== text || old.actions !== actions) known.set(name, old = { data: text, actions, nodes: make() });
  return old.nodes;
}

/**
 * The first element of the panel, with the message of the last action and an error. It stays, because a screen reader says only the changes of an element that it knows.
 * @param {HTMLElement} root @param {{ notice: string, waiting: boolean }} model @param {string} [error]
 */
function news(root, { notice, waiting }, error = '') {
  const [first] = root.children;
  const node = first?.role === 'status' ? /** @type {HTMLElement} */ (first) : el(root.ownerDocument, 'p');
  node.role = 'status';
  const text = [error, waiting ? 'Waiting for a pause in typing.' : notice].filter(Boolean).join(' ');
  if (node.textContent !== text) node.textContent = text;
  return node;
}

/** The button to the other tab. @param {Document} doc @param {Tab} tab @param {Actions} actions */
const toTab = (doc, tab, actions) => button(doc, tab === 'settings' ? 'Settings' : 'Findings', 'tab', () => actions.onTab(tab));

/** @param {import('./checker.js').State} state @param {Group[]} groups */
function status({ kind, language }, groups) {
  if (kind === 'off') return 'Off';
  // The language is known only after the first reading.
  if (kind === 'checking' && !language) return 'Checking';
  const count = groups.reduce((n, g) => n + g.findings.length, 0);
  return `${language ? LANGUAGES[language] : 'Undecided language'}: ${kind === 'checking' ? 'checking' : `${count} finding${count === 1 ? '' : 's'}`}`;
}

/**
 * @param {HTMLElement} root the <div class="prose-panel"> in the shadow root
 * @param {{ title: string, state?: import('./checker.js').State, languageChoice: Choice, notices: string[], notice: string,
 *   waiting: boolean, undoTitle: string | null, groups: Group[], off: Off[], ltOff: boolean }} model
 *   title: of the shown note. notices: what happened to the settings. notice: the counts of the last action. waiting: an action waits or writes.
 *   undoTitle: the title of the note that a revert would change, or null. off: the groups and rules that the user turned off.
 *   ltOff: the rules that LanguageTool also reports are off because it runs
 * @param {Actions} actions
 */
export function renderPanel(root, { title, state, languageChoice, notices, notice, waiting, undoTitle, groups, off: list, ltOff }, actions) {
  const doc = root.ownerDocument;
  const messages = notices.map((text) => el(doc, 'p', text));
  const top = news(root, { notice, waiting }, state?.detail.error);
  const refocus = keepFocus(root);
  /** @param {string} name @param {unknown} data all that `make` shows @param {() => HTMLElement[]} make */
  const part = (name, data, make) => keep(root, `findings: ${name}`, data, actions, make);
  const settings = part('settings', '', () => [toTab(doc, 'settings', actions)]);
  if (!state) {
    replace(root, [top, ...messages, el(doc, 'p', 'Open a note to check it.'), ...settings]);
    return refocus();
  }
  const { skipped, failedRules, noteRulesOff } = state.detail;
  const off = state.kind === 'off';
  const tools = [
    ...part('language', languageChoice, () => [languages(doc, languageChoice, actions)]),
    ...part('check', off, () => {
      const check = button(doc, 'Check this note', 'check', () => actions.onCheckNow());
      check.disabled = off;
      return [check];
    }),
    ...part('checking', off, () => [button(doc, `Turn checking ${off ? 'on' : 'off'}`, 'checking', () => actions.onGeneral({ checking: off }))]),
    ...part('revert', undoTitle, () => {
      const revert = writing(doc, `Revert last change${undoTitle === null ? '' : ` in "${undoTitle}"`}`, 'revert', () => actions.onRevert());
      revert.disabled = undoTitle === null;
      return [revert];
    }),
    ...part('languagetool', ltOff, () => (ltOff ? [el(doc, 'p', `${LT_LABEL} are off, because LT is active. You can change this in the settings.`)] : [])),
    ...settings,
  ];
  const lines = part('lines', skipped, () => skipped.map((id, i) => button(doc, `Go to unchecked line ${i + 1}`, id, () => actions.onJump({ lineId: id === TITLE ? null : id }))));
  const end = part('turned off', list, () => {
    const node = el(doc, 'section');
    if (list.length) more(node, `Turned off (${list.length})`, root, 'turned off', () => turnedOff(doc, list, actions));
    return [node];
  });
  replace(root, [
    top,
    ...messages,
    el(doc, 'h2', title),
    ...(state.kind === 'error' ? [] : [el(doc, 'p', status(state, groups))]),
    ...(state.kind === 'done' && !state.language && !state.detail.empty ? [el(doc, 'p', 'Which language does this note have? Until you choose one, only the rules for all languages check it.')] : []),
    ...tools,
    ...(lines.length ? [el(doc, 'p', `Not checked, because the line has more than ${MAX_LENGTH.toLocaleString('en')} characters or got no answer:`), ...lines] : []),
    ...(failedRules.length ? [el(doc, 'p', `These rules failed. They stay off until "Check this note": ${failedRules.join(', ')}`)] : []),
    ...(noteRulesOff ? [el(doc, 'p', 'The rules for the whole note got no answer. They stay off until "Check this note".')] : []),
    ...sections(root, groups, actions),
    ...end,
  ]);
  refocus();
}

/**
 * groups: with their rules, or null while the worker did not send them. failed: it did not answer the last request for them, so `groups` can be those of before. limits: with their present values. own: the patterns of the user. dismissed: the keys of the ignored findings, from `dismissalKey` in checker.js, the newest last. imported: the answer to the last import, or ''. notice: the message of the last action, or ''. waiting: an action runs.
 * @typedef {{ notices: string[], groups: RuleGroup[] | null, failed: boolean, limits: { name: string, label: string, value: number | string[] }[],
 *   general: Pick<import('./store.js').Entries['general'], 'undecided' | 'updateNotice' | 'languageTool' | 'underline'>, own: import('./own.js').Own[], ownState: GroupState, allowed: string[], dismissed: string[], imported: string, notice: string, waiting: boolean }} SettingsModel
 */

/**
 * Draws the second tab. A part that did not change keeps its elements. So an input keeps its focus, its text and its caret, and a click
 * that first saves an input still hits its button.
 * @param {HTMLElement} root as for renderPanel @param {SettingsModel} model @param {Actions} actions the same object at each call
 */
export function renderSettings(root, model, actions) {
  const doc = root.ownerDocument;
  const known = tabs.get(root) ?? { fields: new Map(), open: new Set(), sizes: new Map(), editing: '', refused: '', model };
  tabs.set(root, known);
  known.model = model;
  const { fields, open, sizes } = known;
  const refocus = keepFocus(root);
  const redraw = () => renderSettings(root, known.model, actions);

  /** @param {string} name @param {unknown} data all that `make` shows @param {() => HTMLElement[]} make */
  const part = (name, data, make) => keep(root, name, data, actions, make);
  /** A labelled input, made once. It takes a new value of the store unless the user typed something else. @param {string} label @param {string} value @param {() => HTMLInputElement | HTMLSelectElement} make */
  const field = (label, value, make) => {
    let old = fields.get(label);
    if (!old) {
      const input = make();
      old = { label: el(doc, 'label', label, [input]), input, saved: input.value = value };
      fields.set(label, old);
    }
    if (old.input.value === old.saved) old.input.value = value;
    old.saved = value;
    return old;
  };
  /** @param {string} name @param {(Rule & { groupOff: boolean })[]} rules */
  const list = (name, rules) => {
    const size = sizes.get(name) ?? STEP;
    const shown = rules.slice(0, size);
    return part(name, [shown, rules.length], () => [
      el(doc, 'ul', '', shown.map((rule) => ruleItem(doc, rule, rule.groupOff, actions))),
      ...(rules.length > size ? [button(doc, `Show ${Math.min(rules.length - size, STEP)} more`, `show ${name}`, () => { sizes.set(name, size + STEP); redraw(); })] : []),
    ]);
  };

  /** A field whose value the store does not hold, so it gives its own. @param {string} label @param {string} first @param {() => HTMLInputElement | HTMLSelectElement} make */
  const free = (label, first, make) => field(label, fields.get(label)?.input.value ?? first, make);
  const search = free('Search the rules', '', () => {
    const input = /** @type {HTMLInputElement} */ (el(doc, 'input'));
    input.type = 'search';
    input.addEventListener('input', () => { sizes.delete('search'); redraw(); });
    return input;
  });
  const words = search.input.value.toLowerCase().split(/\s+/).filter(Boolean);

  /** @param {RuleGroup[]} groups */
  const found = (groups) => {
    const rules = groups.flatMap((g) => g.rules.filter(({ title }) => words.every((/** @type {string} */ w) => title.toLowerCase().includes(w)))
      .map((r) => ({ ...r, title: `${g.title}: ${r.title}`, groupOff: g.state === 'off' })));
    return rules.length ? list('search', rules) : part('none', '', () => [el(doc, 'p', 'No rule has these words.')]);
  };
  /** @param {RuleGroup} group */
  const group = ({ id, title, state, rules }) => {
    const isOpen = open.has(id);
    return [
      ...part(`group ${id}`, [title, state, rules.length, isOpen], () => {
        const label = `${isOpen ? 'Hide' : 'Show'} rules`;
        const toggle = button(doc, label, `rules ${id}`, () => {
          if (!open.delete(id)) open.add(id);
          redraw();
        });
        toggle.ariaExpanded = String(isOpen);
        toggle.ariaLabel = `${label}: ${title}`;
        return [el(doc, 'h3', `${title} (${rules.length})`), states(doc, { id, title, state }, actions), toggle];
      }),
      ...(isOpen ? list(`rules ${id}`, rules.map((r) => ({ ...r, groupOff: state === 'off' }))) : []),
    ];
  };
  const limits = model.limits.map(({ name, label, value }) => field(label, Array.isArray(value) ? value.join(', ') : String(value), () => {
    const input = /** @type {HTMLInputElement} */ (el(doc, 'input'));
    if (isList(name)) {
      input.addEventListener('change', () => actions.onLimit(name, input.value.split(',').map((item) => item.trim()).filter(Boolean)));
      return input;
    }
    Object.assign(input, { type: 'number', min: '0', step: isShare(name) ? '0.005' : '1' });
    input.addEventListener('change', () => {
      const typed = input.value === '' ? NaN : Number(input.value);
      if (isLimit(name, typed)) actions.onLimit(name, typed);
      else input.value = /** @type {{ saved: string }} */ (fields.get(label)).saved;
    });
    return input;
  }).label);
  const undecided = field('Language for undecided notes', model.general.undecided, () => {
    const input = select(doc, { ask: 'Ask', ...LANGUAGES });
    input.addEventListener('change', () => actions.onGeneral({ undecided: /** @type {'ask' | 'en' | 'de'} */ (input.value) }));
    return input;
  });
  // The browser gives the colour in small letters, and a file can have capital ones.
  const underline = field('Colour of the underlines', model.general.underline.toLowerCase(), () => {
    const input = /** @type {HTMLInputElement} */ (el(doc, 'input'));
    input.type = 'color';
    input.addEventListener('change', () => actions.onGeneral({ underline: input.value }));
    return input;
  });
  const languageTool = field(LT_LABEL, model.general.languageTool, () => {
    const input = select(doc, LT_CHOICES);
    input.addEventListener('change', () => actions.onGeneral({ languageTool: /** @type {keyof typeof LT_CHOICES} */ (input.value) }));
    return input;
  });
  const update = field('Look for a newer version at each start', model.general.updateNotice ? 'on' : 'off', () => {
    const input = select(doc, { off: 'Off', on: 'On' });
    input.addEventListener('change', () => actions.onGeneral({ updateNotice: input.value === 'on' }));
    return input;
  });
  // Not `free`: a browser throws if a script gives such a field the name of a file, also its own.
  const file = field('Import settings from a file', '', () => {
    const input = /** @type {HTMLInputElement} */ (el(doc, 'input'));
    Object.assign(input, { type: 'file', accept: '.json' });
    input.addEventListener('change', async () => {
      const [chosen] = input.files ?? [];
      if (!chosen) return;
      const text = chosen.size > MAX_FILE ? '' : await chosen.text().catch(() => '');
      // So the user can choose the same file again.
      input.value = '';
      actions.onImport(text);
    });
    return input;
  });
  const { groups, notices, own, ownState, allowed, dismissed, imported } = model;
  /** Empties the form, or fills it with a pattern to change. @param {import('./own.js').Own} [pattern] */
  const fill = (pattern) => {
    known.editing = pattern?.id ?? '';
    known.refused = '';
    ownForm(pattern).forEach((value, i) => { /** @type {{ input: HTMLInputElement | HTMLSelectElement }} */ (fields.get(OWN_FIELDS[i])).input.value = value; });
  };
  /** The pattern in the form, unless somebody deleted it meanwhile. */
  const edited = () => known.model.own.find((o) => o.id === known.editing);
  const saveOwn = () => {
    const [kind, typed, fix, message, language] = OWN_FIELDS.map((label) => /** @type {{ input: HTMLInputElement | HTMLSelectElement }} */ (fields.get(label)).input.value);
    const regex = kind === 'regex';
    const pattern = { id: edited()?.id ?? '', text: regex ? typed : typed.trim(), regex, fix, message, language: /** @type {import('./own.js').Own['language']} */ (language), off: false };
    known.refused = refusal(pattern);
    if (!known.refused) {
      fill();
      actions.onOwn(pattern);
    }
    redraw();
  };
  const ownInputs = ownForm().map((first, i) => free(OWN_FIELDS[i], first, () => {
    if (i === 0) return select(doc, { phrase: 'Phrase', regex: 'Regular expression' });
    if (i === 4) return select(doc, { any: 'All languages', ...LANGUAGES });
    return /** @type {HTMLInputElement} */ (el(doc, 'input'));
  }).label);
  const change = edited();
  replace(root, [
    news(root, model),
    ...part('top', '', () => [toTab(doc, 'findings', actions)]),
    ...part('notices', notices, () => notices.map((text) => el(doc, 'p', text))),
    search.label,
    ...part('failed', model.failed, () => (model.failed ? [el(doc, 'p', 'Prose could not load the list of rules.'), button(doc, 'Try again', 'list', () => actions.onList())] : [])),
    ...part('missing', Boolean(groups) || model.failed, () => (groups || model.failed ? [] : [el(doc, 'p', 'The list of rules is not here yet.')])),
    ...(!groups ? [] : words.length ? found(groups) : groups.flatMap(group)),
    ...part('limits', '', () => [el(doc, 'h3', 'Limits')]),
    ...limits,
    ...part('language', '', () => [el(doc, 'h3', 'Language')]),
    undecided.label,
    ...part('underline', '', () => [el(doc, 'h3', 'Underlines')]),
    underline.label,
    ...part('languagetool', '', () => [
      el(doc, 'h3', 'LanguageTool'),
      el(doc, 'p', 'With "Automatic", Prose turns these rules off while the plugin LanguageTool runs, and on again when it stops.'),
    ]),
    languageTool.label,
    ...part('update', '', () => [
      el(doc, 'h3', 'Updates'),
      el(doc, 'p', 'If this is on, Prose asks GitHub for the number of the newest version at each start, and a message says if it is newer than yours. The request holds nothing from your notes or settings.'),
    ]),
    update.label,
    ...part('own', [own, ownState], () => [
      el(doc, 'h3', `My patterns (${own.length})`),
      states(doc, { id: 'own', title: 'My patterns', state: ownState }, actions),
      el(doc, 'ul', '', own.map((o) => {
        const { id, text, fix, off } = o;
        const item = ruleItem(doc, { id, title: `"${text}"${fix.trim() && `, replaced with "${fix}"`}`, on: !off }, ownState === 'off', actions);
        const [edit, remove] = [button(doc, 'Edit', `edit ${id}`, () => { fill(o); redraw(); fields.get(OWN_FIELDS[1])?.input.focus(); }), button(doc, 'Delete', `delete ${id}`, () => actions.onRemoveOwn(id))];
        edit.ariaLabel = `Edit "${text}"`;
        remove.ariaLabel = `Delete "${text}"`;
        item.append(edit, remove);
        return item;
      })),
    ]),
    ...part('own form', change?.text ?? null, () => [el(doc, 'p', change ? `Change "${change.text}"` : 'Add a pattern')]),
    ...ownInputs,
    ...part('own refused', known.refused, () => {
      if (!known.refused) return [];
      const reason = el(doc, 'p', known.refused);
      reason.role = 'alert';
      return [reason];
    }),
    ...part('own save', Boolean(change), () => (change ? [button(doc, 'Save', 'save own', saveOwn), button(doc, 'Cancel', 'cancel own', () => { fill(); redraw(); })] : [button(doc, 'Add', 'save own', saveOwn)])),
    ...part('allowed', allowed, () => [
      el(doc, 'h3', `Allowed words (${allowed.length})`),
      el(doc, 'ul', '', allowed.map((word) => {
        const remove = button(doc, 'Remove', `allowed ${word}`, () => actions.onDisallowWord(word));
        remove.ariaLabel = `Remove "${word}"`;
        return el(doc, 'li', '', [el(doc, 'p', word), remove]);
      })),
    ]),
    ...part('ignored', [dismissed.length, dismissed.slice(-STEP)], () => {
      const again = button(doc, 'Show all ignored findings again', 'ignored', () => actions.onShowIgnored());
      again.disabled = !dismissed.length;
      return [
        el(doc, 'h3', `Ignored findings (${dismissed.length})`),
        // Before the list, so it keeps its place in the order of the controls when the list goes away.
        again,
        ...(dismissed.length > STEP ? [el(doc, 'p', `The newest ${STEP}:`)] : []),
        el(doc, 'ul', '', dismissed.slice(-STEP).reverse().map((key) => {
          const text = key.replace(/^(?:[^:]*:){3}/, '');
          const one = button(doc, 'Show again', `ignored ${key}`, () => actions.onShowIgnored(key));
          one.ariaLabel = `Show "${text}" again`;
          return el(doc, 'li', '', [el(doc, 'p', text), one]);
        })),
      ];
    }),
    ...part('export', '', () => [
      el(doc, 'h3', 'Export and import'),
      el(doc, 'p', 'The export is a file with all your settings. It contains words from your notes, such as the words that you allowed and the findings that you ignored. An import replaces all your settings, and you cannot undo it.'),
      button(doc, 'Export settings', 'export', () => actions.onExport()),
    ]),
    file.label,
    ...part('imported', imported, () => {
      if (!imported) return [];
      const answer = el(doc, 'p', imported);
      answer.role = 'alert';
      return [answer];
    }),
  ]);
  refocus();
}

/** Fills the card at an underlined word. @param {HTMLElement} root @param {import('./checker.js').Finding} finding @param {CardActions} actions */
export function renderCard(root, finding, actions) {
  const doc = root.ownerDocument;
  root.replaceChildren(el(doc, 'p', finding.message), ...fixes(doc, finding, actions), ...quiet(doc, finding, actions));
}
