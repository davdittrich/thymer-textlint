// @ts-check
// Draws the panel from its arguments alone. Each text of a note or a source goes in through textContent, never as HTML.
import { TITLE } from 'thymer-languagetool/src/text.js';
import { hasFix } from './checker.js';
import { isLimit } from './limits.js';

const LANGUAGES = { en: 'English', de: 'German' };
/** A list shows so many findings or rules, and so many more after each click. A long list blocks the page. */
const STEP = 100;

/** @typedef {'auto' | 'en' | 'de'} Choice */
/** all: each rule of the group. recommended: each one as delivered. @typedef {'off' | 'recommended' | 'all'} GroupState */
/** @typedef {{ id: string, title: string, state: GroupState, findings: import('./checker.js').Finding[] }} Group */
/** on: the worker uses it. @typedef {{ id: string, title: string, on: boolean }} Rule */
/** @typedef {{ id: string, title: string, state: GroupState, rules: Rule[] }} RuleGroup */
/** An entry of the list "Turned off". group: it is a group. groupOff: the group of the rule is off too. @typedef {{ id: string, title: string, group: boolean, groupOff?: boolean }} Off */
/**
 * onJump: `lineId` null means the title.
 * @typedef {{ onJump(place: { lineId: string | null }): void, onCheckNow(): void, onGeneral(change: Partial<import('./store.js').Entries['general']>): void,
 *   onLanguage(choice: Choice): void, onFix(finding: import('./checker.js').Finding, replacement: string): void,
 *   onFixAll(picks: import('./checker.js').BulkPick[]): void, onRevert(): void,
 *   onIgnore(finding: import('./checker.js').Finding): void, onAllowWord(finding: import('./checker.js').Finding): void,
 *   onRule(id: string, on: boolean): void, onGroup(id: string, state: GroupState): void,
 *   onTab(tab: Tab): void, onLimit(name: string, value: number): void, onDisallowWord(word: string): void, onShowIgnored(): void }} Actions
 */
/** @typedef {'findings' | 'settings'} Tab */
/** @typedef {Pick<Actions, 'onFix' | 'onIgnore' | 'onAllowWord' | 'onRule'>} CardActions */

/** What each control belongs to, so a redraw finds the control that had the focus. @type {WeakMap<Element, unknown>} */
const owners = new WeakMap();
/** The findings whose further actions are open, and the panels whose list "Turned off" is open. A redraw keeps them open. @type {WeakSet<object>} */
const opened = new WeakSet();
/** How many findings of a group of a note each panel shows, if the user asked for more. @type {WeakMap<HTMLElement, Map<string, number>>} */
const lengths = new WeakMap();
/** The groups that each panel shows, and their elements. @type {WeakMap<HTMLElement, Map<string, { group: Group, actions: Actions, node: HTMLElement }>>} */
const drawn = new WeakMap();

/**
 * What the settings of each panel keep between two calls. fields: each input with its label and its last value from the store. drawn: the parts of the last call,
 * with the data that they show. open: the groups whose rules show. sizes: how many rules a list shows, if the user asked for more.
 * @type {WeakMap<HTMLElement, { fields: Map<string, { label: HTMLElement, input: HTMLInputElement | HTMLSelectElement, saved: string }>,
 *   drawn: Map<string, { data: string, nodes: HTMLElement[] }>, open: Set<string>, sizes: Map<string, number>, model: SettingsModel }>}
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
  // A redraw can put another button under the pointer before the second click of a double-click.
  node.addEventListener('click', ({ detail }) => { if (detail < 2) onClick(); });
  owners.set(node, owner);
  return node;
}

/** A button for each replacement. @param {Document} doc @param {import('./checker.js').Finding} finding @param {Pick<Actions, 'onFix'>} actions */
function fixes(doc, finding, actions) {
  return (hasFix(finding) ? finding.replacements : []).map((r) => button(doc, r ? `Replace with "${r}"` : `Delete "${finding.matchedText}"`, `${finding.id} ${r}`, () => actions.onFix(finding, r)));
}

/** What a bulk action does with a finding: the user made no choice, so it takes only a single replacement. @param {import('./checker.js').Finding} finding */
const pick = (finding) => ({ finding, replacement: hasFix(finding) && finding.replacements.length === 1 ? finding.replacements[0] : null });

/** The texts in quotation marks, without other forms with a capital. @param {string[]} texts */
function named(texts) {
  const low = texts.map((t) => t.toLowerCase());
  return texts.filter((_, i) => low.indexOf(low[i]) === i).map((t) => `"${t}"`).join(' or ');
}

