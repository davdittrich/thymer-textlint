// @ts-check
// Draws the panel from its arguments alone. Each text of a note or a source goes in through textContent, never as HTML.
import { TITLE } from 'thymer-languagetool/src/text.js';

const LANGUAGES = { en: 'English', de: 'German' };

/** @typedef {'auto' | 'en' | 'de'} Choice */
/** @typedef {{ id: string, title: string, findings: import('./checker.js').Finding[] }} Group */
/**
 * onJump: `lineId` null means the title.
 * @typedef {{ onJump(place: { lineId: string | null }): void, onCheckNow(): void, onGeneral(change: { checking: boolean }): void,
 *   onLanguage(choice: Choice): void }} Actions
 */

/** What each control belongs to, so a redraw finds the control that had the focus. @type {WeakMap<Element, unknown>} */
const owners = new WeakMap();

/** @param {Document} doc @param {string} tag @param {string} [text] @param {HTMLElement[]} [children] */
function el(doc, tag, text = '', children = []) {
  const node = doc.createElement(tag);
  node.textContent = text;
  node.append(...children);
  return node;
}

/** @param {Document} doc @param {string} label @param {unknown} owner @param {() => void} onClick */
function button(doc, label, owner, onClick) {
  const node = el(doc, 'button', label);
  node.addEventListener('click', onClick);
  owners.set(node, owner);
  return node;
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
 * @param {{ title: string, state?: import('./checker.js').State, languageChoice: Choice, notices: string[], groups: Group[] }} model
 *   title: of the shown note. notices: what happened to the settings
 * @param {Actions} actions
 */
export function renderPanel(root, { title, state, languageChoice, notices, groups }, actions) {
  const doc = root.ownerDocument;
  const messages = notices.map((notice) => el(doc, 'p', notice));
  if (!state) return root.replaceChildren(...messages, el(doc, 'p', 'Open a note to check it.'));
  const { skipped, failedRules, noteRulesOff } = state.detail;
  const off = state.kind === 'off';
  // Inside a shadow root, document.activeElement is only the host.
  const active = /** @type {ShadowRoot} */ (root.getRootNode()).activeElement;
  const owner = active && owners.get(active);
  const tools = [
    languages(doc, languageChoice, actions),
    button(doc, 'Check this note', 'check', () => actions.onCheckNow()),
    button(doc, `Turn checking ${off ? 'on' : 'off'}`, 'checking', () => actions.onGeneral({ checking: off })),
  ];
  const lines = skipped.map((id, i) => button(doc, `Go to unchecked line ${i + 1}`, id, () => actions.onJump({ lineId: id === TITLE ? null : id })));
  /** @type {HTMLElement[]} */
  const jumps = [];
  const sections = groups.map((g) => el(doc, 'section', '', [
    el(doc, 'h3', `${g.title} (${g.findings.length})`),
    el(doc, 'ul', '', g.findings.map((f) => {
      const jump = button(doc, 'Go to line', f, () => actions.onJump(f));
      jumps.push(jump);
      return el(doc, 'li', '', [el(doc, 'p', f.message), jump]);
    })),
  ]));
  root.replaceChildren(
    ...messages,
    el(doc, 'h2', title),
    el(doc, 'p', status(state, groups)),
    ...(state.kind === 'done' && !state.language ? [el(doc, 'p', 'Which language does this note have? Until you choose one, only the rules for all languages check it.')] : []),
    ...tools,
    ...(lines.length ? [el(doc, 'p', 'Not checked, because the line has more than 5,000 characters or got no answer:'), ...lines] : []),
    ...(failedRules.length ? [el(doc, 'p', `These rules failed. They stay off until "Check this note": ${failedRules.join(', ')}`)] : []),
    ...(noteRulesOff ? [el(doc, 'p', 'The rules for the whole note got no answer. They stay off until "Check this note".')] : []),
    ...sections,
  );
  if (owner) [...tools, ...lines, ...jumps].find((b) => owners.get(b) === owner)?.focus({ preventScroll: true });
}

/** Fills the card at an underlined word. @param {HTMLElement} root @param {import('./checker.js').Finding} finding */
export function renderCard(root, { message, matchedText, replacements }) {
  const doc = root.ownerDocument;
  root.replaceChildren(el(doc, 'p', message), ...replacements.map((r) => el(doc, 'p', r ? `Replace with "${r}"` : `Delete "${matchedText}"`)));
}
