// @ts-check
// Draws the panel from its arguments alone. Each text of a note or a source goes in through textContent, never as HTML.

const LANGUAGES = { en: 'English', de: 'German' };

/** @typedef {{ id: string, title: string, findings: import('./checker.js').Finding[] }} Group */

/** @param {Document} doc @param {string} tag @param {string} [text] @param {HTMLElement[]} [children] */
function el(doc, tag, text = '', children = []) {
  const node = doc.createElement(tag);
  node.textContent = text;
  node.append(...children);
  return node;
}

/** @param {import('./checker.js').State} state @param {Group[]} groups */
function status({ kind, language, detail }, groups) {
  if (kind === 'error') return detail?.error;
  const count = groups.reduce((n, g) => n + g.findings.length, 0);
  return `${language && LANGUAGES[language]}: ${kind === 'checking' ? 'checking' : `${count} finding${count === 1 ? '' : 's'}`}`;
}

/**
 * @param {HTMLElement} root the <div class="prose-panel"> in the shadow root
 * @param {{ title: string, state?: import('./checker.js').State, groups: Group[] }} model title: of the shown note
 */
export function renderPanel(root, { title, state, groups }) {
  const doc = root.ownerDocument;
  if (!state) return root.replaceChildren(el(doc, 'p', 'Open a note to check it.'));
  root.replaceChildren(
    el(doc, 'h2', title),
    el(doc, 'p', status(state, groups)),
    ...groups.map((g) => el(doc, 'section', '', [
      el(doc, 'h3', `${g.title} (${g.findings.length})`),
      el(doc, 'ul', '', g.findings.map((f) => el(doc, 'li', f.message))),
    ])),
  );
}