/**
 * A button that fixes all these findings, if at least two have a single replacement. The writer counts the others as skipped.
 * @param {Document} doc @param {import('./checker.js').Finding[]} findings @param {unknown} owner @param {Pick<Actions, 'onFixAll'>} actions
 * @param {(able: import('./checker.js').Finding[]) => string} label those that it fixes
 */
function fixAll(doc, findings, owner, actions, label) {
  const able = findings.filter((f) => pick(f).replacement !== null);
  return able.length < 2 ? [] : [button(doc, label(able), owner, () => actions.onFixAll(findings.map(pick)))];
}

/** The findings of a group. @param {HTMLElement} root @param {Group} group @param {Actions} actions */
function items(root, { id, findings }, actions) {
  const doc = root.ownerDocument;
  const known = lengths.get(root) ?? new Map();
  lengths.set(root, known);
  const key = `${findings[0].recordId} ${id}`;
  /** @type {Map<string, import('./checker.js').Finding[]>} */
  const rules = new Map();
  for (const f of findings) {
    const rule = rules.get(f.ruleId);
    if (rule) rule.push(f);
    else rules.set(f.ruleId, [f]);
  }
  const item = (/** @type {import('./checker.js').Finding} */ f) => {
    const rule = /** @type {import('./checker.js').Finding[]} */ (rules.get(f.ruleId));
    const li = el(doc, 'li', '', [
      el(doc, 'p', f.message),
      ...fixes(doc, f, actions),
      ...(rule[0] === f ? fixAll(doc, rule, `all ${f.ruleId}`, actions, (able) => {
        const [old, value] = [named(able.map((a) => a.matchedText)), named(able.map((a) => a.replacements[0]))];
        return value === '""' ? `Delete ${able.length} x ${old}` : `Replace ${able.length} x ${old} with ${value}`;
      }) : []),
      button(doc, 'Go to line', f, () => actions.onJump(f)),
    ]);
    more(li, '…', f, `more ${f.id}`, () => quiet(doc, f, actions)).ariaLabel = `More actions for "${f.matchedText}"`;
    return li;
  };
  const size = () => known.get(key) ?? STEP;
  const node = el(doc, 'ul', '', findings.slice(0, size()).map(item));
  /** Whether the button has more to show. */
  const rest = () => {
    next.textContent = `Show ${Math.min(findings.length - size(), STEP)} more`;
    return findings.length > size();
  };
  const next = button(doc, '', `show ${id}`, () => {
    const added = findings.slice(size(), size() + STEP).map(item);
    known.set(key, size() + STEP);
    node.append(...added);
    if (rest()) return;
    next.remove();
    added[0].querySelectorAll('button')[0].focus({ preventScroll: true });
  });
  return rest() ? [node, next] : [node];
}

