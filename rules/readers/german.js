// @ts-check
// The German sources that are neither a word list of JavaScript nor GNU Diction. It reads them as text and never runs them.

/** The two lists of phrases of text-cli. The name of the check is the name of the list. */
const LISTS = { filler: 'deFillers', bureaucratic: 'deBureaucratic' };

/** The phrases and remarks of a list in rules_de.go. @param {string} code @param {string} name @returns {string[][]} */
function phrases(code, name) {
  const block = code.match(new RegExp(`^\\t${name} += newPhraseMap\\(map\\[string\\]string\\{\\n(.*?)\\n\\t\\}\\)$`, 'ms'))?.[1];
  if (block === undefined) throw new Error(`no list "${name}"`);
  return block.split('\n').map((line) => {
    const pair = line.match(/^\t\t"([^"\\]+)": +"([^"\\]+)",$/);
    if (!pair) throw new Error(`"${name}" holds more than pairs of texts`);
    return pair.slice(1);
  });
}

/** @param {string} code @param {string} name @returns {import('./lists.js').Read} */
function textCli(code, name) {
  const rules = Object.entries(LISTS).flatMap(([list, variable]) => phrases(code, variable).map(([pattern, remark]) => ({
    from: [`${name}:${list}:${pattern}`], pattern, message: `text-cli on "{text}": ${remark}.`,
  })));
  const checks = [...code.matchAll(/^\t\tName: +"([\w-]+)",$/gm)].map(([, check]) => check).filter((check) => !Object.hasOwn(LISTS, check));
  return { entries: [...rules.map(({ from: [id] }) => ({ id })), ...checks.map((check) => ({ id: `${name}:check:${check}` }))], rules };
}

/** What the German remark of each form says, for the English notes. */
const REMARKS = /** @type {Record<string, string>} */ ({
  modewoerter: 'a word that claims weight. Say what it does, or leave it out.',
  gespreizt: 'a stiff word. Use the simple one.',
  'purple-prose': 'flowery language. Use a plain statement.',
  'leere-adverbien': 'it claims importance without a reason. Leave it out.',
  'fast-absicherung': 'a hedge. Give the number, or say it clearly.',
  'kopula-ausweichen': 'consider "is" or "has".',
  nominalstil: 'a noun in place of a verb. Use the verb.',
  'epochen-eroeffnung': 'an opening that says nothing. Start with the point.',
  'metaphern-kruecke': 'a worn image. Say it directly.',
  'bedeutungs-aufblaehung': 'it claims importance. Give the effect or the evidence.',
  'konzept-label': 'an invented term. Describe the thing.',
  'analogie-parade': 'a famous comparison. Consider whether it explains anything.',
  correctio: 'a contrast such as "not this, but that". Say only what is true.',
  'negations-countdown': 'several negations before the point. Start with the point.',
  'doppelpunkt-enthuellung': 'a short start before the point. Write one plain sentence.',
  hypophora: 'a question that the text answers at once. Give only the answer.',
  'partizip-anhaengsel': 'an added clause that claims meaning. Leave it out, or give the evidence.',
  'kontrast-ueberfluss': 'a contrast that may only repeat what is clear. Leave it out if it does.',
  scheinspanne: 'a range without a real scale. Name the things.',
  'meta-hinweis': 'it tells the reader what to think. Start with the statement.',
  'lehrer-modus': 'it leads the reader and says nothing. Leave it out.',
  'falsche-spannung': 'it claims suspense. Say the point.',
  'stell-dir-vor': 'an invitation to dream. Give the argument.',
  'vage-autoritaet': 'a source without a name. Name it, or leave it out.',
  'trotz-herausforderungen': 'a problem without a name. Name it.',
  'ausgewogenheits-reflex': 'it takes the statement back. Keep it only if the other side matters.',
  'gespielte-offenheit': 'honesty as a pose. Leave it out.',
  anbiederung: 'praise or sympathy that fits any subject. Leave it out.',
  'aufsatz-schluss': 'a preview or a summary. Leave it out if it says nothing new.',
  'chatbot-floskeln': 'a phrase of a chatbot. Delete it.',
  artefakte: 'a gap that nobody filled. Fill it, or delete it.',
});

/** The forms of remove-slop-skill, with one expression per rule. A form for both languages without an expression belongs to the German source. @param {string} code @param {string} name @param {'en' | 'de'} language @returns {import('./lists.js').Read} */
function lexicon(code, name, language) {
  /** @type {{ id: string, kurz: string, urteil?: true, de: string[], en: string[] }[]} */
  const forms = JSON.parse(code).formen.filter((/** @type {{ en: string[] }} */ form) => language === 'de' || form.en.length);
  return {
    entries: forms.map(({ id, urteil }) => ({ id: `${name}:${id}`, ...(urteil && { reason: 'It needs understanding of the text' }) })),
    rules: forms.flatMap(({ id, kurz, [language]: expressions }) => expressions.map((expression) => ({
      // A rule reads one line, so it needs no sign for "each line". A note can have curly apostrophes. "honestly,\b" would fit no text, because a space follows the comma.
      from: [`${name}:${id}`], line: expression.replace(/^\(\?m\)/, '').replace(/'/g, "['’]").replace(/,\\b$/, ','), ...((language === 'de' || REMARKS[id]) && { message: `remove-slop-skill on "{text}": ${language === 'de' ? kurz : REMARKS[id]}` }),
    }))),
  };
}

/** The signs before the numbered headings of these sources. Their rules stand in rules/manual/, so the reader takes only the numbers. */
const HEADINGS = /** @type {Record<string, string>} */ ({ 'humanizer-de': '####', klartext: '###' });

/** @param {string} text @param {string} name @returns {import('./lists.js').Read} */
const headings = (text, name) => ({ entries: [...text.matchAll(new RegExp(`^${HEADINGS[name]} (\\d+)\\. `, 'gm'))].map(([, number]) => ({ id: `${name}:heading:${number}` })), rules: [] });

/** @param {Record<string, string>} files path -> text @param {{ name: string, language?: 'en' | 'de' | 'any' }} source @returns {import('./lists.js').Read} */
export function read(files, { name, language }) {
  const [code] = Object.values(files);
  if (HEADINGS[name]) return headings(code, name);
  return name === 'text-cli' ? textCli(code, name) : lexicon(code, name, /** @type {'en' | 'de'} */ (language));
}
