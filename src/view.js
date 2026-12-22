// @ts-check
// Draws the panel from its arguments alone. Each text of a note or a source goes in through textContent, never as HTML.
import { TITLE } from 'thymer-languagetool/src/text.js';
import { hasFix } from './checker.js';

const LANGUAGES = { en: 'English', de: 'German' };

/** @typedef {'auto' | 'en' | 'de'} Choice */
/** all: each rule of the group. recommended: each one as delivered. @typedef {'off' | 'recommended' | 'all'} GroupState */
/** @typedef {{ id: string, title: string, state: GroupState, findings: import('./checker.js').Finding[] }} Group */
/** An entry of the list "Turned off". group: it is a group. groupOff: the group of the rule is off too. @typedef {{ id: string, title: string, group: boolean, groupOff?: boolean }} Off */
/**
 * onJump: `lineId` null means the title.
 * @typedef {{ onJump(place: { lineId: string | null }): void, onCheckNow(): void, onGeneral(change: { checking: boolean }): void,
 *   onLanguage(choice: Choice): void, onFix(finding: import('./checker.js').Finding, replacement: string): void, onRevert(): void,
 *   onIgnore(finding: import('./checker.js').Finding): void, onAllowWord(finding: import('./checker.js').Finding): void,
 *   onRule(id: string, on: boolean): void, onGroup(id: string, state: GroupState): void }} Actions
 */
/** @typedef {Pick<Actions, 'onFix' | 'onIgnore' | 'onAllowWord' | 'onRule'>} CardActions */

/** What each control belongs to, so a redraw finds the control that had the focus. @type {WeakMap<Element, unknown>} */
const owners = new WeakMap();
/** The findings whose further actions are open, and the panels whose list "Turned off" is open. A redraw keeps them open. @type {WeakSet<object>} */
const opened = new WeakSet();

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
    const on = button(doc, groupOff ? 'Group is off' : 'Turn on', `on ${id}`, () => actions.onRule(id, true));
    on.disabled = Boolean(groupOff);
    return el(doc, 'li', '', [el(doc, 'p', title), on]);
  }))];
}

/** @param {Document} doc @param {Choice} choice @param {Actions} actions */
function languages(doc, choice, actions) {
  const node = /** @type {HTMLSelectElement} */ (el(doc, 'select', '', Object.entries({ auto: 'Automatic', ...LANGUAGES }).map(([value, label]) => {
    const option = /** @type {HTMLOptionElement} */ (el(doc, 'option', label));
    option.value = value;
    return option;
  })));
  node.ariaLabel = 'Language of this note';
  node.value = choice;
  node.addEventListener('change', () => actions.onLanguage(/** @type {Choice} */ (node.value)));
  owners.set(node, 'language');
  return node;
}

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
  if (!state) return root.replaceChildren(...messages, ...action, el(doc, 'p', 'Open a note to check it.'));
  const { skipped, failedRules, noteRulesOff } = state.detail;
  const off = state.kind === 'off';
  // Inside a shadow root, document.activeElement is only the host.
  const active = /** @type {ShadowRoot} */ (root.getRootNode()).activeElement;
  const owner = active && owners.get(active);
  const revert = button(doc, `Revert last change${undoTitle === null ? '' : ` in "${undoTitle}"`}`, 'revert', () => actions.onRevert());
  revert.disabled = undoTitle === null;
  const tools = [
    languages(doc, languageChoice, actions),
    button(doc, 'Check this note', 'check', () => actions.onCheckNow()),
    button(doc, `Turn checking ${off ? 'on' : 'off'}`, 'checking', () => actions.onGeneral({ checking: off })),
    revert,
  ];
  const lines = skipped.map((id, i) => button(doc, `Go to unchecked line ${i + 1}`, id, () => actions.onJump({ lineId: id === TITLE ? null : id })));
  const sections = groups.map((g) => el(doc, 'section', '', [
    el(doc, 'h3', `${g.title} (${g.findings.length})`),
    states(doc, g, actions),
    el(doc, 'ul', '', g.findings.map((f) => {
      const item = el(doc, 'li', '', [el(doc, 'p', f.message), ...fixes(doc, f, actions), button(doc, 'Go to line', f, () => actions.onJump(f))]);
      more(item, '…', f, `more ${f.id}`, () => quiet(doc, f, actions)).ariaLabel = `More actions for "${f.matchedText}"`;
      return item;
    })),
  ]));
  const end = el(doc, 'section');
  if (list.length) more(end, `Turned off (${list.length})`, root, 'turned off', () => turnedOff(doc, list, actions));
  root.replaceChildren(
    ...messages,
    el(doc, 'h2', title),
    el(doc, 'p', status(state, groups)),
    ...action,
    ...(state.kind === 'done' && !state.language ? [el(doc, 'p', 'Which language does this note have? Until you choose one, only the rules for all languages check it.')] : []),
    ...tools,
    ...(lines.length ? [el(doc, 'p', 'Not checked, because the line has more than 5,000 characters or got no answer:'), ...lines] : []),
    ...(failedRules.length ? [el(doc, 'p', `These rules failed. They stay off until "Check this note": ${failedRules.join(', ')}`)] : []),
    ...(noteRulesOff ? [el(doc, 'p', 'The rules for the whole note got no answer. They stay off until "Check this note".')] : []),
    ...sections,
    end,
  );
  if (owner) [.../** @type {NodeListOf<HTMLElement>} */ (root.querySelectorAll('button, select'))].find((b) => owners.get(b) === owner)?.focus({ preventScroll: true });
}

/** Fills the card at an underlined word. @param {HTMLElement} root @param {import('./checker.js').Finding} finding @param {CardActions} actions */
export function renderCard(root, finding, actions) {
  const doc = root.ownerDocument;
  root.replaceChildren(el(doc, 'p', finding.message), ...fixes(doc, finding, actions), ...quiet(doc, finding, actions));
}