/** The actions that quiet a finding. @param {Document} doc @param {import('./checker.js').Finding} finding @param {Omit<CardActions, 'onFix'>} actions */
function quiet(doc, finding, actions) {
  const { id, ruleId, shortMessage } = finding;
  return [
    button(doc, 'Ignore here', `ignore ${id}`, () => actions.onIgnore(finding)),
    // Such a finding marks only the first word of its sentence, section or note.
    ...(shortMessage === 'whole' ? [] : [button(doc, 'Always allow this word', `allow ${id}`, () => actions.onAllowWord(finding))]),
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
function ruleItem(doc, { id, title, on }, groupOff, actions) {
  const node = button(doc, groupOff ? 'Group is off' : on ? 'Turn off' : 'Turn on', `on ${id}`, () => actions.onRule(id, !on));
  node.disabled = groupOff;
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
  node.ariaLabel = 'Language of this note';
  node.value = choice;
  node.addEventListener('change', () => actions.onLanguage(/** @type {Choice} */ (node.value)));
  owners.set(node, 'language');
  return node;
}

/** The elements of the groups. A group that did not change keeps its element, because the layout of a new list blocks the page. @param {HTMLElement} root @param {Group[]} groups @param {Actions} actions */
function sections(root, groups, actions) {
  const doc = root.ownerDocument;
  const before = drawn.get(root);
  const now = new Map(groups.map((g) => {
    const old = before?.get(g.id);
    if (old && old.actions === actions && old.group.title === g.title && old.group.state === g.state
      && old.group.findings.length === g.findings.length && g.findings.every((f, i) => f === old.group.findings[i])) return [g.id, old];
    return [g.id, { group: g, actions, node: el(doc, 'section', '', [
      el(doc, 'h3', `${g.title} (${g.findings.length})`),
      ...fixAll(doc, g.findings, `all ${g.id}`, actions, (able) => `Fix all ${able.length}`),
      states(doc, g, actions),
      ...items(root, g, actions),
    ]) }];
  }));
  drawn.set(root, now);
  return [...now.values()].map(({ node }) => node);
}

/** Like `replaceChildren`, but an element that stays is not moved, because the browser would lay it out again. @param {HTMLElement} root @param {HTMLElement[]} nodes */
function replace(root, nodes) {
  for (const child of [...root.children]) if (!nodes.includes(/** @type {HTMLElement} */ (child))) child.remove();
  nodes.forEach((node, i) => { if (root.children[i] !== node) root.insertBefore(node, root.children[i] ?? null); });
}

/**
 * Gives a function that puts the focus back after a redraw: on the control with the same owner. `near` takes the control in the same place if that one is gone.
 * @param {HTMLElement} root @param {boolean} [near]
 */
function keepFocus(root, near = false) {
  const controls = () => [.../** @type {NodeListOf<HTMLButtonElement>} */ (root.querySelectorAll('button, select, input'))].filter((e) => !e.disabled);
  // Inside a shadow root, document.activeElement is only the host.
  const active = /** @type {ShadowRoot} */ (root.getRootNode()).activeElement;
  const at = controls().findIndex((e) => e === active);
  const owner = active && owners.get(active);
  return () => {
    const now = controls();
    if (at < 0 || now.some((e) => e === active)) return;
    (now.find((e) => owners.get(e) === owner) ?? (near ? now[Math.min(at, now.length - 1)] : undefined))?.focus({ preventScroll: true });
  };
}

/** The button to the other tab. @param {Document} doc @param {Tab} tab @param {Actions} actions */
const toTab = (doc, tab, actions) => button(doc, tab === 'settings' ? 'Settings' : 'Findings', 'tab', () => actions.onTab(tab));

/** @param {import('./checker.js').State} state @param {Group[]} groups */
function status({ kind, language, detail }, groups) {
  if (kind === 'error') return detail.error;
  if (kind === 'off') return 'Off';
  const count = groups.reduce((n, g) => n + g.findings.length, 0);
  return `${language ? LANGUAGES[language] : 'Undecided language'}: ${kind === 'checking' ? 'checking' : `${count} finding${count === 1 ? '' : 's'}`}`;
}

/**
 * @param {HTMLElement} root the <div class="prose-panel"> in the shadow root
 * @param {{ title: string, state?: import('./checker.js').State, languageChoice: Choice, notices: string[], notice: string,
 *   waiting: boolean, undoTitle: string | null, groups: Group[], off: Off[] }} model
 *   title: of the shown note. notices: what happened to the settings. notice: the counts of the last action. waiting: an action waits or writes.
 *   undoTitle: the title of the note that a revert would change, or null. off: the groups and rules that the user turned off
 * @param {Actions} actions
 */
export function renderPanel(root, { title, state, languageChoice, notices, notice, waiting, undoTitle, groups, off: list }, actions) {
  const doc = root.ownerDocument;
  const messages = notices.map((text) => el(doc, 'p', text));
  const action = waiting || notice ? [el(doc, 'p', waiting ? 'Waiting for a pause in typing.' : notice)] : [];
  const refocus = keepFocus(root);
  const settings = toTab(doc, 'settings', actions);
  if (!state) {
    replace(root, [...messages, ...action, el(doc, 'p', 'Open a note to check it.'), settings]);
    return refocus();
  }
  const { skipped, failedRules, noteRulesOff } = state.detail;
  const off = state.kind === 'off';
  const revert = button(doc, `Revert last change${undoTitle === null ? '' : ` in "${undoTitle}"`}`, 'revert', () => actions.onRevert());
  revert.disabled = undoTitle === null;
  const tools = [
    languages(doc, languageChoice, actions),
    button(doc, 'Check this note', 'check', () => actions.onCheckNow()),
    button(doc, `Turn checking ${off ? 'on' : 'off'}`, 'checking', () => actions.onGeneral({ checking: off })),
    revert,
    settings,
  ];
  const lines = skipped.map((id, i) => button(doc, `Go to unchecked line ${i + 1}`, id, () => actions.onJump({ lineId: id === TITLE ? null : id })));
  const end = el(doc, 'section');
  if (list.length) more(end, `Turned off (${list.length})`, root, 'turned off', () => turnedOff(doc, list, actions));
  replace(root, [
    ...messages,
    el(doc, 'h2', title),
    el(doc, 'p', status(state, groups)),
    ...action,
    ...(state.kind === 'done' && !state.language ? [el(doc, 'p', 'Which language does this note have? Until you choose one, only the rules for all languages check it.')] : []),
    ...tools,
    ...(lines.length ? [el(doc, 'p', 'Not checked, because the line has more than 5,000 characters or got no answer:'), ...lines] : []),
    ...(failedRules.length ? [el(doc, 'p', `These rules failed. They stay off until "Check this note": ${failedRules.join(', ')}`)] : []),
    ...(noteRulesOff ? [el(doc, 'p', 'The rules for the whole note got no answer. They stay off until "Check this note".')] : []),
    ...sections(root, groups, actions),
    end,
  ]);
  refocus();
}

/**
 * groups: with their rules, or null while the worker did not send them. limits: with their present values. dismissed: the number of ignored findings.
 * @typedef {{ notices: string[], groups: RuleGroup[] | null, limits: { name: string, label: string, value: number }[],
 *   general: Pick<import('./store.js').Entries['general'], 'undecided'>, allowed: string[], dismissed: number }} SettingsModel
 */

/**
 * Draws the second tab. A part that did not change keeps its elements. So an input keeps its focus, its text and its caret, and a click
 * that first saves an input still hits its button.
 * @param {HTMLElement} root as for renderPanel @param {SettingsModel} model @param {Actions} actions the same object at each call
 */
export function renderSettings(root, model, actions) {
  const doc = root.ownerDocument;
  const known = tabs.get(root) ?? { fields: new Map(), drawn: new Map(), open: new Set(), sizes: new Map(), model };
  tabs.set(root, known);
  known.model = model;
  const { fields, drawn: parts, open, sizes } = known;
  const refocus = keepFocus(root, true);
  const redraw = () => renderSettings(root, known.model, actions);

  /** @param {string} name @param {unknown} data all that `make` shows @param {() => HTMLElement[]} make */
  const part = (name, data, make) => {
    const text = JSON.stringify(data);
    let old = parts.get(name);
    if (old?.data !== text) parts.set(name, old = { data: text, nodes: make() });
    return old.nodes;
  };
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

  // The store does not hold these words, so the field gives its own.
  const search = field('Search the rules', fields.get('Search the rules')?.input.value ?? '', () => {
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
  const limits = model.limits.map(({ name, label, value }) => field(label, String(value), () => {
    const input = /** @type {HTMLInputElement} */ (el(doc, 'input'));
    Object.assign(input, { type: 'number', min: '0' });
    input.addEventListener('change', () => {
      const typed = input.value === '' ? NaN : Number(input.value);
      if (isLimit(typed)) actions.onLimit(name, typed);
      else input.value = /** @type {{ saved: string }} */ (fields.get(label)).saved;
    });
    return input;
  }).label);
  const undecided = field('Language for undecided notes', model.general.undecided, () => {
    const input = select(doc, { ask: 'Ask', ...LANGUAGES });
    input.addEventListener('change', () => actions.onGeneral({ undecided: /** @type {'ask' | 'en' | 'de'} */ (input.value) }));
    return input;
  });
  const { groups, notices, allowed, dismissed } = model;
  replace(root, [
    ...part('top', '', () => [toTab(doc, 'findings', actions)]),
    ...part('notices', notices, () => notices.map((text) => el(doc, 'p', text))),
    search.label,
    ...(!groups ? part('missing', '', () => [el(doc, 'p', 'The list of rules is not here yet.')]) : words.length ? found(groups) : groups.flatMap(group)),
    ...part('limits', '', () => [el(doc, 'h3', 'Limits')]),
    ...limits,
    ...part('language', '', () => [el(doc, 'h3', 'Language')]),
    undecided.label,
    ...part('allowed', allowed, () => [
      el(doc, 'h3', `Allowed words (${allowed.length})`),
      el(doc, 'ul', '', allowed.map((word) => {
        const remove = button(doc, 'Remove', `allowed ${word}`, () => actions.onDisallowWord(word));
        remove.ariaLabel = `Remove "${word}"`;
        return el(doc, 'li', '', [el(doc, 'p', word), remove]);
      })),
    ]),
    ...part('ignored', dismissed, () => {
      const again = button(doc, 'Show ignored findings again', 'ignored', () => actions.onShowIgnored());
      again.disabled = !dismissed;
      return [el(doc, 'h3', `Ignored findings (${dismissed})`), again];
    }),
  ]);
  refocus();
}

/** Fills the card at an underlined word. @param {HTMLElement} root @param {import('./checker.js').Finding} finding @param {CardActions} actions */
export function renderCard(root, finding, actions) {
  const doc = root.ownerDocument;
  root.replaceChildren(el(doc, 'p', finding.message), ...fixes(doc, finding, actions), ...quiet(doc, finding, actions));
}
